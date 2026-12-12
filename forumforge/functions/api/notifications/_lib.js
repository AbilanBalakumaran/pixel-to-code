const VAPID_OBJECT_KEY = '_internal/web-push/vapid-p256-jwk-v1.json';
const SUBSCRIPTION_PREFIX = 'push/subscriptions/';
const MAX_JSON_BYTES = 16 * 1024;
const MAX_ENDPOINT_CHARS = 2048;
const MAX_PAYLOAD_BYTES = 3000;
const RECORD_SIZE = 4096;
const PREFERENCE_TYPES = new Set(['progress', 'completed', 'failed']);
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const VAPID_SUBJECT = 'mailto:notifications@forumforge.app';
const vapidPromises = new WeakMap();

function cryptoApi() {
  if (!globalThis.crypto?.subtle) throw new Error('Web Crypto API indisponible.');
  return globalThis.crypto;
}

function base64url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/gu, '').replace(/\+/gu, '-').replace(/\//gu, '_');
}

function fromBase64url(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/u.test(value) || value.length % 4 === 1) {
    throw new Error('Valeur base64url invalide.');
  }
  const normalized = value.replace(/-/gu, '+').replace(/_/gu, '/');
  const binary = atob(normalized + '='.repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function concatBytes(...parts) {
  const length = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const output = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.byteLength;
  }
  return output;
}

function allowedPushHostname(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/\.$/u, '');
  const domainOrSubdomain = (domain) => host === domain || host.endsWith(`.${domain}`);
  return domainOrSubdomain('fcm.googleapis.com')
    || domainOrSubdomain('push.services.mozilla.com')
    || host.endsWith('.push.apple.com');
}

/** Validate an endpoint without making a request; returns its normalized HTTPS URL. */
export function validatePushEndpoint(value) {
  if (typeof value !== 'string' || value.length < 1 || value.length > MAX_ENDPOINT_CHARS) {
    throw new Error('Endpoint push invalide.');
  }
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error('Endpoint push invalide.'); }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.hash
    || (parsed.port && parsed.port !== '443') || !allowedPushHostname(parsed.hostname)) {
    throw new Error('Hôte endpoint push non autorisé.');
  }
  return parsed.href;
}

function validSubscriptionKeys(keys) {
  if (!keys || typeof keys !== 'object' || Array.isArray(keys)) throw new Error('Clés push absentes.');
  const p256dh = fromBase64url(keys.p256dh);
  const auth = fromBase64url(keys.auth);
  if (p256dh.byteLength !== 65 || p256dh[0] !== 4 || auth.byteLength !== 16) {
    throw new Error('Tailles de clés push invalides.');
  }
  return { p256dh, auth, p256dhText: keys.p256dh, authText: keys.auth };
}

function normalizePreferences(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Préférences push requises.');
  const result = {};
  for (const name of PREFERENCE_TYPES) {
    if (typeof value[name] !== 'boolean') throw new Error(`La préférence ${name} doit être booléenne.`);
    result[name] = value[name];
  }
  return result;
}

/** Validate and normalize a browser PushSubscription registration. */
export async function normalizeSubscription(input, preferences) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Abonnement invalide.');
  const endpoint = validatePushEndpoint(input.endpoint);
  const keys = validSubscriptionKeys(input.keys);
  await cryptoApi().subtle.importKey('raw', keys.p256dh, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  return {
    endpoint,
    keys: { p256dh: keys.p256dhText, auth: keys.authText },
    preferences: normalizePreferences(preferences),
    updatedAt: new Date().toISOString(),
  };
}

function publicPointFromJwk(jwk, requirePrivate = true) {
  if (!jwk || jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.x || !jwk.y || (requirePrivate && !jwk.d)) {
    throw new Error('La paire VAPID stockée est invalide.');
  }
  const x = fromBase64url(jwk.x);
  const y = fromBase64url(jwk.y);
  if (x.byteLength !== 32 || y.byteLength !== 32) throw new Error('La paire VAPID stockée est invalide.');
  return concatBytes(Uint8Array.of(4), x, y);
}

async function createVapidRecord() {
  const pair = await cryptoApi().subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const [privateKey, publicKey] = await Promise.all([
    cryptoApi().subtle.exportKey('jwk', pair.privateKey),
    cryptoApi().subtle.exportKey('jwk', pair.publicKey),
  ]);
  return { version: 1, privateKey, publicKey, createdAt: new Date().toISOString() };
}

async function readVapidRecord(bucket) {
  const object = await bucket.get(VAPID_OBJECT_KEY);
  if (!object) return null;
  const record = await object.json();
  publicPointFromJwk(record?.privateKey);
  publicPointFromJwk(record?.publicKey, false);
  return record;
}

