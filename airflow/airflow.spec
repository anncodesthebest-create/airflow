# -*- mode: python ; coding: utf-8 -*-
# PyInstaller specification for building AIRFLOW.exe on Windows 10/11 (64-bit)

block_cipher = None

a = Analysis(
    ['main.py'],
    pathex=['..'],
    binaries=[],
    datas=[
        ('resources/styles/*.qss', 'airflow/resources/styles'),
    ],
    hiddenimports=[
        'mediapipe',
        'cv2',
        'PySide6.QtCore',
        'PySide6.QtGui',
        'PySide6.QtWidgets',
        'psutil',
    ],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=['tkinter', 'matplotlib'],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name='AIRFLOW',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
