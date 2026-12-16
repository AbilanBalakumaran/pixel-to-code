import assert from 'node:assert/strict';
import test from 'node:test';
import { shareOrDownloadFile } from '../src/file-sharing.js';

const FakeFile = class {
  constructor(parts, name, options = {}) {
    this.parts = parts;
    this.name = name;
    this.type = options.type;
  }
};

function appleNavigator(overrides = {}) {
  return {
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
    platform: 'iPhone',
    maxTouchPoints: 1,
    ...overrides,
  };
}

function fakeDocument() {
  const clicks = [];
  const documentRef = {
    body: { appendChild() {} },
    createElement() {
      return {
        click() { clicks.push(this); },
        remove() {},
      };
    },
  };
  return { documentRef, clicks };
}

test('iPhone file action opens the native share sheet with the actual image file', async () => {
  let sharedPayload;
  const result = await shareOrDownloadFile(new Blob(['image'], { type: 'image/png' }), 'miniature.png', {
    navigatorRef: appleNavigator({
      canShare: ({ files }) => files[0]?.type === 'image/png',
      share: async (payload) => { sharedPayload = payload; },
    }),
    documentRef: fakeDocument().documentRef,
    FileRef: FakeFile,
  });

  assert.equal(result, 'shared');
  assert.equal(sharedPayload.title, 'miniature.png');
  assert.equal(sharedPayload.files[0].name, 'miniature.png');
  assert.equal(sharedPayload.files[0].type, 'image/png');
});

test('iPhone without native file sharing never opens the media URL as a page', async () => {
  const { documentRef, clicks } = fakeDocument();
  const result = await shareOrDownloadFile('blob:video-url', 'film.mp4', {
    navigatorRef: appleNavigator(),
    documentRef,
    fetchRef: async () => { throw new Error('Should not fetch when file sharing is unavailable'); },
  });

  assert.equal(result, 'unsupported');
  assert.equal(clicks.length, 0);
});

test('desktop falls back to a regular download when native file sharing is unavailable', async () => {
  const { documentRef, clicks } = fakeDocument();
  const result = await shareOrDownloadFile('blob:video-url', 'film.mp4', {
    navigatorRef: { userAgent: 'Desktop browser', platform: 'Linux x86_64', maxTouchPoints: 0 },
    documentRef,
  });

  assert.equal(result, 'downloaded');
  assert.equal(clicks.length, 1);
  assert.equal(clicks[0].href, 'blob:video-url');
  assert.equal(clicks[0].download, 'film.mp4');
});

test('desktop opens the native Save As picker and writes the WebM under its matching extension', async () => {
  const blob = new Blob(['movie'], { type: 'video/webm' });
  let pickerOptions;
  let savedBlob;
  let closed = false;
  const result = await shareOrDownloadFile(blob, 'film.mp4', {
    navigatorRef: { userAgent: 'Desktop browser', platform: 'Win32', maxTouchPoints: 0 },
    documentRef: fakeDocument().documentRef,
    saveFilePickerRef: async (options) => {
      pickerOptions = options;
      return { createWritable: async () => ({ write: async (value) => { savedBlob = value; }, close: async () => { closed = true; } }) };
    },
  });

  assert.equal(result, 'saved');
  assert.equal(pickerOptions.suggestedName, 'film.webm');
  assert.deepEqual(pickerOptions.types[0].accept, { 'video/webm': ['.webm'] });
  assert.equal(savedBlob, blob);
  assert.equal(closed, true);
});

test('cancelling the desktop Save As picker does not start a second download', async () => {
  const { documentRef, clicks } = fakeDocument();
  const result = await shareOrDownloadFile(new Blob(['movie'], { type: 'video/webm' }), 'film.webm', {
    navigatorRef: { userAgent: 'Desktop browser', platform: 'Win32', maxTouchPoints: 0 },
    documentRef,
    saveFilePickerRef: async () => { throw Object.assign(new Error('User cancelled'), { name: 'AbortError' }); },
  });

  assert.equal(result, 'cancelled');
  assert.equal(clicks.length, 0);
});

test('cancelling the native share sheet does not trigger a second download or open the file', async () => {
  const { documentRef, clicks } = fakeDocument();
  const result = await shareOrDownloadFile(new Blob(['movie'], { type: 'video/mp4' }), 'film.mp4', {
    navigatorRef: appleNavigator({
      canShare: () => true,
      share: async () => { throw Object.assign(new Error('User cancelled'), { name: 'AbortError' }); },
    }),
    documentRef,
    FileRef: FakeFile,
  });

  assert.equal(result, 'cancelled');
  assert.equal(clicks.length, 0);
});

