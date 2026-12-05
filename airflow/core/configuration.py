"""
AIRFLOW Local Configuration Store
Stores all settings, user profiles, gesture bindings, and multi-monitor overlay
positions strictly locally in JSON (no telemetry, no cloud uploads).
"""

from __future__ import annotations

import json
import os
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Dict, Optional


@dataclass
class ScrollProfileSettings:
    sensitivity: float = 1.0
    max_speed: float = 18.0
    acceleration: float = 0.24
    deceleration: float = 0.18
    dead_zone: float = 0.032
    velocity_weight: float = 0.45
    position_weight: float = 0.55


@dataclass
class CameraSettings:
    device_index: int = 0
    width: int = 640
    height: int = 480
    fps: int = 30
    mirror: bool = True
    min_detection_confidence: float = 0.65
    min_tracking_confidence: float = 0.60
    handedness_mode: str = "auto"  # "auto" | "right" | "left"
    camera_active: bool = True


@dataclass
class OverlaySettings:
    opacity: float = 0.86
    scale: float = 1.0
    auto_hide_seconds: float = 3.5
    compact_mode: bool = False
    theme: str = "dark"  # "dark" | "light"
    preferred_monitor: str = "primary"
    pos_x: int = 48
    pos_y: int = 48


@dataclass
class SystemSettings:
    launch_on_startup: bool = False
    run_in_background: bool = True
    toggle_shortcut: str = "Ctrl+Shift+A"
    emergency_stop_shortcut: str = "Ctrl+Shift+Escape"
    quick_calibrate_shortcut: str = "Ctrl+Shift+C"
    audio_feedback: bool = True
    manual_override_pause_ms: int = 1200
    open_palm_hold_ms: int = 650
    gesture_cooldown_ms: int = 250


@dataclass
class CalibrationData:
    completed: bool = False
    neutral_y: float = 0.52
    movement_span: float = 0.28
    pinch_threshold: float = 0.055
    adaptive_scale: float = 1.0


@dataclass
class AppConfig:
    active_profile: str = "normal"  # "precision" | "normal" | "fast"
    adaptive_sensitivity: bool = True
    invert_scroll: bool = False
    horizontal_scroll_enabled: bool = True
    scroll_profiles: Dict[str, ScrollProfileSettings] = field(
        default_factory=lambda: {
            "precision": ScrollProfileSettings(
                sensitivity=0.55,
                max_speed=8.0,
                acceleration=0.16,
                deceleration=0.26,
                dead_zone=0.038,
                velocity_weight=0.35,
                position_weight=0.65,
            ),
            "normal": ScrollProfileSettings(
                sensitivity=1.0,
                max_speed=18.0,
                acceleration=0.24,
                deceleration=0.18,
                dead_zone=0.032,
                velocity_weight=0.45,
                position_weight=0.55,
            ),
            "fast": ScrollProfileSettings(
                sensitivity=1.65,
                max_speed=34.0,
                acceleration=0.34,
                deceleration=0.14,
                dead_zone=0.026,
                velocity_weight=0.55,
                position_weight=0.45,
            ),
        }
    )
    app_specific_profiles: Dict[str, str] = field(
        default_factory=lambda: {
            "chrome.exe": "normal",
            "msedge.exe": "normal",
            "firefox.exe": "normal",
            "acrobat.exe": "precision",
            "sumatrapdf.exe": "precision",
            "winword.exe": "precision",
            "excel.exe": "precision",
            "notion.exe": "normal",
            "explorer.exe": "fast",
        }
    )
    gesture_bindings: Dict[str, Dict[str, object]] = field(
        default_factory=lambda: {
            "INDEX_SCROLL": {"enabled": True, "action": "SCROLL_VERTICAL", "sensitivity": 1.0},
            "CLOSED_FIST": {"enabled": True, "action": "PAUSE_SCROLL", "sensitivity": 1.0},
            "OPEN_PALM": {"enabled": True, "action": "STOP_CONTROL", "sensitivity": 1.0},
            "PINCH": {"enabled": True, "action": "PRECISION_SCROLL", "sensitivity": 0.55},
            "TWO_FINGERS": {"enabled": True, "action": "SCROLL_HORIZONTAL", "sensitivity": 0.85},
            "THUMBS_UP": {"enabled": True, "action": "SHOW_STATUS", "sensitivity": 1.0},
        }
    )
    camera: CameraSettings = field(default_factory=CameraSettings)
    overlay: OverlaySettings = field(default_factory=OverlaySettings)
    system: SystemSettings = field(default_factory=SystemSettings)
    calibration: CalibrationData = field(default_factory=CalibrationData)


class ConfigurationManager:
    """Loads and saves AIRFLOW configuration locally in %APPDATA%/AIRFLOW/config.json."""

    def __init__(self, config_path: Optional[Path] = None) -> None:
        if config_path is not None:
            self.path = Path(config_path)
        else:
            base = os.environ.get("APPDATA") or str(Path.home() / ".config")
            self.path = Path(base) / "AIRFLOW" / "config.json"
        self.config = AppConfig()

    def load(self) -> AppConfig:
        if not self.path.exists():
            return self.config
        try:
            raw = json.loads(self.path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return self.config

        cfg = AppConfig()
        cfg.active_profile = raw.get("active_profile", cfg.active_profile)
        cfg.adaptive_sensitivity = raw.get("adaptive_sensitivity", cfg.adaptive_sensitivity)
        cfg.invert_scroll = raw.get("invert_scroll", cfg.invert_scroll)
        cfg.horizontal_scroll_enabled = raw.get("horizontal_scroll_enabled", cfg.horizontal_scroll_enabled)

        if isinstance(raw.get("scroll_profiles"), dict):
            for name, pdata in raw["scroll_profiles"].items():
                if isinstance(pdata, dict):
                    cfg.scroll_profiles[name] = ScrollProfileSettings(
                        **{k: v for k, v in pdata.items() if k in ScrollProfileSettings.__dataclass_fields__}
                    )

        if isinstance(raw.get("app_specific_profiles"), dict):
            cfg.app_specific_profiles.update(raw["app_specific_profiles"])

        if isinstance(raw.get("gesture_bindings"), dict):
            cfg.gesture_bindings.update(raw["gesture_bindings"])

        for section_name, cls in [
            ("camera", CameraSettings),
            ("overlay", OverlaySettings),
            ("system", SystemSettings),
            ("calibration", CalibrationData),
        ]:
            section_raw = raw.get(section_name)
            if isinstance(section_raw, dict):
                filtered = {k: v for k, v in section_raw.items() if k in cls.__dataclass_fields__}
                setattr(cfg, section_name, cls(**filtered))

        self.config = cfg
        return self.config

    def save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        payload = asdict(self.config)
        self.path.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    def get_active_scroll_profile(self, process_name: Optional[str] = None) -> ScrollProfileSettings:
        profile_key = self.config.active_profile
        if process_name:
            mapped = self.config.app_specific_profiles.get(process_name.lower())
            if mapped and mapped in self.config.scroll_profiles:
                profile_key = mapped
        return self.config.scroll_profiles.get(profile_key, self.config.scroll_profiles["normal"])
