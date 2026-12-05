"""
AIRFLOW Global Keyboard Shortcuts (Windows RegisterHotKey)
Registers system-wide hotkeys that operate even while AIRFLOW is hidden in the
system tray:
- Ctrl+Shift+A : Toggle / Resume gesture control & reveal overlay
- Ctrl+Shift+Esc : Immediate emergency stop
- Ctrl+Shift+C : Quick fingertip calibration
"""

from __future__ import annotations

import ctypes
import platform
from typing import Callable, Dict

IS_WINDOWS = platform.system() == "Windows"

MOD_ALT = 0x0001
MOD_CONTROL = 0x0002
MOD_SHIFT = 0x0004
MOD_WIN = 0x0008
WM_HOTKEY = 0x0312

VK_MAP = {
    "A": 0x41,
    "C": 0x43,
    "P": 0x50,
    "S": 0x53,
    "ESCAPE": 0x1B,
    "ESC": 0x1B,
    "SPACE": 0x20,
}


class GlobalShortcutManager:
    """Manages native Windows global hotkeys via user32.RegisterHotKey."""

    def __init__(self) -> None:
        self._callbacks: Dict[int, Callable[[], None]] = {}
        self._next_id = 100

    @staticmethod
    def parse_shortcut(shortcut_str: str) -> tuple[int, int]:
        mods = 0
        vk = 0
        for part in [p.strip().upper() for p in shortcut_str.split("+")]:
            if part in ("CTRL", "CONTROL"):
                mods |= MOD_CONTROL
            elif part == "SHIFT":
                mods |= MOD_SHIFT
            elif part == "ALT":
                mods |= MOD_ALT
            elif part in ("WIN", "META"):
                mods |= MOD_WIN
            elif part in VK_MAP:
                vk = VK_MAP[part]
            elif len(part) == 1:
                vk = ord(part)
        return mods, vk

    def register(self, shortcut_str: str, callback: Callable[[], None]) -> int:
        hotkey_id = self._next_id
        self._next_id += 1
        self._callbacks[hotkey_id] = callback
        if IS_WINDOWS:
            mods, vk = self.parse_shortcut(shortcut_str)
            if vk:
                try:
                    ctypes.windll.user32.RegisterHotKey(None, hotkey_id, mods, vk)
                except Exception:
                    pass
        return hotkey_id

    def handle_native_hotkey(self, hotkey_id: int) -> bool:
        cb = self._callbacks.get(hotkey_id)
        if cb is not None:
            cb()
            return True
        return False

    def unregister_all(self) -> None:
        if IS_WINDOWS:
            for hotkey_id in list(self._callbacks.keys()):
                try:
                    ctypes.windll.user32.UnregisterHotKey(None, hotkey_id)
                except Exception:
                    pass
        self._callbacks.clear()
