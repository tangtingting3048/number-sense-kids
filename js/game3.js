(function (global) {
  'use strict';
  var NS = global.NumberSense = global.NumberSense || {};
  var root = null;
  var api = null;
  var active = false;
  var current = null;
  var roundIndex = 0;
  var lastPairKey = '';
  var lastSignature = '';
  var lastMode = '';
  var complete = false;
  var showPairing = false;
  var showCounts = false;
  var pairingAnim = false;
  var starAwardedForRound = false;
  var roundUiReady = false;
  var completionAt = 0;
  var modalUnlockAt = 0;
  var timers = [];
  var roundToken = 0;
  var feedback = '';

  function later(fn, delay) {
    var id = global.setTimeout(fn, delay);
    timers.push(id);
    return id;
  }
  function clearTimers() {
    timers.forEach(global.clearTimeout);
    timers = [];
  }
  function childId() {
    var child = NS.Guard && NS.Guard.getActiveChild && NS.Guard.getActiveChild();
    return child ? child.id : 'default';
  }
  function defaultFeedback() {
    return NS.isTouchDevice && NS.isTouchDevice() ? '点一点比较多或少的那一排，一样多就点「一样多！」' : '点一点比较多或少的那一排，一样多就点「一样多！」（或按 ↑ ↓ =）';
  }
  function itemList() {
    return NS.Themes && NS.Themes.ITEMS ? NS.Themes.ITEMS : [];
  }
  function pickPair() {
    var list = itemList();
    if (list.length < 2) return { top: list[0], bottom: list[0] };
    var fallback = null;
    for (var attempt = 0; attempt < 30; attempt += 1) {
      var top = list[Math.floor(Math.random() * list.length)];
      var bottom = list[Math.floor(Math.random() * list.length)];
      if (!top || !bottom || top.id === bottom.id) continue;
      var key = top.id + '|' + bottom.id;
      fallback = { top: top, bottom: bottom, key: key };
      if (key === lastPairKey) continue;
      if (top.theme !== bottom.theme || Math.random() < 0.55) return fallback;
    }
    return fallback || { top: list[0], bottom: list[1], key: list[0].id + '|' + list[1].id };
  }
  function randomUnequalCounts() {
    var top = 1;
    var bottom = 2;
    for (var attempt = 0; attempt < 30; attempt += 1) {
      top = 1 + Math.floor(Math.random() * 5);
      bottom = 1 + Math.floor(Math.random() * 5);
      if (top !== bottom && top + '|' + bottom !== lastSignature) return { top: top, bottom: bottom };
    }
    if (top === bottom) bottom = top === 5 ? 4 : top + 1;
    return { top: top, bottom: bottom };
  }
  function makeRound() {
    roundToken += 1;
    if (NS.Audio && NS.Audio.stopSpeech) NS.Audio.stopSpeech();
    clearTimers();
    complete = false;
    showPairing = false;
    showCounts = false;
    pairingAnim = false;
    starAwardedForRound = false;
    roundUiReady = false;
    completionAt = 0;
    feedback = defaultFeedback();
    roundIndex += 1;

    var mode;
    var counts;
    if (roundIndex === 1) {
      mode = 'more';
      var obvious = [[4, 1], [5, 2], [1, 4], [2, 5], [4, 2], [2, 4], [5, 1], [1, 5]];
      var obviousPair = obvious[Math.floor(Math.random() * obvious.length)];
      counts = { top: obviousPair[0], bottom: obviousPair[1] };
    } else if (roundIndex === 2) {
      mode = Math.random() < 0.65 ? 'more' : 'less';
      counts = randomUnequalCounts();
    } else {
      var roll = Math.random();
      mode = roll < 0.5 ? 'more' : (roll < 0.75 ? 'less' : 'equal');
      if (mode === 'equal' && lastMode === 'equal') mode = 'more';
      if (mode === 'equal') {
        var equalValue = [2, 3, 4, 5][Math.floor(Math.random() * 4)];
        counts = { top: equalValue, bottom: equalValue };
      } else {
        counts = randomUnequalCounts();
      }
    }
    var signature = counts.top + '|' + counts.bottom;
    if (roundIndex > 1 && signature === lastSignature) {
      if (mode === 'equal') counts.top = counts.bottom = counts.top === 5 ? 2 : counts.top + 1;
      else counts = randomUnequalCounts();
      signature = counts.top + '|' + counts.bottom;
    }
    var pair = pickPair();
    lastPairKey = pair.key || (pair.top.id + '|' + pair.bottom.id);
    lastSignature = signature;
    lastMode = mode;
    current = {
      mode: mode,
      topCount: counts.top,
      bottomCount: counts.bottom,
      topItem: pair.top,
      bottomItem: pair.bottom,
      expectedAnswer: mode === 'equal' ? 'equal' : (mode === 'more' ? (counts.top > counts.bottom ? 'top' : 'bottom') : (counts.top < counts.bottom ? 'top' : 'bottom'))
    };
    renderRound();
    var askClip = mode === 'less' ? 'g3_ask_less' : (mode === 'equal' ? 'g3_ask_equal' : 'g3_ask_more');
    var askText = mode === 'less' ? '哪一排比较少？' : (mode === 'equal' ? '哪一排比较多？一样多就点下面的按钮！' : '哪一排比较多？');
    if (NS.Audio && NS.Audio.playClip) NS.Audio.playClip(askClip, askText);
    var rToken = roundToken;
    var rIdx = roundIndex;
    later(function () {
      if (!active || !current || rToken !== roundToken || rIdx !== roundIndex) return;
      if (NS.Audio && NS.Audio.preloadClips) {
        var clips = ['praise_' + childId()];
        if (rIdx === 1) clips.push('g3_ask_less', 'g3_ask_equal');
        if (api && api.getStars && api.getStars() >= 4) clips.push('star5_' + childId());
        NS.Audio.preloadClips(clips);
      }
    }, 900);
  }
  function rowMarkup(row, item, count) {
    var cells = [];
    for (var c = 0; c < 5; c += 1) {
      cells.push(c < count ? '<span class="g3-cell has-item">' + item.svg(c) + '</span>' : '<span class="g3-cell is-empty" aria-hidden="true"></span>');
    }
    return '<button type="button" class="g3-camp-row is-' + row + '" id="g3-row-' + row + '" aria-label="' + (row === 'top' ? '上面一排' : '下面一排') + '"><span class="g3-count-pill" id="g3-' + row + '-count">' + (showCounts ? count : '?') + '</span>' + cells.join('') + '</button>';
  }
  function bridgeMarkup() {
    var pairCount = Math.min(current.topCount, current.bottomCount);
    var slots = ['<span class="g3-bridge-spacer">🤝</span>'];
    for (var c = 0; c < 5; c += 1) {
      slots.push(c < pairCount ? '<span class="g3-bridge-cell" data-pair="' + c + '"><span class="g3-bridge-line"></span><span class="g3-bridge-icon">🤝</span></span>' : '<span class="g3-bridge-cell is-unused"></span>');
    }
    return '<div class="g3-bridge-row" id="g3-bridge-row" aria-hidden="true">' + slots.join('') + '</div>';
  }
  function renderRound() {
    if (!root || !current) return;
    var less = current.mode === 'less';
    var sub = roundIndex >= 3 || current.mode === 'equal' ? '<small class="g3-question-sub">如果一样多，点下面 ⚖️ 哦</small>' : '';
    root.innerHTML = '<div class="game-heading"><h1>比多少 · 找好朋友</h1><div class="prompt-bubble">一眼识数</div></div>' +
      '<section class="stage-card g3-stage-card" aria-live="polite"><div class="g3-question-bar"><span class="g3-mode-badge is-' + (less ? 'less' : 'more') + '">' + (less ? '🌱' : '👑') + '</span><div class="g3-question-copy"><p class="g3-question-text">' + (less ? '哪一排比较少？' : '哪一排比较多？') + '</p>' + sub + '</div><button type="button" class="g2-replay-btn" id="g3-replay" aria-label="再听一遍">🔊</button></div>' +
      '<div class="g3-arena">' + rowMarkup('top', current.topItem, current.topCount) + bridgeMarkup() + rowMarkup('bottom', current.bottomItem, current.bottomCount) + '</div>' +
      '<div id="g3-action-bar" class="g3-action-bar"><button type="button" class="g3-action-btn g3-helper-btn" id="g3-hint-btn">🤝 找好朋友帮帮忙</button><button type="button" class="g3-action-btn g3-equal-btn" id="g3-equal-btn">⚖️ 一样多！</button></div>' +
      '<div class="stage-footer"><div class="hint-bar g3-feedback" id="g3-feedback">' + feedback + '</div><div class="completion-area" aria-live="polite"></div></div></section>';
  }
  function renderArenaState() {
    if (!root || !current) return;
    var top = root.querySelector('#g3-top-count');
    var bottom = root.querySelector('#g3-bottom-count');
    if (top) top.textContent = showCounts ? String(current.topCount) : '?';
    if (bottom) bottom.textContent = showCounts ? String(current.bottomCount) : '?';
    var feedbackEl = root.querySelector('#g3-feedback');
    if (feedbackEl) feedbackEl.textContent = feedback;
  }
  function markExcess() {
    if (!root || !current) return;
    var pairCount = Math.min(current.topCount, current.bottomCount);
    ['top', 'bottom'].forEach(function (row) {
      var cells = root.querySelectorAll('#g3-row-' + row + ' .g3-cell');
      Array.prototype.forEach.call(cells, function (cell, index) { cell.classList.toggle('is-extra', index >= pairCount && index < (row === 'top' ? current.topCount : current.bottomCount)); });
    });
  }
  function markWinners() {
    if (!root || !current) return;
    var top = root.querySelector('#g3-row-top');
    var bottom = root.querySelector('#g3-row-bottom');
    if (top) top.classList.toggle('is-winner', current.expectedAnswer === 'top' || current.expectedAnswer === 'equal');
    if (bottom) bottom.classList.toggle('is-winner', current.expectedAnswer === 'bottom' || current.expectedAnswer === 'equal');
    Array.prototype.forEach.call(root.querySelectorAll('.g3-camp-row.is-winner .g3-cell.has-item'), function (cell) { cell.classList.add('is-dancing'); });
  }
  function revealPairing(token, withSound, onDone) {
    if (!active || !current || token !== roundToken) return;
    showPairing = true;
    showCounts = true;
    pairingAnim = true;
    renderArenaState();
    markExcess();
    var hint = root.querySelector('#g3-hint-btn');
    if (hint) { hint.classList.add('is-active'); hint.disabled = true; }
    var equalButton = root.querySelector('#g3-equal-btn');
    if (current.expectedAnswer === 'equal' && !complete && equalButton) {
      equalButton.classList.add('is-guided');
      if (!equalButton.querySelector('.g2-hand-pointer')) equalButton.insertAdjacentHTML('beforeend', '<span class="g2-hand-pointer" aria-hidden="true">👆</span>');
    }
    var pairCells = root.querySelectorAll('.g3-bridge-cell[data-pair]');
    var pairCount = Math.min(current.topCount, current.bottomCount);
    var alreadyComplete = true;
    Array.prototype.forEach.call(pairCells, function (cell) { if (!cell.classList.contains('is-paired')) alreadyComplete = false; });
    var step = alreadyComplete ? 0 : 135;
    for (var i = 0; i < pairCount; i += 1) {
      (function (index) {
        later(function () {
          if (!active || !current || token !== roundToken) return;
          var cell = root.querySelector('.g3-bridge-cell[data-pair="' + index + '"]');
          if (cell) cell.classList.add('is-paired');
          if (withSound && NS.Audio && NS.Audio.playCountNote) NS.Audio.playCountNote(index + 1);
        }, step * index);
      }(i));
    }
    later(function () {
      if (!active || !current || token !== roundToken) return;
      pairingAnim = false;
      if (onDone) onDone();
    }, alreadyComplete ? 140 : pairCount * 135 + 140);
  }
  function playHintAudio() {
    var clip = current.mode === 'less' ? 'g3_hint_less' : (current.mode === 'equal' ? 'g3_hint_equal' : 'g3_hint_more');
    var text = current.mode === 'equal' ? '排整齐比一比，两排是不是一样多呢？' : (current.mode === 'less' ? '排整齐比一比，哪一排更少呢？' : '排整齐比一比，哪一排更多呢？');
    if (NS.Audio && NS.Audio.playClip) NS.Audio.playClip(clip, text);
  }
  function playWrongAudio() {
    var clip = current.expectedAnswer === 'equal' ? 'g3_wrong_equal' : (current.mode === 'less' ? 'g3_wrong_less' : 'g3_wrong_more');
    var text = current.expectedAnswer === 'equal' ? '不对哦，再看一下，是不是两排都一样多呢？' : (current.mode === 'less' ? '不对哦，再看看吧，这次要找更少的。' : '不对哦，再看一下，这次要找更多的。');
    if (NS.Audio && NS.Audio.playClip) NS.Audio.playClip(clip, text);
  }
  function triggerHint() {
    if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
    if (NS.Guard && NS.Guard.isBlockingInput && NS.Guard.isBlockingInput()) return;
    if (!active || !current || complete || showPairing || pairingAnim) return;
    feedback = current.mode === 'equal' ? '排整齐比一比，两排是不是一样多呢？' : (current.mode === 'less' ? '排整齐比一比，哪一排更少呢？' : '排整齐比一比，哪一排更多呢？');
    renderArenaState();
    playHintAudio();
    revealPairing(roundToken, true);
  }
  function chooseAnswer(choice) {
    if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
    if (NS.Guard && NS.Guard.isBlockingInput && NS.Guard.isBlockingInput()) return;
    if (!active || !current || complete || pairingAnim) return;
    var token = roundToken;
    if (choice !== current.expectedAnswer) {
      var tapped = choice === 'top' ? root.querySelector('#g3-row-top') : (choice === 'bottom' ? root.querySelector('#g3-row-bottom') : root.querySelector('#g3-equal-btn'));
      if (tapped) {
        tapped.classList.remove('g3-wrong-shake');
        void tapped.offsetWidth;
        tapped.classList.add('g3-wrong-shake');
        later(function () { if (tapped.parentNode) tapped.classList.remove('g3-wrong-shake'); }, 420);
      }
      if (NS.Audio && NS.Audio.playSoftChime) NS.Audio.playSoftChime(1);
      feedback = current.expectedAnswer === 'equal' ? '不对哦，再看一下，是不是两排都一样多呢？' : (current.mode === 'less' ? '不对哦，再看看吧，这次要找更少的。' : '不对哦，再看一下，这次要找更多的。');
      renderArenaState();
      playWrongAudio();
      revealPairing(token, false);
      return;
    }
    complete = true;
    completionAt = Date.now();
    var actionBar = root.querySelector('#g3-action-bar');
    if (actionBar) actionBar.classList.add('is-hidden');
    Array.prototype.forEach.call(root.querySelectorAll('.g3-wrong-shake'), function (button) { button.classList.remove('g3-wrong-shake'); });
    var equalButton = root.querySelector('#g3-equal-btn');
    if (choice === 'equal' && equalButton) equalButton.classList.add('is-winner');
    markWinners();
    if (!showPairing) {
      pairingAnim = true;
      revealPairing(token, true, function () { pairingAnim = false; finishVictory(token); });
    } else {
      later(function () { finishVictory(token); }, 140);
    }
  }
  function summaryData() {
    var top = current.topCount;
    var bottom = current.bottomCount;
    if (top > bottom) return { formula: top + ' > ' + bottom, copy: current.mode === 'less' ? current.bottomItem.name + '比' + current.topItem.name + '少 ' + (top - bottom) + ' ' + current.bottomItem.unit + '！' : current.topItem.name + '比' + current.bottomItem.name + '多 ' + (top - bottom) + ' ' + current.topItem.unit + '！' };
    if (bottom > top) return { formula: current.mode === 'less' ? top + ' < ' + bottom : bottom + ' > ' + top, copy: current.mode === 'less' ? current.topItem.name + '比' + current.bottomItem.name + '少 ' + (bottom - top) + ' ' + current.topItem.unit + '！' : current.bottomItem.name + '比' + current.topItem.name + '多 ' + (bottom - top) + ' ' + current.bottomItem.unit + '！' };
    return { formula: top + ' = ' + bottom, copy: '一样多！各有 ' + top + ' 个好朋友！' };
  }
  function renderSummary() {
    if (!root || !current) return;
    var area = root.querySelector('.completion-area');
    if (!area || area.querySelector('.summary-banner')) return;
    var data = summaryData();
    area.insertAdjacentHTML('afterbegin', '<div class="summary-banner"><span class="summary-number">' + data.formula + '</span><span class="summary-copy">' + data.copy + '</span></div>');
  }
  function finishVictory(token) {
    if (!active || !current || token !== roundToken || roundUiReady) return;
    renderSummary();
    if (NS.Audio) NS.Audio.playRoundComplete();
    if (!starAwardedForRound) {
      starAwardedForRound = true;
      if (api && api.awardStar) api.awardStar();
    }
    var stars = api && api.getStars ? api.getStars() : 0;
    feedback = stars >= 5 ? '集满 5 颗大星星啦！🎉' : '太棒啦！点「下一题」继续玩吧！';
    renderArenaState();
    var winClip = current.mode === 'less' ? 'g3_win_less' : (current.mode === 'equal' ? 'g3_win_equal' : 'g3_win_more');
    var winText = summaryData().copy + '太棒啦！';
    var afterWin = function () {
      later(function () {
        if (!active || !current || token !== roundToken || !complete || roundUiReady) return;
        if (api && api.getStars && api.getStars() >= 5) {
          showGrandCelebration();
        } else {
          showNextButton();
          completionAt = Date.now() - 600;
          roundUiReady = true;
          if (NS.Audio && NS.Audio.playClip) NS.Audio.playClip('hint_next', '点下一题，或者按空格键继续吧！');
        }
      }, 150);
    };
    if (NS.Audio && NS.Audio.playClipSequence) {
      NS.Audio.playClipSequence([winClip, 'praise_' + childId()], winText, { fallbackMs: 10000, mutedDelayMs: 900, onEnd: afterWin });
    } else {
      afterWin();
    }
  }
  function showNextButton() {
    if (!active || !root || !complete || root.querySelector('.next-button')) return;
    var area = root.querySelector('.completion-area');
    if (!area) return;
    var button = global.document.createElement('button');
    button.type = 'button';
    button.className = 'next-button';
    button.textContent = '下一题 ▶';
    area.appendChild(button);
  }
  function showGrandCelebration() {
    if (!active || !root || root.querySelector('.modal-backdrop')) return;
    roundUiReady = true;
    if (NS.Fireworks) NS.Fireworks.launch(4500);
    var child = NS.Guard && NS.Guard.getActiveChild && NS.Guard.getActiveChild();
    var name = child ? child.name : '';
    if (NS.Audio && NS.Audio.playClip) NS.Audio.playClip('star5_' + childId(), '哇！' + name + '集满五颗大星星啦！放彩色礼花咯！你真棒！');
    var backdrop = global.document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = '<div class="grand-modal" role="dialog" aria-modal="true"><div class="g3-trophy" aria-hidden="true">🏆🤝✨</div><h2>' + (name ? name + '，' : '') + '集满 5 颗大星星啦！</h2><p>你是比较小明星，彩色礼花为你绽放！</p><div class="modal-actions"><button class="play-again" type="button" disabled>再玩一轮 🎉</button><button class="go-home" type="button" disabled>休息眼睛 · 回首页 👀</button></div></div>';
    root.appendChild(backdrop);
    modalUnlockAt = Date.now() + 1200;
    later(function () {
      Array.prototype.forEach.call(backdrop.querySelectorAll('button'), function (button) { button.disabled = false; });
    }, 1200);
  }
  function resetAndLeave(playAgain) {
    roundToken += 1;
    if (NS.Audio && NS.Audio.stopSpeech) NS.Audio.stopSpeech();
    if (api && api.resetStars) api.resetStars();
    if (NS.Fireworks) NS.Fireworks.stop();
    if (playAgain) {
      roundIndex = 0;
      lastPairKey = '';
      lastSignature = '';
      lastMode = '';
      makeRound();
    } else if (api && api.goHome) api.goHome();
  }
  function ensureRoundCompleteUi() {
    if (!active || !current || !complete) return;
    clearTimers();
    pairingAnim = false;
    showPairing = true;
    showCounts = true;
    renderArenaState();
    var pairCells = root.querySelectorAll('.g3-bridge-cell[data-pair]');
    Array.prototype.forEach.call(pairCells, function (cell) { cell.classList.add('is-paired'); });
    markExcess();
    markWinners();
    var actionBar = root.querySelector('#g3-action-bar');
    if (actionBar) actionBar.classList.add('is-hidden');
    renderSummary();
    if (!starAwardedForRound) {
      starAwardedForRound = true;
      if (api && api.awardStar) api.awardStar();
    }
    feedback = api && api.getStars && api.getStars() >= 5 ? '集满 5 颗大星星啦！🎉' : '太棒啦！点「下一题」继续玩吧！';
    renderArenaState();
    if (api && api.getStars && api.getStars() >= 5) showGrandCelebration();
    else showNextButton();
    completionAt = Date.now() - 600;
    roundUiReady = true;
  }
  function handleClick(event) {
    var button = event.target.closest && event.target.closest('button');
    if (!button || !root.contains(button)) return;
    button.blur();
    if (button.id === 'g3-row-top') chooseAnswer('top');
    else if (button.id === 'g3-row-bottom') chooseAnswer('bottom');
    else if (button.id === 'g3-equal-btn') chooseAnswer('equal');
    else if (button.id === 'g3-hint-btn') triggerHint();
    else if (button.id === 'g3-replay') {
      if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
      var clip = current.mode === 'less' ? 'g3_ask_less' : (current.mode === 'equal' ? 'g3_ask_equal' : 'g3_ask_more');
      if (NS.Audio && NS.Audio.playClip) NS.Audio.playClip(clip, current.mode === 'less' ? '哪一排比较少？' : '哪一排比较多？');
    } else if (button.classList.contains('next-button')) makeRound();
    else if (button.classList.contains('play-again')) resetAndLeave(true);
    else if (button.classList.contains('go-home')) resetAndLeave(false);
  }
  function keydown(event) {
    if (NS.Guard && NS.Guard.isBlockingInput && NS.Guard.isBlockingInput()) return;
    if (!active || event.repeat) return;
    var modal = root && root.querySelector('.modal-backdrop');
    if (modal && Date.now() >= modalUnlockAt && (event.code === 'Space' || event.code === 'Enter')) {
      event.preventDefault();
      var playAgain = modal.querySelector('.play-again');
      if (playAgain && !playAgain.disabled) playAgain.click();
      return;
    }
    var target = event.target;
    if (target && (target.tagName === 'BUTTON' || target.tagName === 'INPUT')) return;
    if (complete) {
      if (event.code !== 'Space' && event.code !== 'Enter') return;
      event.preventDefault();
      var next = root.querySelector('.next-button');
      if (next) {
        if (Date.now() - completionAt >= 600) next.click();
      } else if (!pairingAnim && Date.now() - completionAt >= 3000) ensureRoundCompleteUi();
      return;
    }
    if (event.code === 'ArrowUp' || event.code === 'Digit1') { event.preventDefault(); chooseAnswer('top'); }
    else if (event.code === 'ArrowDown' || event.code === 'Digit2') { event.preventDefault(); chooseAnswer('bottom'); }
    else if (event.code === 'Equal' || event.code === 'Digit3') { event.preventDefault(); chooseAnswer('equal'); }
  }
  function mount(container, gameApi) {
    root = container;
    api = gameApi;
    active = true;
    current = null;
    roundIndex = 0;
    lastPairKey = '';
    lastSignature = '';
    lastMode = '';
    roundToken = 0;
    root.addEventListener('click', handleClick);
    global.addEventListener('keydown', keydown);
    makeRound();
  }
  function unmount() {
    roundToken += 1;
    if (NS.Audio && NS.Audio.stopSpeech) NS.Audio.stopSpeech();
    active = false;
    clearTimers();
    global.removeEventListener('keydown', keydown);
    if (root) {
      root.removeEventListener('click', handleClick);
      root.innerHTML = '';
    }
    root = null;
    api = null;
    current = null;
    complete = false;
    pairingAnim = false;
    roundUiReady = false;
  }
  function onGuardResume() {
    if (active && current && complete) ensureRoundCompleteUi();
  }
  NS.Game3 = { mount: mount, unmount: unmount, onGuardResume: onGuardResume };
})(window);
