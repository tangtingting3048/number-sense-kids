(function (global) {
  'use strict';

  var NS = global.NumberSense = global.NumberSense || {};
  var STORAGE_KEY = 'number-sense-guard-v1';
  var BYPASS_KEY = 'number-sense-curfew-bypass-until';
  var CONFIG = {
    WARN_MS: 10 * 60 * 1000,
    LOCK_MS: 20 * 60 * 1000,
    COOLDOWN_MS: 2 * 60 * 60 * 1000,
    CURFEW_START_HOUR: 20,
    CURFEW_END_HOUR: 7
  };
  var PROFILES = {
    hehe: {
      id: 'hehe', name: '禾禾宝贝', accent: '#ff8eac', badgeBg: '#fff0f5',
      avatarSvg: '<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="禾禾宝贝头像"><path d="M22 28C12 11 19 4 31 23M58 28C68 11 61 4 49 23" fill="#ffd4e1" stroke="#e8799b" stroke-width="3" stroke-linecap="round"/><circle cx="40" cy="43" r="25" fill="#ffdbea" stroke="#e8799b" stroke-width="3"/><circle cx="31" cy="41" r="3" fill="#503f57"/><circle cx="49" cy="41" r="3" fill="#503f57"/><path d="M34 51q6 7 12 0" fill="none" stroke="#d8658c" stroke-width="3" stroke-linecap="round"/><circle cx="25" cy="49" r="4" fill="#ffabc2"/><circle cx="55" cy="49" r="4" fill="#ffabc2"/><path d="M40 44v4" stroke="#d8658c" stroke-width="2" stroke-linecap="round"/></svg>'
    },
    lele: {
      id: 'lele', name: '乐乐宝贝', accent: '#59c978', badgeBg: '#eefcf1',
      avatarSvg: '<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="乐乐宝贝头像"><path d="M22 28 16 12l14 9 10-12 10 12 14-9-6 16" fill="#a7e8ae" stroke="#3cae65" stroke-width="3" stroke-linejoin="round"/><path d="M16 41q0-21 24-21t24 21v10q0 20-24 20T16 51z" fill="#b9efbd" stroke="#3cae65" stroke-width="3"/><circle cx="31" cy="43" r="3" fill="#365449"/><circle cx="49" cy="43" r="3" fill="#365449"/><path d="M33 53q7 7 14 0" fill="none" stroke="#3b9d5d" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="51" r="4" fill="#86d995"/><circle cx="56" cy="51" r="4" fill="#86d995"/><path d="M40 22v-7" stroke="#3cae65" stroke-width="3" stroke-linecap="round"/><circle cx="40" cy="11" r="4" fill="#ffcf57"/></svg>'
    },
    acheng: {
      id: 'acheng', name: '阿澄宝贝', accent: '#ffb13e', badgeBg: '#fff7e6',
      avatarSvg: '<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="阿澄宝贝头像"><path d="m19 31-5-16 16 8 10-10 10 10 16-8-5 16" fill="#ffd36e" stroke="#e79a27" stroke-width="3" stroke-linejoin="round"/><circle cx="40" cy="45" r="25" fill="#ffe08b" stroke="#e79a27" stroke-width="3"/><circle cx="31" cy="43" r="3" fill="#55463d"/><circle cx="49" cy="43" r="3" fill="#55463d"/><path d="M33 53q7 7 14 0" fill="none" stroke="#c9852b" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="51" r="4" fill="#ffc15c"/><circle cx="56" cy="51" r="4" fill="#ffc15c"/><path d="M40 45v4" stroke="#c9852b" stroke-width="2" stroke-linecap="round"/><path d="M10 68h60" stroke="#f0a52e" stroke-width="5" stroke-linecap="round"/><path d="M22 62v9m36-9v9" stroke="#e79a27" stroke-width="4" stroke-linecap="round"/></svg>'
    }
  };
  var state = loadState();
  var root = null;
  var initialized = false;
  var activeOverlay = '';
  var pickerReturn = '';
  var pickerCanCancel = false;
  var parentUnlockOpen = false;
  var unlockContext = '';
  var introAcknowledged = false;
  var sessionChildId = null;
  var overlayReadyAt = 0;
  var countdownTimer = null;
  var cooldownFromReload = false;
  var lastSaveAt = 0;
  var timer = null;
  var curfewTimer = null;
  var pendingPhotoChildId = null;
  var onForcePause = function () {};
  var onStateChange = function () {};
  var onResume = function () {};

  function blankChild() {
    return { stars: 0, activePlayMs: 0, tenMinReminded: false, lockedUntil: 0, lastActiveAt: 0, customPhoto: '' };
  }
  function loadState() {
    var result = { activeChildId: null, children: {} };
    Object.keys(PROFILES).forEach(function (id) { result.children[id] = blankChild(); });
    try {
      var saved = JSON.parse(global.localStorage.getItem(STORAGE_KEY) || 'null');
      if (saved && Object.prototype.hasOwnProperty.call(PROFILES, saved.activeChildId)) result.activeChildId = saved.activeChildId;
      if (saved && saved.children) {
        Object.keys(PROFILES).forEach(function (id) {
          var item = saved.children[id] || {};
          result.children[id] = {
            stars: clampNumber(item.stars, 0, 5),
            activePlayMs: Math.max(0, Number(item.activePlayMs) || 0),
            tenMinReminded: item.tenMinReminded === true,
            lockedUntil: Math.max(0, Number(item.lockedUntil) || 0),
            lastActiveAt: Math.max(0, Number(item.lastActiveAt) || 0),
            customPhoto: typeof item.customPhoto === 'string' && item.customPhoto.indexOf('data:image/') === 0 ? item.customPhoto : ''
          };
        });
      }
    } catch (error) {}
    return result;
  }
  function clampNumber(value, min, max) {
    var number = Number(value);
    if (!isFinite(number)) return min;
    return Math.max(min, Math.min(max, Math.floor(number)));
  }
  function saveState() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      lastSaveAt = Date.now();
    } catch (error) {}
  }
  function childRecord(id) {
    if (!state.children[id]) state.children[id] = blankChild();
    if (typeof state.children[id].customPhoto !== 'string') state.children[id].customPhoto = '';
    return state.children[id];
  }
  function activeProfile() { return state.activeChildId && PROFILES[state.activeChildId] ? PROFILES[state.activeChildId] : null; }
  function activeRecord() { return state.activeChildId ? childRecord(state.activeChildId) : null; }
  function notify() { onStateChange(); }
  function isCurfewTime(date) {
    var hour = (date || new Date()).getHours();
    return hour >= CONFIG.CURFEW_START_HOUR || hour < CONFIG.CURFEW_END_HOUR;
  }
  function isCurfewBypassed() {
    try { return Number(global.sessionStorage.getItem(BYPASS_KEY) || 0) > Date.now(); } catch (error) { return false; }
  }
  function speak(text) { if (NS.Audio && NS.Audio.speak) NS.Audio.speak(text); }
  function playVoice(clipId, fallbackText) {
    if (NS.Audio && NS.Audio.playClip) NS.Audio.playClip(clipId, fallbackText);
    else speak(fallbackText);
  }
  function playStarGain() { if (NS.Audio && NS.Audio.playStarGain) NS.Audio.playStarGain(); }
  function svgArt(kind) {
    if (kind === 'opening') return '<svg class="guard-art" viewBox="0 0 220 130" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><circle cx="175" cy="35" r="23" fill="#ffd66b"/><path d="M175 3v-8m31 20 7-5m-68 5-7-5" stroke="#f4b645" stroke-width="5" stroke-linecap="round"/><path d="M35 104q13-45 28 0m-9-25q9-27 18 0m100 25q13-45 28 0m-9-25q9-27 18 0" fill="none" stroke="#67b975" stroke-width="8" stroke-linecap="round"/><path d="M66 67q22-22 44 0" fill="none" stroke="#4f526c" stroke-width="6" stroke-linecap="round"/><path d="M110 67q22-22 44 0" fill="none" stroke="#4f526c" stroke-width="6" stroke-linecap="round"/><path d="M75 68q8 10 16 0m38 0q8 10 16 0" fill="none" stroke="#ff8eac" stroke-width="4" stroke-linecap="round"/></svg>';
    if (kind === 'warning') return '<svg class="guard-art" viewBox="0 0 220 130" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><circle cx="110" cy="65" r="42" fill="#fff1bb" stroke="#f0b34b" stroke-width="4"/><circle cx="110" cy="65" r="31" fill="#fffaf0"/><path d="M110 65V45m0 20 14 9" stroke="#e6a13e" stroke-width="5" stroke-linecap="round"/><path d="M46 68q15-20 30 0m68 0q15-20 30 0" fill="none" stroke="#536176" stroke-width="6" stroke-linecap="round"/><path d="M52 85q9 9 18 0m68 0q9 9 18 0" fill="none" stroke="#72b878" stroke-width="4" stroke-linecap="round"/><path d="M38 99q10-23 20 0m124 0q10-23 20 0" fill="none" stroke="#65b777" stroke-width="8" stroke-linecap="round"/></svg>';
    if (kind === 'cooldown') return '<svg class="guard-art" viewBox="0 0 220 130" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M28 105q12-49 29 0m-9-27q10-30 20 0m125 27q12-49 29 0m-9-27q10-30 20 0" fill="none" stroke="#65b777" stroke-width="9" stroke-linecap="round"/><path d="M66 94q44-46 88 0" fill="#aee4a6" stroke="#5ba86c" stroke-width="3"/><path d="M78 90q32-23 64 0" fill="#ffdca4" stroke="#dd9b54" stroke-width="3"/><circle cx="102" cy="82" r="3" fill="#51475d"/><circle cx="118" cy="82" r="3" fill="#51475d"/><path d="M104 89q6 5 12 0" fill="none" stroke="#c97868" stroke-width="2" stroke-linecap="round"/><circle cx="180" cy="29" r="19" fill="#fff0b8"/><path d="M187 15q-13 14 0 28-19-2-20-15 1-13 20-13" fill="#b9e9ff"/></svg>';
    return '<svg class="guard-art" viewBox="0 0 220 130" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><circle cx="170" cy="32" r="25" fill="#fff0b2"/><circle cx="181" cy="25" r="25" fill="#6b6393"/><g fill="#fff1b7"><circle cx="40" cy="25" r="3"/><circle cx="76" cy="45" r="3"/><circle cx="132" cy="20" r="3"/><circle cx="205" cy="65" r="3"/></g><path d="M44 104q14-38 30 0m-8-21q9-25 18 0m106 21q14-38 30 0m-8-21q9-25 18 0" fill="none" stroke="#7294bb" stroke-width="8" stroke-linecap="round"/><path d="M82 102q28-30 56 0" fill="#d8c4e6" stroke="#9180b4" stroke-width="3"/><path d="M97 95q13-18 26 0" fill="#f5cfb6"/><path d="M103 92q4 5 8 0m4 0q4 5 8 0" fill="none" stroke="#665269" stroke-width="2" stroke-linecap="round"/></svg>';
  }
  function renderAvatar(profileOrId, small) {
    var profile = typeof profileOrId === 'string' ? PROFILES[profileOrId] : profileOrId;
    if (!profile) return '';
    var record = state.children[profile.id] || blankChild();
    if (record.customPhoto && typeof record.customPhoto === 'string' && record.customPhoto.indexOf('data:image/') === 0) {
      return '<img class="child-avatar child-avatar-photo' + (small ? ' child-avatar-small' : '') + '" src="' + record.customPhoto + '" alt="' + profile.name + '头像" style="border-color:' + profile.accent + '">';
    }
    return profile.avatarSvg.replace('<svg ', '<svg class="' + (small ? 'child-avatar child-avatar-small' : 'child-avatar') + '" ');
  }
  function overlayAvatar(profile) { return '<div class="guard-card">' + renderAvatar(profile, false) + '</div>'; }
  function setOverlay(type, markup, className) {
    if (!root) return;
    if (countdownTimer) { global.clearInterval(countdownTimer); countdownTimer = null; }
    activeOverlay = type;
    root.className = 'guard-root-visible ' + (className || '');
    root.innerHTML = markup;
    root.setAttribute('aria-live', 'polite');
  }
  function clearOverlay() {
    if (countdownTimer) { global.clearInterval(countdownTimer); countdownTimer = null; }
    activeOverlay = '';
    try {
      var activeEl = global.document && global.document.activeElement;
      if (activeEl && activeEl !== global.document.body && activeEl.blur) activeEl.blur();
    } catch (error) {}
    if (root) { root.className = ''; root.innerHTML = ''; root.removeAttribute('aria-live'); }
  }
  function pickerMarkup(canCancel) {
    var cards = Object.keys(PROFILES).map(function (id) {
      var profile = PROFILES[id];
      var record = childRecord(id);
      var recent = state.activeChildId === id;
      return '<div class="profile-card-wrap"><button type="button" class="profile-card' + (recent ? ' is-recent' : '') + '" data-child-id="' + id + '" style="--profile-accent:' + profile.accent + ';--profile-badge:' + profile.badgeBg + '">' + renderAvatar(profile, false) + '<span>' + profile.name + '</span><small>' + (recent ? '上次玩过' : '点这里开始') + '</small></button><div class="profile-photo-actions"><button type="button" class="photo-action-btn" data-upload-id="' + id + '">📷 换照片</button>' + (record.customPhoto ? '<button type="button" class="photo-reset-btn" data-reset-id="' + id + '">恢复卡通</button>' : '') + '</div></div>';
    }).join('');
    return '<div class="guard-overlay picker-overlay"><div class="picker-panel" role="dialog" aria-modal="true" aria-labelledby="profile-picker-title"><div class="guard-sparkle" aria-hidden="true"></div><h2 id="profile-picker-title">今天是谁来玩呀？</h2><p>选好自己的小头像，星星和玩耍时间会分开记录哦！</p><div class="profile-grid">' + cards + '</div><p class="privacy-note">🔒 照片只保存在当前设备的浏览器里，不会上传到网络</p>' + (canCancel ? '<button type="button" class="guard-cancel-button" id="picker-cancel">先不换啦</button>' : '') + '<input type="file" id="guard-photo-input" accept="image/*" class="sr-only"></div></div>';
  }
  function showPicker(canCancel, returnOverlay) {
    pickerReturn = returnOverlay || '';
    pickerCanCancel = canCancel === true;
    setOverlay('picker', pickerMarkup(canCancel), 'guard-picker-layer');
    Array.prototype.forEach.call(root.querySelectorAll('.profile-card'), function (button) {
      button.addEventListener('click', function () {
        if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
        selectChild(this.getAttribute('data-child-id'));
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-upload-id]'), function (button) {
      button.addEventListener('click', function () {
        pendingPhotoChildId = this.getAttribute('data-upload-id');
        var input = root.querySelector('#guard-photo-input');
        if (input) { input.value = ''; input.click(); }
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-reset-id]'), function (button) {
      button.addEventListener('click', function () {
        var id = this.getAttribute('data-reset-id');
        childRecord(id).customPhoto = '';
        saveState();
        showPicker(canCancel, pickerReturn);
        notify();
      });
    });
    var input = root.querySelector('#guard-photo-input');
    if (input) input.addEventListener('change', handlePhotoChange);
    var cancel = root.querySelector('#picker-cancel');
    if (cancel) cancel.addEventListener('click', function () { clearOverlay(); syncGuards(true); });
  }
  function handlePhotoChange(event) {
    var file = event.target.files && event.target.files[0];
    var id = pendingPhotoChildId;
    if (!file || !id || !PROFILES[id]) return;
    var reader = new global.FileReader();
    reader.onload = function () {
      var img = new global.Image();
      img.onload = function () {
        var size = Math.min(img.width, img.height);
        if (!size) return;
        var sx = (img.width - size) / 2;
        var sy = (img.height - size) / 2;
        var canvas = global.document.createElement('canvas');
        canvas.width = 192;
        canvas.height = 192;
        var context = canvas.getContext('2d');
        context.drawImage(img, sx, sy, size, size, 0, 0, 192, 192);
        childRecord(id).customPhoto = canvas.toDataURL('image/jpeg', 0.82);
        pendingPhotoChildId = null;
        saveState();
        showPicker(true, pickerReturn);
        notify();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }
  function selectChild(id) {
    if (!PROFILES[id]) return;
    var changed = state.activeChildId !== id;
    state.activeChildId = id;
    if (!pickerCanCancel || changed) { sessionChildId = id; introAcknowledged = false; }
    saveState();
    notify();
    clearOverlay();
    syncGuards(true);
  }
  function openingCopy(profile) { return profile.name + '，你现在已经是能照顾好自己的大孩子啦！看屏幕太久眼睛会痛，我们先做一个约定，最多玩20分钟，就要让眼睛休息一下哦～说话算话，我们拉钩哦～'; }
  function openingMarkup(profile) {
    return '<div class="guard-overlay warm-overlay"><div class="guard-panel" role="dialog" aria-modal="true"><div class="guard-kicker">开场护眼小约定</div>' + overlayAvatar(profile) + svgArt('opening') + '<h2>' + profile.name + '，大孩子拉钩约定</h2><div class="guard-rule-chips"><span>👀 10分钟提醒</span><span>⏰ 最多玩20分钟</span><span>🌙 晚上早点休息</span></div><p>' + openingCopy(profile) + '</p><button type="button" class="guard-replay-btn" id="opening-replay">🔊 再听一遍</button><button type="button" class="guard-primary" id="opening-ack">🤙 我是大孩子，拉钩答应！</button></div></div>';
  }
  function showOpening() {
    var profile = activeProfile();
    if (!profile) return;
    setOverlay('opening', openingMarkup(profile), 'guard-warm-layer');
    overlayReadyAt = Date.now() + 400;
    playVoice('open_' + profile.id, openingCopy(profile));
    root.querySelector('#opening-replay').addEventListener('click', function () {
      if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
      playVoice('open_' + profile.id, openingCopy(profile));
    });
    root.querySelector('#opening-ack').addEventListener('click', function () {
      if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
      acknowledgeOpening();
    });
  }
  function acknowledgeOpening() {
    if (Date.now() < overlayReadyAt) return;
    var button = root && root.querySelector('#opening-ack');
    if (!button || button.disabled) return;
    button.disabled = true;
    if (NS.Audio && NS.Audio.stopSpeech) NS.Audio.stopSpeech();
    playStarGain();
    var stamp = global.document.createElement('div');
    stamp.className = 'promise-stamp';
    stamp.textContent = '🤙 拉钩盖章成功！';
    var panel = root.querySelector('.guard-panel');
    if (panel) panel.appendChild(stamp);
    global.setTimeout(function () {
      introAcknowledged = true;
      var record = activeRecord();
      if (record) record.lastActiveAt = Date.now();
      clearOverlay();
      notify();
    }, 550);
  }
  function warningCopy(profile) { return profile.name + '，你已经玩了10分钟了，只能再玩一会儿了，我们要保护小眼睛哦～'; }
  function warningMarkup(profile) {
    return '<div class="guard-overlay warm-overlay"><div class="guard-panel" role="dialog" aria-modal="true"><div class="guard-kicker">护眼小提醒</div>' + overlayAvatar(profile) + svgArt('warning') + '<h2>' + profile.name + '，保护小眼睛提醒</h2><p>' + warningCopy(profile) + '</p><button type="button" class="guard-primary" id="warning-ack">知道啦，继续玩</button></div></div>';
  }
  function showTenMinWarning() {
    var profile = activeProfile();
    if (!profile) return;
    setOverlay('warning', warningMarkup(profile), 'guard-warm-layer');
    overlayReadyAt = Date.now() + 400;
    playVoice('warn10_' + profile.id, warningCopy(profile));
    root.querySelector('#warning-ack').addEventListener('click', function () {
      if (this.blur) this.blur();
      if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
      if (Date.now() < overlayReadyAt) return;
      if (NS.Audio && NS.Audio.stopSpeech) NS.Audio.stopSpeech();
      clearOverlay();
      notify();
      onResume();
    });
  }
  function formatRemaining(ms) {
    var totalMinutes = Math.max(1, Math.ceil(ms / 60000));
    var hours = Math.floor(totalMinutes / 60);
    var minutes = totalMinutes % 60;
    if (hours && minutes) return hours + ' 小时 ' + minutes + ' 分钟';
    if (hours) return hours + ' 小时';
    return minutes + ' 分钟';
  }
  function cooldownCopy(profile, fromReload, remainingMs) {
    if (fromReload) return profile.name + '回来啦！大孩子说话算话哦，小恐龙还在充电休息，还要再等 ' + formatRemaining(remainingMs) + ' 才充满电，我们先去玩点别的吧！';
    return profile.name + '，20分钟到啦！今天你玩得真棒，现在是我们的约定时间，让小眼睛休息一下吧～小恐龙也跟你一起闭眼充电啦。';
  }
  function cooldownMarkup(profile, fromReload) {
    var record = activeRecord();
    var remainingMs = record ? Math.max(0, record.lockedUntil - Date.now()) : 0;
    var message = cooldownCopy(profile, fromReload, remainingMs);
    return '<div class="guard-overlay cooldown-overlay"><div class="guard-panel" role="dialog" aria-modal="true">' + overlayAvatar(profile) + svgArt('cooldown') + '<h2>' + (fromReload ? profile.name + '回来啦！' : profile.name + '，20 分钟到啦！') + '</h2><p id="cooldown-message">' + message + '</p><div class="countdown-pill" id="cooldown-countdown">' + (fromReload ? '还要休息 ' + formatRemaining(remainingMs) : '20分钟护眼休息') + '</div><button type="button" class="guard-secondary" id="switch-child">切换其他宝贝</button><button type="button" class="parent-unlock" id="parent-unlock">家长解锁</button></div></div>';
  }
  function updateCooldownText(fromReload) {
    var record = activeRecord();
    var remaining = record ? Math.max(0, record.lockedUntil - Date.now()) : 0;
    if (!record || remaining <= 0) {
      if (record) { record.lockedUntil = 0; record.activePlayMs = 0; record.tenMinReminded = false; }
      saveState();
      introAcknowledged = false;
      clearOverlay();
      notify();
      syncGuards(true);
      return;
    }
    var pill = root && root.querySelector('#cooldown-countdown');
    var message = root && root.querySelector('#cooldown-message');
    if (fromReload) {
      if (pill) pill.textContent = '还要休息 ' + formatRemaining(remaining);
      if (message) message.textContent = cooldownCopy(activeProfile(), true, remaining);
    } else if (pill) {
      pill.textContent = '20分钟护眼休息';
    }
  }
  function showCooldownLock(fromReload) {
    var profile = activeProfile();
    if (!profile) return;
    if (activeOverlay === 'cooldown') { updateCooldownText(cooldownFromReload); return; }
    onForcePause();
    cooldownFromReload = fromReload === true;
    setOverlay('cooldown', cooldownMarkup(profile, cooldownFromReload), 'guard-cooldown-layer');
    updateCooldownText(cooldownFromReload);
    countdownTimer = global.setInterval(function () { updateCooldownText(cooldownFromReload); }, 30000);
    var message = cooldownCopy(profile, cooldownFromReload, Math.max(0, activeRecord().lockedUntil - Date.now()));
    playVoice(cooldownFromReload ? 'cooldown_' + profile.id : 'lock20_' + profile.id, message);
    root.querySelector('#switch-child').addEventListener('click', function () {
      if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
      showPicker(true, 'cooldown');
    });
    root.querySelector('#parent-unlock').addEventListener('click', function () {
      if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
      openParentUnlock('cooldown');
    });
  }
  function curfewCopy(profile) { return (profile ? profile.name + '，' : '') + '现在是晚上啦，小朋友要让眼睛和身体好好休息才能长高高哦，明天再来玩吧，晚安！'; }
  function curfewMarkup(profile) {
    return '<div class="guard-overlay night-overlay"><div class="guard-panel" role="dialog" aria-modal="true">' + (profile ? overlayAvatar(profile) : '') + svgArt('night') + '<h2>晚上啦，晚安时间到 🌙</h2><p>' + curfewCopy(profile) + '</p><button type="button" class="parent-unlock" id="parent-unlock">家长解锁</button></div></div>';
  }
  function showCurfew() {
    var profile = activeProfile();
    if (activeOverlay === 'curfew') return;
    parentUnlockOpen = false;
    onForcePause();
    introAcknowledged = false;
    setOverlay('curfew', curfewMarkup(profile), 'guard-night-layer');
    playVoice(profile ? 'night_' + profile.id : 'night_default', curfewCopy(profile));
    root.querySelector('#parent-unlock').addEventListener('click', function () {
      if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
      openParentUnlock('curfew');
    });
  }
  function openParentUnlock(context) {
    if (parentUnlockOpen) return;
    parentUnlockOpen = true;
    unlockContext = context;
    var a = Math.floor(Math.random() * 9) + 6;
    var b = Math.floor(Math.random() * 8) + 5;
    var modal = global.document.createElement('div');
    modal.className = 'parent-unlock-modal';
    modal.innerHTML = '<div class="parent-unlock-card" role="dialog" aria-modal="true" aria-labelledby="unlock-title"><h2 id="unlock-title">家长解锁</h2><p>算一算再继续哦</p><div class="math-problem">' + a + ' + ' + b + ' = ?</div><input id="unlock-answer" type="number" inputmode="numeric" aria-label="答案" autocomplete="off"><div class="unlock-error" id="unlock-error" role="status"></div><div class="modal-actions"><button type="button" class="guard-primary" id="unlock-confirm">确认解锁</button><button type="button" class="guard-cancel-button" id="unlock-cancel">取消</button></div></div>';
    root.appendChild(modal);
    var input = modal.querySelector('#unlock-answer');
    function submit() {
      if (Number(input.value) !== a + b) {
        var card = modal.querySelector('.parent-unlock-card');
        card.classList.remove('unlock-shake');
        void card.offsetWidth;
        card.classList.add('unlock-shake');
        input.value = '';
        modal.querySelector('#unlock-error').textContent = '再算算看哦～';
        return;
      }
      parentUnlockOpen = false;
      if (unlockContext === 'cooldown') {
        var record = activeRecord();
        if (record) { record.lockedUntil = 0; record.activePlayMs = 0; record.tenMinReminded = false; record.lastActiveAt = 0; }
        introAcknowledged = false;
      } else {
        try { global.sessionStorage.setItem(BYPASS_KEY, String(Date.now() + 30 * 60 * 1000)); } catch (error) {}
        introAcknowledged = false;
      }
      modal.remove();
      saveState();
      notify();
      syncGuards(true);
    }
    modal.querySelector('#unlock-confirm').addEventListener('click', submit);
    modal.querySelector('#unlock-cancel').addEventListener('click', function () { parentUnlockOpen = false; modal.remove(); });
    input.addEventListener('keydown', function (event) { if (event.key === 'Enter') { event.preventDefault(); submit(); } });
    input.focus();
  }
  function normalizeExpiredCooldown(record) {
    if (record && record.lockedUntil && record.lockedUntil <= Date.now()) {
      record.lockedUntil = 0; record.activePlayMs = 0; record.tenMinReminded = false; saveState(); return true;
    }
    return false;
  }
  function resetAfterLongBreak(record, now) {
    if (record && record.lockedUntil === 0 && record.lastActiveAt > 0 && now - record.lastActiveAt >= CONFIG.COOLDOWN_MS) {
      record.activePlayMs = 0;
      record.tenMinReminded = false;
      saveState();
      notify();
    }
  }
  function syncGuards(fromReload) {
    var profile = activeProfile();
    if (isCurfewTime() && !isCurfewBypassed()) { showCurfew(); return; }
    if (!profile) { showPicker(false); return; }
    var record = activeRecord();
    normalizeExpiredCooldown(record);
    if (record.lockedUntil > Date.now()) { showCooldownLock(fromReload === true); return; }
    if (parentUnlockOpen || activeOverlay === 'picker' || activeOverlay === 'opening' || activeOverlay === 'warning') return;
    if (!introAcknowledged || sessionChildId !== state.activeChildId) { sessionChildId = state.activeChildId; introAcknowledged = false; showOpening(); return; }
    if (activeOverlay) clearOverlay();
  }
  function lockChild() {
    var record = activeRecord();
    if (!record) return;
    record.lockedUntil = Date.now() + CONFIG.COOLDOWN_MS;
    record.activePlayMs = 0;
    record.tenMinReminded = false;
    saveState();
    introAcknowledged = false;
    notify();
    showCooldownLock(false);
  }
  function tick() {
    if (!state.activeChildId) return;
    var now = Date.now();
    var record = activeRecord();
    if (isCurfewTime() && !isCurfewBypassed()) { showCurfew(); return; }
    if (record.lockedUntil > now) { showCooldownLock(true); return; }
    normalizeExpiredCooldown(record);
    resetAfterLongBreak(record, now);
    if (global.document.hidden || !introAcknowledged || sessionChildId !== state.activeChildId || parentUnlockOpen || activeOverlay === 'picker' || activeOverlay === 'opening' || activeOverlay === 'warning' || activeOverlay === 'cooldown' || activeOverlay === 'curfew') return;
    record.activePlayMs += 1000;
    record.lastActiveAt = now;
    if (now - lastSaveAt >= 5000) saveState();
    if (record.activePlayMs >= CONFIG.LOCK_MS) { lockChild(); return; }
    if (record.activePlayMs >= CONFIG.WARN_MS && !record.tenMinReminded) {
      record.tenMinReminded = true;
      saveState();
      showTenMinWarning();
      notify();
      return;
    }
    if (record.activePlayMs % 15000 === 0) notify();
  }
  function keydown(event) {
    if (!isBlockingInput() || event.code !== 'Space') return;
    event.preventDefault();
    if (event.stopImmediatePropagation) event.stopImmediatePropagation();
    else if (event.stopPropagation) event.stopPropagation();
    if (event.repeat) return;
    if ((activeOverlay === 'opening' || activeOverlay === 'warning') && Date.now() >= overlayReadyAt) {
      var button = root && root.querySelector(activeOverlay === 'opening' ? '#opening-ack' : '#warning-ack');
      if (button) button.click();
    }
  }
  function visibilityChanged() {
    saveState();
    if (!global.document.hidden) { syncGuards(true); tick(); }
  }
  function beforeUnload() { saveState(); }
  function init(options) {
    options = options || {};
    if (typeof options.onForcePause === 'function') onForcePause = options.onForcePause;
    if (typeof options.onStateChange === 'function') onStateChange = options.onStateChange;
    if (typeof options.onResume === 'function') onResume = options.onResume;
    if (initialized) { syncGuards(true); return; }
    initialized = true;
    root = global.document.getElementById('guard-root');
    if (!root) { root = global.document.createElement('div'); root.id = 'guard-root'; global.document.body.appendChild(root); }
    global.document.addEventListener('visibilitychange', visibilityChanged);
    global.addEventListener('beforeunload', beforeUnload);
    global.addEventListener('keydown', keydown);
    timer = global.setInterval(tick, 1000);
    curfewTimer = global.setInterval(function () { syncGuards(true); }, 15000);
    if (isCurfewTime() && !isCurfewBypassed()) {
      syncGuards(true);
      return;
    }
    introAcknowledged = false;
    sessionChildId = null;
    showPicker(false);
  }
  function isBlockingInput() { return !!activeOverlay || parentUnlockOpen; }
  function getActiveChild() {
    var profile = activeProfile();
    if (!profile) return null;
    return { id: profile.id, name: profile.name, accent: profile.accent, badgeBg: profile.badgeBg, avatarSvg: profile.avatarSvg, avatarHtml: renderAvatar(profile, false), smallAvatarHtml: renderAvatar(profile, true) };
  }
  function getStars() { var record = activeRecord(); return record ? clampNumber(record.stars, 0, 5) : 0; }
  function setStars(value) { var record = activeRecord(); if (!record) return; record.stars = clampNumber(value, 0, 5); saveState(); notify(); }
  function getEyeEnergy() {
    var record = activeRecord();
    var activePlayMs = record ? record.activePlayMs : 0;
    var ratio = Math.max(0, Math.min(1, 1 - activePlayMs / CONFIG.LOCK_MS));
    var stateName = activePlayMs < CONFIG.WARN_MS ? 'fresh' : (activePlayMs < 15 * 60 * 1000 ? 'warn' : 'low');
    return { ratio: ratio, state: stateName };
  }
  function openProfilePicker() { if (isCurfewTime() && !isCurfewBypassed()) return; showPicker(true, activeOverlay || ''); }
  NS.Guard = {
    CONFIG: CONFIG,
    PROFILES: PROFILES,
    init: init,
    getActiveChild: getActiveChild,
    getStars: getStars,
    setStars: setStars,
    getEyeEnergy: getEyeEnergy,
    renderAvatar: renderAvatar,
    isCurfewTime: isCurfewTime,
    isBlockingInput: isBlockingInput,
    openProfilePicker: openProfilePicker
  };
})(window);
