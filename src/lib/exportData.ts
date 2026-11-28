import { Capacitor } from '@capacitor/core';
export async function exportData(contents: unknown, filename: string) {
  const data = JSON.stringify(contents, null, 2);
  if (Capacitor.isNativePlatform()) {
    const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
      import('@capacitor/filesystem'), import('@capacitor/share'),
    ]);
    const file = await Filesystem.writeFile({ path: filename, directory: Directory.Cache, data, encoding: Encoding.UTF8 });
    try { await Share.share({ title: 'Your Focus Advantage data', url: file.uri, dialogTitle: 'Save your account data' }); }
    finally { await Filesystem.deleteFile({ path: filename, directory: Directory.Cache }).catch(() => undefined); }
    return;
  }
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = filename;
  document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
