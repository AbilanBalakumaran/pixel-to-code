import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const pngPath = fileURLToPath(new URL('../public/splash/formpage-splash.png', import.meta.url));
const htmlPath = fileURLToPath(new URL('../index.html', import.meta.url));
const workerPath = fileURLToPath(new URL('../public/service-worker.js', import.meta.url));
const png = readFileSync(pngPath);
const html = readFileSync(htmlPath, 'utf8');
const worker = readFileSync(workerPath, 'utf8');

test('iPhone startup image is branded, has the expected dimensions, and is versioned through the PWA cache', () => {
  assert.equal(png.subarray(1, 4).toString('ascii'), 'PNG');
  assert.equal(png.readUInt32BE(16), 1170);
  assert.equal(png.readUInt32BE(20), 2532);
  assert.ok(png.length > 20_000, 'a branded image must not be the highly-compressible all-black placeholder');
  assert.match(html, /apple-touch-startup-image" href="\/splash\/formpage-splash\.png\?v=2/);
  assert.match(worker, /forumforge-shell-v11/);
  assert.match(worker, /\/splash\/formpage-splash\.png\?v=2/);
  assert.match(html, /register\('\/service-worker\.js',\s*\{\s*updateViaCache:\s*'none'\s*\}\)/);
});

test('PWA precache contains no duplicate request URLs that would abort service-worker installation', () => {
  const shell = worker.match(/const APP_SHELL = \[([\s\S]*?)\];/);
  assert.ok(shell, 'the service worker must define an app-shell precache');
  const urls = [...shell[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
  assert.ok(urls.length > 0, 'the app shell must include resources');
  assert.equal(new Set(urls).size, urls.length, 'Cache.addAll rejects duplicate request URLs');
});
