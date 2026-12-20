import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const required = [
  'index.html', 'game.js', 'style.css', 'playgama-bridge-config.json',
  'audio/menu_music_loop.ogg', 'audio/sfx-command.ogg', 'audio/sfx-turn-end.ogg',
  'audio/sfx-select.ogg', 'audio/sfx-attack.ogg', 'audio/CREDITS.md'
];
for (const file of required) {
  const full = path.join(root, file);
  assert.ok(fs.existsSync(full), 'Missing required file: ' + file);
  if (file.endsWith('.ogg')) assert.ok(fs.statSync(full).size > 1000, 'Audio file too small: ' + file);
}
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const game = fs.readFileSync(path.join(root, 'game.js'), 'utf8');
const config = JSON.parse(fs.readFileSync(path.join(root, 'playgama-bridge-config.json'), 'utf8'));
assert.ok(html.includes('bridge.playgama.com/v2/stable/playgama-bridge.js'), 'Official Playgama Bridge loader missing');
assert.ok(html.includes('game.js'), 'Game script missing from index.html');
assert.ok(game.includes('auto_rickshaw_city_rush_save'), 'Bridge save key missing');
assert.ok(game.includes('showInterstitial'), 'Interstitial integration missing');
assert.ok(game.includes('showRewarded'), 'Rewarded integration missing');
assert.ok(!/\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/i.test(game), 'Direct browser storage is not allowed');
assert.ok(config && typeof config === 'object', 'Bridge config must be valid JSON');
console.log('Validation passed: required files, bundled audio, Bridge integration and save policy.');
