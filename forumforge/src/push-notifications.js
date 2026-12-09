const SETTINGS_KEY = 'forumforge-push-settings';
const SUBSCRIPTION_URL = '/api/notifications/subscription';

export const DEFAULT_PUSH_SETTINGS = Object.freeze({
  enabled: false,
  progress: true,
  completed: true,
  failed: true,
  subscriptionId: '',
});

export function readPushSettings() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || '{}');
    return {
      ...DEFAULT_PUSH_SETTINGS,
      ...saved,
      enabled: Boolean(saved.enabled),
      progress: saved.progress !== false,
      completed: saved.completed !== false,
      failed: saved.failed !== false,
      subscriptionId: typeof saved.subscriptionId === 'string' ? saved.subscriptionId : '',
    };
  } catch {
    return { ...DEFAULT_PUSH_SETTINGS };
  }
}

function storeSettings(settings) {
  const safe = {
    ...DEFAULT_PUSH_SETTINGS,
    ...settings,
    enabled: Boolean(settings.enabled),
    progress: settings.progress !== false,
    completed: settings.completed !== false,
    failed: settings.failed !== false,
    subscriptionId: typeof settings.subscriptionId === 'string' ? settings.subscriptionId : '',
  };
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(safe));
  return safe;
}

function decodeApplicationServerKey(value) {
  const base64 = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  const raw = atob(padded);
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

async function readResponse(response, fallback) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || fallback);
  return body;
}

async function getApplicationServerKey() {
  const response = await fetch('/api/notifications/public-key', { cache: 'no-store' });
  const body = await readResponse(response, 'Impossible de préparer les notifications.');
  if (!body.publicKey) throw new Error('La clé de notification est indisponible.');
  return decodeApplicationServerKey(body.publicKey);
}

async function syncSubscription(subscription, preferences) {
  const response = await fetch(SUBSCRIPTION_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      subscription: subscription.toJSON(),
      preferences: {
        progress: preferences.progress !== false,
        completed: preferences.completed !== false,
        failed: preferences.failed !== false,
      },
    }),
  });
  const body = await readResponse(response, 'Impossible d’enregistrer les notifications.');
  if (!body.id) throw new Error('Le serveur n’a pas confirmé l’abonnement.');
  return storeSettings({ ...preferences, enabled: true, subscriptionId: body.id });
}

export async function enableProjectPush(preferences) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    throw new Error('Les notifications push ne sont pas prises en charge par ce navigateur.');
  }
  if (!window.isSecureContext) throw new Error('Les notifications nécessitent une connexion sécurisée HTTPS.');
  const permission = Notification.permission === 'granted'
    ? 'granted'
    : await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Autorisation refusée. Vous pouvez la modifier dans les réglages de notification de votre appareil.');

  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: await getApplicationServerKey(),
    });
  }
  return syncSubscription(subscription, preferences);
}

export async function updateProjectPushPreferences(preferences) {
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) throw new Error('Aucun abonnement de notification actif sur cet appareil.');
  return syncSubscription(subscription, preferences);
}

export async function disableProjectPush() {
  if ('serviceWorker' in navigator) {
    const registration = await navigator.serviceWorker.ready.catch(() => null);
    const subscription = await registration?.pushManager?.getSubscription();
    if (subscription) {
      const response = await fetch(SUBSCRIPTION_URL, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscription: subscription.toJSON() }),
      });
      await readResponse(response, 'Impossible de supprimer l’abonnement de notification.');
      await subscription.unsubscribe();
    }
  }
  return storeSettings(DEFAULT_PUSH_SETTINGS);
}
