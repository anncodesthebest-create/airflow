"""
AIRFLOW Temporal Gesture Classifier
Uses sliding-window consensus voting and configurable hold durations rather than
single-frame classification to eliminate flicker and false triggers.
"""

from __future__ import annotations

import time
from collections import Counter, deque
from dataclasses import dataclass
from enum import Enum
from typing import Deque, Optional

from .landmark_processor import INDEX_MCP, INDEX_TIP, ProcessedHand, THUMB_IP, THUMB_TIP, WRIST, _dist2d


class GestureType(str, Enum):
    NONE = "NONE"
    INDEX_SCROLL = "INDEX_SCROLL"
    CLOSED_FIST = "CLOSED_FIST"
    OPEN_PALM = "OPEN_PALM"
    PINCH = "PINCH"
    TWO_FINGERS = "TWO_FINGERS"
    THUMBS_UP = "THUMBS_UP"


@dataclass(frozen=True)
class GestureClassification:
    raw_gesture: GestureType
    stable_gesture: GestureType
    confidence: float
    hold_progress: float  # 0.0..1.0 for gestures requiring hold duration (e.g. OPEN_PALM)
    hold_completed: bool


class TemporalGestureClassifier:
    """Classifies hand poses across a temporal window with hold-time gating."""

    def __init__(
        self,
        window_size: int = 5,
        min_confidence: float = 0.60,
        pinch_threshold: float = 0.34,
        open_palm_hold_seconds: float = 0.65,
    ) -> None:
        self.window_size = max(3, window_size)
        self.min_confidence = min_confidence
        self.pinch_threshold = pinch_threshold
        self.open_palm_hold_seconds = open_palm_hold_seconds
        self._window: Deque[GestureType] = deque(maxlen=self.window_size)
        self._current_stable: GestureType = GestureType.NONE
        self._hold_gesture: GestureType = GestureType.NONE
        self._hold_start_ts: Optional[float] = None

    def reset(self) -> None:
        self._window.clear()
        self._current_stable = GestureType.NONE
        self._hold_gesture = GestureType.NONE
        self._hold_start_ts = None

    def classify_frame(self, hand: Optional[ProcessedHand]) -> GestureType:
        if hand is None or hand.confidence < self.min_confidence:
            return GestureType.NONE

        fs = hand.finger_states
        thumb = fs["thumb"]
        index = fs["index"]
        middle = fs["middle"]
        ring = fs["ring"]
        pinky = fs["pinky"]

        # 1. Pinch takes precedence when thumb & index tips meet while elevated away from the palm (not curled into a fist)
        index_tip_dist = _dist2d(hand.landmarks[INDEX_TIP], hand.landmarks[WRIST])
        index_mcp_dist = _dist2d(hand.landmarks[INDEX_MCP], hand.landmarks[WRIST])
        if (
            hand.pinch_distance_norm <= self.pinch_threshold
            and index_tip_dist > index_mcp_dist * 1.15
            and not (middle and ring and pinky)
        ):
            return GestureType.PINCH

        # 2. Open palm: all five fingers extended
        if thumb and index and middle and ring and pinky:
            return GestureType.OPEN_PALM

        # 3. Closed fist: all four non-thumb fingers folded and thumb tucked
        if not index and not middle and not ring and not pinky and not thumb:
            return GestureType.CLOSED_FIST

        # 4. Thumbs up: only thumb extended and pointing upward relative to wrist/IP
        if thumb and not index and not middle and not ring and not pinky:
            thumb_tip = hand.landmarks[THUMB_TIP]
            thumb_ip = hand.landmarks[THUMB_IP]
            wrist = hand.landmarks[WRIST]
            if thumb_tip[1] < thumb_ip[1] and thumb_tip[1] < wrist[1]:
                return GestureType.THUMBS_UP
            return GestureType.CLOSED_FIST

        # 5. Two fingers: index + middle extended, ring + pinky folded
        if index and middle and not ring and not pinky:
            return GestureType.TWO_FINGERS

        # 6. Index scroll: only index extended (middle, ring, pinky folded)
        if index and not middle and not ring and not pinky:
            return GestureType.INDEX_SCROLL

        return GestureType.NONE

    def update(self, hand: Optional[ProcessedHand], now: Optional[float] = None) -> GestureClassification:
        timestamp = time.monotonic() if now is None else now
        raw = self.classify_frame(hand)
        self._window.append(raw)

        # Majority vote over sliding window for temporal stability
        counts = Counter(self._window)
        top_gesture, top_count = counts.most_common(1)[0]
        required_votes = max(2, (len(self._window) // 2) + 1)
        if top_count >= required_votes:
            self._current_stable = top_gesture

        # Track hold duration for gestures that require deliberate hold (OPEN_PALM)
        hold_progress = 1.0
        hold_completed = True

        if self._current_stable == GestureType.OPEN_PALM:
            if self._hold_gesture != GestureType.OPEN_PALM:
                self._hold_gesture = GestureType.OPEN_PALM
                self._hold_start_ts = timestamp
            elapsed = max(0.0, timestamp - (self._hold_start_ts or timestamp))
            hold_progress = min(1.0, elapsed / max(0.05, self.open_palm_hold_seconds))
            hold_completed = elapsed >= self.open_palm_hold_seconds
        else:
            self._hold_gesture = self._current_stable
            self._hold_start_ts = timestamp

        confidence = (hand.confidence if hand is not None else 0.0) * (top_count / max(1, len(self._window)))
        return GestureClassification(
            raw_gesture=raw,
            stable_gesture=self._current_stable,
            confidence=round(confidence, 3),
            hold_progress=round(hold_progress, 3),
            hold_completed=hold_completed,
        )
