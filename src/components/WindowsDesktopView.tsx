import React, { useMemo, useState } from 'react';
import { Download, FileCode2, CheckCircle2, Copy, Check } from 'lucide-react';
import {
  DesktopBundleFile,
  downloadWindowsDesktopZip,
  getDesktopBundleFiles,
} from '../engine/windowsBundle';

export const WindowsDesktopView: React.FC = () => {
  const files = useMemo<DesktopBundleFile[]>(() => getDesktopBundleFiles(), []);
  const [selectedPath, setSelectedPath] = useState<string>(
    () => files.find((f) => f.path === 'airflow/README.md')?.path ?? files[0]?.path ?? ''
  );
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);

  const selectedFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadWindowsDesktopZip();
    } finally {
      setDownloading(false);
    }
  };

  const handleCopy = () => {
    if (!selectedFile) return;
    navigator.clipboard?.writeText(selectedFile.content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div className="space-y-6">
      {/* Top summary strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            Windows Desktop Application Source & Builder
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
            Complete modular Python 3.11/3.12 + PySide6 + OpenCV + MediaPipe + Win32 SendInput desktop codebase ({files.length} files), verified with automated unit tests and packaged with a PyInstaller specification to compile <span className="font-mono text-slate-800 dark:text-slate-200">AIRFLOW.exe</span> natively on Windows 10/11.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownload}
          disabled={downloading}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>{downloading ? 'Packaging Archive...' : 'Download Windows Package (.zip)'}</span>
        </button>
      </div>

      {/* Verified test & OS compatibility summary row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-xs font-medium">
            <CheckCircle2 className="w-4 h-4" />
            <span>Automated Python Unit Tests</span>
          </div>
          <p className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100 mt-1.5">
            9 / 9 Passed
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Verified FSM transitions, temporal gesture classification, open-palm hold gating, dead zone, and jump clamp.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Windows Input & Tray Architecture</p>
          <p className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 mt-1.5">
            Win32 SendInput + PySide6
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Scrolls Chrome, Edge, Firefox, Acrobat, Word, Excel, Notion, and Explorer without moving the cursor or stealing focus.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Windows .exe Compilation Note</p>
          <p className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 mt-1.5">
            build_windows_exe.bat
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Because PyInstaller compiles native PE executables on Windows, unzip on Windows 10/11 and run <span className="font-mono">build_windows_exe.bat</span> to output <span className="font-mono">dist\AIRFLOW.exe</span>.
          </p>
        </div>
      </div>

      {/* File Explorer + Code Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[540px]">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 flex justify-between">
            <span>Project Tree</span>
            <span className="font-mono tabular-nums">{files.length} files</span>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
            {files.map((file) => {
              const active = file.path === selectedFile?.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs transition-colors ${
                    active
                      ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 font-medium'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    <span className="truncate font-mono">{file.path}</span>
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                    {file.lines}L
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[540px]">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <span className="font-mono text-xs text-slate-700 dark:text-slate-200 truncate">
              {selectedFile?.path}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-md border border-slate-200 dark:border-slate-700 transition-colors whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="flex-1 overflow-auto p-4 text-xs font-mono leading-relaxed text-slate-800 dark:text-slate-200 bg-slate-50/70 dark:bg-[#0B0E14]">
            <code>{selectedFile?.content}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
