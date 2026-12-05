"""
AIRFLOW Configurable Gesture Mapper
Decouples gesture recognition from desktop actions so users can enable, disable,
reassign, and tune every gesture independently.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from typing import Dict

from ..vision.gesture_classifier import GestureType


class ActionType(str, Enum):
    NONE = "NONE"
    SCROLL_VERTICAL = "SCROLL_VERTICAL"
    SCROLL_HORIZONTAL = "SCROLL_HORIZONTAL"
    PRECISION_SCROLL = "PRECISION_SCROLL"
    PAUSE_SCROLL = "PAUSE_SCROLL"
    STOP_CONTROL = "STOP_CONTROL"
    RESUME_CONTROL = "RESUME_CONTROL"
    SHOW_STATUS = "SHOW_STATUS"
    TOGGLE_OVERLAY = "TOGGLE_OVERLAY"
    CYCLE_PROFILE = "CYCLE_PROFILE"


@dataclass
class GestureBinding:
    enabled: bool = True
    action: ActionType = ActionType.NONE
    sensitivity: float = 1.0


class GestureMapper:
    """Maps GestureType values to configured ActionType behaviors."""

    def __init__(self, raw_bindings: Dict[str, Dict[str, object]]) -> None:
        self._bindings: Dict[GestureType, GestureBinding] = {}
        self.load_from_dict(raw_bindings)

    def load_from_dict(self, raw_bindings: Dict[str, Dict[str, object]]) -> None:
        self._bindings.clear()
        for gesture_key, cfg in raw_bindings.items():
            try:
                gtype = GestureType(gesture_key)
                action = ActionType(str(cfg.get("action", "NONE")))
            except ValueError:
                continue
            self._bindings[gtype] = GestureBinding(
                enabled=bool(cfg.get("enabled", True)),
                action=action,
                sensitivity=float(cfg.get("sensitivity", 1.0)),
            )

    def resolve(self, gesture: GestureType) -> GestureBinding:
        binding = self._bindings.get(gesture)
        if binding is None or not binding.enabled:
            return GestureBinding(enabled=False, action=ActionType.NONE, sensitivity=1.0)
        return binding

    def set_binding(self, gesture: GestureType, *, enabled: bool, action: ActionType, sensitivity: float = 1.0) -> None:
        self._bindings[gesture] = GestureBinding(enabled=enabled, action=action, sensitivity=sensitivity)
