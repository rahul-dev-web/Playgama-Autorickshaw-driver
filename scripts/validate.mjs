import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const required = [
  'index.html', 'game.js', 'style.css', 'playgama-bridge-config.json',
  'art/auto.svg',
  'audio/CREDITS.md',
  'audio/menu_music_loop.ogg',
  'audio/sfx-attack.ogg',
  'audio/sfx-command.ogg',
  'audio/sfx-select.ogg',
  'audio/sfx-turn-end.ogg'
];
for (const file of required) {
  const full = path.join(root, file);
  assert.ok(fs.existsSync(full), 'Missing required file: ' + file);
  if (file.endsWith('.ogg')) assert.ok(fs.statSync(full).size > 1000, 'Audio file too small: ' + file);
}
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const game = fs.readFileSync(path.join(root, 'game.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const config = JSON.parse(fs.readFileSync(path.join(root, 'playgama-bridge-config.json'), 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

assert.equal(pkg.version, '1.4.3', 'Package version must be 1.4.3');
assert.ok(html.includes('bridge.playgama.com/v2/stable/playgama-bridge.js'), 'Official Playgama Bridge loader missing');
assert.ok(html.includes("bridge.gameVersion = '1.4.3'"), 'Bridge gameVersion must be set before initialize');
assert.ok(html.indexOf("bridge.gameVersion = '1.4.3'") < html.indexOf('bridge.initialize()'), 'Bridge version must be set before initialize');
assert.ok(html.includes('window.__playgamaBridgeInitPromise'), 'Bridge-first startup promise is missing');
assert.ok(html.includes("script.src = 'game.js'"), 'Game script must load after Bridge initialization');
assert.ok(!html.includes('defer src="game.js"'), 'Game JS must not load before Bridge initialization');
assert.ok(!html.includes('<canvas id="gameCanvas"'), 'Canvas must be created after Bridge initialization');
assert.ok(!html.includes('fullscreenButton'), 'Use the platform fullscreen control, not an in-game button');
assert.ok(html.includes('data-src="art/auto.svg"'), 'Hero art must be deferred until after Bridge initialization');
assert.ok(html.includes('One easy first ride') && html.includes('Three rides after that'), 'First-shift onboarding copy is missing');

assert.ok(game.includes('bridge.gameVersion = GAME_VERSION'), 'Bridge gameVersion fallback assignment missing');
assert.ok(game.includes('game_version: GAME_VERSION'), 'Custom telemetry version missing');
assert.ok(game.includes('game.passengers = game.level === 1 ? 1 : 3'), 'First shift must require one passenger');
assert.ok(game.includes('const trafficCount = game.level === 1 ? 5 : 12'), 'First shift traffic reduction is missing');
assert.ok(game.includes('pickup: { x: 930, y: 820, name: \'Market Gate\' }'), 'Short first-shift pickup is missing');
assert.ok(game.includes('drop: { x: 1220, y: 820, name: \'City Square\' }'), 'Short first-shift destination is missing');
assert.ok(game.includes("'TAP TO ' + action"), 'Touch action hint is missing');
assert.ok(game.includes("deviceType === 'mobile' || deviceType === 'tablet'"), 'Bridge device type must select touch controls');
assert.ok(game.includes("bridge.platform && bridge.platform.language"), 'Bridge platform language must be read');
assert.ok(game.includes("const supportedLanguages = ['en']"), 'Only declared English localization should be active');
assert.ok(game.includes('TUTORIAL_STEPS.touch') && game.includes('TUTORIAL_STEPS.desktop'), 'Device-specific tutorial copy is missing');
assert.ok(game.includes('function recordPerformanceFrame(frameTimeMs)'), 'Performance sampler is missing');
assert.ok(game.includes("trackEvent('performance_sample'"), 'Performance telemetry event is missing');
for (const field of ['target_fps','window_ms','active_ms','frame_count','fps_avg','fps_p10','frame_time_p50_ms','frame_time_p95_ms','frame_time_p99_ms','frame_time_max_ms','frames_over_50ms','frames_over_100ms','frames_over_250ms','frames_over_500ms','frames_over_1000ms','game_version']) {
  assert.ok(game.includes(field), 'Missing performance sample field: ' + field);
}
assert.ok(game.includes("game.rewardKind = success ? 'double_fare' : 'revive_retry'"), 'Failure retry reward placement missing');
assert.ok(game.includes('bridge.advertisement.showRewarded(placement)'), 'Optional rewarded retry handler missing');
assert.ok(game.includes('beginShift({ revived: true })'), 'Rewarded retry continuation missing');
assert.ok(game.includes('bonus_time_seconds: revived ? 45 : 0'), 'Retry bonus telemetry missing');
assert.ok(game.includes("GAME_READY: 'game_ready'"), 'Bridge game_ready message mapping missing');
assert.ok(game.includes("LEVEL_STARTED: 'level_started'"), 'Bridge level lifecycle message mapping missing');
assert.ok(!game.includes('GAMEPLAY_STARTED') && !game.includes('GAMEPLAY_STOPPED'), 'Unsupported lifecycle message names remain');
assert.ok(!game.includes("trackEvent('game_ready'") && !game.includes("trackEvent('interstitial_requested'") && !game.includes("trackEvent('rewarded_requested'"), 'Platform system events must not be duplicated in custom analytics');
assert.ok(game.includes("canvas.addEventListener('contextmenu'"), 'Canvas long-press context menu protection is missing');
assert.ok(game.includes('ctx.rotate(-player.angle)'), 'Player-up rotating minimap is missing');
assert.ok(game.includes('function getRoadAnchor(point)'), 'Road-network anchoring is missing');
assert.ok(game.includes('function buildNavigationRoute(from, to)'), 'Street-grid route calculation is missing');
assert.ok(game.includes('function drawNavigationRouteOnScreen(size, x, y, centerX, centerY, scale)'), 'Screen-space minimap GPS route rendering is missing');
assert.ok(game.includes("ctx.strokeStyle = '#39d9ff'"), 'High-contrast cyan route line is missing');
assert.ok(game.includes('ctx.lineWidth = 8;') && game.includes('ctx.lineWidth = 5;') && game.includes('ctx.lineWidth = 1.5;'), 'Minimap route must use explicit screen-space stroke widths');
assert.ok(game.includes('function drawOffscreenTargetIndicator(size, centerX, centerY, scale)'), 'Off-screen destination direction marker is missing');
assert.ok(!/fullscreenButton|requestGameFullscreen|toggleGameFullscreen|isGameFullscreen|updateFullscreenButton/.test(game), 'Custom fullscreen control logic must be removed');
assert.ok(game.includes("const GAME_VERSION = '1.4.3';"), 'Game version must be 1.4.2');
assert.ok(game.includes('clamp(targetDistance * 2.6, size * 2.6, size * 12)'), 'Dynamic close-range minimap zoom is missing');
assert.ok(game.includes('ui.navArrow.style.transform'), 'Destination direction arrow is missing');
assert.ok(game.includes('ui.navDistance.textContent'), 'Destination distance readout is missing');
assert.ok(game.includes('function buildStaticWorldCache'), 'Static city render cache is missing');
assert.ok(game.includes('function drawWorld(now)'), 'Main world renderer is missing');
assert.ok(game.includes('drawImage(staticWorldCanvas'), 'Cached world rendering is missing');
assert.ok(game.includes('tutorialComplete'), 'Tutorial completion persistence is missing');
assert.ok(game.includes("bridge.storage.get(['auto_rickshaw_city_rush_save'])"), 'Bridge storage array read is missing');
assert.ok(game.includes("bridge.storage.set(['auto_rickshaw_city_rush_save']"), 'Bridge storage array write is missing');
assert.ok(!/\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/i.test(game), 'Direct browser storage is not allowed');
assert.ok(!game.includes('interstitialWatchdog'), 'Game must rely on Bridge ad state, not a custom interstitial timer');
assert.ok(!/\btemple\b/i.test(game), 'Religious place reference remains in game text');
assert.ok(!/key\s*===\s*['"]escape['"]/i.test(game), 'Escape key must not be captured');

assert.ok(config && config.game && config.game.adaptToSafeArea === true, 'Safe-area config missing');
assert.ok(!Object.hasOwn(config.advertisement || {}, 'minimumDelayBetweenInterstitial'), 'Custom ad interval should be removed; use Bridge defaults');
assert.ok(!JSON.stringify(config).includes('initialDelay'), 'Legacy custom interstitial initial delay should be removed');
assert.ok(css.includes('.game-root') && css.includes('visibility: hidden'), 'Game root must remain hidden until Bridge startup completes');
assert.ok(css.includes('.nav-direction') && css.includes('.tutorial-hint'), 'Navigation/tutorial styling is missing');
assert.ok(css.includes('html.bridge-touch-device .touch-controls'), 'Bridge touch-device CSS is missing');
assert.ok(css.includes('html.bridge-desktop-device .touch-controls'), 'Bridge desktop-device CSS is missing');

console.log('Validation passed: Bridge-first boot, versioning, one-ride onboarding, rewarded retry, ad defaults, performance telemetry, storage, minimap, assets and package integrity.');

assert.ok(game.includes('Repaint the destination above the route'), 'Destination marker must remain legible above the GPS line');
