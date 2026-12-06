(function (global) {
  'use strict';
  var NS = global.NumberSense = global.NumberSense || {};
  var root = null; var api = null; var current = null; var active = false;
  var counted = 0; var complete = false; var lastN = 0; var lastItemId = null; var lastTheme = null; var firstRound = true; var recentTargets = [];
  var lastSpaceCountTime = 0; var completionAt = 0; var modalUnlockAt = 0; var timers = []; var roundToken = 0;
  var starAwardedForRound = false; var roundUiReady = false;
  function later(fn, delay) { var id = global.setTimeout(fn, delay); timers.push(id); return id; }
  function clearTimers() { timers.forEach(global.clearTimeout); timers = []; }
  function randomTarget() {
    var pool;
    if (firstRound) {
      pool = [2, 3, 4, 5];
    } else if (lastN >= 8) {
      pool = [2, 3, 4, 5];
    } else if (recentTargets.length >= 2 && recentTargets[recentTargets.length - 1] >= 6 && recentTargets[recentTargets.length - 2] >= 6) {
      pool = [1, 2, 3, 4, 5];
    } else {
      pool = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    }
    var candidates = pool.filter(function (value) { return value !== lastN; });
    if (recentTargets.length >= 2) {
      var avoid = recentTargets[recentTargets.length - 2];
      var variedCandidates = candidates.filter(function (value) { return value !== avoid; });
      if (variedCandidates.length >= 2) candidates = variedCandidates;
    }
    var n = candidates[Math.floor(Math.random() * candidates.length)];
    lastN = n;
    recentTargets.push(n);
    if (recentTargets.length > 4) recentTargets.shift();
    return n;
  }
  function makeRound() {
    roundToken += 1;
    if (NS.Audio && NS.Audio.stopSpeech) NS.Audio.stopSpeech();
    clearTimers(); counted = 0; complete = false; completionAt = 0; starAwardedForRound = false; roundUiReady = false;
    current = { target: randomTarget(), item: NS.Themes.pickRandomItem('all', lastItemId, lastTheme), counts: Array.from({ length: lastN }, function () { return 0; }) };
    var child = NS.Guard && NS.Guard.getActiveChild && NS.Guard.getActiveChild();
    var childId = child ? child.id : 'default';
    if (NS.Audio && NS.Audio.preloadClips) {
      NS.Audio.preloadClips(['sum_' + current.item.id + '_' + current.target, 'praise_' + childId, 'hint_next']);
    }
    lastItemId = current.item.id;
    lastTheme = current.item.theme;
    renderRound();
    var firstPrompt = '数一数，有几' + current.item.unit + current.item.name + '呢？点一点，或者拍空格键吧！';
    var nextPrompt = '数一数，有几' + current.item.unit + current.item.name + '吧！';
    if (NS.Audio && NS.Audio.playClipSequence) {
      NS.Audio.playClipSequence(firstRound ? ['ask_' + current.item.id, 'hint_start'] : ['ask_' + current.item.id], firstRound ? firstPrompt : nextPrompt);
    } else if (NS.Audio) {
      NS.Audio.speak(firstRound ? firstPrompt : nextPrompt);
    }
    firstRound = false;
  }
  function renderRound() {
    if (!root || !current) return;
    var rowCount = current.target <= 5 ? 1 : 2;
    var stageClass = rowCount === 2 ? 'item-stage is-ten-frame' : 'item-stage is-five-frame';
    var nextIndex = current.counts.findIndex(function (value) { return !value; });
    var frameRows = [];
    for (var r = 0; r < rowCount; r += 1) {
      var cells = [];
      for (var c = 0; c < 5; c += 1) {
        var idx = r * 5 + c;
        if (idx < current.target) {
          cells.push('<div class="frame-cell"><button class="item-slot clickable' + (idx === nextIndex ? ' next-target' : '') + '" type="button" data-index="' + idx + '" aria-label="第' + (idx + 1) + '个' + current.item.name + '">' + current.item.svg(idx) + '</button></div>');
        } else {
          cells.push('<div class="frame-cell"><div class="empty-frame-slot" aria-hidden="true"></div></div>');
        }
      }
      frameRows.push('<div class="five-frame-row" data-row="' + r + '"><span class="five-complete-pill" aria-hidden="true">满 5 个 ⭐</span>' + cells.join('') + '</div>');
    }
    root.innerHTML = '<div class="game-heading"><h1>点一点，数出来</h1><div class="prompt-bubble">数感小挑战</div></div>' +
      '<section class="stage-card" aria-live="polite"><div class="stage-top"><p class="question-line">有几' + current.item.unit + current.item.name + '？</p><div class="live-counter" id="live-counter">0</div></div><div class="' + stageClass + '" id="item-stage">' +
      frameRows.join('') +
      '</div><div class="stage-footer"><div class="hint-bar">拍拍空格键 ⌨️　或　鼠标点一点 🖱️</div><div class="completion-area" aria-live="polite"></div></div></section>';
    Array.prototype.forEach.call(root.querySelectorAll('.item-slot'), function (button) { button.addEventListener('click', function () { this.blur(); if (active) countIndex(Number(this.dataset.index), false); }); });
  }
  function refreshFrameRows() {
    if (!root) return;
    Array.prototype.forEach.call(root.querySelectorAll('.five-frame-row'), function (rowEl) {
      var r = Number(rowEl.getAttribute('data-row'));
      var isComplete = !!current && current.target >= (r + 1) * 5;
      for (var c = 0; isComplete && c < 5; c += 1) {
        isComplete = current.counts[r * 5 + c] > 0;
      }
      rowEl.classList.toggle('is-five-complete', isComplete);
    });
  }

  function refreshTargets() {
    if (!root) return;
    var nextIndex = !complete && current ? current.counts.findIndex(function (value) { return !value; }) : -1;
    Array.prototype.forEach.call(root.querySelectorAll('.item-slot'), function (slot) { slot.classList.toggle('next-target', Number(slot.dataset.index) === nextIndex); });
  }
  function burstSparkles(slot) {
    for (var i = 0; i < 8; i += 1) {
      var particle = global.document.createElement('span'); particle.className = 'sparkle-particle'; particle.style.setProperty('--dx', (Math.cos(i * Math.PI / 4) * 40) + 'px'); particle.style.setProperty('--dy', (Math.sin(i * Math.PI / 4) * 40) + 'px'); particle.style.setProperty('--sparkle-color', current.item.color); slot.appendChild(particle); later(function () { if (particle.parentNode) particle.parentNode.removeChild(particle); }, 700);
    }
  }
  function countIndex(index, fromSpace) {
    if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
    if (NS.Guard && NS.Guard.isBlockingInput && NS.Guard.isBlockingInput()) return;
    if (!active || !current || complete || current.counts[index]) {
      if (!complete && current && current.counts[index]) replayIndex(index);
      return;
    }
    if (fromSpace) {
      var now = Date.now();
      if (now - lastSpaceCountTime < 380) return;
      lastSpaceCountTime = now;
      if (now - completionAt < 600) return;
    }
    counted += 1; current.counts[index] = counted;
    refreshFrameRows();
    var slot = root.querySelector('[data-index="' + index + '"]');
    if (!slot) return;
    slot.classList.add('is-counted');
    var badge = global.document.createElement('span'); badge.className = 'count-badge'; badge.textContent = String(counted); slot.appendChild(badge);
    burstSparkles(slot);
    var counter = root.querySelector('#live-counter'); counter.textContent = String(counted); counter.classList.remove('bump'); void counter.offsetWidth; counter.classList.add('bump');
    if (counted < current.target) {
      if (NS.Audio) { NS.Audio.warm(); NS.Audio.playCountNote(counted); NS.Audio.speakCount(counted); }
    } else if (counted === current.target) {
      complete = true; completionAt = Date.now(); refreshTargets();
      if (NS.Audio) { NS.Audio.warm(); NS.Audio.playCountNote(counted); }
      finishRound(counted, roundToken);
    }
  }
  function replayIndex(index) {
    if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
    var slot = root && root.querySelector('[data-index="' + index + '"]');
    if (!slot || !current || !current.counts[index]) return;
    slot.classList.remove('replay'); void slot.offsetWidth; slot.classList.add('replay');
    if (NS.Audio) { NS.Audio.playSoftChime(current.counts[index]); NS.Audio.speakCount(current.counts[index]); }
  }
  function countNext() {
    if (!current || complete) return;
    var index = current.counts.findIndex(function (value) { return !value; });
    if (index >= 0) countIndex(index, true);
  }
  function finishRound(finalCount, token) {
    var runSummary = function () {
      if (!active || !current || token !== roundToken) return;
      later(function () {
        if (!active || !current || token !== roundToken) return;
        Array.prototype.forEach.call(root.querySelectorAll('.item-slot'), function (slot) { slot.classList.add('is-dancing'); });
        var completionArea = root.querySelector('.completion-area');
        if (completionArea && !completionArea.querySelector('.summary-banner')) {
          var banner = global.document.createElement('div'); banner.className = 'summary-banner'; banner.innerHTML = '<span class="summary-number">' + current.target + '</span><span class="summary-copy">一共有' + current.target + current.item.unit + current.item.name + '！</span>'; completionArea.appendChild(banner);
        }
        if (NS.Audio) NS.Audio.playRoundComplete();
        if (!starAwardedForRound) {
          starAwardedForRound = true;
          if (api && api.awardStar) api.awardStar();
        }
        var child = NS.Guard && NS.Guard.getActiveChild && NS.Guard.getActiveChild();
        var praise = child ? child.name + '太棒啦！' : '太棒啦！';
        var praiseText = '一共' + NS.Themes.formatChineseCount(current.target, current.item) + '！' + praise;
        var praiseClips = ['sum_' + current.item.id + '_' + current.target, 'praise_' + (child ? child.id : 'default')];
        var afterPraise = function () {
          later(function () {
            if (!active || !current || token !== roundToken) return;
            if (api && api.getStars && api.getStars() >= 5) {
              showGrandCelebration();
              roundUiReady = true;
            } else {
              showNextButton();
              roundUiReady = true;
              completionAt = Date.now() - 600;
              if (NS.Audio && NS.Audio.playClip) NS.Audio.playClip('hint_next', '点鼠标或者按空格键到下一题哦！');
            }
          }, 150);
        };
        if (NS.Audio && NS.Audio.playClipSequence) {
          NS.Audio.playClipSequence(praiseClips, praiseText, { fallbackMs: 12000, mutedDelayMs: 900, onEnd: afterPraise });
        } else if (NS.Audio) {
          NS.Audio.speak(praiseText, { fallbackMs: 7000, mutedDelayMs: 900, onEnd: afterPraise });
        } else {
          afterPraise();
        }
      }, 100);
    };
    if (NS.Audio) {
      NS.Audio.speakCount(finalCount, { fallbackMs: 2200, mutedDelayMs: 450, onEnd: runSummary });
    } else {
      runSummary();
    }
  }
  function ensureRoundCompleteUi() {
    if (!active || !current || !complete) return;
    refreshFrameRows();
    Array.prototype.forEach.call(root.querySelectorAll('.item-slot'), function (slot) { slot.classList.add('is-dancing'); });
    var completionArea = root.querySelector('.completion-area');
    if (completionArea && !completionArea.querySelector('.summary-banner')) {
      var banner = global.document.createElement('div');
      banner.className = 'summary-banner';
      banner.innerHTML = '<span class="summary-number">' + current.target + '</span><span class="summary-copy">一共有' + current.target + current.item.unit + current.item.name + '！</span>';
      completionArea.appendChild(banner);
    }
    if (!starAwardedForRound) {
      starAwardedForRound = true;
      if (api && api.awardStar) api.awardStar();
    }
    if (api && api.getStars && api.getStars() >= 5) {
      if (!root.querySelector('.modal-backdrop')) showGrandCelebration();
    } else {
      showNextButton();
      completionAt = Date.now() - 600;
    }
    roundUiReady = true;
  }
  function showNextButton() {
    if (!active || !root || !complete) return;
    if (root.querySelector('.next-button')) return;
    var button = global.document.createElement('button'); button.type = 'button'; button.className = 'next-button'; button.textContent = '下一题 ▶';
    button.addEventListener('click', function () {
      this.blur();
      if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
      makeRound();
    });
    var completionArea = root.querySelector('.completion-area');
    if (completionArea) completionArea.appendChild(button);
  }
  function showGrandCelebration() {
    if (!active || !root) return;
    if (NS.Fireworks) NS.Fireworks.launch(4500);
    var child = NS.Guard && NS.Guard.getActiveChild && NS.Guard.getActiveChild();
    var childName = child ? child.name : '';
    var celebText = '哇！' + childName + '集满五颗大星星啦！放彩色礼花咯！你真棒！';
    if (NS.Audio && NS.Audio.playClip) NS.Audio.playClip('star5_' + (child ? child.id : 'default'), celebText);
    var heading = (child ? child.name + '，' : '') + '集满 5 颗大星星啦！';
    var backdrop = global.document.createElement('div'); backdrop.className = 'modal-backdrop'; backdrop.innerHTML = '<div class="grand-modal" role="dialog" aria-modal="true"><svg class="trophy-art" viewBox="0 0 220 150" xmlns="http://www.w3.org/2000/svg" aria-label="五颗星星奖杯"><path d="M74 100h72v18H74z" fill="#f2b93f"/><path d="M60 118h100v15H60z" rx="7" fill="#ffd864"/><path d="M87 29h46v60c0 23-46 23-46 0z" fill="#ffd04b" stroke="#eea82e" stroke-width="4"/><path d="M87 42H58c0 38 23 38 31 31M133 42h29c0 38-23 38-31 31" fill="none" stroke="#f4b839" stroke-width="10" stroke-linecap="round"/><path d="m110 43 5 10 11 1-8 7 3 11-11-6-10 6 3-11-8-7 11-1z" fill="#fff9c2"/><path d="m46 24 4 7 8 1-6 5 2 8-8-4-7 4 2-8-6-5 8-1zm136 0 4 7 8 1-6 5 2 8-8-4-7 4 2-8-6-5 8-1z" fill="#ffd044"/><circle cx="92" cy="83" r="4" fill="#f6ab36"/><circle cx="128" cy="83" r="4" fill="#f6ab36"/></svg><h2>' + heading + '</h2><p>你是数数小明星，彩色礼花为你绽放！</p><div class="modal-actions"><button class="play-again" type="button" disabled>再玩一轮 🎉</button><button class="go-home" type="button" disabled>休息眼睛 · 回首页 👀</button></div></div>';
    root.appendChild(backdrop);
    var buttons = backdrop.querySelectorAll('button');
    modalUnlockAt = Date.now() + 1200;
    later(function () { buttons.forEach(function (button) { button.disabled = false; button.addEventListener('click', function () { this.blur(); resetAndLeave(this.classList.contains('play-again')); }); }); }, 1200);
  }
  function resetAndLeave(playAgain) { roundToken += 1; if (NS.Audio && NS.Audio.stopSpeech) NS.Audio.stopSpeech(); if (api && api.resetStars) api.resetStars(); if (NS.Fireworks) NS.Fireworks.stop(); if (playAgain) makeRound(); else if (api && api.goHome) api.goHome(); }
  function onGuardResume() {
    if (active && complete && !roundUiReady) {
      ensureRoundCompleteUi();
    }
  }
  function keydown(event) {
    if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
    if (NS.Guard && NS.Guard.isBlockingInput && NS.Guard.isBlockingInput()) return;
    if (!active || event.code !== 'Space') return;
    var target = event.target;
    if (target && (target.tagName === 'BUTTON' || target.tagName === 'SELECT' || target.tagName === 'INPUT')) { event.preventDefault(); return; }
    event.preventDefault();
    if (event.repeat) return;
    if (complete) {
      var modal = root.querySelector('.modal-backdrop');
      if (modal) {
        if (Date.now() >= modalUnlockAt) {
          var playAgain = root.querySelector('.play-again');
          if (playAgain && !playAgain.disabled) playAgain.click();
        }
        return;
      }
      var next = root.querySelector('.next-button');
      if (next) {
        if (Date.now() - completionAt < 600) return;
        next.click();
        return;
      }
      if (Date.now() - completionAt >= 2000) { ensureRoundCompleteUi(); }
      return;
    }
    countNext();
  }
  function mount(container, gameApi) { root = container; api = gameApi; active = true; firstRound = true; lastN = 0; recentTargets = []; lastItemId = null; lastTheme = null; if (NS.Themes && NS.Themes.resetRotation) NS.Themes.resetRotation(); var child = NS.Guard && NS.Guard.getActiveChild && NS.Guard.getActiveChild(); var childId = child ? child.id : 'default'; if (NS.Audio && NS.Audio.preloadClips) NS.Audio.preloadClips(['num_1', 'num_2', 'num_3', 'num_4', 'num_5', 'num_6', 'num_7', 'num_8', 'num_9', 'num_10', 'hint_next', 'praise_' + childId, 'star5_' + childId]); global.addEventListener('keydown', keydown); makeRound(); }
  function unmount() { roundToken += 1; if (NS.Audio && NS.Audio.stopSpeech) NS.Audio.stopSpeech(); active = false; clearTimers(); starAwardedForRound = false; roundUiReady = false; recentTargets = []; global.removeEventListener('keydown', keydown); if (root) root.innerHTML = ''; root = null; current = null; }
  function onSettingsChanged() { if (active) { modalUnlockAt = 0; if (NS.Fireworks) NS.Fireworks.stop(); makeRound(); } }
  NS.Game1 = { mount: mount, unmount: unmount, onSettingsChanged: onSettingsChanged, onGuardResume: onGuardResume };
})(window);
