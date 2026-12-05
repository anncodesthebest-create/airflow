"""
AIRFLOW Camera Manager
Handles OpenCV webcam enumeration, resolution/FPS configuration, local-only
frame capture, mirroring, and automatic reconnection on camera disconnect.
"""

from __future__ import annotations

import platform
import time
from dataclasses import dataclass
from typing import List, Optional, Tuple

try:
    import cv2
except ImportError:  # pragma: no cover
    cv2 = None  # type: ignore


@dataclass(frozen=True)
class CameraDevice:
    index: int
    name: str
    backend: str


class CameraManager:
    """Manages local webcam capture strictly on-device without recording or uploading."""

    def __init__(
        self,
        device_index: int = 0,
        width: int = 640,
        height: int = 480,
        fps: int = 30,
        mirror: bool = True,
    ) -> None:
        self.device_index = device_index
        self.width = width
        self.height = height
        self.fps = fps
        self.mirror = mirror
        self._cap = None
        self._is_open = False
        self._last_frame_ts = 0.0
        self._consecutive_failures = 0

    @staticmethod
    def list_available_cameras(max_probe: int = 6) -> List[CameraDevice]:
        if cv2 is None:
            return []
        devices: List[CameraDevice] = []
        backend = cv2.CAP_DSHOW if platform.system() == "Windows" else cv2.CAP_ANY
        backend_name = "DirectShow" if platform.system() == "Windows" else "Default"
        for idx in range(max_probe):
            cap = cv2.VideoCapture(idx, backend)
            if cap is not None and cap.isOpened():
                devices.append(CameraDevice(index=idx, name=f"Camera {idx + 1}", backend=backend_name))
                cap.release()
        return devices

    def open(self) -> bool:
        if cv2 is None:
            return False
        self.close()
        backend = cv2.CAP_DSHOW if platform.system() == "Windows" else cv2.CAP_ANY
        cap = cv2.VideoCapture(self.device_index, backend)
        if not cap or not cap.isOpened():
            self._is_open = False
            return False

        cap.set(cv2.CAP_PROP_FRAME_WIDTH, self.width)
        cap.set(cv2.CAP_PROP_FRAME_HEIGHT, self.height)
        cap.set(cv2.CAP_PROP_FPS, self.fps)
        cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)

        self._cap = cap
        self._is_open = True
        self._consecutive_failures = 0
        return True

    def read_frame(self) -> Tuple[bool, Optional[object]]:
        if not self._is_open or self._cap is None or cv2 is None:
            return False, None
        ok, frame = self._cap.read()
        if not ok or frame is None:
            self._consecutive_failures += 1
            if self._consecutive_failures >= 10:
                self.close()
            return False, None

        self._consecutive_failures = 0
        self._last_frame_ts = time.monotonic()
        if self.mirror:
            frame = cv2.flip(frame, 1)
        return True, frame

    def reconnect(self) -> bool:
        self.close()
        return self.open()

    def close(self) -> None:
        if self._cap is not None:
            try:
                self._cap.release()
            except Exception:
                pass
        self._cap = None
        self._is_open = False

    @property
    def is_open(self) -> bool:
        return self._is_open
