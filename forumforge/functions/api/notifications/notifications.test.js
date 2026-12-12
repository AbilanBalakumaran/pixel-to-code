import test from 'node:test';
import assert from 'node:assert/strict';
import {
  encryptWebPush,
  getVapidPublicKey,
  subscriptionId,
  validSubscriptionId,
  validatePushEndpoint,
} from './_lib.js';
import { onRequestPost as testNotificationPost } from './test.js';

const encode = (bytes) => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/gu, '').replace(/\+/gu, '-').replace(/\//gu, '_');
};
const decode = (value) => Uint8Array.from(atob(value.replace(/-/gu, '+').replace(/_/gu, '/')), (c) => c.charCodeAt(0));
const join = (...parts) => {
  const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) { result.set(part, offset); offset += part.length; }
  return result;
};

class MemoryBucket {
  objects = new Map();
  async get(key) {
    const value = this.objects.get(key);
    return value ? { json: async () => JSON.parse(value) } : null;
  }
  async put(key, value, options = {}) {
    if (options.onlyIf?.etagDoesNotMatch === '*' && this.objects.has(key)) return null;
    this.objects.set(key, String(value));
    return { key };
  }
  async delete(key) { this.objects.delete(key); }
}

function assertHostAllowed(url) {
  return validatePushEndpoint(url);
}

test('push endpoint validation admits only HTTPS FCM, Mozilla, and Apple hosts', () => {
  assert.equal(assertHostAllowed('https://fcm.googleapis.com/fcm/send/token'), 'https://fcm.googleapis.com/fcm/send/token');
  assert.equal(assertHostAllowed('https://updates.push.services.mozilla.com/wpush/v2/token').startsWith('https://'), true);
  assert.equal(assertHostAllowed('https://web.push.apple.com/abc'), 'https://web.push.apple.com/abc');
  for (const endpoint of [
    'http://fcm.googleapis.com/send',
    'https://fcm.googleapis.com.evil.test/send',
    'https://push.services.mozilla.com.evil.test/send',
    'https://push.apple.com/send',
    'https://evil.push.apple.com:444/send',
    'https://user@fcm.googleapis.com/send',
    'https://fcm.googleapis.com/send#fragment',
  ]) assert.throws(() => validatePushEndpoint(endpoint), undefined, endpoint);
});

test('VAPID pair is generated once in R2 and GET-facing helper returns only a public point', async () => {
  const bucket = new MemoryBucket();
  const env = { RENDER_BUCKET: bucket };
  const first = await getVapidPublicKey(env);
  const second = await getVapidPublicKey(env);
  assert.match(first, /^[A-Za-z0-9_-]{87}$/u);
  assert.equal(first, second);
  assert.equal(bucket.objects.size, 1);
  const [key, serialized] = [...bucket.objects.entries()][0];
  assert.match(key, /^_internal\//u);
  assert.ok(JSON.parse(serialized).privateKey.d);
  assert.equal(first.includes(JSON.parse(serialized).privateKey.d), false);
});

test('subscription ids are exactly lowercase endpoint-hash hex identifiers', () => {
  assert.equal(validSubscriptionId('a'.repeat(64)), true);
  assert.equal(validSubscriptionId('A'.repeat(64)), false);
  assert.equal(validSubscriptionId('g'.repeat(64)), false);
  assert.equal(validSubscriptionId('a'.repeat(63)), false);
});

test('RFC 8291 aes128gcm output decrypts to the framed notification payload', async () => {
  const subtle = globalThis.crypto.subtle;
  const receiver = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const receiverPoint = new Uint8Array(await subtle.exportKey('raw', receiver.publicKey));
  const auth = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const subscription = { keys: { p256dh: encode(receiverPoint), auth: encode(auth) } };
  const plaintext = new TextEncoder().encode('{"title":"done"}');
  const body = await encryptWebPush(plaintext, subscription);
  assert.equal(body[20], 65);
  const salt = body.slice(0, 16);
  const pointLength = body[20];
  const senderPoint = body.slice(21, 21 + pointLength);
  const ciphertext = body.slice(21 + pointLength);
  const senderPublic = await subtle.importKey('raw', senderPoint, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: senderPublic }, receiver.privateKey, 256));
  const hkdf = async (ikm, hkdfSalt, info, length) => {
    const key = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
    return new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: hkdfSalt, info }, key, length * 8));
  };
  const info = join(new TextEncoder().encode('WebPush: info\0'), receiverPoint, senderPoint);
  const ikm = await hkdf(shared, auth, info, 32);
  const cek = await hkdf(ikm, salt, new TextEncoder().encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(ikm, salt, new TextEncoder().encode('Content-Encoding: nonce\0'), 12);
  const aesKey = await subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['decrypt']);
  const opened = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: nonce, tagLength: 128 }, aesKey, ciphertext));
  assert.equal(opened.at(-1), 2);
  assert.equal(new TextDecoder().decode(opened.slice(0, -1)), new TextDecoder().decode(plaintext));
});

test('test endpoint sends a real encrypted push and ignores render preferences', async () => {
  const subtle = globalThis.crypto.subtle;
  const receiver = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const endpoint = 'https://fcm.googleapis.com/fcm/send/test-endpoint';
  const id = await subscriptionId(endpoint);
  const bucket = new MemoryBucket();
  bucket.objects.set(`push/subscriptions/${id}.json`, JSON.stringify({
    endpoint,
    keys: {
      p256dh: encode(new Uint8Array(await subtle.exportKey('raw', receiver.publicKey))),
      auth: encode(globalThis.crypto.getRandomValues(new Uint8Array(16))),
    },
    preferences: { progress: false, completed: false, failed: false },
  }));

  const originalFetch = globalThis.fetch;
  let sentRequest;
  globalThis.fetch = async (url, options) => {
    sentRequest = { url, options };
    return new Response(null, { status: 201 });
  };
  try {
    const response = await testNotificationPost({
      request: new Request('https://forumforge.test/api/notifications/test', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscriptionId: id }),
      }),
      env: { RENDER_BUCKET: bucket },
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
    assert.equal(sentRequest.url, endpoint);
    assert.equal(sentRequest.options.method, 'POST');
    assert.equal(sentRequest.options.headers['Content-Encoding'], 'aes128gcm');
    assert.ok(sentRequest.options.body instanceof Uint8Array);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('test endpoint rejects invalid subscription ids and reports unavailable R2', async () => {
  const invalid = await testNotificationPost({
    request: new Request('https://forumforge.test/api/notifications/test', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscriptionId: 'bad' }),
    }),
    env: { RENDER_BUCKET: new MemoryBucket() },
  });
  assert.equal(invalid.status, 400);

  const unavailable = await testNotificationPost({
    request: new Request('https://forumforge.test/api/notifications/test', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscriptionId: 'a'.repeat(64) }),
    }),
    env: {},
  });
  assert.equal(unavailable.status, 503);
});
