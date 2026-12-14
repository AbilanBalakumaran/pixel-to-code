import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const app = await readFile(new URL('../src/main.jsx', import.meta.url), 'utf8');

test('script copy button copies the current script without changing the editor', () => {
  assert.match(app, /type="button" className="secondary-action script-copy-button" onClick=\{\(\) => void copyPublicationText\(script, 'Script'\)\} disabled=\{!script\.trim\(\)\}/);
  assert.match(app, /className="wizard-script"[^>]*value=\{script\} onChange=\{\(event\) => editScript\(event\.target\.value\)\}/);
  assert.match(app, /Copie le texte sans le retirer de l’éditeur\./);
});
