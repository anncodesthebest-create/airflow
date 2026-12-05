"""
AIRFLOW Finite-State Machine (FSM)
Enforces deterministic, glitch-free state transitions with recognition hold times
and transition cooldowns so accidental hand movements never trigger unintended actions.
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from enum import Enum
from typing import Callable, Dict, List, Optional, Set


class SystemState(str, Enum):
    INITIALIZING = "INITIALIZING"
    READY = "READY"
    ACTIVE = "ACTIVE"
    SCROLLING = "SCROLLING"
    PAUSED = "PAUSED"
    STOPPED = "STOPPED"
    CAMERA_UNAVAILABLE = "CAMERA_UNAVAILABLE"
    ERROR = "ERROR"


CAMERA_DEPENDENT_STATES: Set[SystemState] = {
    SystemState.READY,
    SystemState.ACTIVE,
    SystemState.SCROLLING,
    SystemState.PAUSED,
    SystemState.STOPPED,
}

VALID_TRANSITIONS: Dict[SystemState, Set[SystemState]] = {
    SystemState.INITIALIZING: {
        SystemState.READY,
        SystemState.CAMERA_UNAVAILABLE,
        SystemState.ERROR,
    },
    SystemState.READY: {
        SystemState.ACTIVE,
        SystemState.STOPPED,
        SystemState.CAMERA_UNAVAILABLE,
        SystemState.ERROR,
    },
    SystemState.ACTIVE: {
        SystemState.SCROLLING,
        SystemState.PAUSED,
        SystemState.STOPPED,
        SystemState.READY,
        SystemState.CAMERA_UNAVAILABLE,
        SystemState.ERROR,
    },
    SystemState.SCROLLING: {
        SystemState.ACTIVE,
        SystemState.PAUSED,
        SystemState.STOPPED,
        SystemState.CAMERA_UNAVAILABLE,
        SystemState.ERROR,
    },
    SystemState.PAUSED: {
        SystemState.ACTIVE,
        SystemState.SCROLLING,
        SystemState.STOPPED,
        SystemState.CAMERA_UNAVAILABLE,
        SystemState.ERROR,
    },
    SystemState.STOPPED: {
        SystemState.ACTIVE,
        SystemState.READY,
        SystemState.CAMERA_UNAVAILABLE,
        SystemState.ERROR,
    },
    SystemState.CAMERA_UNAVAILABLE: {
        SystemState.INITIALIZING,
        SystemState.READY,
        SystemState.ERROR,
    },
    SystemState.ERROR: {
        SystemState.INITIALIZING,
        SystemState.READY,
        SystemState.STOPPED,
    },
}


@dataclass(frozen=True)
class StateTransitionEvent:
    previous: SystemState
    current: SystemState
    reason: str
    timestamp: float


@dataclass
class StateManager:
    """Thread-safe style finite-state machine with cooldown and hold validation."""

    cooldown_seconds: float = 0.25
    state: SystemState = SystemState.INITIALIZING
    last_transition_ts: float = 0.0
    last_error: Optional[str] = None
    history: List[StateTransitionEvent] = field(default_factory=list)
    _listeners: List[Callable[[StateTransitionEvent], None]] = field(default_factory=list, repr=False)

    def add_listener(self, callback: Callable[[StateTransitionEvent], None]) -> None:
        if callback not in self._listeners:
            self._listeners.append(callback)

    def remove_listener(self, callback: Callable[[StateTransitionEvent], None]) -> None:
        if callback in self._listeners:
            self._listeners.remove(callback)

    def can_transition(self, target: SystemState, *, bypass_cooldown: bool = False, now: Optional[float] = None) -> bool:
        if target == self.state:
            return False
        if target not in VALID_TRANSITIONS.get(self.state, set()):
            return False
        if not bypass_cooldown and target not in {
            SystemState.PAUSED,
            SystemState.STOPPED,
            SystemState.CAMERA_UNAVAILABLE,
            SystemState.ERROR,
        }:
            current_time = time.monotonic() if now is None else now
            if (current_time - self.last_transition_ts) < self.cooldown_seconds:
                return False
        return True

    def transition(
        self,
        target: SystemState,
        reason: str = "",
        *,
        bypass_cooldown: bool = False,
        now: Optional[float] = None,
    ) -> bool:
        """Attempt to transition into target state. Returns True if transition occurred."""
        current_time = time.monotonic() if now is None else now
        if not self.can_transition(target, bypass_cooldown=bypass_cooldown, now=current_time):
            return False

        previous = self.state
        self.state = target
        self.last_transition_ts = current_time
        if target == SystemState.ERROR:
            self.last_error = reason
        elif target in {SystemState.READY, SystemState.ACTIVE}:
            self.last_error = None

        event = StateTransitionEvent(
            previous=previous,
            current=target,
            reason=reason,
            timestamp=current_time,
        )
        self.history.append(event)
        if len(self.history) > 100:
            self.history = self.history[-100:]

        for listener in list(self._listeners):
            listener(event)
        return True

    def mark_camera_disconnected(self, reason: str = "Camera disconnected", now: Optional[float] = None) -> bool:
        if self.state in CAMERA_DEPENDENT_STATES or self.state == SystemState.INITIALIZING:
            return self.transition(
                SystemState.CAMERA_UNAVAILABLE,
                reason=reason,
                bypass_cooldown=True,
                now=now,
            )
        return False

    def emergency_stop(self, reason: str = "Emergency shortcut triggered", now: Optional[float] = None) -> bool:
        if self.state == SystemState.STOPPED:
            return False
        return self.transition(SystemState.STOPPED, reason=reason, bypass_cooldown=True, now=now)

    @property
    def is_control_enabled(self) -> bool:
        return self.state in {SystemState.ACTIVE, SystemState.SCROLLING}
