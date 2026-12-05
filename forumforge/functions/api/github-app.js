function base64Url(bytes) {
  const binary = typeof bytes === 'string' ? bytes : String.fromCharCode(...new Uint8Array(bytes));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function normalizePem(value) {
  let result = String(value || '').trim().replace(/^['"]|['"]$/g, '');
  for (let pass = 0; pass < 3; pass += 1) {
    result = result.replaceAll('\\r\\n', '\n').replaceAll('\\n', '\n').replaceAll('\\r', '\r');
  }
  return result.trim();
}

function pemToBytes(pem) {
  const match = normalizePem(pem).match(/-----BEGIN (?:RSA )?PRIVATE KEY-----([\s\S]*?)-----END (?:RSA )?PRIVATE KEY-----/);
  if (!match) throw new Error('GITHUB_APP_PRIVATE_KEY ne contient pas un bloc PEM RSA privé complet.');
  const body = match[1].replace(/[^A-Za-z0-9+/=]/g, '');
  const raw = atob(body);
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

function normalizePrivateKeyPem(value) {
  let pem = String(value || '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/^\uFEFF/, '');
  // Cloudflare dashboard/API exports can contain one or several literal
  // backslashes before n/r instead of real PEM line breaks.
  pem = pem.replace(/\\+r\\+n/g, '\n').replace(/\\+n/g, '\n').replace(/\\+r/g, '\r');
  // Accept a secret that was accidentally stored as base64(text PEM), while
  // still keeping the private key entirely server-side.
  if (!/-----BEGIN (?:RSA )?PRIVATE KEY-----/.test(pem)) {
    try {
      const decoded = atob(pem.replace(/\s/g, ''));
      if (/-----BEGIN (?:RSA )?PRIVATE KEY-----/.test(decoded)) pem = decoded;
    } catch { /* the normal PEM path below will report a useful error */ }
  }
  return pem;
}

function derLength(length) {
  if (length < 0x80) return Uint8Array.of(length);
  const bytes = [];
  for (let value = length; value > 0; value >>>= 8) bytes.unshift(value & 0xff);
  return Uint8Array.of(0x80 | bytes.length, ...bytes);
}

function der(tag, value) {
  const length = derLength(value.length);
  const result = new Uint8Array(1 + length.length + value.length);
  result[0] = tag;
  result.set(length, 1);
  result.set(value, 1 + length.length);
  return result;
}

function pkcs1ToPkcs8(pkcs1) {
  // PKCS#8 PrivateKeyInfo ::= SEQUENCE(version, rsaEncryption, OCTET STRING(RSAPrivateKey)).
  const algorithmIdentifier = Uint8Array.of(0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00);
  const privateKey = der(0x04, pkcs1);
  const contents = new Uint8Array(3 + algorithmIdentifier.length + privateKey.length);
  contents.set(Uint8Array.of(0x02, 0x01, 0x00));
  contents.set(algorithmIdentifier, 3);
  contents.set(privateKey, 3 + algorithmIdentifier.length);
  return der(0x30, contents);
}

async function appJwt(env) {
  if (!env.GITHUB_APP_ID || !env.GITHUB_APP_PRIVATE_KEY) throw new Error('GITHUB_APP_ID et GITHUB_APP_PRIVATE_KEY sont requis.');
  const pem = normalizePrivateKeyPem(env.GITHUB_APP_PRIVATE_KEY);
  let keyBytes = pemToBytes(pem);
  if (/-----BEGIN RSA PRIVATE KEY-----/.test(pem)) keyBytes = pkcs1ToPkcs8(keyBytes);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const payload = base64Url(JSON.stringify({ iat: now - 30, exp: now + 540, iss: String(env.GITHUB_APP_ID) }));
  let key;
  try {
    key = await crypto.subtle.importKey('pkcs8', keyBytes, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  } catch {
    throw new Error('GITHUB_APP_PRIVATE_KEY est invalide. Utilisez la clé privée RSA complète au format PEM PKCS#1 ou PKCS#8, avec ses lignes BEGIN/END.');
  }
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${base64Url(signature)}`;
}

export async function installationToken(env) {
  if (!env.GITHUB_APP_INSTALLATION_ID) throw new Error('GITHUB_APP_INSTALLATION_ID est requis.');
  const response = await fetch(`https://api.github.com/app/installations/${encodeURIComponent(env.GITHUB_APP_INSTALLATION_ID)}/access_tokens`, {
    method: 'POST', headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${await appJwt(env)}`, 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'ForumForge-renderer' },
  });
  if (!response.ok) throw new Error(`GitHub App token ${response.status}${await responseDetail(response)}`);
  return (await response.json()).token;
}

async function responseDetail(response) {
  const text = await response.text().catch(() => '');
  if (!text) return '';
  try {
    const data = JSON.parse(text);
    const message = [data.message, ...(data.errors || []).map((error) => typeof error === 'string' ? error : error.message || JSON.stringify(error))].filter(Boolean).join(': ');
    return message ? `: ${message}` : '';
  } catch {
    return `: ${text.replace(/\s+/g, ' ').slice(0, 240)}`;
  }
}

export async function dispatchWorkflow(env, workflowName, inputs = {}) {
  const repository = String(env.GITHUB_REPOSITORY || '').trim();
  const workflow = String(workflowName || '').trim();
  const ref = String(env.GITHUB_DEFAULT_REF || 'main').trim();
  if (!/^[^/]+\/[^/]+$/.test(repository)) throw new Error('GITHUB_REPOSITORY doit être owner/repository.');
  if (!/^[A-Za-z0-9._/-]+\.yml$/.test(workflow)) throw new Error('Le fichier workflow GitHub est invalide.');
  const token = await installationToken(env);
  const response = await fetch(`https://api.github.com/repos/${repository}/actions/workflows/${encodeURIComponent(workflow)}/dispatches`, {
    method: 'POST', headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json', 'User-Agent': 'ForumForge-renderer' },
    body: JSON.stringify({ ref, inputs }),
  });
  if (!response.ok) throw new Error(`Déclenchement GitHub Actions ${response.status}${await responseDetail(response)}`);
  return { repository, workflow, ref };
}

export async function dispatchRenderWorkflow(env, jobId) {
  return dispatchWorkflow(env, String(env.GITHUB_WORKFLOW_FILE || 'forumforge-render.yml').trim(), { job_id: jobId });
}
