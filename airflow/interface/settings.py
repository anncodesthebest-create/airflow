"""Settings helper dialogs and profile management utilities for AIRFLOW."""

from __future__ import annotations

from ..core.configuration import ConfigurationManager, ScrollProfileSettings


def reset_scroll_profiles_to_defaults(config_manager: ConfigurationManager) -> None:
    config_manager.config.scroll_profiles["precision"] = ScrollProfileSettings(
        sensitivity=0.55, max_speed=8.0, acceleration=0.16, deceleration=0.26, dead_zone=0.038
    )
    config_manager.config.scroll_profiles["normal"] = ScrollProfileSettings(
        sensitivity=1.0, max_speed=18.0, acceleration=0.24, deceleration=0.18, dead_zone=0.032
    )
    config_manager.config.scroll_profiles["fast"] = ScrollProfileSettings(
        sensitivity=1.65, max_speed=34.0, acceleration=0.34, deceleration=0.14, dead_zone=0.026
    )
    config_manager.save()
