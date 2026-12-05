"""
AIRFLOW Desktop Application Coordinator
Wires PySide6 UI (FloatingOverlay, Dashboard, SystemTray, CalibrationWizard),
background workers, global keyboard shortcuts, and Windows startup integration.
"""

from __future__ import annotations

import platform
import sys
from pathlib import Path
from typing import Optional

from PySide6.QtCore import QObject, Signal
from PySide6.QtWidgets import QApplication

from ..background.tracking_worker import TrackingTelemetry
from ..background.worker_manager import WorkerManager
from ..control.keyboard_shortcuts import GlobalShortcutManager
from .configuration import ConfigurationManager
from .state_manager import StateManager, SystemState
from ..interface.calibration_wizard import CalibrationWizard
from ..interface.dashboard import AirflowDashboard
from ..interface.floating_overlay import FloatingOverlay
from ..interface.system_tray import AirflowSystemTray


class TelemetryBridge(QObject):
    telemetry_received = Signal(object)


class AirflowApplication:
    def __init__(self) -> None:
        self.qt_app = QApplication(sys.argv)
        self.qt_app.setApplicationName("AIRFLOW")
        self.qt_app.setQuitOnLastWindowClosed(False)

        self.config_manager = ConfigurationManager()
        self.config_manager.load()
        self.state_manager = StateManager(
            cooldown_seconds=self.config_manager.config.system.gesture_cooldown_ms / 1000.0
        )

        self.bridge = TelemetryBridge()
        self.shortcuts = GlobalShortcutManager()
        self.worker_manager = WorkerManager(
            config_manager=self.config_manager,
            state_manager=self.state_manager,
            on_telemetry=lambda t: self.bridge.telemetry_received.emit(t),
        )

        self.overlay = FloatingOverlay(self.config_manager, self.state_manager)
        self.dashboard = AirflowDashboard(
            self.config_manager,
            self.state_manager,
            on_toggle_overlay=self.overlay.reveal,
            on_pause_camera=self.worker_manager.pause_camera,
            on_resume_camera=self.worker_manager.resume_camera,
            on_open_calibration=self.open_calibration_wizard,
            on_apply_startup=self.set_windows_startup,
        )
        self.tray = AirflowSystemTray(
            on_open_dashboard=self.show_dashboard,
            on_toggle_overlay=self.overlay.toggle_visibility,
            on_toggle_control=self.toggle_gesture_control,
            on_pause_camera=self.worker_manager.pause_camera,
            on_exit=self.quit_application,
        )
        self.calibration_wizard: Optional[CalibrationWizard] = None

        self.bridge.telemetry_received.connect(self._on_telemetry)
        self._apply_stylesheet()
        self._register_shortcuts()

    def _apply_stylesheet(self) -> None:
        theme = self.config_manager.config.overlay.theme
        qss_path = Path(__file__).resolve().parent.parent / "resources" / "styles" / f"{theme}.qss"
        if qss_path.exists():
            self.qt_app.setStyleSheet(qss_path.read_text(encoding="utf-8"))

    def _register_shortcuts(self) -> None:
        sys_cfg = self.config_manager.config.system
        self.shortcuts.register(sys_cfg.toggle_shortcut, self.toggle_gesture_control)
        self.shortcuts.register(sys_cfg.emergency_stop_shortcut, self.emergency_stop)
        self.shortcuts.register(sys_cfg.quick_calibrate_shortcut, self.open_calibration_wizard)

    def _on_telemetry(self, telemetry: TrackingTelemetry) -> None:
        self.overlay.update_telemetry(telemetry)
        self.dashboard.update_telemetry(telemetry)

    def show_dashboard(self) -> None:
        self.dashboard.show()
        self.dashboard.raise_()
        self.dashboard.activateWindow()

    def toggle_gesture_control(self) -> None:
        if self.state_manager.state in (SystemState.STOPPED, SystemState.PAUSED, SystemState.READY):
            self.state_manager.transition(SystemState.ACTIVE, "Resumed via shortcut", bypass_cooldown=True)
        else:
            self.state_manager.transition(SystemState.PAUSED, "Paused via shortcut", bypass_cooldown=True)
        self.overlay.reveal()

    def emergency_stop(self) -> None:
        self.state_manager.emergency_stop("Emergency shutdown shortcut")
        self.overlay.reveal()

    def open_calibration_wizard(self) -> None:
        self.calibration_wizard = CalibrationWizard(self.config_manager)
        self.calibration_wizard.show()

    @staticmethod
    def set_windows_startup(enabled: bool) -> bool:
        if platform.system() != "Windows":
            return False
        try:
            import winreg

            key = winreg.OpenKey(
                winreg.HKEY_CURRENT_USER,
                r"Software\Microsoft\Windows\CurrentVersion\Run",
                0,
                winreg.KEY_SET_VALUE,
            )
            if enabled:
                exe_path = f'"{sys.executable}" "{Path(__file__).resolve().parent.parent / "main.py"}"'
                winreg.SetValueEx(key, "AIRFLOW", 0, winreg.REG_SZ, exe_path)
            else:
                try:
                    winreg.DeleteValue(key, "AIRFLOW")
                except FileNotFoundError:
                    pass
            winreg.CloseKey(key)
            return True
        except Exception:
            return False

    def run(self) -> int:
        self.tray.show()
        self.overlay.reveal()
        self.worker_manager.start()
        if not self.config_manager.config.calibration.completed:
            self.open_calibration_wizard()
        return self.qt_app.exec()

    def quit_application(self) -> None:
        self.shortcuts.unregister_all()
        self.worker_manager.shutdown()
        self.config_manager.save()
        self.tray.hide()
        self.qt_app.quit()
