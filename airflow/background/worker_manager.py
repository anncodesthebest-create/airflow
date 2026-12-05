"""
AIRFLOW Background Worker Manager
Coordinates CameraWorker and TrackingWorker startup, pause/resume, reconnection,
and clean thread-safe shutdown.
"""

from __future__ import annotations

from typing import Callable, Optional

from ..core.configuration import ConfigurationManager
from ..core.state_manager import StateManager, SystemState
from ..vision.camera_manager import CameraManager
from .camera_worker import CameraWorker
from .tracking_worker import TrackingTelemetry, TrackingWorker


class WorkerManager:
    def __init__(
        self,
        config_manager: ConfigurationManager,
        state_manager: StateManager,
        on_telemetry: Optional[Callable[[TrackingTelemetry], None]] = None,
    ) -> None:
        self.config_manager = config_manager
        self.state_manager = state_manager
        self.on_telemetry = on_telemetry
        self.camera_manager: Optional[CameraManager] = None
        self.camera_worker: Optional[CameraWorker] = None
        self.tracking_worker: Optional[TrackingWorker] = None

    def start(self) -> None:
        cam_cfg = self.config_manager.config.camera
        self.camera_manager = CameraManager(
            device_index=cam_cfg.device_index,
            width=cam_cfg.width,
            height=cam_cfg.height,
            fps=cam_cfg.fps,
            mirror=cam_cfg.mirror,
        )
        self.camera_worker = CameraWorker(
            self.camera_manager,
            on_status=self._handle_camera_status,
        )
        self.tracking_worker = TrackingWorker(
            camera_worker=self.camera_worker,
            config_manager=self.config_manager,
            state_manager=self.state_manager,
            on_telemetry=self.on_telemetry,
        )
        self.camera_worker.start()
        self.tracking_worker.start()

    def _handle_camera_status(self, connected: bool, message: str) -> None:
        if connected:
            if self.state_manager.state in (SystemState.INITIALIZING, SystemState.CAMERA_UNAVAILABLE):
                self.state_manager.transition(SystemState.READY, message, bypass_cooldown=True)
                self.state_manager.transition(SystemState.ACTIVE, "Camera ready — tracking active", bypass_cooldown=True)
        else:
            self.state_manager.mark_camera_disconnected(message)

    def pause_camera(self) -> None:
        if self.camera_worker:
            self.camera_worker.pause_camera()

    def resume_camera(self) -> None:
        if self.camera_worker:
            self.camera_worker.resume_camera()

    def shutdown(self) -> None:
        if self.tracking_worker:
            self.tracking_worker.stop()
            self.tracking_worker.join(timeout=2.0)
        if self.camera_worker:
            self.camera_worker.stop()
            self.camera_worker.join(timeout=2.0)