async function loadOrCreateVapidRecord(bucket) {
  const existing = await readVapidRecord(bucket);
  if (existing) return existing;
  const candidate = await createVapidRecord();
  try {
    // R2's conditional write makes first-use initialization single-writer across isolates.
    const created = await bucket.put(VAPID_OBJECT_KEY, JSON.stringify(candidate), {
      httpMetadata: { contentType: 'application/json', cacheControl: 'private, no-store' },
      onlyIf: { etagDoesNotMatch: '*' },
    });
    if (created) return candidate;
  } catch {
    // If another isolate won the initialization race, its record is authoritative.
    const winner = await readVapidRecord(bucket);
    if (winner) return winner;
    throw new Error('Impossible de persister la paire VAPID dans R2.');
  }
  const winner = await readVapidRecord(bucket);
  if (winner) return winner;
  throw new Error('Impossible de créer la paire VAPID dans R2.');
}

async function getVapidRecord(env) {
  const bucket = env?.RENDER_BUCKET;
  if (!bucket) throw new Error('Le binding RENDER_BUCKET n’est pas configuré.');
  let pending = vapidPromises.get(bucket);
  if (!pending) {
    pending = loadOrCreateVapidRecord(bucket).catch((error) => {
      vapidPromises.delete(bucket);
      throw error;
    });
    vapidPromises.set(bucket, pending);
  }
  return pending;
}

/** Return only the uncompressed P-256 VAPID public point, encoded base64url. */
export async function getVapidPublicKey(env) {
  const record = await getVapidRecord(env);
  return base64url(publicPointFromJwk(record.publicKey, false));
}

