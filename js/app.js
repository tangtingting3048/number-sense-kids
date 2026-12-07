(function (global) {
  'use strict';
  var NS = global.NumberSense = global.NumberSense || {};
  var app = null;
  var screen = 'home';
  var activeGame = null;
  var settings = { muted: false };
  var STORAGE_KEY = 'number-sense-game1-settings-v1';

  var GAMES = {
    game1: { title: '点一点，数出来', available: true },
    game2: { title: '喂饱小动物', available: true },
    game3: { title: '比多少 · 找好朋友', available: true }
  };
  var mascot = '<svg class="brand-mascot" viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><circle cx="30" cy="33" r="22" fill="#ffe272"/><path d="M17 18 11 7l14 7m18 4 6-11-14 7" fill="#ffca4a"/><circle cx="23" cy="31" r="4" fill="#4a4254"/><circle cx="37" cy="31" r="4" fill="#4a4254"/><path d="M27 39q3 4 6 0" fill="none" stroke="#c87850" stroke-width="3" stroke-linecap="round"/></svg>';

  function loadSettings() {
    try {
      var saved = JSON.parse(global.localStorage.getItem(STORAGE_KEY) || '{}');
      settings.muted = saved.muted === true;
    } catch (error) {}
    if (NS.Audio) NS.Audio.setMuted(settings.muted);
  }
  function saveSettings() {
    try { global.localStorage.setItem(STORAGE_KEY, JSON.stringify({ muted: settings.muted })); } catch (error) {}
  }
  function renderShell() {
    app.innerHTML = '<header class="topbar"><div class="top-left" id="top-left"></div><div class="top-center"><div class="star-progress" id="star-progress" aria-label="星星进度"></div></div><div class="top-right"><div class="eye-energy-pill" id="eye-energy-pill" role="status" aria-label="小眼睛状态"><span class="eye-energy-icon" aria-hidden="true"><svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M2.5 12s3.2-5 9.5-5 9.5 5 9.5 5-3.2 5-9.5 5-9.5-5-9.5-5Z" fill="#fff" stroke="#6c6595" stroke-width="1.8"/><circle cx="12" cy="12" r="2.7" fill="#6c6595"/><circle cx="12.8" cy="11.2" r=".8" fill="#fff"/></svg></span><span class="eye-energy-track"><span class="eye-energy-fill" id="eye-energy-fill"></span></span></div><button type="button" class="sound-toggle" id="sound-toggle"></button></div></header><main class="main-view" id="main-view"></main>';
    renderStars();
    renderControls();
  }
  function renderStars(popIndex) {
    var bar = global.document.getElementById('star-progress');
    if (!bar) return;
    var stars = NS.Guard && NS.Guard.getStars ? NS.Guard.getStars() : 0;
    bar.innerHTML = Array.from({ length: 5 }, function (_, index) { return '<span class="star-slot ' + (index < stars ? 'earned' : '') + (popIndex === index ? ' star-pop-target' : '') + '" aria-hidden="true">★</span>'; }).join('') + '<span class="star-count">' + stars + '/5</span>';
  }
  function renderControls() {
    var home = screen === 'home';
    var left = global.document.getElementById('top-left');
    var child = NS.Guard && NS.Guard.getActiveChild ? NS.Guard.getActiveChild() : null;
    var childSwitcher = child ? '<button class="child-switcher" type="button" id="child-switcher" style="--child-accent:' + child.accent + ';--child-badge:' + child.badgeBg + '">' + (child.smallAvatarHtml || child.avatarSvg.replace('<svg ', '<svg class="child-avatar child-avatar-small" ')) + '<span>' + child.name + '</span><small>· 换人</small></button>' : '';
    left.innerHTML = home ? '<div class="home-brand-row"><div class="brand-badge">' + mascot + '<span>小宝宝数感乐园</span></div>' + childSwitcher + '</div>' : '<button class="home-button" type="button" id="home-button">🏠 首页</button>';
    var sound = global.document.getElementById('sound-toggle');
    if (sound) {
      sound.textContent = settings.muted ? '🔇' : '🔊';
      sound.setAttribute('aria-label', settings.muted ? '打开声音' : '关闭声音');
      sound.title = settings.muted ? '打开声音' : '关闭声音';
    }
    updateEyeEnergyBar();
    bindControls();
  }
  function energyColor(ratio) {
    var from = ratio >= 0.5 ? [255, 184, 77] : [255, 139, 107];
    var to = ratio >= 0.5 ? [89, 201, 120] : [255, 184, 77];
    var amount = ratio >= 0.5 ? (ratio - 0.5) * 2 : ratio * 2;
    return 'rgb(' + Math.round(from[0] + (to[0] - from[0]) * amount) + ',' + Math.round(from[1] + (to[1] - from[1]) * amount) + ',' + Math.round(from[2] + (to[2] - from[2]) * amount) + ')';
  }
  function updateEyeEnergyBar() {
    var pill = global.document.getElementById('eye-energy-pill');
    var fill = global.document.getElementById('eye-energy-fill');
    if (!pill || !fill) return;
    var energy = NS.Guard && NS.Guard.getEyeEnergy ? NS.Guard.getEyeEnergy() : { ratio: 1, state: 'fresh' };
    fill.style.width = (energy.ratio * 100).toFixed(0) + '%';
    fill.style.backgroundColor = energyColor(energy.ratio);
    pill.setAttribute('data-state', energy.state);
    pill.setAttribute('aria-label', energy.state === 'fresh' ? '小眼睛电量充足' : (energy.state === 'warn' ? '小眼睛需要休息' : '小眼睛电量较低'));
  }
  function bindControls() {
    var sound = global.document.getElementById('sound-toggle');
    var home = global.document.getElementById('home-button');
    var switcher = global.document.getElementById('child-switcher');
    if (sound) sound.onclick = function () {
      this.blur();
      if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
      settings.muted = !settings.muted;
      if (NS.Audio) NS.Audio.setMuted(settings.muted);
      saveSettings();
      renderControls();
    };
    if (home) home.onclick = function () { this.blur(); goHome(); };
    if (switcher) switcher.onclick = function () { this.blur(); if (NS.Guard && NS.Guard.openProfilePicker) NS.Guard.openProfilePicker(); };
  }
  function homeArtOne() { return '<svg viewBox="0 0 280 190" xmlns="http://www.w3.org/2000/svg"><path d="M20 146q50-24 105 0t135 0v44H20z" fill="#c8f0c5"/><circle cx="91" cy="94" r="34" fill="#ffe06a"/><path d="m70 73-9-20 19 11m25 9 9-20-19 11" fill="#f7c948"/><circle cx="80" cy="91" r="5" fill="#443d50"/><circle cx="102" cy="91" r="5" fill="#443d50"/><path d="M86 105q6 7 12 0" fill="none" stroke="#c87850" stroke-width="3"/><g font-family="sans-serif" font-weight="900" font-size="24" fill="#fff" text-anchor="middle"><circle cx="45" cy="59" r="18" fill="#ff9e76"/><text x="45" y="67">1</text><circle cx="147" cy="53" r="18" fill="#79cfee"/><text x="147" y="61">2</text><circle cx="215" cy="103" r="18" fill="#bd9bea"/><text x="215" y="111">3</text></g><path d="M169 137q21-34 43 0" fill="#ffdb60"/><circle cx="187" cy="112" r="18" fill="#ffe77f"/><circle cx="181" cy="110" r="3" fill="#443d50"/><circle cx="193" cy="110" r="3" fill="#443d50"/></svg>'; }
  function homeArtTwo() { return '<svg viewBox="0 0 280 190" xmlns="http://www.w3.org/2000/svg"><path d="M24 155q50-25 116 0t116 0v35H24z" fill="#d7f0ca"/><circle cx="95" cy="91" r="37" fill="#a9d98e"/><circle cx="80" cy="88" r="6" fill="#433e50"/><circle cx="110" cy="88" r="6" fill="#433e50"/><path d="M88 103q8 9 16 0" fill="none" stroke="#5d8d57" stroke-width="4"/><path d="M174 104q8-50 41-38 21 8 21 39z" fill="#f26172"/><path d="m180 75 13-13 5 14m8 0 11-13 5 14" fill="#72c87a"/><circle cx="194" cy="93" r="3" fill="#ffe37b"/><circle cx="216" cy="100" r="3" fill="#ffe37b"/><path d="M139 112q13-22 25 0" fill="none" stroke="#ffcb53" stroke-width="8" stroke-linecap="round"/></svg>'; }
  function homeArtThree() { return '<svg viewBox="0 0 280 190" xmlns="http://www.w3.org/2000/svg"><rect x="28" y="47" width="92" height="85" rx="18" fill="#ffe8a4"/><rect x="160" y="47" width="92" height="85" rx="18" fill="#dcecff"/><g fill="#ff9f73"><circle cx="54" cy="80" r="10"/><circle cx="82" cy="80" r="10"/><circle cx="108" cy="80" r="10"/><circle cx="68" cy="108" r="10"/><circle cx="95" cy="108" r="10"/></g><g fill="#7bcae8"><circle cx="187" cy="80" r="10"/><circle cx="214" cy="80" r="10"/><circle cx="188" cy="108" r="10"/></g><path d="M127 89h25" stroke="#9d87e7" stroke-width="8" stroke-linecap="round"/><path d="m140 77 14 12-14 12" fill="none" stroke="#9d87e7" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><text x="74" y="37" fill="#e99b45" font-size="19" font-weight="900">多</text><text x="202" y="37" fill="#62aac7" font-size="19" font-weight="900">少</text></svg>'; }
  function renderHome() {
    screen = 'home';
    renderControls();
    var main = global.document.getElementById('main-view');
    var footerTip = NS.isTouchDevice && NS.isTouchDevice() ? '小提示：点一点大图标就可以一起玩啦！' : '小提示：用鼠标点一点，或拍空格键一起数数吧！';
    main.innerHTML = '<section class="home-view"><div class="home-heading"><h1>选一个喜欢的小游戏，一起数数吧！</h1><p>每一次点一点，都是一次小小的发现。</p><p class="hint kbd-hint">直接按空格键也可以开始第一关哦</p></div><div class="game-grid"><article class="game-card playable" id="game-card-1"><div class="card-art">' + homeArtOne() + '</div><h2>点一点，数出来</h2><p>点数对应 · 认识总数</p><button type="button" class="cta-button" id="start-game-1">开始玩 ▶</button></article><article class="game-card playable" id="game-card-2"><div class="card-art">' + homeArtTwo() + '</div><h2>喂饱小动物</h2><p>按数取物 · 多了少了</p><button type="button" class="cta-button" id="start-game-2">开始玩 ▶</button></article><article class="game-card playable" id="game-card-3"><div class="card-art">' + homeArtThree() + '</div><h2>比多少 · 找好朋友</h2><p>一眼识数 · 比大小</p><button type="button" class="cta-button" id="start-game-3">开始玩 ▶</button></article></div><div class="footer-tip">' + footerTip + '</div></section>';
    var start = global.document.getElementById('start-game-1');
    var card = global.document.getElementById('game-card-1');
    start.onclick = function () { this.blur(); startGame1(); };
    card.onclick = function (event) { if (event.target.closest('button')) return; startGame1(); };
    var startTwo = global.document.getElementById('start-game-2');
    var cardTwo = global.document.getElementById('game-card-2');
    startTwo.onclick = function () { this.blur(); startGame2(); };
    cardTwo.onclick = function (event) { if (event.target.closest('button')) return; startGame2(); };
    var startThree = global.document.getElementById('start-game-3');
    var cardThree = global.document.getElementById('game-card-3');
    startThree.onclick = function () { this.blur(); startGame3(); };
    cardThree.onclick = function (event) { if (event.target.closest('button')) return; startGame3(); };
  }
  function startGame1() {
    if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
    if (NS.Guard && NS.Guard.isBlockingInput && NS.Guard.isBlockingInput()) return;
    if (!NS.Guard || !NS.Guard.getActiveChild || !NS.Guard.getActiveChild()) return;
    screen = 'game';
    activeGame = 'game1';
    renderControls();
    var main = global.document.getElementById('main-view');
    main.innerHTML = '<section class="game-view" id="game1-container"></section>';
    if (NS.Game1) NS.Game1.mount(global.document.getElementById('game1-container'), { getStars: function () { return NS.Guard.getStars(); }, awardStar: awardStar, resetStars: resetStars, goHome: goHome });
  }
  function getStars() { return NS.Guard.getStars(); }
  function startGame2() {
    if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
    if (NS.Guard && NS.Guard.isBlockingInput && NS.Guard.isBlockingInput()) return;
    if (!NS.Guard || !NS.Guard.getActiveChild || !NS.Guard.getActiveChild()) return;
    screen = 'game';
    activeGame = 'game2';
    renderControls();
    var main = global.document.getElementById('main-view');
    main.innerHTML = '<section class="game-view" id="game2-container"></section>';
    if (NS.Game2) NS.Game2.mount(global.document.getElementById('game2-container'), { getStars: getStars, awardStar: awardStar, resetStars: resetStars, goHome: goHome });
  }
  function startGame3() {
    if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
    if (NS.Guard && NS.Guard.isBlockingInput && NS.Guard.isBlockingInput()) return;
    if (!NS.Guard || !NS.Guard.getActiveChild || !NS.Guard.getActiveChild()) return;
    screen = 'game';
    activeGame = 'game3';
    renderControls();
    var main = global.document.getElementById('main-view');
    main.innerHTML = '<section class="game-view" id="game3-container"></section>';
    if (NS.Game3) NS.Game3.mount(global.document.getElementById('game3-container'), { getStars: getStars, awardStar: awardStar, resetStars: resetStars, goHome: goHome });
  }
  function goHome() {
    if (NS.Game1) NS.Game1.unmount();
    if (NS.Game2) NS.Game2.unmount();
    if (NS.Game3) NS.Game3.unmount();
    if (NS.Audio && NS.Audio.stopSpeech) NS.Audio.stopSpeech();
    if (NS.Fireworks) NS.Fireworks.stop();
    activeGame = null;
    renderHome();
  }
  function awardStar() { var stars = NS.Guard.getStars(); NS.Guard.setStars(stars + 1); renderStars(stars); if (NS.Audio) NS.Audio.playStarGain(); }
  function resetStars() { NS.Guard.setStars(0); renderStars(); }
  function handleHomeSpace(event) {
    if (NS.Guard && NS.Guard.isBlockingInput && NS.Guard.isBlockingInput()) return;
    if (screen !== 'home' || (event.code !== 'Space' && event.code !== 'Enter')) return;
    var target = event.target;
    if (target && (target.tagName === 'BUTTON' || target.tagName === 'INPUT')) { if (event.code === 'Space') event.preventDefault(); return; }
    event.preventDefault();
    if (!event.repeat) startGame1();
  }
  global.addEventListener('click', function (event) { var button = event.target.closest && event.target.closest('button'); if (button) button.blur(); });
  global.addEventListener('keydown', handleHomeSpace);
  function init() {
    app = global.document.getElementById('app');
    var isTouchDevice = false;
    try {
      isTouchDevice = (global.matchMedia && global.matchMedia('(pointer: coarse)').matches) ||
        ('ontouchstart' in global && (global.navigator.maxTouchPoints || 0) > 0 && global.innerWidth <= 1024);
    } catch (error) {}
    NS.isTouchDevice = function () { return isTouchDevice; };
    if (global.document && global.document.body) {
      global.document.body.classList.toggle('is-touch-device', isTouchDevice);
    }
    loadSettings();
    renderShell();
    renderHome();
    if (NS.Guard && NS.Guard.init) NS.Guard.init({
      onForcePause: goHome,
      onStateChange: function () { renderStars(); renderControls(); },
      onResume: function () {
        if (screen !== 'game') return;
        if (activeGame === 'game1' && NS.Game1 && NS.Game1.onGuardResume) NS.Game1.onGuardResume();
        if (activeGame === 'game2' && NS.Game2 && NS.Game2.onGuardResume) NS.Game2.onGuardResume();
        if (activeGame === 'game3' && NS.Game3 && NS.Game3.onGuardResume) NS.Game3.onGuardResume();
      }
    });
  }
  if (global.document.readyState === 'loading') global.document.addEventListener('DOMContentLoaded', init); else init();
  NS.App = { GAMES: GAMES, startGame1: startGame1, startGame2: startGame2, startGame3: startGame3, goHome: goHome };
})(window);
