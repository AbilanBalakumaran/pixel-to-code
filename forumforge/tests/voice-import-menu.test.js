import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const app = await readFile(new URL('../src/main.jsx', import.meta.url), 'utf8');

test('voice file import and its guidance are grouped in the voice options dropdown', () => {
  const menuStart = app.indexOf('<details className="voice-import-menu">');
  assert.notEqual(menuStart, -1, 'voice import dropdown should exist');
  const menuEnd = app.indexOf('</details>', menuStart);
  assert.notEqual(menuEnd, -1, 'voice import dropdown should close');
  const menu = app.slice(menuStart, menuEnd);
  assert.ok(menu.includes('<summary className="secondary-action">Options voix off</summary>'));
  assert.ok(menu.includes('Importer un fichier voix off'));
  assert.ok(menu.includes('voice-import-note'));
  assert.ok(menu.includes("removeAttribute('open')"));
  assert.ok(menu.includes('voiceImportInputRef.current?.click()'));
  assert.ok(app.includes("id: 'imported-file', label: 'Voix importée · nouveau fichier par projet'"));
  assert.ok(app.includes("if (selectedVoiceProvider === 'imported-file') {"));
  assert.ok(app.includes("selectedVoiceProvider !== 'imported-file' && <details className=\"voice-import-menu\">"));
  assert.ok(app.includes("voiceReady ? 'Remplacer la voix off' : 'Importer une voix off'"));
  assert.ok(app.includes("defaultVoiceProvider === 'imported-file' && <p>La méthode « Voix importée »"));
  assert.ok(app.includes("const [defaultVoiceProvider, setDefaultVoiceProvider] = useState('imported-file')"));
  assert.ok(app.includes('const voiceDefaultMigrationComplete = saved?.voiceDefaultMigrationVersion === 1'));
  assert.ok(app.includes('voiceDefaultMigrationVersion: 1'));
});
