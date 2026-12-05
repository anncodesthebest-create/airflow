"""
AIRFLOW Windows-Native Input Controller
Uses Win32 SendInput (MOUSEEVENTF_WHEEL / MOUSEEVENTF_HWHEEL) to scroll the
currently focused desktop application without stealing keyboard focus or moving
the mouse cursor. Also inspects active process names for per-app scroll profiles
and monitors GetLastInputInfo for automatic Manual Override detection.
"""

from __future__ import annotations

import ctypes
import platform
import time
from typing import Optional

IS_WINDOWS = platform.system() == "Windows"

INPUT_MOUSE = 0
MOUSEEVENTF_WHEEL = 0x0800
MOUSEEVENTF_HWHEEL = 0x01000
WHEEL_DELTA = 120


if IS_WINDOWS:
    from ctypes import wintypes

    class MOUSEINPUT(ctypes.Structure):
        _fields_ = [
            ("dx", wintypes.LONG),
            ("dy", wintypes.LONG),
            ("mouseData", wintypes.DWORD),
            ("dwFlags", wintypes.DWORD),
            ("time", wintypes.DWORD),
            ("dwExtraInfo", ctypes.POINTER(ctypes.c_ulong)),
        ]

    class _INPUT_UNION(ctypes.Union):
        _fields_ = [("mi", MOUSEINPUT)]

    class INPUT(ctypes.Structure):
        _fields_ = [("type", wintypes.DWORD), ("union", _INPUT_UNION)]

    class LASTINPUTINFO(ctypes.Structure):
        _fields_ = [("cbSize", wintypes.UINT), ("dwTime", wintypes.DWORD)]


class WindowsInputController:
    """Dispatches smooth, low-latency Win32 scroll events to the foreground window."""

    def __init__(self, manual_override_pause_ms: int = 1200) -> None:
        self.manual_override_pause_ms = manual_override_pause_ms
        self._last_synthetic_tick: int = 0
        self._override_until: float = 0.0
        self._vertical_accumulator: float = 0.0
        self._horizontal_accumulator: float = 0.0

    def is_manual_override_active(self) -> bool:
        """Detect if the user touched their physical mouse or keyboard recently."""
        now = time.monotonic()
        if not IS_WINDOWS:
            return now < self._override_until

        try:
            user32 = ctypes.windll.user32
            kernel32 = ctypes.windll.kernel32
            lii = LASTINPUTINFO()
            lii.cbSize = ctypes.sizeof(LASTINPUTINFO)
            if user32.GetLastInputInfo(ctypes.byref(lii)):
                tick_now = kernel32.GetTickCount()
                # If last OS input happened AFTER our last synthetic SendInput event
                if lii.dwTime > self._last_synthetic_tick + 25 and (tick_now - lii.dwTime) < self.manual_override_pause_ms:
                    self._override_until = now + (self.manual_override_pause_ms / 1000.0)
        except Exception:
            pass
        return now < self._override_until

    def get_foreground_process_name(self) -> Optional[str]:
        """Return executable name (e.g. 'chrome.exe', 'acrobat.exe') of focused window."""
        if not IS_WINDOWS:
            return None
        try:
            import psutil

            user32 = ctypes.windll.user32
            hwnd = user32.GetForegroundWindow()
            if not hwnd:
                return None
            pid = ctypes.c_ulong()
            user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
            if pid.value:
                return psutil.Process(pid.value).name().lower()
        except Exception:
            return None
        return None

    def scroll_vertical(self, delta_units: float) -> int:
        """Accumulate sub-tick scroll precision and dispatch Win32 MOUSEEVENTF_WHEEL."""
        if self.is_manual_override_active():
            return 0
        # 1.0 scroll unit = 12 wheel units (10 units = 1 classic notch of 120)
        self._vertical_accumulator += delta_units * 12.0
        wheel_steps = int(self._vertical_accumulator)
        if wheel_steps == 0:
            return 0
        self._vertical_accumulator -= wheel_steps
        self._send_wheel(MOUSEEVENTF_WHEEL, wheel_steps)
        return wheel_steps

    def scroll_horizontal(self, delta_units: float) -> int:
        if self.is_manual_override_active():
            return 0
        self._horizontal_accumulator += delta_units * 12.0
        wheel_steps = int(self._horizontal_accumulator)
        if wheel_steps == 0:
            return 0
        self._horizontal_accumulator -= wheel_steps
        self._send_wheel(MOUSEEVENTF_HWHEEL, wheel_steps)
        return wheel_steps

    def reset_accumulators(self) -> None:
        self._vertical_accumulator = 0.0
        self._horizontal_accumulator = 0.0

    def _send_wheel(self, flag: int, wheel_delta: int) -> None:
        if not IS_WINDOWS:
            return
        try:
            extra = ctypes.c_ulong(0)
            mi = MOUSEINPUT(
                dx=0,
                dy=0,
                mouseData=ctypes.c_uint32(wheel_delta).value,
                dwFlags=flag,
                time=0,
                dwExtraInfo=ctypes.pointer(extra),
            )
            inp = INPUT(type=INPUT_MOUSE, union=_INPUT_UNION(mi=mi))
            ctypes.windll.user32.SendInput(1, ctypes.byref(inp), ctypes.sizeof(INPUT))
            self._last_synthetic_tick = ctypes.windll.kernel32.GetTickCount()
        except Exception:
            pass
