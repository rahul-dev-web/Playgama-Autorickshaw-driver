import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const required = [
  'index.html', 'game.js', 'style.css', 'playgama-bridge-config.json',
  'audio/menu_music_loop.ogg', 'audio/sfx-command.ogg', 'audio/sfx-turn-end.ogg',
  'audio/sfx-select.ogg', 'audio/sfx-attack.ogg', 'audio/CREDITS.md', 'art/auto.svg'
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
assert.ok(html.includes('art/auto.svg'), 'Custom rickshaw art missing from the menu');
assert.ok(!html.includes('🛺'), 'Rickshaw emoji must not replace the designed vehicle artwork');
assert.ok(game.includes('auto_rickshaw_city_rush_save'), 'Bridge save key missing');
assert.ok(game.includes('showInterstitial'), 'Interstitial integration missing');
assert.ok(game.includes('showRewarded'), 'Rewarded integration missing');
assert.ok(!/\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/i.test(game), 'Direct browser storage is not allowed');
assert.ok(config && typeof config === 'object', 'Bridge config must be valid JSON');
assert.ok(!/\btemple\b/i.test(game), 'Religious place reference remains in game text');
assert.ok(!/key\s*===\s*['"]escape['"]/i.test(game), 'Escape key must not be captured');
assert.ok(!game.includes('game.saveTimer'), 'Redundant periodic cloud saving remains');
assert.ok(game.includes('ctx.rotate(-player.angle)'), 'Player-up rotating minimap rotation is missing');
assert.ok(game.includes('const visibleWorld = 1200'), 'Player-up minimap zoom scale is missing');
assert.ok(game.includes('function isBuildingBlocked'), 'Solid building collision is missing');
assert.ok(game.includes('halfVehicleWidth') && game.includes('halfVehicleLength') && game.includes('localX') && game.includes('localY'), 'Rotated vehicle/building collision geometry is incomplete');
assert.ok(game.includes('Math.max(150, 185 - (game.level - 1) * 2)'), 'Beginner shift timer was not increased');
assert.ok(game.includes('player.health - 10'), 'Traffic collision damage was not reduced');
console.log('Validation passed: required files, bundled audio, Bridge integration and save policy.');
