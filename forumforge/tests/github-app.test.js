import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { dispatchRenderWorkflow } from '../functions/api/github-app.js';

function pem(label, bytes) {
  const base64 = bytes.toString('base64').match(/.{1,64}/g).join('\n');
  return `-----BEGIN ${label}-----\n${base64}\n-----END ${label}-----`;
}

for (const format of ['pkcs1', 'pkcs8']) {
  test(`dispatchRenderWorkflow signs a JWT using an RSA ${format.toUpperCase()} GitHub App key`, async () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const key = privateKey.export({ type: format, format: 'der' });
    const keyLabel = format === 'pkcs1' ? 'RSA PRIVATE KEY' : 'PRIVATE KEY';
    const calls = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url, options) => {
      calls.push({ url: String(url), options });
      if (calls.length === 1) return Response.json({ token: 'installation-token' });
      return new Response(null, { status: 204 });
    };
    try {
      const result = await dispatchRenderWorkflow({
        GITHUB_APP_ID: '12345',
        GITHUB_APP_PRIVATE_KEY: pem(keyLabel, key),
        GITHUB_APP_INSTALLATION_ID: '67890',
        GITHUB_REPOSITORY: 'AbilanBalakumaran/pixel-to-code',
      }, 'test-job-123');

      assert.deepEqual(result, { repository: 'AbilanBalakumaran/pixel-to-code', workflow: 'forumforge-render.yml', ref: 'main' });
      assert.equal(calls.length, 2);
      assert.match(calls[0].options.headers.Authorization, /^Bearer [^.]+\.[^.]+\.[^.]+$/);
      assert.equal(calls[1].url, 'https://api.github.com/repos/AbilanBalakumaran/pixel-to-code/actions/workflows/forumforge-render.yml/dispatches');
      assert.deepEqual(JSON.parse(calls[1].options.body), { ref: 'main', inputs: { job_id: 'test-job-123' } });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
}

test('dispatchRenderWorkflow accepte une clé PEM dont les retours à la ligne sont échappés', async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const escapedPem = pem('PRIVATE KEY', privateKey.export({ type: 'pkcs8', format: 'der' })).replaceAll('\n', '\\n');
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => String(url).includes('/access_tokens')
    ? Response.json({ token: 'installation-token' })
    : new Response(null, { status: 204 });
  try {
    await assert.doesNotReject(() => dispatchRenderWorkflow({
      GITHUB_APP_ID: '12345',
      GITHUB_APP_PRIVATE_KEY: escapedPem,
      GITHUB_APP_INSTALLATION_ID: '67890',
      GITHUB_REPOSITORY: 'AbilanBalakumaran/pixel-to-code',
    }, 'escaped-key-job'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('dispatchRenderWorkflow accepte aussi les doubles retours à la ligne échappés', async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const doubleEscapedPem = pem('PRIVATE KEY', privateKey.export({ type: 'pkcs8', format: 'der' })).replaceAll('\n', '\\\\n');
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => String(url).includes('/access_tokens')
    ? Response.json({ token: 'installation-token' })
    : new Response(null, { status: 204 });
  try {
    await assert.doesNotReject(() => dispatchRenderWorkflow({
      GITHUB_APP_ID: '12345',
      GITHUB_APP_PRIVATE_KEY: doubleEscapedPem,
      GITHUB_APP_INSTALLATION_ID: '67890',
      GITHUB_REPOSITORY: 'AbilanBalakumaran/pixel-to-code',
    }, 'double-escaped-key-job'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('dispatchRenderWorkflow includes GitHub API error details', async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const key = privateKey.export({ type: 'pkcs8', format: 'der' });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('/access_tokens')) return Response.json({ token: 'installation-token' });
    return Response.json({ message: 'Resource not accessible by integration' }, { status: 403 });
  };
  try {
    await assert.rejects(
      dispatchRenderWorkflow({
        GITHUB_APP_ID: '12345',
        GITHUB_APP_PRIVATE_KEY: pem('PRIVATE KEY', key),
        GITHUB_APP_INSTALLATION_ID: '67890',
        GITHUB_REPOSITORY: 'AbilanBalakumaran/pixel-to-code',
      }, 'test-job-456'),
      /Déclenchement GitHub Actions 403: Resource not accessible by integration/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
