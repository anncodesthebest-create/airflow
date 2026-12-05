# AIRFLOW — Control Without Touch

AIRFLOW is a local-first Windows desktop application that tracks 21 hand landmarks from your webcam in real time and translates natural finger gestures into smooth, system-wide desktop scrolling without touching your mouse or keyboard.

## Quick Setup (Windows 10 / 11)

1. Install **Python 3.11 or 3.12** (64-bit) from python.org.
2. Open PowerShell in the `airflow/` directory and run:
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```
3. Verify the core gesture, state machine, and scroll engine tests:
   ```powershell
   python -m unittest discover -s tests -v
   ```
4. Launch AIRFLOW:
   ```powershell
   python main.py
   ```
5. Build a standalone Windows executable (`dist\AIRFLOW.exe`):
   ```powershell
   .\build_windows_exe.bat
   ```

## Gesture Vocabulary

- **Index Finger Up**: Enter Scroll Mode. Hold stationary inside the dead zone to stay still; lift upward to scroll up, lower downward to scroll down.
- **Closed Fist**: Pause scrolling immediately (`PAUSED`).
- **Open Palm (Hold 650ms)**: Stop gesture control (`STOPPED`). Resume via shortcut (`Ctrl+Shift+A`).
- **Pinch (Thumb + Index)**: Precision Scrolling (45% sensitivity for PDFs and fine documents).
- **Two Fingers (Index + Middle)**: Horizontal scrolling across spreadsheets and wide canvases.
- **Thumbs Up**: Reveal quick status confirmation in the floating overlay.

## Privacy Guarantee

All frames are processed exclusively in local memory via OpenCV and MediaPipe. AIRFLOW never records video, never stores webcam frames on disk, and never transmits camera data over the network.
