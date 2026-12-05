# AIRFLOW Troubleshooting Guide

## 1. Camera Not Detected or Disconnected
- Verify Windows Camera privacy settings: **Settings → Privacy & security → Camera → Let desktop apps access your camera**.
- Close other apps holding exclusive webcam locks (Zoom, Teams, OBS).
- AIRFLOW automatically probes and reconnects every 1.0 second when the camera becomes available.

## 2. Scrolling Does Not Affect an Elevated Application
- Windows UIPI prevents standard user processes from injecting `SendInput` wheel events into Administrator windows.
- Scrolling works immediately in standard-privilege Chrome, Edge, Firefox, Acrobat, Word, Excel, Notion, and File Explorer.

## 3. Accidental Scrolling While Holding Finger Still
- Increase the **Dead Zone** in Scroll Settings (default `0.032`, try `0.042`).
- Run **Calibration** (`Ctrl+Shift+C`) from your normal seated posture.

## 4. Inverted Left/Right Handedness
- Toggle **Mirror Webcam** in Camera Settings to match your physical camera orientation.

## 5. Emergency Stop
- Press `Ctrl+Shift+Esc` at any time to immediately halt gesture input, or hold an **Open Palm** for 650ms.
