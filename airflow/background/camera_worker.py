"""
AIRFLOW Camera Capture Worker
Dedicated producer thread that captures frames from OpenCV and writes only the
latest frame into a single-slot thread-safe buffer (avoiding stale frame queues
and duplicate frame processing). Automatically attempts reconnection if the
webcam disconnects.
"""

from __future__ import annotations

import threading
import time
from dataclasses import dataclass
from typing import Callable, Optional

from ..vision.camera_manager import CameraManager


@dataclass
class FramePacket:
    frame_id: int
    timestamp: float
    frame: object


class CameraWorker(threading.Thread):
    def __init__(
        self,
        camera: CameraManager,
        on_status: Optional[Callable[[bool, str], None]] = None,
    ) -> None:
        super().__init__(name="AirflowCameraWorker", daemon=True)
        self.camera = camera
        self.on_status = on_status
        self._stop_event = threading.Event()
        self._pause_event = threading.Event()
        self._lock = threading.Lock()
        self._latest: Optional[FramePacket] = None
        self._frame_counter = 0
        self.measured_fps: float = 0.0

    def pause_camera(self) -> None:
        self._pause_event.set()
        self.camera.close()
        if self.on_status:
            self.on_status(False, "Camera paused by user")

    def resume_camera(self) -> None:
        self._pause_event.clear()

    def stop(self) -> None:
        self._stop_event.set()
        self.camera.close()

    def consume_latest_frame(self, last_processed_id: int) -> Optional[FramePacket]:
        with self._lock:
            if self._latest is None or self._latest.frame_id == last_processed_id:
                return None
            return self._latest

    def run(self) -> None:
        fps_window_start = time.monotonic()
        fps_frames = 0
        was_connected = False

        while not self._stop_event.is_set():
            if self._pause_event.is_set():
                time.sleep(0.08)
                continue

            if not self.camera.is_open:
                if self.camera.open():
                    was_connected = True
                    if self.on_status:
                        self.on_status(True, "Camera active (local)")
                else:
                    if was_connected and self.on_status:
                        self.on_status(False, "Camera disconnected — attempting reconnect")
                    was_connected = False
                    time.sleep(1.0)
                    continue

            ok, frame = self.camera.read_frame()
            if not ok or frame is None:
                if not self.camera.is_open and was_connected:
                    was_connected = False
                    if self.on_status:
                        self.on_status(False, "Camera disconnected")
                time.sleep(0.01)
                continue

            now = time.monotonic()
            self._frame_counter += 1
            with self._lock:
                self._latest = FramePacket(self._frame_counter, now, frame)

            fps_frames += 1
            elapsed = now - fps_window_start
            if elapsed >= 1.0:
                self.measured_fps = round(fps_frames / elapsed, 1)
                fps_frames = 0
                fps_window_start = now
