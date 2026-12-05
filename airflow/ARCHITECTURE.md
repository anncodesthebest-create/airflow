# AIRFLOW System Architecture

## Layer Overview

1. **Vision Pipeline (`airflow/vision/`)**
   - `camera_manager.py`: DirectShow/OpenCV capture with mirror configuration and automatic reconnect.
   - `hand_tracker.py`: MediaPipe HandLandmarker (Tasks API + Solutions fallback) outputting 21 normalized 3D landmarks.
   - `landmark_processor.py`: Velocity-adaptive exponential smoothing, scale-invariant finger extension analysis, palm center, and pinch ratio for left/right hands.
   - `gesture_classifier.py`: Sliding-window temporal majority voting plus deliberate hold-time gating (prevents accidental stop commands).
   - `calibration.py`: Learns comfortable vertical travel span and computes an adaptive sensitivity scalar locally.

2. **Background Workers (`airflow/background/`)**
   - `camera_worker.py`: Dedicated capture thread writing to a single-slot latest-frame buffer (zero frame queue lag).
   - `tracking_worker.py`: Consumer thread processing each frame ID at most once, handling intelligent tracking recovery on hand exit.
   - `worker_manager.py`: Thread lifecycle and automatic camera reconnect coordination.

3. **Control & Input Layer (`airflow/control/`)**
   - `scroll_engine.py`: Hybrid position-displacement + fingertip-velocity scrolling with dead-zone filtering, direction stabilization, jump clamping, and Precision/Normal/Fast profiles.
   - `input_controller.py`: Win32 `SendInput` (`MOUSEEVENTF_WHEEL` / `MOUSEEVENTF_HWHEEL`) without stealing focus or moving the pointer, active foreground process lookup for per-app profiles, and `GetLastInputInfo` manual-override detection.
   - `gesture_mapper.py`: Decoupled gesture-to-action routing table.
   - `keyboard_shortcuts.py`: Native Win32 `RegisterHotKey` global shortcuts.

4. **Finite-State Machine (`airflow/core/state_manager.py`)**
   - Enforces valid transitions across `INITIALIZING`, `READY`, `ACTIVE`, `SCROLLING`, `PAUSED`, `STOPPED`, `CAMERA_UNAVAILABLE`, and `ERROR` with cooldown protection.

5. **Native Desktop Interface (`airflow/interface/`)**
   - `floating_overlay.py`: Non-focus-stealing translucent frosted-glass overlay with auto-hide and multi-monitor clamping.
   - `system_tray.py`: Background tray icon separating Hide UI, Pause Control, Stop Camera, and Exit Completely.
   - `dashboard.py` & `calibration_wizard.py`: Full configuration and first-run calibration workflow.

## Windows OS Limitations & Mitigations

- **Elevated (Administrator) Windows (UIPI)**: Windows User Interface Privilege Isolation blocks non-elevated `SendInput` events from scrolling applications running as Administrator (e.g., elevated Task Manager or Admin terminals). Run AIRFLOW elevated only if you require scrolling inside elevated admin windows.
- **Cross-Platform `.exe` Compilation**: PyInstaller builds native PE binaries only on Windows. Run `build_windows_exe.bat` on a Windows 10/11 machine to produce `dist\AIRFLOW.exe`.
