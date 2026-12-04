function base64Url(bytes) {
  const binary = typeof bytes === 'string' ? bytes : String.fromCharCode(...new Uint8Array(bytes));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function pemToBytes(pem) {
  const body = String(pem).replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, '');
  const raw = atob(body);
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

async function appJwt(env) {
  if (!env.GITHUB_APP_ID || !env.GITHUB_APP_PRIVATE_KEY) throw new Error('GITHUB_APP_ID et GITHUB_APP_PRIVATE_KEY sont requis.');
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const payload = base64Url(JSON.stringify({ iat: now - 30, exp: now + 540, iss: String(env.GITHUB_APP_ID) }));
  const key = await crypto.subtle.importKey('pkcs8', pemToBytes(env.GITHUB_APP_PRIVATE_KEY), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${base64Url(signature)}`;
}

export async function installationToken(env) {
  if (!env.GITHUB_APP_INSTALLATION_ID) throw new Error('GITHUB_APP_INSTALLATION_ID est requis.');
  const response = await fetch(`https://api.github.com/app/installations/${encodeURIComponent(env.GITHUB_APP_INSTALLATION_ID)}/access_tokens`, {
    method: 'POST', headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${await appJwt(env)}`, 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'ForumForge-renderer' },
  });
  if (!response.ok) throw new Error(`GitHub App token ${response.status}`);
  return (await response.json()).token;
}

export async function dispatchRenderWorkflow(env, jobId) {
  const repository = String(env.GITHUB_REPOSITORY || '').trim();
  const workflow = String(env.GITHUB_WORKFLOW_FILE || 'forumforge-render.yml').trim();
  const ref = String(env.GITHUB_DEFAULT_REF || 'main').trim();
  if (!/^[^/]+\/[^/]+$/.test(repository)) throw new Error('GITHUB_REPOSITORY doit être owner/repository.');
  const token = await installationToken(env);
  const response = await fetch(`https://api.github.com/repos/${repository}/actions/workflows/${encodeURIComponent(workflow)}/dispatches`, {
    method: 'POST', headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json', 'User-Agent': 'ForumForge-renderer' },
    body: JSON.stringify({ ref, inputs: { job_id: jobId } }),
  });
  if (!response.ok) throw new Error(`Déclenchement GitHub Actions ${response.status}`);
  return { repository, workflow, ref };
}
