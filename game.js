/* Auto Rickshaw Driver: City Rush
 * Original HTML5 Canvas game. Playgama Bridge v2 is used for platform
 * lifecycle, cloud save, analytics messages and ads. Bridge Storage is the save path.
 */
(function () {
  'use strict';

  const GAME_VERSION = '1.4.1';
  const root = document.getElementById('gameRoot');
  const canvas = document.createElement('canvas');
  canvas.id = 'gameCanvas';
  canvas.width = 1280;
  canvas.height = 720;
  canvas.setAttribute('aria-label', 'Game area');
  root.insertBefore(canvas, root.firstChild);
  const ctx = canvas.getContext('2d', { alpha: false });
  const playerAutoArt = new Image();
  playerAutoArt.src = 'art/auto.svg';
  const heroAutoImage = document.querySelector('.hero-auto img');
  if (heroAutoImage) heroAutoImage.src = heroAutoImage.getAttribute('data-src') || 'art/auto.svg';
  const $ = (id) => document.getElementById(id);
  const ui = {
    hud: $('hud'), level: $('levelValue'), fare: $('fareValue'), coins: $('coinValue'),
    time: $('timeValue'), mission: $('missionText'), hint: $('missionHint'),
    pause: $('pauseButton'), sound: $('soundButton'), fullscreen: $('fullscreenButton'), missionIcon: $('missionIcon'),
    toast: $('toast'), start: $('startScreen'), pauseScreen: $('pauseScreen'),
    result: $('resultScreen'), rotate: $('rotateNotice'), controls: $('touchControls'),
    startButton: $('startButton'), resume: $('resumeButton'), restart: $('restartButton'),
    next: $('nextButton'), menu: $('menuButton'), resultTitle: $('resultTitle'),
    resultEyebrow: $('resultEyebrow'), resultDescription: $('resultDescription'),
    resultFare: $('resultFare'), resultPassengers: $('resultPassengers'),
    resultCoins: $('resultCoins'), resultBest: $('resultBest'),
    doubleFare: $('doubleFareButton'), rewardNote: $('rewardNote'),
    bestScore: $('bestScoreText'), interact: $('interactButton'),
    tutorialHint: $('tutorialHint'), tutorialText: $('tutorialText'), tutorialSkip: $('tutorialSkip'),
    navArrow: $('navArrow'), navDistance: $('navDistance')
  };

  const WORLD = { width: 2400, height: 2400, roads: [260, 820, 1380, 1940], roadWidth: 164 };
  const keys = { up: false, down: false, left: false, right: false };
  const player = { x: 820, y: 820, angle: 0, speed: 0, health: 100, invulnerable: 0 };
  const game = {
    state: 'menu', level: 1, time: 185, fare: 0, coins: 0,
    delivered: 0, shiftCoins: 0, target: null, phase: 'pickup',
    missionIndex: 0, passengers: 3, collisions: 0, cruise: false,
    elapsed: 0, toastTimer: 0, obstacleToastTimer: 0, adWait: false, adWaitStartedAt: 0, adOpenedAt: 0,
    firstMoveSent: false, shiftResultTracked: false, missionStartDistance: 0,
    tutorialActive: false, tutorialStep: -1,
    rewardPending: false, rewardGranted: false, rewardOriginalFare: 0,
    rewardKind: 'double_fare', reviveUsed: false, resultSuccess: false,
    lastFrame: 0, cameraX: 0, cameraY: 0, distance: 0
  };
  const save = { bestFare: 0, totalCoins: 0, bestLevel: 1, currentLevel: 1, completedShifts: 0, soundOn: true, tutorialComplete: false };
  let bridge = null;
  let bridgeReady = false;
  let audioAllowed = true;
  let touchDevice = false;
  let activeLanguage = 'en';
  let music = null;
  let soundOn = true;
  let lastToast = '';
  let resizeWidth = 0;
  let resizeHeight = 0;
  let staticWorldCanvas = null;
  let gameReadyScheduled = false;
  let gameReadySent = false;
  const pendingAnalyticsEvents = [];
  const performanceWindow = {
    startedAt: 0, activeMs: 0, frameTimes: [],
    over50: 0, over100: 0, over250: 0, over500: 0, over1000: 0
  };

  const pickupPoints = [
    { x: 820, y: 260, name: 'Market Gate' },
    { x: 1380, y: 820, name: 'Old Bus Stand' },
    { x: 1940, y: 1380, name: 'City Hospital' },
    { x: 260, y: 1380, name: 'Railway Road' },
    { x: 820, y: 1940, name: 'College Square' },
    { x: 1380, y: 260, name: 'Clock Tower' },
    { x: 1940, y: 820, name: 'River Market' },
    { x: 260, y: 820, name: 'South Market' }
  ];
  const dropPoints = [
    { x: 260, y: 1940, name: 'Railway Colony' },
    { x: 1940, y: 260, name: 'Lake View' },
    { x: 820, y: 1380, name: 'Central School' },
    { x: 1380, y: 1940, name: 'New Bazaar' },
    { x: 260, y: 260, name: 'East Avenue' },
    { x: 1940, y: 1940, name: 'Garden Avenue' },
    { x: 1380, y: 820, name: 'Bus Depot' },
    { x: 820, y: 820, name: 'City Square' }
  ];
  const missions = [];
  const traffic = [];
  const roadCoins = [];

  function money(value) {
    return '₹' + Math.max(0, Math.floor(value)).toLocaleString('en-IN');
  }
  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
  function distance(a, b) {
    const dx = a.x - b.x, dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function sendAnalyticsRecord(record) {
    if (!bridgeReady || !bridge || !bridge.analytics || typeof bridge.analytics.send !== 'function') return;
    try {
      bridge.analytics.send(record.name, record.data);
    } catch (error) {
      console.warn('Playgama analytics event failed:', record.name, error);
    }
  }
  function trackEvent(name, data) {
    const payload = Object.assign({
      game_version: GAME_VERSION,
      level: game.level
    }, data || {});
    const record = { name: name, data: payload };
    if (bridge && bridge.analytics && typeof bridge.analytics.send === 'function') {
      if (bridgeReady) sendAnalyticsRecord(record);
      else if (pendingAnalyticsEvents.length < 100) pendingAnalyticsEvents.push(record);
    }
  }
  function flushAnalyticsQueue() {
    if (!bridgeReady || !bridge || !bridge.analytics || typeof bridge.analytics.send !== 'function') return;
    while (pendingAnalyticsEvents.length) sendAnalyticsRecord(pendingAnalyticsEvents.shift());
  }
  const TUTORIAL_STEPS = {
    desktop: [
      'DRIVE: Hold W / ↑ to move. Use LEFT / RIGHT or A / D to steer.',
      'PICK UP: Follow the gold marker. Get close, then press E.',
      'DROP OFF: Follow the gold marker to the destination, then press E.',
      'NICE RIDE: Passenger delivered. Your first shift is complete!'
    ],
    touch: [
      'DRIVE: Hold GO to move. Use LEFT / RIGHT to steer.',
      'PICK UP: Follow the gold marker. Get close, then tap PICK UP.',
      'DROP OFF: Follow the gold marker to the destination, then tap DROP OFF.',
      'NICE RIDE: Passenger delivered. Your first shift is complete!'
    ]
  };
  function setTutorialStep(step) {
    if (!game.tutorialActive || !ui.tutorialHint || !ui.tutorialText) return;
    const nextStep = clamp(Math.floor(step), 0, TUTORIAL_STEPS.length - 1);
    if (game.tutorialStep === nextStep && !ui.tutorialHint.hidden) return;
    game.tutorialStep = nextStep;
    const steps = touchDevice ? TUTORIAL_STEPS.touch : TUTORIAL_STEPS.desktop;
    ui.tutorialText.textContent = steps[nextStep];
    ui.tutorialHint.hidden = false;
    trackEvent('tutorial_step', { step: nextStep + 1 });
  }
  function skipTutorial() {
    if (!game.tutorialActive) return;
    game.tutorialActive = false;
    save.tutorialComplete = true;
    if (ui.tutorialHint) ui.tutorialHint.hidden = true;
    trackEvent('tutorial_skipped', { level: game.level });
    saveProgress();
  }
  function rand(seed) {
    let x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }
  function showScreen(element) {
    [ui.start, ui.pauseScreen, ui.result].forEach((screen) => screen.classList.remove('screen-visible'));
    if (element) element.classList.add('screen-visible');
  }
  function toast(message) {
    lastToast = message;
    ui.toast.textContent = message;
    ui.toast.classList.add('show');
    game.toastTimer = 2;
  }
  function formatTime(seconds) {
    const total = Math.max(0, Math.ceil(seconds));
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  }
  function updateHud() {
    ui.level.textContent = String(game.level).padStart(2, '0');
    ui.fare.textContent = money(game.fare);
    ui.coins.textContent = String(save.totalCoins + game.shiftCoins);
    ui.time.textContent = formatTime(game.time);
    ui.time.style.color = game.time < 25 ? '#ff7770' : '';
    if (game.target) {
      const action = game.phase === 'pickup' ? 'PICK UP' : 'DROP OFF';
      const targetDistance = distance(player, game.target);
      const near = targetDistance < 92;
      const targetBearing = Math.atan2(game.target.x - player.x, player.y - game.target.y);
      const relativeBearing = Math.atan2(Math.sin(targetBearing - player.angle), Math.cos(targetBearing - player.angle));
      ui.navArrow.hidden = false;
      ui.navDistance.hidden = false;
      ui.navArrow.style.transform = 'rotate(' + (relativeBearing * 180 / Math.PI).toFixed(1) + 'deg)';
      ui.navDistance.textContent = targetDistance >= 1000
        ? (targetDistance / 1000).toFixed(1) + ' km'
        : Math.round(targetDistance) + ' m';
      ui.missionIcon.textContent = game.phase === 'pickup' ? '●' : '◆';
      ui.mission.textContent = game.phase === 'pickup'
        ? 'Find passenger at ' + game.target.name
        : 'Drop passenger at ' + game.target.name;
      ui.hint.textContent = near
        ? (touchDevice ? 'TAP TO ' + action : 'E / ' + action)
        : 'FOLLOW THE MARKER';
      ui.interact.textContent = game.phase === 'pickup' ? 'PICK UP' : 'DROP OFF';
      ui.interact.classList.toggle('ready', near);
      ui.interact.disabled = !near;
    } else {
      ui.mission.textContent = 'Complete your shift';
      ui.hint.textContent = '';
      ui.navArrow.hidden = true;
      ui.navDistance.hidden = true;
      ui.interact.textContent = 'PICK UP';
      ui.interact.disabled = true;
    }
  }
  function playSound(name, loop) {
    if (!soundOn || !audioAllowed) return null;
    try {
      const audio = new Audio('audio/' + name);
      audio.preload = 'auto';
      audio.loop = Boolean(loop);
      audio.volume = name.indexOf('menu') >= 0 ? 0.23 : 0.42;
      const promise = audio.play();
      if (promise && promise.catch) promise.catch(function () {});
      return audio;
    } catch (error) { return null; }
  }
  function playMusic() {
    if (!soundOn || !audioAllowed) return;
    if (!music) {
      music = new Audio('audio/menu_music_loop.ogg');
      music.loop = true;
      music.volume = 0.2;
      music.preload = 'auto';
    }
    const p = music.play();
    if (p && p.catch) p.catch(function () {});
  }
  function stopMusic() {
    if (music) music.pause();
  }
  function updateSoundButton() {
    ui.sound.textContent = soundOn ? '♫' : '♪';
    ui.sound.setAttribute('aria-label', soundOn ? 'Mute sound' : 'Enable sound');
  }
  function saveProgress() {
    save.soundOn = soundOn;
    if (!bridgeReady || !bridge || !bridge.storage) return Promise.resolve(false);
    const record = {
      bestFare: save.bestFare,
      totalCoins: save.totalCoins,
      bestLevel: save.bestLevel,
      currentLevel: save.currentLevel,
      completedShifts: save.completedShifts,
      soundOn: save.soundOn,
      tutorialComplete: save.tutorialComplete
    };
    return bridge.storage.set(['auto_rickshaw_city_rush_save'], [record])
      .then(function () { return true; })
      .catch(function () { return false; });
  }
  function loadProgress() {
    if (!bridgeReady || !bridge || !bridge.storage) return Promise.resolve();
    return bridge.storage.get(['auto_rickshaw_city_rush_save']).then(function (records) {
      const data = Array.isArray(records) ? records[0] : records;
      if (data && typeof data === 'object') {
        save.bestFare = Number(data.bestFare) || 0;
        save.totalCoins = Number(data.totalCoins) || 0;
        save.bestLevel = Number(data.bestLevel) || 1;
        save.currentLevel = Number(data.currentLevel) || save.bestLevel || 1;
        game.level = save.currentLevel;
        save.completedShifts = Number(data.completedShifts) || 0;
        if (typeof data.soundOn === 'boolean') soundOn = data.soundOn;
        if (typeof data.tutorialComplete === 'boolean') save.tutorialComplete = data.tutorialComplete;
      }
    }).catch(function () {});
  }
  function sendPlatformMessage(name, options) {
    if (!bridgeReady || !bridge || !bridge.platform || typeof bridge.platform.sendMessage !== 'function') return;
    const messages = {
      GAME_READY: 'game_ready',
      LEVEL_STARTED: 'level_started',
      LEVEL_COMPLETED: 'level_completed',
      LEVEL_FAILED: 'level_failed',
      LEVEL_PAUSED: 'level_paused',
      LEVEL_RESUMED: 'level_resumed'
    };
    const message = messages[name];
    if (!message) return;
    Promise.resolve(bridge.platform.sendMessage(message, options || {})).catch(function () {});
  }
  function platformInit() {
    bridge = window.bridge || window.playgamaBridge || null;
    if (!bridge || typeof bridge.initialize !== 'function') {
      bridgeReady = false;
      ui.bestScore.textContent = 'BEST SHIFT: ' + money(save.bestFare) + ' · PREVIEW MODE';
      return Promise.resolve();
    }
    try {
      if (!window.__playgamaBridgeInitialized) {
        bridge.gameVersion = GAME_VERSION;
        window.__playgamaBridgeInitPromise = window.__playgamaBridgeInitPromise || bridge.initialize();
      }
      const initializePromise = window.__playgamaBridgeInitPromise || Promise.resolve();
      if (typeof bridge.setGameLoadingProgress === 'function') bridge.setGameLoadingProgress(25);
      return Promise.resolve(initializePromise).then(function () {
        window.__playgamaBridgeInitialized = true;
        bridgeReady = true;
        audioAllowed = !bridge.platform || bridge.platform.isAudioEnabled !== false;
        const deviceType = String((bridge.device && bridge.device.type) || 'desktop').toLowerCase();
        touchDevice = deviceType === 'mobile' || deviceType === 'tablet';
        document.documentElement.classList.toggle('bridge-touch-device', touchDevice);
        document.documentElement.classList.toggle('bridge-desktop-device', !touchDevice);
        const requestedLanguage = String((bridge.platform && bridge.platform.language) || 'en').toLowerCase().split(/[-_]/)[0];
        const supportedLanguages = ['en'];
        activeLanguage = supportedLanguages.indexOf(requestedLanguage) >= 0 ? requestedLanguage : 'en';
        document.documentElement.lang = activeLanguage;
        if (typeof bridge.setGameLoadingProgress === 'function') bridge.setGameLoadingProgress(65);
        if (bridge.EVENT_NAME && typeof bridge.on === 'function') {
          bridge.on(bridge.EVENT_NAME.PAUSE_STATE_CHANGED, function (paused) {
            if (paused === true || paused === 'paused') {
              if (game.state === 'playing') pauseGame(true);
            } else if ((paused === false || paused === 'resumed') && game.state === 'paused' && !document.hidden) {
              resumeGame(true);
            }
          });
          bridge.on(bridge.EVENT_NAME.AUDIO_STATE_CHANGED, function (enabled) {
            audioAllowed = enabled !== false;
            if (!audioAllowed) stopMusic();
            else if (game.state === 'playing') playMusic();
          });
          bridge.on(bridge.EVENT_NAME.INTERSTITIAL_STATE_CHANGED, function (state) {
            if (state === 'opened') {
              game.adOpenedAt = Date.now();
            } else if (state === 'closed' || state === 'failed') {
              completeInterstitial(state);
            }
          });
          bridge.on(bridge.EVENT_NAME.REWARDED_STATE_CHANGED, function (state) {
            if (!game.rewardPending) return;
            const placement = game.rewardKind || 'double_fare';
            if (state === 'opened') {
              return;
            }
            if (state === 'rewarded' && !game.rewardGranted) {
              trackEvent('rewarded_granted', {
                reward_type: placement,
                bonus_time_seconds: placement === 'revive_retry' ? 45 : 0,
                level: game.level
              });
              game.rewardGranted = true;
              if (placement === 'double_fare') {
                const bonus = game.rewardOriginalFare;
                game.fare += bonus;
                ui.resultFare.textContent = money(game.fare);
                ui.rewardNote.textContent = 'Reward received. Your fare has been doubled!';
                ui.doubleFare.disabled = true;
                save.bestFare = Math.max(save.bestFare, game.fare);
                saveProgress();
                toast('DOUBLE FARE! +' + money(bonus));
              }
              return;
            }
            if (state === 'closed' || state === 'failed') {
              game.rewardPending = false;
              if (placement === 'revive_retry' && state === 'closed' && game.rewardGranted) {
                game.reviveUsed = true;
                game.rewardGranted = false;
                game.rewardKind = 'double_fare';
                game.rewardOriginalFare = 0;
                showScreen(null);
                toast('RETRY UNLOCKED — AUTO REPAIRED +45 SEC');
                beginShift({ revived: true });
              } else if (!game.rewardGranted) {
                ui.rewardNote.textContent = placement === 'revive_retry'
                  ? 'No retry reward this time. You can try the shift again.'
                  : 'No reward this time. Your original fare is safe.';
                ui.doubleFare.disabled = false;
              } else {
                ui.doubleFare.disabled = true;
              }
            }
          });
        }
        return loadProgress();
      }).then(function () {
        if (typeof bridge.setGameLoadingProgress === 'function') bridge.setGameLoadingProgress(90);
      }).catch(function (error) {
        console.warn('Playgama Bridge initialization failed.', error);
        bridgeReady = false;
        throw error;
      });
    } catch (error) {
      bridgeReady = false;
      return Promise.reject(error);
    }
  }
  function createTraffic() {
    traffic.length = 0;
    const colors = ['#f2c84f', '#d85f4b', '#5b9ed8', '#e9eee5', '#9b7bca', '#d3a66e'];
    const trafficCount = game.level === 1 ? 5 : 12;
    for (let i = 0; i < trafficCount; i++) {
      const vertical = i % 2 === 0;
      const road = WORLD.roads[(i * 3 + 1) % WORLD.roads.length];
      traffic.push({
        vertical: vertical,
        lane: road + (i % 4 < 2 ? -39 : 39),
        x: vertical ? road + (i % 4 < 2 ? -39 : 39) : -260 + rand(i + 7) * 2860,
        y: vertical ? -260 + rand(i + 2) * 2860 : road + (i % 4 < 2 ? -39 : 39),
        dir: i % 4 < 2 ? 1 : -1,
        speed: game.level === 1 ? 46 + rand(i + 21) * 22 : 58 + rand(i + 21) * (24 + Math.min(game.level, 10) * 2),
        color: colors[i % colors.length],
        hitCooldown: 0
      });
    }
  }
  function createCoins() {
    roadCoins.length = 0;
    for (let i = 0; i < 30; i++) {
      const vertical = i % 2 === 0;
      const road = WORLD.roads[(i * 5 + 2) % WORLD.roads.length];
      roadCoins.push({
        x: vertical ? road + (i % 4 < 2 ? -65 : 65) : 160 + rand(i + 45) * 2060,
        y: vertical ? 160 + rand(i + 19) * 2060 : road + (i % 4 < 2 ? -65 : 65),
        taken: false,
        phase: rand(i + 90) * Math.PI * 2
      });
    }
  }
  function beginShift(options) {
    const revived = Boolean(options && options.revived);
    if (!revived) game.reviveUsed = false;
    game.level = Math.max(1, save.currentLevel || game.level);
    game.state = 'playing';
    game.passengers = game.level === 1 ? 1 : 3;
    game.time = (game.level === 1 ? 220 : Math.max(150, 185 - (game.level - 1) * 2)) + (revived ? 45 : 0);
    game.fare = 0;
    game.delivered = 0;
    game.shiftCoins = 0;
    game.collisions = 0;
    game.cruise = false;
    game.elapsed = 0;
    game.distance = 0;
    game.firstMoveSent = false;
    game.shiftResultTracked = false;
    game.missionStartDistance = 0;
    game.missionIndex = 0;
    player.x = 820;
    player.y = 820;
    player.angle = 0;
    player.speed = 0;
    player.health = 100;
    player.invulnerable = 0;
    keys.up = keys.down = keys.left = keys.right = false;
    missions.length = 0;
    if (game.level === 1) {
      // One short, predictable L-shaped route gives new players an achievable first win.
      missions.push({
        pickup: { x: 930, y: 820, name: 'Market Gate' },
        drop: { x: 1220, y: 820, name: 'City Square' },
        baseFare: 145
      });
    } else {
      for (let i = 0; i < game.passengers; i++) {
        const pickup = pickupPoints[(game.level * 2 + i * 3) % pickupPoints.length];
        let drop = dropPoints[(game.level + i * 2 + 2) % dropPoints.length];
        if (distance(pickup, drop) < 400) drop = dropPoints[(game.level + i * 2 + 5) % dropPoints.length];
        missions.push({ pickup: pickup, drop: drop, baseFare: 120 + game.level * 18 + i * 15 });
      }
    }
    createTraffic();
    createCoins();
    game.phase = 'pickup';
    game.target = missions[0].pickup;
    game.tutorialActive = game.level === 1 && !save.tutorialComplete;
    game.tutorialStep = -1;
    if (ui.tutorialHint) ui.tutorialHint.hidden = true;
    if (game.tutorialActive) {
      trackEvent('tutorial_started', { level: game.level });
      setTutorialStep(0);
    }
    showScreen(null);
    ui.pause.hidden = false;
    ui.hud.style.visibility = '';
    ui.mission.style.visibility = '';
    updateHud();
    trackEvent('shift_started', {
      required_deliveries: game.passengers,
      timer_seconds: game.time,
      traffic_count: traffic.length,
      first_shift: game.level === 1,
      rewarded_retry: revived,
      bonus_time_seconds: revived ? 45 : 0
    });
    sendPlatformMessage('LEVEL_STARTED', { level: String(game.level) });
    playMusic();
    toast('SHIFT ' + game.level + ' STARTED — FIND YOUR FIRST PASSENGER');
    saveProgress();
  }
  function isGameFullscreen() {
    return document.fullscreenElement === root || document.webkitFullscreenElement === root;
  }
  function updateFullscreenButton() {
    if (!ui.fullscreen) return;
    const active = isGameFullscreen();
    ui.fullscreen.textContent = active ? '⤢' : '⛶';
    ui.fullscreen.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Enter fullscreen');
    ui.fullscreen.title = active ? 'Exit fullscreen' : 'Fullscreen';
  }
  function requestGameFullscreen() {
    if (isGameFullscreen()) return Promise.resolve(true);
    const request = root.requestFullscreen || root.webkitRequestFullscreen;
    if (!request) {
      toast('FULLSCREEN IS NOT SUPPORTED BY THIS BROWSER');
      return Promise.resolve(false);
    }
    try {
      const result = request.call(root, { navigationUI: 'hide' });
      return Promise.resolve(result).then(function () {
        updateFullscreenButton();
        return true;
      }).catch(function () {
        toast('TAP THE FULLSCREEN BUTTON TO TRY AGAIN');
        return false;
      });
    } catch (error) {
      toast('TAP THE FULLSCREEN BUTTON TO TRY AGAIN');
      return Promise.resolve(false);
    }
  }
  function toggleGameFullscreen() {
    if (isGameFullscreen()) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) {
        try { Promise.resolve(exit.call(document)).catch(function () {}); } catch (error) {}
      }
      return;
    }
    requestGameFullscreen();
  }
  function startShift() {
    requestGameFullscreen();
    playSound('sfx-select.ogg');
    if (!bridgeReady) return beginShift();
    loadProgress().finally(beginShift);
  }
  function pauseGame(fromPlatform) {
    if (game.state !== 'playing') return;
    game.state = 'paused';
    game.lastFrame = 0;
    keys.up = keys.down = keys.left = keys.right = false;
    showScreen(ui.pauseScreen);
    stopMusic();
    sendPlatformMessage('LEVEL_PAUSED', { level: String(game.level) });
    if (!fromPlatform) saveProgress();
  }
  function resumeGame(fromPlatform) {
    if (game.state !== 'paused') return;
    game.state = 'playing';
    game.lastFrame = 0;
    showScreen(null);
    playMusic();
    sendPlatformMessage('LEVEL_RESUMED', { level: String(game.level) });
    if (!fromPlatform) saveProgress();
  }
  function finishShift(success, reason) {
    if (game.state !== 'playing') return;
    game.state = 'result';
    game.resultSuccess = success;
    keys.up = keys.down = keys.left = keys.right = false;
    stopMusic();
    sendPlatformMessage(success ? 'LEVEL_COMPLETED' : 'LEVEL_FAILED', { level: String(game.level) });
    if (!game.shiftResultTracked) {
      game.shiftResultTracked = true;
      trackEvent(success ? 'shift_completed' : 'shift_failed', {
        reason: reason || (success ? 'complete' : 'unknown'),
        elapsed_seconds: Math.round(game.elapsed),
        remaining_time_seconds: Math.max(0, Math.round(game.time)),
        passengers_delivered: game.delivered,
        passengers_required: game.passengers,
        collisions: game.collisions,
        auto_health: player.health,
        distance_units: Math.round(game.distance),
        fare: game.fare,
        coins: game.shiftCoins
      });
    }
    if (success && game.level === 1) {
      if (game.tutorialActive) trackEvent('tutorial_completed', { level: game.level });
      game.tutorialActive = false;
      save.tutorialComplete = true;
    }
    if (ui.tutorialHint) ui.tutorialHint.hidden = true;
    if (success) {
      save.completedShifts += 1;
      save.bestLevel = Math.max(save.bestLevel, game.level);
      save.currentLevel = game.level + 1;
    } else {
      save.currentLevel = game.level;
    }
    save.bestFare = Math.max(save.bestFare, game.fare);
    save.totalCoins += game.shiftCoins;
    ui.resultEyebrow.textContent = success ? 'SHIFT COMPLETE' : 'SHIFT OVER';
    ui.resultTitle.textContent = success ? 'NICE DRIVING!' : 'TOUGH RIDE!';
    ui.resultDescription.textContent = success
      ? (game.level === 1
        ? 'First shift cleared! Next: three rides, bigger fares and busier roads.'
        : 'Shift cleared! Your best level is now ' + save.bestLevel + '. The next shift brings bigger fares and tougher traffic.')
      : (reason === 'time' ? 'The meter ran out. Take a breath and try again.' : 'Too many bumps. The next shift is yours to win.');
    ui.resultFare.textContent = money(game.fare);
    ui.resultPassengers.textContent = game.delivered + ' / ' + game.passengers;
    ui.resultCoins.textContent = String(game.shiftCoins);
    ui.resultBest.textContent = money(save.bestFare);
    ui.doubleFare.disabled = true;
    game.rewardPending = false;
    game.rewardGranted = false;
    game.rewardOriginalFare = game.fare;
    game.rewardKind = success ? 'double_fare' : 'revive_retry';
    const rewardedSupported = bridgeReady && bridge.advertisement && bridge.advertisement.isRewardedSupported;
    if (rewardedSupported && success) {
      ui.doubleFare.hidden = false;
      ui.doubleFare.textContent = '▶ WATCH AD · DOUBLE FARE';
      ui.doubleFare.disabled = false;
      ui.rewardNote.textContent = 'Optional reward. Your earnings are safe either way.';
    } else if (rewardedSupported && !success && !game.reviveUsed) {
      ui.doubleFare.hidden = false;
      ui.doubleFare.textContent = '▶ WATCH AD · REPAIR +45 SEC';
      ui.doubleFare.disabled = false;
      ui.rewardNote.textContent = 'Optional retry: watch an ad to repair your auto and restart with 45 extra seconds.';
    } else {
      ui.doubleFare.hidden = true;
      ui.rewardNote.textContent = game.reviveUsed
        ? 'Your rewarded retry has already been used for this attempt.'
        : 'No rewarded ad is available right now.';
    }
    ui.next.textContent = success ? 'NEXT SHIFT ↗' : 'TRY AGAIN ↗';
    ui.bestScore.textContent = 'BEST SHIFT: ' + money(save.bestFare);
    if (bridgeReady && bridge.advertisement && bridge.advertisement.isInterstitialSupported &&
        typeof bridge.advertisement.preloadInterstitial === 'function') {
      try {
        bridge.advertisement.preloadInterstitial('between_shifts');
        trackEvent('interstitial_preload_requested', { placement: 'between_shifts' });
      } catch (error) {
        trackEvent('interstitial_preload_failed', { placement: 'between_shifts' });
      }
    }
    showScreen(ui.result);
    saveProgress();
  }
  function completeInterstitial(status) {
    if (!game.adWait) return;
    game.adWait = false;
    game.adOpenedAt = 0;
    game.adWaitStartedAt = 0;
    ui.next.disabled = false;
    beginShift();
  }
  function advanceShift() {
    if (game.adWait) return;
    // finishShift stores the next level on success, or the same level on failure.
    game.level = Math.max(1, save.currentLevel || game.level);
    if (bridgeReady && bridge.advertisement && bridge.advertisement.isInterstitialSupported) {
      game.adWait = true;
      game.adWaitStartedAt = Date.now();
      ui.next.disabled = true;
        try {
        bridge.advertisement.showInterstitial('between_shifts');
        // The Bridge owns ad frequency; an early request is reported as "failed".
        if (bridge.advertisement.interstitialState === 'failed') completeInterstitial('failed');
        return;
      } catch (error) {
        completeInterstitial('failed');
        return;
      }
    }
    beginShift();
  }
  function interact() {
    if (game.state !== 'playing' || !game.target) return;
    if (distance(player, game.target) > 92) {
      toast('GET CLOSER TO THE ' + (game.phase === 'pickup' ? 'PASSENGER' : 'DESTINATION'));
      return;
    }
    if (game.phase === 'pickup') {
      const pickupName = game.target.name;
      game.phase = 'drop';
      game.target = missions[game.missionIndex].drop;
      game.missionStartDistance = game.distance;
      trackEvent('passenger_pickup', {
        mission_number: game.missionIndex + 1,
        pickup: pickupName,
        drop: game.target.name,
        elapsed_seconds: Math.round(game.elapsed)
      });
      if (game.tutorialActive && game.tutorialStep < 2) setTutorialStep(2);
      playSound('sfx-command.ogg');
      toast('PASSENGER ON BOARD — DRIVE TO ' + game.target.name.toUpperCase());
    } else {
      const mission = missions[game.missionIndex];
      const timeBonus = Math.round(clamp((game.time - 90) * 0.2, 0, 20));
      const tip = Math.round(Math.max(0, player.health / 10));
      const earned = mission.baseFare + timeBonus + tip;
      game.fare += earned;
      game.delivered += 1;
      trackEvent('passenger_delivered', {
        mission_number: game.missionIndex + 1,
        destination: game.target.name,
        fare_earned: earned,
        total_fare: game.fare,
        remaining_time_seconds: Math.max(0, Math.round(game.time)),
        auto_health: player.health,
        collisions: game.collisions,
        trip_distance_units: Math.round(game.distance - game.missionStartDistance)
      });
      game.missionIndex += 1;
      if (game.tutorialActive && game.delivered === 1) setTutorialStep(3);
      playSound('sfx-turn-end.ogg');
      toast('RIDE COMPLETE! +' + money(earned));
      if (game.delivered >= game.passengers) {
        game.target = null;
        updateHud();
        setTimeout(function () {
          if (game.state === 'playing') finishShift(true, 'complete');
        }, 650);
        return;
      }
      game.phase = 'pickup';
      game.target = missions[game.missionIndex].pickup;
    }
    updateHud();
  }
  function handleRewardedAd() {
    if (!bridgeReady || !bridge.advertisement || !bridge.advertisement.isRewardedSupported || game.rewardPending || game.rewardGranted) return;
    const placement = game.rewardKind || 'double_fare';
    if (placement === 'revive_retry' && (game.state !== 'result' || game.reviveUsed)) return;
    if (placement === 'double_fare' && game.state !== 'result') return;
    game.rewardPending = true;
    game.rewardOriginalFare = placement === 'double_fare' ? game.fare : 0;
    ui.doubleFare.disabled = true;
    ui.rewardNote.textContent = placement === 'revive_retry'
      ? 'Waiting for the repair and retry reward...'
      : 'Waiting for the reward ad...';
    try {
      bridge.advertisement.showRewarded(placement);
    } catch (error) {
      game.rewardPending = false;
      ui.doubleFare.disabled = false;
      ui.rewardNote.textContent = 'The reward video is unavailable right now.';
    }
  }
  function isOnRoad(x, y) {
    const nearVertical = WORLD.roads.some((road) => Math.abs(x - road) < WORLD.roadWidth / 2 + 8);
    const nearHorizontal = WORLD.roads.some((road) => Math.abs(y - road) < WORLD.roadWidth / 2 + 8);
    return nearVertical || nearHorizontal;
  }
  function update(dt) {
    if (game.state !== 'playing') return;
    game.elapsed += dt;
    game.time -= dt;
    player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (game.toastTimer > 0) {
      game.toastTimer -= dt;
      if (game.toastTimer <= 0) ui.toast.classList.remove('show');
    }
    if (game.obstacleToastTimer > 0) game.obstacleToastTimer -= dt;

    let accelerating = keys.up || game.cruise;
    if (accelerating) player.speed += 235 * dt;
    if (keys.down) player.speed -= 310 * dt;
    if (!accelerating && !keys.down) player.speed *= Math.pow(0.986, dt * 60);
    const onRoad = isOnRoad(player.x, player.y);
    const maxSpeed = onRoad ? 300 : 92;
    player.speed = clamp(player.speed, -80, maxSpeed);
    const steer = (keys.left ? -1 : 0) + (keys.right ? 1 : 0);
    const speedRatio = Math.min(1, Math.abs(player.speed) / 100);
    player.angle += steer * (1.45 + speedRatio * 1.1) * dt * (player.speed < -5 ? -1 : 1);
    const oldX = player.x, oldY = player.y;
    const nextX = clamp(player.x + Math.sin(player.angle) * player.speed * dt, 80, WORLD.width - 80);
    const nextY = clamp(player.y - Math.cos(player.angle) * player.speed * dt, 80, WORLD.height - 80);
    if (!isBuildingBlocked(nextX, nextY, player.angle)) {
      player.x = nextX;
      player.y = nextY;
    } else {
      // Slide along a building edge when one axis remains clear; never pass through a building.
      if (!isBuildingBlocked(nextX, player.y, player.angle)) player.x = nextX;
      if (!isBuildingBlocked(player.x, nextY, player.angle)) player.y = nextY;
      player.speed *= -0.08;
      if (game.obstacleToastTimer <= 0) {
        toast('BUILDING BLOCKS THE WAY — DRIVE AROUND IT');
        game.obstacleToastTimer = 1.8;
      }
    }
    game.distance += Math.abs(player.x - oldX) + Math.abs(player.y - oldY);
    if (!game.firstMoveSent && game.distance >= 35) {
      game.firstMoveSent = true;
      trackEvent('first_move', {
        elapsed_seconds: Math.round(game.elapsed),
        distance_units: Math.round(game.distance),
        on_road: onRoad
      });
      if (game.tutorialActive && game.tutorialStep === 0) setTutorialStep(1);
    }

    traffic.forEach((car) => {
      if (car.vertical) {
        car.y += car.speed * car.dir * dt;
        if (car.y > WORLD.height + 180) car.y = -180;
        if (car.y < -180) car.y = WORLD.height + 180;
      } else {
        car.x += car.speed * car.dir * dt;
        if (car.x > WORLD.width + 180) car.x = -180;
        if (car.x < -180) car.x = WORLD.width + 180;
      }
      car.hitCooldown = Math.max(0, car.hitCooldown - dt);
      if (car.hitCooldown <= 0 && player.invulnerable <= 0 && Math.hypot(player.x - car.x, player.y - car.y) < 54) {
        player.speed *= -0.28;
        const collisionDamage = game.level === 1 ? 6 : 10;
        player.health = Math.max(0, player.health - collisionDamage);
        player.invulnerable = game.level === 1 ? 2.2 : 1.5;
        car.hitCooldown = 1.8;
        game.collisions += 1;
        playSound('sfx-attack.ogg');
        toast('TRAFFIC BUMP! HEALTH ' + player.health + '%');
      }
    });
    roadCoins.forEach((coin) => {
      if (!coin.taken && Math.hypot(player.x - coin.x, player.y - coin.y) < 34) {
        coin.taken = true;
        game.shiftCoins += 1;
        playSound('sfx-select.ogg');
      }
    });
    updateHud();
    if (game.time <= 0) finishShift(false, 'time');
    else if (player.health <= 0) finishShift(false, 'health');
  }

  function roundedRect(c, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + radius, y);
    c.arcTo(x + w, y, x + w, y + h, radius);
    c.arcTo(x + w, y + h, x, y + h, radius);
    c.arcTo(x, y + h, x, y, radius);
    c.arcTo(x, y, x + w, y, radius);
    c.closePath();
  }
  function drawBuilding(x, y, seed, targetContext) {
    const c = targetContext || ctx;
    const palette = ['#d5ad7c', '#b98f72', '#d8c19a', '#9aaf9b', '#c5a0a0', '#c5b08c'];
    const width = 210 + rand(seed + 3) * 100;
    const height = 160 + rand(seed + 5) * 105;
    const color = palette[Math.floor(rand(seed + 7) * palette.length)];
    c.fillStyle = 'rgba(10,20,18,.17)';
    roundedRect(c, x + 8, y + 10, width, height, 10);
    c.fill();
    c.fillStyle = color;
    roundedRect(c, x, y, width, height, 9);
    c.fill();
    c.fillStyle = 'rgba(65,55,43,.16)';
    c.fillRect(x + 12, y + 12, width - 24, 9);
    c.fillStyle = '#655b4d';
    c.fillRect(x + 18, y + height - 35, width - 36, 24);
    c.fillStyle = '#f1d994';
    for (let wx = x + 24; wx < x + width - 30; wx += 48) {
      c.fillRect(wx, y + 42, 25, 34);
      c.fillStyle = '#7f9a94';
      c.fillRect(wx + 3, y + 45, 19, 28);
      c.fillStyle = '#f1d994';
      c.fillRect(wx, y + height - 81, 25, 32);
    }
    c.fillStyle = '#e9ce83';
    c.font = 'bold 13px system-ui';
    c.fillText(['TEA', 'BAZAAR', 'MOBILE', 'PHARMACY', 'SWEETS'][Math.floor(rand(seed + 9) * 5)], x + 20, y + height - 19);
    c.fillStyle = 'rgba(255,255,255,.22)';
    c.fillRect(x + width - 30, y + 15, 9, height - 55);
  }

  function getBuildingLayout(gx, gy) {
    const left = WORLD.roads[gx - 1] + 90;
    const right = WORLD.roads[gx] - 90;
    const top = WORLD.roads[gy - 1] + 90;
    const bottom = WORLD.roads[gy] - 90;
    const seed = gx * 41 + gy * 17 + 9;
    const x = left + 22 + rand(gx * 23 + gy * 7) * 12;
    const y = top + 18 + rand(gx * 19 + gy * 13) * 15;
    return {
      gx: gx, gy: gy, seed: seed, x: x, y: y,
      width: 210 + rand(seed + 3) * 100,
      height: 160 + rand(seed + 5) * 105,
      right: right, bottom: bottom
    };
  }
  const buildingLayouts = [];
  for (let gx = 1; gx < WORLD.roads.length; gx++) {
    for (let gy = 1; gy < WORLD.roads.length; gy++) {
      buildingLayouts.push(getBuildingLayout(gx, gy));
    }
  }
  function isBuildingBlocked(x, y, angle) {
    // Match the collision footprint to the rotated rickshaw artwork, with a small safety margin.
    const halfVehicleWidth = 31;
    const halfVehicleLength = 44;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const absCos = Math.abs(cos);
    const absSin = Math.abs(sin);
    return buildingLayouts.some(function (building) {
      const centerX = building.x + building.width / 2;
      const centerY = building.y + building.height / 2;
      const halfBuildingWidth = building.width / 2;
      const halfBuildingHeight = building.height / 2;
      const dx = x - centerX;
      const dy = y - centerY;

      // Broad-phase world-axis checks.
      const vehicleRadiusX = halfVehicleWidth * absCos + halfVehicleLength * absSin;
      const vehicleRadiusY = halfVehicleWidth * absSin + halfVehicleLength * absCos;
      if (Math.abs(dx) > halfBuildingWidth + vehicleRadiusX ||
          Math.abs(dy) > halfBuildingHeight + vehicleRadiusY) return false;

      // Separating-axis checks along the rickshaw's local axes.
      const localX = dx * cos + dy * sin;
      const localY = -dx * sin + dy * cos;
      const buildingRadiusX = halfBuildingWidth * absCos + halfBuildingHeight * absSin;
      const buildingRadiusY = halfBuildingWidth * absSin + halfBuildingHeight * absCos;
      return Math.abs(localX) <= halfVehicleWidth + buildingRadiusX &&
        Math.abs(localY) <= halfVehicleLength + buildingRadiusY;
    });
  }

  function drawTree(x, y, seed, targetContext) {
    const c = targetContext || ctx;
    c.fillStyle = 'rgba(5,20,15,.18)';
    c.beginPath(); c.ellipse(x + 5, y + 9, 24, 14, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#755c40'; c.fillRect(x - 4, y - 5, 8, 28);
    c.fillStyle = ['#397d56', '#4c8c5a', '#347451'][Math.floor(rand(seed) * 3)];
    c.beginPath(); c.arc(x, y - 12, 23, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,.1)';
    c.beginPath(); c.arc(x - 7, y - 20, 9, 0, Math.PI * 2); c.fill();
  }
  function drawRoads(targetContext) {
    const c = targetContext || ctx;
    c.fillStyle = '#65836a';
    c.fillRect(0, 0, WORLD.width, WORLD.height);
    buildingLayouts.forEach(function (building) {
      drawBuilding(building.x, building.y, building.seed, c);
      drawTree(building.right - 38, building.y + 55, building.gx * 17 + building.gy * 3 + 23, c);
      drawTree(building.x + 25, building.bottom - 28, building.gx * 11 + building.gy * 29 + 7, c);
    });
    c.fillStyle = '#343f42';
    WORLD.roads.forEach((road) => {
      c.fillRect(road - WORLD.roadWidth / 2, 0, WORLD.roadWidth, WORLD.height);
      c.fillRect(0, road - WORLD.roadWidth / 2, WORLD.width, WORLD.roadWidth);
    });
    c.fillStyle = '#465255';
    WORLD.roads.forEach((road) => {
      c.fillRect(road - WORLD.roadWidth / 2, 0, 8, WORLD.height);
      c.fillRect(road + WORLD.roadWidth / 2 - 8, 0, 8, WORLD.height);
      c.fillRect(0, road - WORLD.roadWidth / 2, WORLD.width, 8);
      c.fillRect(0, road + WORLD.roadWidth / 2 - 8, WORLD.width, 8);
    });
    c.strokeStyle = 'rgba(247,220,133,.75)';
    c.lineWidth = 3;
    c.setLineDash([24, 24]);
    WORLD.roads.forEach((road) => {
      c.beginPath(); c.moveTo(road, 0); c.lineTo(road, WORLD.height); c.stroke();
      c.beginPath(); c.moveTo(0, road); c.lineTo(WORLD.width, road); c.stroke();
    });
    c.setLineDash([]);
    WORLD.roads.forEach((x) => WORLD.roads.forEach((y) => {
      c.fillStyle = 'rgba(247,247,225,.57)';
      for (let i = -3; i <= 3; i++) {
        c.fillRect(x - 83 + i * 19, y - 78, 11, 3);
        c.fillRect(x - 83 + i * 19, y + 75, 11, 3);
        c.fillRect(x - 78, y - 83 + i * 19, 3, 11);
        c.fillRect(x + 75, y - 83 + i * 19, 3, 11);
      }
    }));
    c.fillStyle = 'rgba(12,36,28,.23)';
    c.fillRect(0, 0, WORLD.width, 16);
    c.fillRect(0, WORLD.height - 16, WORLD.width, 16);
  }
  function buildStaticWorldCache() {
    try {
      const cache = document.createElement('canvas');
      const deviceMemory = Number(window.navigator && window.navigator.deviceMemory) || 0;
      const cacheScale = deviceMemory > 0 && deviceMemory <= 4
        ? 0.65
        : ((window.devicePixelRatio || 1) > 1.5 ? 0.75 : 1);
      cache.width = Math.max(1, Math.round(WORLD.width * cacheScale));
      cache.height = Math.max(1, Math.round(WORLD.height * cacheScale));
      const cacheContext = cache.getContext('2d', { alpha: false });
      if (!cacheContext) throw new Error('Canvas 2D context unavailable');
      cacheContext.scale(cacheScale, cacheScale);
      drawRoads(cacheContext);
      staticWorldCanvas = cache;
    } catch (error) {
      staticWorldCanvas = null;
      console.warn('Static city cache unavailable; using direct rendering.', error);
    }
  }

  function drawCoin(coin, now) {
    if (coin.taken) return;
    const pulse = 1 + Math.sin(now * 0.005 + coin.phase) * 0.12;
    ctx.save();
    ctx.translate(coin.x, coin.y);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(255,218,75,.18)';
    ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f5c849';
    ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff0a9'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#805d18'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('₹', 0, 1);
    ctx.restore();
  }
  function drawPassengerMarker(now) {
    if (!game.target) return;
    const pulse = 1 + Math.sin(now * 0.006) * 0.12;
    ctx.save();
    ctx.translate(game.target.x, game.target.y);
    ctx.fillStyle = 'rgba(247,203,72,.18)';
    ctx.beginPath(); ctx.arc(0, 0, 38 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f8d05a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, 25 * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#f8d05a';
    ctx.beginPath(); ctx.arc(0, -5, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-4, 4, 8, 13);
    ctx.fillStyle = '#192a25'; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(game.phase === 'pickup' ? 'PICKUP' : 'DROP', 0, 45);
    ctx.restore();
  }
  function drawAuto(x, y, angle, color, isPlayer) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (isPlayer && player.invulnerable > 0 && Math.floor(game.elapsed * 12) % 2 === 0) ctx.globalAlpha = .45;
    if (isPlayer && playerAutoArt.complete && playerAutoArt.naturalWidth > 0) {
      ctx.drawImage(playerAutoArt, -29, -42, 58, 84);
      ctx.restore();
      return;
    }
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    roundedRect(ctx, -23, -33, 49, 72, 10); ctx.fill();
    ctx.fillStyle = '#11191b';
    roundedRect(ctx, -21, -31, 12, 17, 4); ctx.fill();
    roundedRect(ctx, 10, -31, 12, 17, 4); ctx.fill();
    roundedRect(ctx, -21, 17, 12, 17, 4); ctx.fill();
    roundedRect(ctx, 10, 17, 12, 17, 4); ctx.fill();
    ctx.fillStyle = color;
    roundedRect(ctx, -17, -32, 34, 66, 9); ctx.fill();
    ctx.fillStyle = isPlayer ? '#f6cf4f' : '#ded3a7';
    roundedRect(ctx, -17, -20, 34, 30, 6); ctx.fill();
    ctx.fillStyle = '#225c49';
    roundedRect(ctx, -13, -17, 26, 21, 4); ctx.fill();
    ctx.fillStyle = '#172523';
    roundedRect(ctx, -13, 11, 26, 12, 4); ctx.fill();
    ctx.fillStyle = '#f6e4b3';
    ctx.fillRect(-13, -31, 9, 4); ctx.fillRect(4, -31, 9, 4);
    ctx.fillStyle = '#fb5148';
    ctx.fillRect(-13, 29, 8, 3); ctx.fillRect(5, 29, 8, 3);
    ctx.fillStyle = '#1a3027';
    ctx.beginPath(); ctx.arc(0, -4, 5, 0, Math.PI * 2); ctx.fill();
    if (isPlayer) {
      ctx.fillStyle = '#fff2b6';
      ctx.beginPath(); ctx.moveTo(0, -45); ctx.lineTo(-7, -34); ctx.lineTo(7, -34); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  function drawTrafficCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.vertical ? (car.dir > 0 ? Math.PI : 0) : (car.dir > 0 ? Math.PI / 2 : -Math.PI / 2));
    ctx.fillStyle = 'rgba(0,0,0,.24)';
    roundedRect(ctx, -16, -28, 32, 57, 7); ctx.fill();
    ctx.fillStyle = '#171d20';
    roundedRect(ctx, -17, -28, 6, 13, 3); ctx.fill();
    roundedRect(ctx, 11, -28, 6, 13, 3); ctx.fill();
    roundedRect(ctx, -17, 15, 6, 13, 3); ctx.fill();
    roundedRect(ctx, 11, 15, 6, 13, 3); ctx.fill();
    ctx.fillStyle = car.color; roundedRect(ctx, -13, -29, 26, 56, 7); ctx.fill();
    ctx.fillStyle = '#6d9292'; roundedRect(ctx, -10, -17, 20, 19, 4); ctx.fill();
    ctx.fillStyle = '#f2d48b'; ctx.fillRect(-10, -27, 6, 3); ctx.fillRect(4, -27, 6, 3);
    ctx.fillStyle = '#ec5144'; ctx.fillRect(-10, 24, 6, 3); ctx.fillRect(4, 24, 6, 3);
    ctx.restore();
  }
  function getRoadAnchor(point) {
    let best = null;
    let bestDistance = Infinity;
    WORLD.roads.forEach(function (road) {
      const verticalDistance = Math.abs(point.x - road);
      if (verticalDistance < bestDistance) {
        bestDistance = verticalDistance;
        best = { x: road, y: clamp(point.y, 0, WORLD.height), axis: 'vertical' };
      }
      const horizontalDistance = Math.abs(point.y - road);
      if (horizontalDistance < bestDistance) {
        bestDistance = horizontalDistance;
        best = { x: clamp(point.x, 0, WORLD.width), y: road, axis: 'horizontal' };
      }
    });
    return best;
  }
  function appendRoutePoint(points, point) {
    const previous = points[points.length - 1];
    if (!previous || Math.abs(previous.x - point.x) > 0.5 || Math.abs(previous.y - point.y) > 0.5) {
      points.push({ x: point.x, y: point.y });
    }
  }
  // Build a shortest path on the orthogonal city street grid, not through buildings.
  function buildNavigationRoute(from, to) {
    if (!from || !to) return [];
    const start = getRoadAnchor(from);
    const finish = getRoadAnchor(to);
    if (!start || !finish) return [];
    const streetPath = [];
    if (start.axis === 'horizontal' && finish.axis === 'horizontal') {
      if (Math.abs(start.y - finish.y) < 0.5) {
        appendRoutePoint(streetPath, start);
        appendRoutePoint(streetPath, finish);
      } else {
        const connectorX = WORLD.roads.reduce(function (best, road) {
          const cost = Math.abs(start.x - road) + Math.abs(finish.x - road);
          return !best || cost < best.cost ? { x: road, cost: cost } : best;
        }, null).x;
        appendRoutePoint(streetPath, start);
        appendRoutePoint(streetPath, { x: connectorX, y: start.y });
        appendRoutePoint(streetPath, { x: connectorX, y: finish.y });
        appendRoutePoint(streetPath, finish);
      }
    } else if (start.axis === 'vertical' && finish.axis === 'vertical') {
      if (Math.abs(start.x - finish.x) < 0.5) {
        appendRoutePoint(streetPath, start);
        appendRoutePoint(streetPath, finish);
      } else {
        const connectorY = WORLD.roads.reduce(function (best, road) {
          const cost = Math.abs(start.y - road) + Math.abs(finish.y - road);
          return !best || cost < best.cost ? { y: road, cost: cost } : best;
        }, null).y;
        appendRoutePoint(streetPath, start);
        appendRoutePoint(streetPath, { x: start.x, y: connectorY });
        appendRoutePoint(streetPath, { x: finish.x, y: connectorY });
        appendRoutePoint(streetPath, finish);
      }
    } else if (start.axis === 'horizontal') {
      appendRoutePoint(streetPath, start);
      appendRoutePoint(streetPath, { x: finish.x, y: start.y });
      appendRoutePoint(streetPath, finish);
    } else {
      appendRoutePoint(streetPath, start);
      appendRoutePoint(streetPath, { x: start.x, y: finish.y });
      appendRoutePoint(streetPath, finish);
    }
    const route = [];
    appendRoutePoint(route, from);
    appendRoutePoint(route, start);
    streetPath.forEach(function (point) { appendRoutePoint(route, point); });
    appendRoutePoint(route, finish);
    appendRoutePoint(route, to);
    return route;
  }
  function drawNavigationRoute(scale) {
    if (!game.target || game.state !== 'playing') return;
    const route = buildNavigationRoute(player, game.target);
    if (route.length < 2) return;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(route[0].x, route[0].y);
    for (let i = 1; i < route.length; i++) ctx.lineTo(route[i].x, route[i].y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Keep the GPS route crisp at every minimap zoom level.
    ctx.strokeStyle = 'rgba(4, 18, 28, .98)';
    ctx.lineWidth = 9 / scale;
    ctx.stroke();
    ctx.strokeStyle = '#39d9ff';
    ctx.lineWidth = 5 / scale;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(222, 250, 255, .98)';
    ctx.lineWidth = 1.5 / scale;
    ctx.stroke();
    ctx.restore();
  }
  function drawOffscreenTargetIndicator(size, centerX, centerY, scale) {
    if (!game.target) return;
    const dx = game.target.x - player.x;
    const dy = game.target.y - player.y;
    const cos = Math.cos(player.angle);
    const sin = Math.sin(player.angle);
    const rotatedX = dx * cos + dy * sin;
    const rotatedY = -dx * sin + dy * cos;
    const screenX = rotatedX * scale;
    const screenY = rotatedY * scale;
    const half = size / 2 - 10;
    if (Math.abs(screenX) <= half && Math.abs(screenY) <= half) return;
    const limitX = Math.abs(screenX) > 0.001 ? half / Math.abs(screenX) : Infinity;
    const limitY = Math.abs(screenY) > 0.001 ? half / Math.abs(screenY) : Infinity;
    const edgeScale = Math.min(limitX, limitY);
    const edgeX = centerX + screenX * edgeScale;
    const edgeY = centerY + screenY * edgeScale;
    const angle = Math.atan2(screenY, screenX);
    ctx.save();
    ctx.translate(edgeX, edgeY);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(4, 18, 28, .96)';
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#39d9ff';
    ctx.strokeStyle = '#e7fbff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-6, -5.5);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-6, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawMiniMap() {
    const size = Math.min(118, Math.max(84, window.innerWidth * 0.105));
    const x = window.innerWidth - size - 18;
    const y = 94;
    const visibleWorld = size * 5.5; // Keep the first pickup route visible at close range.
    const scale = size / visibleWorld;
    const centerX = x + size / 2;
    const centerY = y + size / 2;

    ctx.save();
    ctx.fillStyle = 'rgba(8,24,26,.82)';
    roundedRect(ctx, x - 7, y - 7, size + 14, size + 14, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.2)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, size, size);
    ctx.clip();
    ctx.fillStyle = '#294c3f';
    ctx.fillRect(x, y, size, size);
    ctx.translate(centerX, centerY);
    ctx.rotate(-player.angle);
    ctx.scale(scale, scale);
    ctx.translate(-player.x, -player.y);

    if (staticWorldCanvas) ctx.drawImage(staticWorldCanvas, 0, 0, WORLD.width, WORLD.height);
    else drawRoads();

    // GTA-style GPS line, drawn along the road network and clipped to the minimap.
    drawNavigationRoute(scale);

    ctx.fillStyle = '#d5a36b';
    traffic.forEach(function (car) {
      ctx.beginPath();
      ctx.arc(car.x, car.y, 17, 0, Math.PI * 2);
      ctx.fill();
    });

    if (game.target) {
      ctx.fillStyle = 'rgba(248,208,90,.24)';
      ctx.beginPath();
      ctx.arc(game.target.x, game.target.y, 43, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f7d05b';
      ctx.beginPath();
      ctx.arc(game.target.x, game.target.y, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff0a9';
      ctx.lineWidth = 7;
      ctx.stroke();
    }
    ctx.restore();

    // Point toward a destination beyond the minimap's visible area.
    drawOffscreenTargetIndicator(size, centerX, centerY, scale);

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.fillStyle = '#55e0a0';
    ctx.strokeStyle = '#10231b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(7, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }
  function drawHealthBar() {
    const x = 18, y = window.innerHeight - 25, width = 116;
    ctx.fillStyle = 'rgba(10,22,26,.7)'; roundedRect(ctx, x, y, width, 8, 4); ctx.fill();
    ctx.fillStyle = player.health > 50 ? '#55e0a0' : player.health > 25 ? '#f4c84f' : '#f26b61';
    roundedRect(ctx, x, y, width * player.health / 100, 8, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'left';
    ctx.fillText('AUTO HEALTH', x, y - 5);
  }
  function drawWorld(now) {
    const viewWidth = window.innerWidth;
    const viewHeight = window.innerHeight;
    game.cameraX = clamp(player.x - viewWidth / 2, 0, Math.max(0, WORLD.width - viewWidth));
    game.cameraY = clamp(player.y - viewHeight / 2, 0, Math.max(0, WORLD.height - viewHeight));

    ctx.save();
    ctx.translate(-game.cameraX, -game.cameraY);
    if (staticWorldCanvas) ctx.drawImage(staticWorldCanvas, 0, 0, WORLD.width, WORLD.height);
    else drawRoads();
    roadCoins.forEach(function (coin) { drawCoin(coin, now); });
    drawPassengerMarker(now);
    traffic.forEach(drawTrafficCar);
    drawAuto(player.x, player.y, player.angle, '#1f9b63', true);
    ctx.restore();

    drawMiniMap();
    drawHealthBar();
  }

  function render(now) {
    const w = window.innerWidth, h = window.innerHeight;
    if (resizeWidth !== w || resizeHeight !== h) {
      resizeWidth = w; resizeHeight = h;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    ctx.fillStyle = '#65836a';
    ctx.fillRect(0, 0, w, h);
    if (game.state === 'menu') {
      game.cameraX = 0;
      game.cameraY = 0;
      const savedX = player.x, savedY = player.y, savedAngle = player.angle;
      player.x = 820; player.y = 820; player.angle = 0;
      drawWorld(now);
      player.x = savedX; player.y = savedY; player.angle = savedAngle;
    } else {
      drawWorld(now);
    }
  }
  function percentile(sortedValues, fraction) {
    if (!sortedValues.length) return 0;
    const index = Math.min(sortedValues.length - 1, Math.max(0, Math.ceil(fraction * sortedValues.length) - 1));
    return sortedValues[index];
  }
  function recordPerformanceFrame(frameTimeMs) {
    if (!bridgeReady || !bridge || !bridge.analytics || game.state !== 'playing' || document.hidden) return;
    if (!Number.isFinite(frameTimeMs) || frameTimeMs <= 0) return;
    if (!performanceWindow.startedAt) performanceWindow.startedAt = Date.now();
    performanceWindow.activeMs += frameTimeMs;
    performanceWindow.frameTimes.push(frameTimeMs);
    if (frameTimeMs > 50) performanceWindow.over50 += 1;
    if (frameTimeMs > 100) performanceWindow.over100 += 1;
    if (frameTimeMs > 250) performanceWindow.over250 += 1;
    if (frameTimeMs > 500) performanceWindow.over500 += 1;
    if (frameTimeMs > 1000) performanceWindow.over1000 += 1;
    if (performanceWindow.activeMs < 30000) return;
    const frameTimes = performanceWindow.frameTimes.slice().sort(function (a, b) { return a - b; });
    const fpsValues = frameTimes.map(function (ms) { return 1000 / ms; }).sort(function (a, b) { return a - b; });
    const activeMs = Math.round(performanceWindow.activeMs);
    const windowMs = Math.max(activeMs, Date.now() - performanceWindow.startedAt);
    trackEvent('performance_sample', {
      target_fps: 60,
      window_ms: windowMs,
      active_ms: activeMs,
      frame_count: frameTimes.length,
      fps_avg: Number((frameTimes.length * 1000 / Math.max(1, activeMs)).toFixed(2)),
      fps_p10: Number(percentile(fpsValues, 0.10).toFixed(2)),
      frame_time_p50_ms: Number(percentile(frameTimes, 0.50).toFixed(2)),
      frame_time_p95_ms: Number(percentile(frameTimes, 0.95).toFixed(2)),
      frame_time_p99_ms: Number(percentile(frameTimes, 0.99).toFixed(2)),
      frame_time_max_ms: Number(frameTimes[frameTimes.length - 1].toFixed(2)),
      frames_over_50ms: performanceWindow.over50,
      frames_over_100ms: performanceWindow.over100,
      frames_over_250ms: performanceWindow.over250,
      frames_over_500ms: performanceWindow.over500,
      frames_over_1000ms: performanceWindow.over1000,
      game_version: GAME_VERSION
    });
    performanceWindow.startedAt = 0;
    performanceWindow.activeMs = 0;
    performanceWindow.frameTimes.length = 0;
    performanceWindow.over50 = 0;
    performanceWindow.over100 = 0;
    performanceWindow.over250 = 0;
    performanceWindow.over500 = 0;
    performanceWindow.over1000 = 0;
  }
  function signalGameReady() {
    if (gameReadySent) return;
    gameReadySent = true;
    if (!bridgeReady) return;
    flushAnalyticsQueue();
    sendPlatformMessage('GAME_READY');
  }
  function frame(now) {
    if (!game.lastFrame) game.lastFrame = now;
    const rawFrameMs = Math.max(0, now - game.lastFrame);
    const dt = Math.min(.04, rawFrameMs / 1000);
    game.lastFrame = now;
    update(dt);
    render(now);
    recordPerformanceFrame(rawFrameMs);
    if (!gameReadyScheduled) {
      gameReadyScheduled = true;
      // The next animation frame runs after the first playable frame was painted.
      requestAnimationFrame(signalGameReady);
    }
    requestAnimationFrame(frame);
  }
  function bindHold(id, key) {
    const button = $(id);
    if (!button) return;
    const down = function (event) { event.preventDefault(); keys[key] = true; try { button.setPointerCapture(event.pointerId); } catch (e) {} };
    const up = function (event) { event.preventDefault(); keys[key] = false; };
    button.addEventListener('pointerdown', down);
    ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave'].forEach((type) => button.addEventListener(type, up));
  }
  function setupControls() {
    bindHold('leftButton', 'left');
    bindHold('rightButton', 'right');
    bindHold('gasButton', 'up');
    bindHold('brakeButton', 'down');
    ui.interact.addEventListener('pointerdown', function (event) { event.preventDefault(); interact(); });
    canvas.addEventListener('contextmenu', function (event) { event.preventDefault(); });
    canvas.addEventListener('dragstart', function (event) { event.preventDefault(); });
    document.addEventListener('keydown', function (event) {
      const key = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
      if (key === 'arrowup' || key === 'w') keys.up = true;
      if (key === 'arrowdown' || key === 's') keys.down = true;
      if (key === 'arrowleft' || key === 'a') keys.left = true;
      if (key === 'arrowright' || key === 'd') keys.right = true;
      if (key === 'e' || key === 'enter') interact();
      if (key === 'p') {
        if (game.state === 'playing') pauseGame(false);
        else if (game.state === 'paused') resumeGame(false);
      }
      if (key === 'c' && game.state === 'playing') {
        game.cruise = !game.cruise;
        toast(game.cruise ? 'CRUISE CONTROL ON' : 'CRUISE CONTROL OFF');
      }
      if (key === 'h' && game.state === 'playing') {
        playSound('sfx-command.ogg');
        toast('BEEP BEEP!');
      }
    });
    document.addEventListener('keyup', function (event) {
      const key = event.key.toLowerCase();
      if (key === 'arrowup' || key === 'w') keys.up = false;
      if (key === 'arrowdown' || key === 's') keys.down = false;
      if (key === 'arrowleft' || key === 'a') keys.left = false;
      if (key === 'arrowright' || key === 'd') keys.right = false;
    });
    window.addEventListener('blur', function () {
      keys.up = keys.down = keys.left = keys.right = false;
      if (game.state === 'playing') pauseGame(true);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stopMusic();
        keys.up = keys.down = keys.left = keys.right = false;
        if (game.state === 'playing') pauseGame(true);
        saveProgress();
      } else if (game.state === 'playing') {
        game.lastFrame = 0;
        playMusic();
      }
    });
  }

  ui.fullscreen.addEventListener('click', toggleGameFullscreen);
  document.addEventListener('fullscreenchange', updateFullscreenButton);
  document.addEventListener('webkitfullscreenchange', updateFullscreenButton);
  window.addEventListener('resize', updateFullscreenButton);
  ui.startButton.addEventListener('click', startShift);
  ui.pause.addEventListener('click', function () { pauseGame(false); });
  ui.resume.addEventListener('click', function () { resumeGame(false); });
  ui.restart.addEventListener('click', function () { beginShift(); });
  ui.next.addEventListener('click', advanceShift);
  ui.menu.addEventListener('click', function () {
    game.state = 'menu';
    stopMusic();
    saveProgress();
    showScreen(ui.start);
    ui.bestScore.textContent = 'BEST SHIFT: ' + money(save.bestFare);
    if (ui.tutorialHint) ui.tutorialHint.hidden = true;
  });
  ui.tutorialSkip.addEventListener('click', skipTutorial);
  ui.doubleFare.addEventListener('click', handleRewardedAd);
  ui.sound.addEventListener('click', function () {
    soundOn = !soundOn;
    updateSoundButton();
    if (soundOn) playMusic();
    else stopMusic();
    saveProgress();
  });

  function waitForImage(image) {
    if (!image || image.complete) return Promise.resolve();
    return new Promise(function (resolve) {
      image.addEventListener('load', resolve, { once: true });
      image.addEventListener('error', resolve, { once: true });
    });
  }
  platformInit().then(function () {
    return Promise.all([waitForImage(playerAutoArt), waitForImage(heroAutoImage)]);
  }).then(function () {
    buildStaticWorldCache();
    setupControls();
    updateSoundButton();
    updateHud();
    ui.bestScore.textContent = 'BEST SHIFT: ' + money(save.bestFare);
    if (game.state === 'menu') playMusic();
    root.style.visibility = 'visible';
    if (bridgeReady && bridge && typeof bridge.setGameLoadingProgress === 'function') bridge.setGameLoadingProgress(100);
    requestAnimationFrame(frame);
  }).catch(function (error) {
    console.error('Game startup failed.', error);
    const message = document.createElement('p');
    message.className = 'boot-error';
    message.textContent = 'Unable to start the game. Please refresh and try again.';
    document.body.appendChild(message);
  });
})();