async function sha256Hex(value) {
  const digest = new Uint8Array(await cryptoApi().subtle.digest('SHA-256', encoder.encode(value)));
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function hkdf(ikm, salt, info, length) {
  const key = await cryptoApi().subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await cryptoApi().subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

/**
 * RFC 8291 aes128gcm encryption for one Push API subscription record.
 * `payload` is UTF-8 JSON bytes; subscription keys are the browser's base64url keys.
 */
export async function encryptWebPush(payload, subscription) {
  const data = payload instanceof Uint8Array ? payload : new Uint8Array(payload);
  const keys = validSubscriptionKeys(subscription?.keys);
  if (data.byteLength > MAX_PAYLOAD_BYTES) throw new Error('Payload push trop volumineux.');
  const recipient = await cryptoApi().subtle.importKey('raw', keys.p256dh, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ephemeral = await cryptoApi().subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const ephemeralRaw = new Uint8Array(await cryptoApi().subtle.exportKey('raw', ephemeral.publicKey));
  const sharedSecret = new Uint8Array(await cryptoApi().subtle.deriveBits({ name: 'ECDH', public: recipient }, ephemeral.privateKey, 256));
  const inputKeyMaterial = await hkdf(sharedSecret, keys.auth, concatBytes(encoder.encode('WebPush: info\0'), keys.p256dh, ephemeralRaw), 32);
  const salt = cryptoApi().getRandomValues(new Uint8Array(16));
  const cek = await hkdf(inputKeyMaterial, salt, encoder.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(inputKeyMaterial, salt, encoder.encode('Content-Encoding: nonce\0'), 12);
  const framed = concatBytes(data, Uint8Array.of(2));
  const aesKey = await cryptoApi().subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
  const ciphertext = new Uint8Array(await cryptoApi().subtle.encrypt({ name: 'AES-GCM', iv: nonce, tagLength: 128 }, aesKey, framed));
  if (ciphertext.byteLength > RECORD_SIZE) throw new Error('Payload push trop volumineux pour un enregistrement RFC 8291.');
  const recordSize = new Uint8Array(4);
  new DataView(recordSize.buffer).setUint32(0, RECORD_SIZE, false);
  return concatBytes(salt, recordSize, Uint8Array.of(ephemeralRaw.byteLength), ephemeralRaw, ciphertext);
}

async function createVapidJwt(record, endpoint) {
  const publicPoint = publicPointFromJwk(record.publicKey, false);
  const privateKey = await cryptoApi().subtle.importKey('jwk', record.privateKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const url = new URL(endpoint);
  const audience = `${url.protocol}//${url.host}`;
  const header = base64url(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = base64url(encoder.encode(JSON.stringify({ aud: audience, exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60, sub: VAPID_SUBJECT })));
  const signingInput = `${header}.${claims}`;
  const signature = new Uint8Array(await cryptoApi().subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, encoder.encode(signingInput)));
  if (signature.byteLength !== 64) throw new Error('Signature ES256 de taille invalide.');
  return { token: `${signingInput}.${base64url(signature)}`, publicKey: base64url(publicPoint) };
}

function normalizeNotificationPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Payload de notification invalide.');
  const title = payload.title;
  const body = payload.body;
  const url = payload.url;
  const tag = payload.tag;
  if (typeof title !== 'string' || !title.trim() || title.length > 120
    || typeof body !== 'string' || body.length > 500
    || typeof url !== 'string' || !url || url.length > 2048
    || typeof tag !== 'string' || tag.length > 128) throw new Error('Champs de notification invalides.');
  if (url.startsWith('//')) throw new Error('URL de notification invalide.');
  if (!url.startsWith('/')) {
    let parsed;
    try { parsed = new URL(url); } catch { throw new Error('URL de notification invalide.'); }
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) throw new Error('URL de notification invalide.');
  }
  const normalized = { title: title.trim(), body, url, tag };
  if (encoder.encode(JSON.stringify(normalized)).byteLength > MAX_PAYLOAD_BYTES) throw new Error('Payload de notification trop volumineux.');
  return normalized;
}

async function sendToOne(env, record, subscription, payload, fetchImpl) {
  const endpoint = validatePushEndpoint(subscription.endpoint);
  validSubscriptionKeys(subscription.keys);
  const body = await encryptWebPush(encoder.encode(JSON.stringify(payload)), subscription);
  const vapid = await createVapidJwt(record, endpoint);
  return fetchImpl(endpoint, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      Authorization: `vapid t=${vapid.token}, k=${vapid.publicKey}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
      Urgency: 'normal',
    },
    body,
  });
}

/** A valid subscription identifier is the lowercase hex SHA-256 of its endpoint. */
export function validSubscriptionId(value) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
}

/**
 * Send one `{title, body, url, tag}` push to subscription `id`. Render event types are
 * sent only when opted in; the internal `test` type bypasses those preferences:
 * `await sendNotification(env, id, 'completed', payload)` or `(..., 'test', payload)`.
 * Returns counts only; endpoints are never returned. A 404/410 removes that registration.
 * @param {object} env Cloudflare Pages Function environment containing RENDER_BUCKET.
 * @param {string} id Lowercase hex SHA-256 endpoint identifier returned by subscription POST.
 * @param {'progress'|'completed'|'failed'|'test'} preferenceType Event type to target.
 * @param {{title:string,body:string,url:string,tag:string}} payload Notification body.
 * @returns {Promise<{sent:number,removed:number,failed:number,skipped:number}>}
 */
export async function sendNotification(env, id, preferenceType, payload, fetchImpl = fetch) {
  if (!validSubscriptionId(id)) throw new Error('Identifiant d’abonnement invalide.');
  const isTest = preferenceType === 'test';
  if (!isTest && !PREFERENCE_TYPES.has(preferenceType)) throw new Error('Type de préférence push invalide.');
  const normalizedPayload = normalizeNotificationPayload(payload);
  const bucket = env?.RENDER_BUCKET;
  if (!bucket) throw new Error('Le binding RENDER_BUCKET n’est pas configuré.');
  const counts = { sent: 0, removed: 0, failed: 0, skipped: 0 };
  const key = `${SUBSCRIPTION_PREFIX}${id}.json`;
  try {
    const stored = await bucket.get(key);
    if (!stored) { counts.skipped = 1; return counts; }
    const subscription = await stored.json();
    if (await sha256Hex(subscription.endpoint) !== id) throw new Error('Identifiant d’abonnement incohérent.');
    if (!isTest && !subscription?.preferences?.[preferenceType]) { counts.skipped = 1; return counts; }
    const vapid = await getVapidRecord(env);
    const response = await sendToOne(env, vapid, subscription, normalizedPayload, fetchImpl);
    if (response.status === 404 || response.status === 410) {
      await bucket.delete(key);
      counts.removed = 1;
    } else if (response.ok) {
      counts.sent = 1;
    } else {
      counts.failed = 1;
    }
  } catch {
    counts.failed = 1;
  }
  return counts;
}

export async function readJsonLimited(request) {
  const declaredLength = Number(request.headers.get('content-length') || 0);
  if (declaredLength > MAX_JSON_BYTES) throw new Error('Corps de requête trop volumineux.');
  if (!request.body) throw new Error('Corps JSON requis.');
  const reader = request.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_JSON_BYTES) {
        await reader.cancel();
        throw new Error('Corps de requête trop volumineux.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = concatBytes(...chunks);
  try { return JSON.parse(decoder.decode(bytes)); } catch { throw new Error('JSON invalide.'); }
}

export async function subscriptionObjectKey(endpoint) {
  return `${SUBSCRIPTION_PREFIX}${await sha256Hex(endpoint)}.json`;
}

export async function subscriptionId(endpoint) {
  return sha256Hex(validatePushEndpoint(endpoint));
}

export function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}
