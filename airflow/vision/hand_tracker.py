"""
AIRFLOW Hand Tracker
Wraps MediaPipe HandLandmarker (Tasks API) with fallback to MediaPipe Solutions
Hands for 21-point real-time landmark extraction.
"""

from __future__ import annotations

import os
import time
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import List, Optional

try:
    import cv2
    import mediapipe as mp
except ImportError:  # pragma: no cover
    cv2 = None  # type: ignore
    mp = None  # type: ignore

from .landmark_processor import Landmark3D

HAND_LANDMARKER_URL = (
    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/"
    "hand_landmarker/float16/1/hand_landmarker.task"
)


def _default_model_path() -> Path:
    base = os.environ.get("APPDATA") or str(Path.home() / ".config")
    return Path(base) / "AIRFLOW" / "models" / "hand_landmarker.task"


@dataclass(frozen=True)
class RawHandDetection:
    landmarks: List[Landmark3D]
    handedness: str
    confidence: float
    inference_ms: float


class HandTracker:
    """Runs local on-device MediaPipe 21-landmark hand detection."""

    def __init__(
        self,
        model_path: Optional[Path] = None,
        min_detection_confidence: float = 0.65,
        min_tracking_confidence: float = 0.60,
        max_num_hands: int = 1,
    ) -> None:
        self.model_path = Path(model_path) if model_path else _default_model_path()
        self.min_detection_confidence = min_detection_confidence
        self.min_tracking_confidence = min_tracking_confidence
        self.max_num_hands = max_num_hands
        self._landmarker = None
        self._solutions_hands = None
        self._mode = "uninitialized"
        self._last_ts_ms = 0
        self._init_backend()

    def _ensure_model_file(self) -> bool:
        if self.model_path.exists() and self.model_path.stat().st_size > 100_000:
            return True
        try:
            self.model_path.parent.mkdir(parents=True, exist_ok=True)
            urllib.request.urlretrieve(HAND_LANDMARKER_URL, str(self.model_path))
            return self.model_path.exists()
        except Exception:
            return False

    def _init_backend(self) -> None:
        if mp is None:
            self._mode = "unavailable"
            return

        # Prefer modern MediaPipe Tasks HandLandmarker (required on MediaPipe >= 0.10.30 / 1.x)
        if self._ensure_model_file():
            try:
                from mediapipe.tasks import python as mp_python
                from mediapipe.tasks.python import vision as mp_vision

                options = mp_vision.HandLandmarkerOptions(
                    base_options=mp_python.BaseOptions(model_asset_path=str(self.model_path)),
                    running_mode=mp_vision.RunningMode.VIDEO,
                    num_hands=self.max_num_hands,
                    min_hand_detection_confidence=self.min_detection_confidence,
                    min_hand_presence_confidence=self.min_detection_confidence,
                    min_tracking_confidence=self.min_tracking_confidence,
                )
                self._landmarker = mp_vision.HandLandmarker.create_from_options(options)
                self._mode = "tasks"
                return
            except Exception:
                self._landmarker = None

        # Legacy MediaPipe Solutions fallback (for older MediaPipe <= 0.10.21)
        if hasattr(mp, "solutions") and hasattr(mp.solutions, "hands"):
            self._solutions_hands = mp.solutions.hands.Hands(
                static_image_mode=False,
                max_num_hands=self.max_num_hands,
                model_complexity=1,
                min_detection_confidence=self.min_detection_confidence,
                min_tracking_confidence=self.min_tracking_confidence,
            )
            self._mode = "solutions"

    def detect(self, bgr_frame: object) -> Optional[RawHandDetection]:
        if cv2 is None or mp is None or bgr_frame is None:
            return None

        t0 = time.perf_counter()
        rgb = cv2.cvtColor(bgr_frame, cv2.COLOR_BGR2RGB)

        if self._mode == "tasks" and self._landmarker is not None:
            mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
            ts_ms = max(self._last_ts_ms + 1, int(time.monotonic() * 1000))
            self._last_ts_ms = ts_ms
            result = self._landmarker.detect_for_video(mp_image, ts_ms)
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            if not result.hand_landmarks:
                return None
            pts = [(lm.x, lm.y, lm.z) for lm in result.hand_landmarks[0]]
            handedness = result.handedness[0][0].category_name if result.handedness else "Right"
            score = float(result.handedness[0][0].score) if result.handedness else 0.9
            return RawHandDetection(pts, handedness, score, elapsed_ms)

        if self._mode == "solutions" and self._solutions_hands is not None:
            result = self._solutions_hands.process(rgb)
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            if not result.multi_hand_landmarks:
                return None
            pts = [(lm.x, lm.y, lm.z) for lm in result.multi_hand_landmarks[0].landmark]
            handedness = "Right"
            score = 0.9
            if result.multi_handedness:
                cls = result.multi_handedness[0].classification[0]
                handedness = cls.label
                score = float(cls.score)
            return RawHandDetection(pts, handedness, score, elapsed_ms)

        return None

    def close(self) -> None:
        if self._landmarker is not None:
            self._landmarker.close()
            self._landmarker = None
        if self._solutions_hands is not None:
            self._solutions_hands.close()
            self._solutions_hands = None
