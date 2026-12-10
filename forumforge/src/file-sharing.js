const MIME_BY_EXTENSION = {
  json: 'application/json',
  mp4: 'video/mp4',
  png: 'image/png',
  webm: 'video/webm',
};

function isAppleMobile(navigatorRef = {}) {
  const userAgent = String(navigatorRef.userAgent || '');
  const platform = String(navigatorRef.platform || '');
  return /iPhone|iPad|iPod/i.test(userAgent)
    || (platform === 'MacIntel' && Number(navigatorRef.maxTouchPoints) > 1);
}

function mimeTypeFor(filename, blob) {
  if (blob?.type) return blob.type;
  const extension = String(filename || '').split('.').pop().toLowerCase();
  return MIME_BY_EXTENSION[extension] || 'application/octet-stream';
}

export async function shareOrDownloadFile(source, filename, {
  title = filename,
  navigatorRef = globalThis.navigator,
  documentRef = globalThis.document,
  fetchRef = globalThis.fetch,
  FileRef = globalThis.File,
  URLRef = globalThis.URL,
} = {}) {
  const appleMobile = isAppleMobile(navigatorRef);
  const sourceIsBlob = typeof Blob !== 'undefined' && source instanceof Blob;
  const fileShareApiAvailable = typeof navigatorRef?.share === 'function'
    && typeof navigatorRef?.canShare === 'function'
    && typeof FileRef === 'function';

  if (appleMobile && !fileShareApiAvailable) return 'unsupported';

  let blob = sourceIsBlob ? source : null;
  if (fileShareApiAvailable) {
    if (!blob) {
      const response = await fetchRef(String(source));
      if (!response.ok) throw new Error('Le fichier n’a pas pu être récupéré.');
      blob = await response.blob();
    }
    const file = new FileRef([blob], filename, { type: mimeTypeFor(filename, blob) });
    let canShareFile = false;
    try { canShareFile = Boolean(navigatorRef.canShare({ files: [file] })); } catch {}
    if (canShareFile) {
      try {
        await navigatorRef.share({ files: [file], title });
        return 'shared';
      } catch (error) {
        if (error?.name === 'AbortError') return 'cancelled';
        if (appleMobile) return 'unsupported';
      }
    } else if (appleMobile) {
      return 'unsupported';
    }
  }

  let href = sourceIsBlob ? '' : String(source || '');
  let temporaryUrl = false;
  if (sourceIsBlob) {
    href = URLRef.createObjectURL(source);
    temporaryUrl = true;
  }
  if (!href || !documentRef?.createElement) throw new Error('Le fichier ne peut pas être téléchargé dans ce navigateur.');

  const anchor = documentRef.createElement('a');
  anchor.href = href;
  anchor.download = filename;
  anchor.hidden = true;
  documentRef.body?.appendChild(anchor);
  anchor.click();
  anchor.remove?.();
  if (temporaryUrl) globalThis.setTimeout(() => URLRef.revokeObjectURL(href), 1000);
  return 'downloaded';
}
