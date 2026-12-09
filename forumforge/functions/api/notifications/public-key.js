import { getVapidPublicKey, jsonResponse } from './_lib.js';

export async function onRequestGet({ env }) {
  try {
    return jsonResponse({ publicKey: await getVapidPublicKey(env) });
  } catch (error) {
    console.error('[notifications/public-key]', error?.message || error);
    return jsonResponse({ error: 'Clé publique de notification indisponible.' }, 503);
  }
}
