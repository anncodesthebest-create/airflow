"""
AIRFLOW Intelligent Adaptive Scrolling Engine
Combines position-based anchor displacement and fingertip velocity with
dead-zone filtering, direction stabilization, smooth acceleration/deceleration,
jump clamping, and automatic stop on tracking loss.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Optional

from ..core.configuration import ScrollProfileSettings


@dataclass(frozen=True)
class ScrollOutput:
    delta_y: float  # Positive = scroll up, Negative = scroll down (matches Win32 WHEEL_DELTA sign)
    delta_x: float  # Positive = scroll right, Negative = scroll left
    velocity_y: float
    velocity_x: float
    in_dead_zone: bool
    displacement_y: float
    displacement_x: float


class AdaptiveScrollEngine:
    """Translates normalized fingertip coordinates (0..1) into smooth scroll deltas."""

    def __init__(self, profile: Optional[ScrollProfileSettings] = None) -> None:
        self.profile = profile or ScrollProfileSettings()
        self.adaptive_scale: float = 1.0
        self.invert_scroll: bool = False
        self.anchor_x: Optional[float] = None
        self.anchor_y: Optional[float] = None
        self._last_x: Optional[float] = None
        self._last_y: Optional[float] = None
        self._last_ts: Optional[float] = None
        self._vel_y: float = 0.0
        self._vel_x: float = 0.0
        self._prev_dir_y: int = 0
        self._dir_hold_frames: int = 0

    def set_profile(self, profile: ScrollProfileSettings, adaptive_scale: float = 1.0, invert_scroll: bool = False) -> None:
        self.profile = profile
        self.adaptive_scale = max(0.5, min(2.0, adaptive_scale))
        self.invert_scroll = invert_scroll

    def set_anchor(self, x: float, y: float, now: float = 0.0) -> None:
        """Establish neutral fingertip reference point on entering scroll mode."""
        self.anchor_x = x
        self.anchor_y = y
        self._last_x = x
        self._last_y = y
        self._last_ts = now
        self._vel_y = 0.0
        self._vel_x = 0.0

    def stop_immediately(self) -> ScrollOutput:
        """Hard stop on closed fist, open palm, or tracking loss."""
        self.anchor_x = None
        self.anchor_y = None
        self._last_x = None
        self._last_y = None
        self._last_ts = None
        self._vel_y = 0.0
        self._vel_x = 0.0
        self._prev_dir_y = 0
        self._dir_hold_frames = 0
        return ScrollOutput(0.0, 0.0, 0.0, 0.0, True, 0.0, 0.0)

    def update(
        self,
        tip_x: float,
        tip_y: float,
        now: float,
        *,
        precision_multiplier: float = 1.0,
        horizontal_mode: bool = False,
    ) -> ScrollOutput:
        if self.anchor_x is None or self.anchor_y is None or self._last_ts is None:
            self.set_anchor(tip_x, tip_y, now)
            return ScrollOutput(0.0, 0.0, 0.0, 0.0, True, 0.0, 0.0)

        dt = max(0.008, min(0.15, now - self._last_ts))
        raw_dx = tip_x - (self._last_x if self._last_x is not None else tip_x)
        raw_dy = tip_y - (self._last_y if self._last_y is not None else tip_y)

        # Jump guard: ignore sudden landmark teleportation (>25% screen width in 1 frame)
        if math.hypot(raw_dx, raw_dy) > 0.25:
            self._last_x = tip_x
            self._last_y = tip_y
            self._last_ts = now
            return ScrollOutput(0.0, 0.0, self._vel_y, self._vel_x, True, 0.0, 0.0)

        # Displacement relative to neutral anchor:
        # Moving fingertip UP decreases normalized y (anchor_y - tip_y > 0 => scroll UP)
        disp_y = self.anchor_y - tip_y
        disp_x = tip_x - self.anchor_x
        inst_vel_y = (-raw_dy) / dt
        inst_vel_x = raw_dx / dt

        self._last_x = tip_x
        self._last_y = tip_y
        self._last_ts = now

        p = self.profile
        dead = p.dead_zone
        eff_sens = p.sensitivity * self.adaptive_scale * precision_multiplier

        # Vertical axis
        in_dead_y = abs(disp_y) <= dead
        if in_dead_y or horizontal_mode:
            target_y = 0.0
        else:
            effective_disp_y = math.copysign(abs(disp_y) - dead, disp_y)
            # Non-linear ergonomic curve: gentle near dead-zone, responsive farther out
            pos_component = math.copysign((abs(effective_disp_y) ** 1.35) * 95.0, effective_disp_y)
            vel_component = max(-18.0, min(18.0, inst_vel_y * 7.5))
            raw_target_y = (pos_component * p.position_weight + vel_component * p.velocity_weight) * eff_sens

            # Direction stabilization prevents micro-jitter reversal during steady scroll
            desired_dir = 1 if raw_target_y > 0 else -1
            if self._prev_dir_y != 0 and desired_dir != self._prev_dir_y and abs(disp_y) < dead * 1.8:
                self._dir_hold_frames += 1
                if self._dir_hold_frames < 2:
                    raw_target_y = 0.0
                else:
                    self._prev_dir_y = desired_dir
                    self._dir_hold_frames = 0
            else:
                self._prev_dir_y = desired_dir
                self._dir_hold_frames = 0

            target_y = max(-p.max_speed, min(p.max_speed, raw_target_y))

        # Horizontal axis (active during TWO_FINGERS gesture)
        in_dead_x = abs(disp_x) <= dead
        if not horizontal_mode or in_dead_x:
            target_x = 0.0
        else:
            effective_disp_x = math.copysign(abs(disp_x) - dead, disp_x)
            pos_x = math.copysign((abs(effective_disp_x) ** 1.3) * 85.0, effective_disp_x)
            vel_x = max(-14.0, min(14.0, inst_vel_x * 6.0))
            raw_target_x = (pos_x * p.position_weight + vel_x * p.velocity_weight) * eff_sens
            target_x = max(-p.max_speed * 0.8, min(p.max_speed * 0.8, raw_target_x))

        # Smooth acceleration vs smooth deceleration
        alpha_y = p.acceleration if abs(target_y) > abs(self._vel_y) else p.deceleration
        alpha_x = p.acceleration if abs(target_x) > abs(self._vel_x) else p.deceleration

        self._vel_y += (target_y - self._vel_y) * alpha_y
        self._vel_x += (target_x - self._vel_x) * alpha_x

        if abs(self._vel_y) < 0.08 and target_y == 0.0:
            self._vel_y = 0.0
        if abs(self._vel_x) < 0.08 and target_x == 0.0:
            self._vel_x = 0.0

        out_y = -self._vel_y if self.invert_scroll else self._vel_y
        out_x = self._vel_x
        in_dead = in_dead_x if horizontal_mode else in_dead_y

        return ScrollOutput(
            delta_y=round(out_y, 3),
            delta_x=round(out_x, 3),
            velocity_y=round(self._vel_y, 3),
            velocity_x=round(self._vel_x, 3),
            in_dead_zone=in_dead,
            displacement_y=round(disp_y, 4),
            displacement_x=round(disp_x, 4),
        )
