"""
AIRFLOW Landmark Processor
Normalizes 21 MediaPipe hand landmarks, applies One-Euro / exponential smoothing,
calculates palm center, finger extension states, pinch distance, and orientation
for both left and right hands (including mirrored webcams).
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Dict, List, Optional, Sequence, Tuple

Landmark3D = Tuple[float, float, float]

# MediaPipe 21-landmark indices
WRIST = 0
THUMB_CMC, THUMB_MCP, THUMB_IP, THUMB_TIP = 1, 2, 3, 4
INDEX_MCP, INDEX_PIP, INDEX_DIP, INDEX_TIP = 5, 6, 7, 8
MIDDLE_MCP, MIDDLE_PIP, MIDDLE_DIP, MIDDLE_TIP = 9, 10, 11, 12
RING_MCP, RING_PIP, RING_DIP, RING_TIP = 13, 14, 15, 16
PINKY_MCP, PINKY_PIP, PINKY_DIP, PINKY_TIP = 17, 18, 19, 20


@dataclass(frozen=True)
class ProcessedHand:
    landmarks: List[Landmark3D]
    handedness: str  # "Right" | "Left"
    confidence: float
    palm_center: Landmark3D
    index_tip: Landmark3D
    thumb_tip: Landmark3D
    middle_tip: Landmark3D
    ring_tip: Landmark3D
    pinky_tip: Landmark3D
    hand_scale: float
    pinch_distance_norm: float
    finger_states: Dict[str, bool]  # thumb, index, middle, ring, pinky
    palm_angle_deg: float


def _dist2d(a: Landmark3D, b: Landmark3D) -> float:
    return math.hypot(a[0] - b[0], a[1] - b[1])


def _dist3d(a: Landmark3D, b: Landmark3D) -> float:
    return math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)


class LandmarkProcessor:
    """Smooths raw 21 hand landmarks and extracts geometric features."""

    def __init__(self, smoothing_alpha: float = 0.42) -> None:
        self.smoothing_alpha = max(0.05, min(1.0, smoothing_alpha))
        self._previous_landmarks: Optional[List[Landmark3D]] = None

    def reset(self) -> None:
        self._previous_landmarks = None

    def smooth(self, raw_landmarks: Sequence[Landmark3D]) -> List[Landmark3D]:
        if len(raw_landmarks) != 21:
            raise ValueError(f"Expected 21 hand landmarks, received {len(raw_landmarks)}")

        pts = [(float(p[0]), float(p[1]), float(p[2])) for p in raw_landmarks]
        if self._previous_landmarks is None:
            self._previous_landmarks = pts
            return pts

        alpha = self.smoothing_alpha
        smoothed: List[Landmark3D] = []
        for prev, curr in zip(self._previous_landmarks, pts):
            # Adaptive velocity-aware alpha: snappier during fast moves, steadier when still
            delta = _dist2d(prev, curr)
            effective_alpha = min(0.88, alpha + delta * 3.0)
            sx = prev[0] + effective_alpha * (curr[0] - prev[0])
            sy = prev[1] + effective_alpha * (curr[1] - prev[1])
            sz = prev[2] + effective_alpha * (curr[2] - prev[2])
            smoothed.append((sx, sy, sz))

        self._previous_landmarks = smoothed
        return smoothed

    def process(
        self,
        raw_landmarks: Sequence[Landmark3D],
        handedness: str = "Right",
        confidence: float = 1.0,
        mirrored: bool = True,
    ) -> ProcessedHand:
        pts = self.smooth(raw_landmarks)

        # Palm center is average of wrist and the four finger MCP knuckles
        palm_indices = (WRIST, INDEX_MCP, MIDDLE_MCP, RING_MCP, PINKY_MCP)
        palm_center = (
            sum(pts[i][0] for i in palm_indices) / len(palm_indices),
            sum(pts[i][1] for i in palm_indices) / len(palm_indices),
            sum(pts[i][2] for i in palm_indices) / len(palm_indices),
        )

        # Hand scale: wrist to middle MCP distance (scale-invariant normalizer)
        hand_scale = max(0.04, _dist2d(pts[WRIST], pts[MIDDLE_MCP]))

        # Finger extension via distance from wrist + vertical/radial clearance (orientation-resilient)
        wrist = pts[WRIST]
        finger_states = {
            "thumb": self._is_thumb_extended(pts, palm_center, hand_scale),
            "index": self._is_finger_extended(pts[INDEX_MCP], pts[INDEX_PIP], pts[INDEX_TIP], wrist),
            "middle": self._is_finger_extended(pts[MIDDLE_MCP], pts[MIDDLE_PIP], pts[MIDDLE_TIP], wrist),
            "ring": self._is_finger_extended(pts[RING_MCP], pts[RING_PIP], pts[RING_TIP], wrist),
            "pinky": self._is_finger_extended(pts[PINKY_MCP], pts[PINKY_PIP], pts[PINKY_TIP], wrist),
        }

        pinch_dist = _dist2d(pts[THUMB_TIP], pts[INDEX_TIP]) / hand_scale
        dx = pts[MIDDLE_MCP][0] - wrist[0]
        dy = pts[MIDDLE_MCP][1] - wrist[1]
        palm_angle_deg = math.degrees(math.atan2(dy, dx))

        effective_hand = handedness
        if mirrored and handedness in ("Left", "Right"):
            effective_hand = "Left" if handedness == "Right" else "Right"

        return ProcessedHand(
            landmarks=pts,
            handedness=effective_hand,
            confidence=confidence,
            palm_center=palm_center,
            index_tip=pts[INDEX_TIP],
            thumb_tip=pts[THUMB_TIP],
            middle_tip=pts[MIDDLE_TIP],
            ring_tip=pts[RING_TIP],
            pinky_tip=pts[PINKY_TIP],
            hand_scale=hand_scale,
            pinch_distance_norm=pinch_dist,
            finger_states=finger_states,
            palm_angle_deg=palm_angle_deg,
        )

    @staticmethod
    def _is_finger_extended(mcp: Landmark3D, pip: Landmark3D, tip: Landmark3D, wrist: Landmark3D) -> bool:
        tip_dist = _dist2d(tip, wrist)
        pip_dist = _dist2d(pip, wrist)
        mcp_dist = _dist2d(mcp, wrist)
        # Extended if tip reaches substantially farther from wrist than PIP and MCP
        return tip_dist > pip_dist * 1.12 and tip_dist > mcp_dist * 1.25

    @staticmethod
    def _is_thumb_extended(pts: Sequence[Landmark3D], palm_center: Landmark3D, hand_scale: float) -> bool:
        tip_to_palm = _dist2d(pts[THUMB_TIP], palm_center)
        ip_to_palm = _dist2d(pts[THUMB_IP], palm_center)
        tip_to_index_mcp = _dist2d(pts[THUMB_TIP], pts[INDEX_MCP])
        return (tip_to_palm > ip_to_palm * 1.08) and (tip_to_index_mcp > hand_scale * 0.48)