test('a JSON blob keeps its file name and MIME type through the native share sheet', async () => {
  let sharedFile;
  const result = await shareOrDownloadFile(new Blob(['{}'], { type: 'application/json' }), 'production-pack.json', {
    navigatorRef: appleNavigator({
      canShare: ({ files }) => Boolean(files[0]),
      share: async ({ files }) => { [sharedFile] = files; },
    }),
    documentRef: fakeDocument().documentRef,
    FileRef: FakeFile,
  });

  assert.equal(result, 'shared');
  assert.equal(sharedFile.name, 'production-pack.json');
  assert.equal(sharedFile.type, 'application/json');
});


test('video file extensions follow the actual MIME type in native sharing', async () => {
  let sharedFile;
  let sharedTitle;
  const result = await shareOrDownloadFile(new Blob(['movie'], { type: 'video/mp4' }), 'film.webm', {
    navigatorRef: appleNavigator({
      canShare: ({ files }) => files[0]?.type === 'video/mp4',
      share: async ({ files, title }) => { [sharedFile] = files; sharedTitle = title; },
    }),
    documentRef: fakeDocument().documentRef,
    FileRef: FakeFile,
  });

  assert.equal(result, 'shared');
  assert.equal(sharedFile.name, 'film.mp4');
  assert.equal(sharedFile.type, 'video/mp4');
  assert.equal(sharedTitle, 'film.mp4');
});

test('iPhone sharing normalizes MediaRecorder MP4 codec MIME parameters to video/mp4', async () => {
  let sharedFile;
  const result = await shareOrDownloadFile(new Blob(['movie'], { type: 'video/mp4;codecs=avc1,mp4a' }), 'film.webm', {
    navigatorRef: appleNavigator({
      canShare: ({ files }) => files[0]?.type === 'video/mp4',
      share: async ({ files }) => { [sharedFile] = files; },
    }),
    documentRef: fakeDocument().documentRef,
    FileRef: FakeFile,
  });

  assert.equal(result, 'shared');
  assert.equal(sharedFile.name, 'film.mp4');
  assert.equal(sharedFile.type, 'video/mp4');
});

test('video file extensions follow the actual MIME type in a regular Blob download', async () => {
  const { documentRef, clicks } = fakeDocument();
  const result = await shareOrDownloadFile(new Blob(['movie'], { type: 'video/mp4' }), 'film.webm', {
    navigatorRef: { userAgent: 'Desktop browser', platform: 'Linux x86_64', maxTouchPoints: 0 },
    documentRef,
    URLRef: { createObjectURL: () => 'blob:download-url', revokeObjectURL() {} },
  });

  assert.equal(result, 'downloaded');
  assert.equal(clicks[0].download, 'film.mp4');
});

test('temporary download URLs stay alive long enough for large files', async () => {
  const { documentRef } = fakeDocument();
  let revokeDelay = 0;
  await shareOrDownloadFile(new Blob(['movie'], { type: 'video/mp4' }), 'film.mp4', {
    navigatorRef: { userAgent: 'Desktop browser', platform: 'Linux x86_64', maxTouchPoints: 0 },
    documentRef,
    URLRef: { createObjectURL: () => 'blob:download-url', revokeObjectURL() {} },
    setTimeoutRef: (_callback, delay) => { revokeDelay = delay; },
  });

  assert.equal(revokeDelay, 60_000);
});

test('iPhone sharing preserves every WebM byte and applies the known video MIME type', async () => {
  const originalBytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x00, 0xff, 0x10]);
  let sharedFile;
  const result = await shareOrDownloadFile('https://example.test/render.webm', 'film.webm', {
    mimeType: 'video/webm;codecs=vp9,opus',
    navigatorRef: appleNavigator({
      canShare: ({ files }) => files[0]?.type === 'video/webm',
      share: async ({ files }) => { [sharedFile] = files; },
    }),
    fetchRef: async () => ({ ok: true, blob: async () => new Blob([originalBytes], { type: 'application/octet-stream' }) }),
    documentRef: fakeDocument().documentRef,
    FileRef: FakeFile,
  });

  assert.equal(result, 'shared');
  assert.equal(sharedFile.name, 'film.webm');
  assert.equal(sharedFile.type, 'video/webm');
  assert.deepEqual(new Uint8Array(await sharedFile.parts[0].arrayBuffer()), originalBytes);
});
