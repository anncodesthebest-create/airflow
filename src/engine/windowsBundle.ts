import JSZip from 'jszip';

const rawModules = import.meta.glob('/airflow/**/*', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export interface DesktopBundleFile {
  path: string;
  folder: string;
  name: string;
  content: string;
  lines: number;
}

export function getDesktopBundleFiles(): DesktopBundleFile[] {
  return Object.entries(rawModules)
    .map(([rawPath, content]) => {
      const normalized = rawPath.replace(/^\/+/, '');
      const parts = normalized.split('/');
      const name = parts[parts.length - 1];
      const folder = parts.slice(0, -1).join('/');
      return {
        path: normalized,
        folder,
        name,
        content,
        lines: content.split('\n').length,
      };
    })
    .sort((a, b) => a.path.localeCompare(b.path));
}

export async function downloadWindowsDesktopZip(): Promise<void> {
  const files = getDesktopBundleFiles();
  const zip = new JSZip();
  for (const file of files) {
    zip.file(file.path, file.content);
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'AIRFLOW-Windows-Desktop.zip';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
