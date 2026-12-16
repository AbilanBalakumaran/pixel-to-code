const MIME_BY_EXTENSION = {
  json: 'application/json',
  mp4: 'video/mp4',
  png: 'image/png',
  webm: 'video/webm',
};

const EXTENSION_BY_MIME = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/x-m4v': 'm4v',
  'video/ogg': 'ogv',
};

export function filenameForMime(filename, mimeType) {
  const normalizedMimeType = String(mimeType || '').split(';', 1)[0].trim().toLowerCase();
  const extension = EXTENSION_BY_MIME[normalizedMimeType];
  const currentName = String(filename || 'download');
  if (!extension) return currentName;
  const baseName = /\.[^./\\]+$/.test(currentName)
    ? currentName.replace(/\.[^./\\]+$/, '')
    : currentName;
  return `${baseName}.${extension}`;
}

function isAppleMobile(navigatorRef = {}) {
  const userAgent = String(navigatorRef.userAgent || '');
  const platform = String(navigatorRef.platform || '');
  return /iPhone|iPad|iPod/i.test(userAgent)
    || (platform === 'MacIntel' && Number(navigatorRef.maxTouchPoints) > 1);
}

function mimeTypeFor(filename, blob, fallbackMimeType = '') {
  if (blob?.type && blob.type !== 'application/octet-stream') return String(blob.type).split(';', 1)[0].trim().toLowerCase();
  if (fallbackMimeType) return String(fallbackMimeType).split(';', 1)[0].trim().toLowerCase();
  const extension = String(filename || '').split('.').pop().toLowerCase();
  return MIME_BY_EXTENSION[extension] || 'application/octet-stream';
}

function savePickerOptionsFor(filename) {
  const mimeType = mimeTypeFor(filename, null);
  const extension = String(filename || '').match(/\.[a-z0-9]+$/i)?.[0];
  const options = { suggestedName: filename || 'download' };
  if (extension && mimeType !== 'application/octet-stream') {
    const description = mimeType.startsWith('video/') ? 'Vidéo' : mimeType.startsWith('image/') ? 'Image' : 'Fichier';
    options.types = [{ description: `${description} ${extension}`, accept: { [mimeType]: [extension] } }];
  }
  return options;
}

export async function shareOrDownloadFile(source, filename, {
  title = filename,
  navigatorRef = globalThis.navigator,
  documentRef = globalThis.document,
  fetchRef = globalThis.fetch,
  FileRef = globalThis.File,
  URLRef = globalThis.URL,
  saveFilePickerRef = typeof globalThis.showSaveFilePicker === 'function' ? globalThis.showSaveFilePicker.bind(globalThis) : null,
  setTimeoutRef = globalThis.setTimeout,
  mimeType: expectedMimeType = '',
} = {}) {
  const appleMobile = isAppleMobile(navigatorRef);
  const sourceIsBlob = typeof Blob !== 'undefined' && source instanceof Blob;
  const fileShareApiAvailable = typeof navigatorRef?.share === 'function'
    && typeof navigatorRef?.canShare === 'function'
    && typeof FileRef === 'function';

  if (appleMobile && !fileShareApiAvailable) return 'unsupported';

  if (!appleMobile && typeof saveFilePickerRef === 'function') {
    const suggestedName = sourceIsBlob ? filenameForMime(filename, mimeTypeFor(filename, source, expectedMimeType)) : filename;
    try {
      const handle = await saveFilePickerRef(savePickerOptionsFor(suggestedName));
      let blob = sourceIsBlob ? source : null;
      if (!blob) {
        const response = await fetchRef(String(source));
        if (!response.ok) throw new Error('Le fichier n’a pas pu être récupéré.');
        blob = await response.blob();
      }
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return 'saved';
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled';
      throw error;
    }
  }

  let blob = sourceIsBlob ? source : null;
  if (fileShareApiAvailable) {
    if (!blob) {
      const response = await fetchRef(String(source));
      if (!response.ok) throw new Error('Le fichier n’a pas pu être récupéré.');
      blob = await response.blob();
    }
    const fileMimeType = mimeTypeFor(filename, blob, expectedMimeType);
    const fileName = filenameForMime(filename, fileMimeType);
    const file = new FileRef([blob], fileName, { type: fileMimeType });
    let canShareFile = false;
    try { canShareFile = Boolean(navigatorRef.canShare({ files: [file] })); } catch {}
    if (canShareFile) {
      try {
        await navigatorRef.share({ files: [file], title: title === filename ? fileName : title });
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
  anchor.download = sourceIsBlob ? filenameForMime(filename, mimeTypeFor(filename, source, expectedMimeType)) : filename;
  anchor.hidden = true;
  documentRef.body?.appendChild(anchor);
  anchor.click();
  anchor.remove?.();
  if (temporaryUrl) {
    const revokeTimer = setTimeoutRef(() => URLRef.revokeObjectURL(href), 60_000);
    revokeTimer?.unref?.();
  }
  return 'downloaded';
}
