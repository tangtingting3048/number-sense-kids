(function (global) {
  'use strict';
  var NS = global.NumberSense = global.NumberSense || {};
  var root = null;
  var api = null;
  var active = false;
  var current = null;
  var fed = 0;
  var complete = false;
  var showScaffold = false;
  var justFed = false;
  var feedback = '拍空格键 ⌨️ 或点「喂 1 个」，凑够了点「开吃啦！」';
  var lastBuddyId = null;
  var lastFoodId = null;
  var firstRound = true;
  var lastN = 0;
  var recentTargets = [];
  var lastSpaceTime = 0;
  var completionAt = 0;
  var modalUnlockAt = 0;
  var timers = [];
  var roundToken = 0;
  var starAwardedForRound = false;
  var roundUiReady = false;
  var fewTurn = 0;

  var BUDDY_IDS = ['duck', 'panda', 'cat', 'bunny', 'green-dino', 'triceratops'];
  var FOOD_IDS = ['apple', 'strawberry', 'banana', 'cake'];

  function later(fn, delay) {
    var id = global.setTimeout(fn, delay);
    timers.push(id);
    return id;
  }

  function clearTimers() {
    timers.forEach(global.clearTimeout);
    timers = [];
  }

  function itemById(id) {
    var list = NS.Themes && NS.Themes.ITEMS ? NS.Themes.ITEMS : [];
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  function pickId(ids, previousId) {
    var candidates = ids.filter(function (id) { return id !== previousId; });
    if (!candidates.length) candidates = ids.slice();
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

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
    var value = candidates[Math.floor(Math.random() * candidates.length)];
    lastN = value;
    recentTargets.push(value);
    if (recentTargets.length > 4) recentTargets.shift();
    return value;
  }

  function childId() {
    var child = NS.Guard && NS.Guard.getActiveChild && NS.Guard.getActiveChild();
    return child ? child.id : 'default';
  }

  function wiggleBuddy() {
    if (!root) return;
    var buddy = root.querySelector('.g2-buddy-avatar');
    if (!buddy) return;
    buddy.classList.remove('is-hinting');
    void buddy.offsetWidth;
    buddy.classList.add('is-hinting');
    later(function () { if (buddy.parentNode) buddy.classList.remove('is-hinting'); }, 720);
  }

  function renderBuddyState() {
    if (!root) return;
    var buddy = root.querySelector('.g2-buddy-avatar');
    if (!buddy) return;
    buddy.classList.toggle('is-eating', complete);
  }

  function renderPlate() {
    if (!root || !current) return;
    var stage = root.querySelector('#g2-item-stage');
    var actionBar = root.querySelector('#g2-action-bar');
    var fedCount = root.querySelector('#g2-fed-count');
    var rowCount = current.target <= 5 ? 1 : 2;
    var rows = [];

    for (var r = 0; r < rowCount; r += 1) {
      var rowFull = fed >= (r + 1) * 5;
      var cells = [];
      for (var c = 0; c < 5; c += 1) {
        var idx = r * 5 + c;
        if (idx < fed) {
          cells.push('<div class="frame-cell"><button type="button" class="item-slot g2-food-slot clickable' +
            (showScaffold && idx >= current.target ? ' is-overflow-item' : '') +
            (idx === fed - 1 && justFed ? ' is-counted' : '') + '" data-food-idx="' + idx + '" aria-label="拿回1' + current.food.unit + current.food.name + '">' +
            current.food.svg(idx) + '<span class="count-badge">' + (idx + 1) + '</span></button></div>');
        } else {
          cells.push('<div class="frame-cell"><div class="empty-frame-slot' +
            (showScaffold && idx < current.target ? ' is-target-guide' : '') + '" aria-hidden="true">' +
            (showScaffold && idx < current.target ? '<span class="g2-ghost-food">' + current.food.svg(idx) + '</span>' : '') +
            '</div></div>');
        }
      }
      rows.push('<div class="five-frame-row' + (rowFull ? ' is-five-complete' : '') + '" data-row="' + r + '"><span class="five-complete-pill" aria-hidden="true">满 5 个 ⭐</span>' + cells.join('') + '</div>');
    }
    stage.className = 'item-stage g2-plate ' + (rowCount === 2 ? 'is-ten-frame' : 'is-five-frame');
    stage.innerHTML = rows.join('');
    if (fedCount) fedCount.textContent = String(fed);
    if (actionBar) {
      actionBar.className = 'g2-action-bar' + (complete ? ' is-hidden' : '');
      actionBar.innerHTML = complete ? '' : '<button type="button" class="g2-feed-btn" id="g2-feed-btn"><span class="g2-btn-icon">' + current.food.svg(99) + '</span><span>喂 1 ' + current.food.unit + '</span><small>空格键</small></button><button type="button" class="g2-eat-btn' + (fed === current.target ? ' is-ready' : '') + '" id="g2-eat-btn">开吃啦！😋</button>';
    }
    var feedbackEl = root.querySelector('#g2-feedback');
    if (feedbackEl) feedbackEl.textContent = feedback;
    renderBuddyState();
  }

  function renderCompletion() {
    var area = root && root.querySelector('.completion-area');
    if (!area || !current || !complete) return;
    if (!area.querySelector('.summary-banner')) {
      area.innerHTML = '<div class="summary-banner"><span class="summary-number">' + current.target + '</span><span class="summary-copy"> 刚好喂了 ' + current.target + current.food.unit + current.food.name + '！</span></div>';
    }
  }

  function renderRound() {
    if (!root || !current) return;
    root.innerHTML = '<div class="game-heading"><h1>喂饱小动物</h1><div class="prompt-bubble">按数取物</div></div>' +
      '<section class="stage-card g2-stage-card" aria-live="polite">' +
      '<div class="g2-buddy-row"><div class="g2-buddy-avatar">' + current.buddy.svg(0) + '<span class="g2-heart heart-one" aria-hidden="true">💛</span><span class="g2-heart heart-two" aria-hidden="true">💛</span><span class="g2-heart heart-three" aria-hidden="true">💛</span></div>' +
      '<div class="g2-request-bubble"><span class="g2-target-num">' + current.target + '</span><span class="g2-request-text">我想吃 <strong>' + current.target + '</strong> ' + current.food.unit + current.food.name + '！</span><button type="button" class="g2-replay-btn" id="g2-replay" aria-label="再听一遍">🔊</button></div>' +
      '<div class="g2-fed-pill">已喂 <strong id="g2-fed-count">0</strong></div></div>' +
      '<div id="g2-item-stage" class="item-stage g2-plate"></div>' +
      '<div id="g2-action-bar" class="g2-action-bar"></div>' +
      '<div class="stage-footer"><div class="hint-bar g2-feedback" id="g2-feedback">' + feedback + '</div><div class="completion-area" aria-live="polite"></div></div>' +
      '</section>';
    renderPlate();
  }

  function speakWant() {
    if (!NS.Audio) return;
    var clip = 'g2_want_' + current.food.id + '_' + current.target;
    var wantText = '我想吃' + current.target + current.food.unit + current.food.name + '！';
    if (firstRound) {
      NS.Audio.playClipSequence([clip, 'g2_hint_start'], wantText + '拍空格键或者点食物篮，给我喂吃的吧！');
    } else {
      NS.Audio.playClip(clip, wantText);
    }
  }

  function makeRound() {
    roundToken += 1;
    if (NS.Audio && NS.Audio.stopSpeech) NS.Audio.stopSpeech();
    clearTimers();
    fed = 0;
    complete = false;
    showScaffold = false;
    justFed = false;
    feedback = '拍空格键 ⌨️ 或点「喂 1 个」，凑够了点「开吃啦！」';
    completionAt = 0;
    starAwardedForRound = false;
    roundUiReady = false;
    var buddyId = pickId(BUDDY_IDS, lastBuddyId);
    var foodId = pickId(FOOD_IDS, lastFoodId);
    current = { target: randomTarget(), buddy: itemById(buddyId), food: itemById(foodId) };
    current.plateCapacity = current.target <= 5 ? 5 : 10;
    lastBuddyId = buddyId;
    lastFoodId = foodId;
    if (NS.Audio && NS.Audio.preloadClips) {
      NS.Audio.preloadClips(['g2_want_' + current.food.id + '_' + current.target].concat(firstRound ? ['g2_hint_start'] : []));
    }
    renderRound();
    speakWant();
    firstRound = false;
  }

  function feedOne(fromSpace) {
    if (NS.Guard && NS.Guard.isBlockingInput && NS.Guard.isBlockingInput()) return;
    if (!active || !current || complete) return;
    if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
    if (fromSpace) {
      var now = Date.now();
      if (now - lastSpaceTime < 380) return;
      lastSpaceTime = now;
    }
    if (fed < current.plateCapacity) {
      fed += 1;
      justFed = true;
      renderPlate();
      if (NS.Audio) {
        NS.Audio.playCountNote(fed);
        NS.Audio.speakCount(fed);
      }
    } else {
      showScaffold = true;
      feedback = '盘子装满啦，点食物拿回一些吧～';
      renderPlate();
      wiggleBuddy();
      if (NS.Audio) NS.Audio.playClip('g2_many_1', '盘子装满啦，点食物拿回一些吧～');
    }
  }

  function takeBackOne() {
    if (NS.Guard && NS.Guard.isBlockingInput && NS.Guard.isBlockingInput()) return;
    if (!active || !current || complete || fed <= 0) return;
    if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
    fed -= 1;
    justFed = false;
    feedback = fed ? '拿回 1 个啦，还可以继续调整数量。' : '盘子空啦，再喂一点吧！';
    renderPlate();
    if (NS.Audio) {
      NS.Audio.playSoftChime(Math.max(1, fed));
      if (fed > 0) NS.Audio.speakCount(fed);
      else NS.Audio.playClip('g2_zero', '盘子空啦！');
    }
  }

  function tryEat() {
    if (NS.Guard && NS.Guard.isBlockingInput && NS.Guard.isBlockingInput()) return;
    if (!active || !current || complete) return;
    if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
    if (fed === 0) {
      feedback = '盘子里还没有食物呢，快喂一点吧！';
      renderPlate();
      wiggleBuddy();
      if (NS.Audio) NS.Audio.playClip('g2_empty', '盘子里还没有食物呢，快喂一点吧！');
      return;
    }
    if (fed < current.target) {
      showScaffold = true;
      feedback = '还差 ' + (current.target - fed) + ' ' + current.food.unit + '，再喂一点就够啦！';
      renderPlate();
      wiggleBuddy();
      if (NS.Audio) {
        var fewClip = fewTurn % 2 === 0 ? 'g2_few_1' : 'g2_few_2';
        fewTurn += 1;
        NS.Audio.playClip(fewClip, feedback);
      }
      return;
    }
    if (fed > current.target) {
      showScaffold = true;
      feedback = '多出来 ' + (fed - current.target) + ' ' + current.food.unit + '啦，点盘子拿回一点吧！';
      renderPlate();
      wiggleBuddy();
      if (NS.Audio) {
        var manyClip = fewTurn % 2 === 0 ? 'g2_many_1' : 'g2_many_2';
        fewTurn += 1;
        NS.Audio.playClip(manyClip, feedback);
      }
      return;
    }

    complete = true;
    completionAt = Date.now();
    renderPlate();
    renderCompletion();
    var slots = root.querySelectorAll('.g2-food-slot');
    Array.prototype.forEach.call(slots, function (slot) { slot.classList.add('is-dancing'); });
    if (NS.Audio) NS.Audio.playRoundComplete();
    if (!starAwardedForRound) {
      starAwardedForRound = true;
      if (api && api.awardStar) api.awardStar();
    }
    var token = roundToken;
    var afterEat = function () {
      later(function () {
        if (!active || !current || token !== roundToken || !complete || roundUiReady) return;
        if (api && api.getStars && api.getStars() >= 5) {
          showGrandCelebration();
        } else {
          showNextButton();
          completionAt = Date.now() - 600;
          roundUiReady = true;
          if (NS.Audio) NS.Audio.playClip('hint_next', '点下一题，或者按空格键继续吧！');
        }
      }, 150);
    };
    if (NS.Audio && NS.Audio.playClip) {
      NS.Audio.playClip('g2_eat_' + childId(), '太棒啦，刚好喂饱了！', { fallbackMs: 8000, mutedDelayMs: 900, onEnd: afterEat });
    } else {
      afterEat();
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
    if (NS.Audio) NS.Audio.playClip('star5_' + childId(), '哇！' + name + '集满五颗大星星啦！放彩色礼花咯！你真棒！');
    var backdrop = global.document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = '<div class="grand-modal" role="dialog" aria-modal="true"><div class="g2-trophy" aria-hidden="true">🏆✨</div><h2>' + (name ? name + '，' : '') + '集满 5 颗大星星啦！</h2><p>你是数数小明星，彩色礼花为你绽放！</p><div class="modal-actions"><button class="play-again" type="button" disabled>再玩一轮 🎉</button><button class="go-home" type="button" disabled>休息眼睛 · 回首页 👀</button></div></div>';
    root.appendChild(backdrop);
    modalUnlockAt = Date.now() + 1200;
    later(function () {
      var buttons = backdrop.querySelectorAll('button');
      Array.prototype.forEach.call(buttons, function (button) {
        button.disabled = false;
        button.addEventListener('click', function () { resetAndLeave(button.classList.contains('play-again')); });
      });
    }, 1200);
  }

  function resetAndLeave(playAgain) {
    roundToken += 1;
    if (NS.Audio && NS.Audio.stopSpeech) NS.Audio.stopSpeech();
    if (api && api.resetStars) api.resetStars();
    if (NS.Fireworks) NS.Fireworks.stop();
    if (playAgain) makeRound();
    else if (api && api.goHome) api.goHome();
  }

  function ensureRoundCompleteUi() {
    if (!active || !current || !complete) return;
    renderPlate();
    renderCompletion();
    Array.prototype.forEach.call(root.querySelectorAll('.g2-food-slot'), function (slot) { slot.classList.add('is-dancing'); });
    if (!starAwardedForRound) {
      starAwardedForRound = true;
      if (api && api.awardStar) api.awardStar();
    }
    if (api && api.getStars && api.getStars() >= 5) {
      showGrandCelebration();
    } else {
      showNextButton();
      completionAt = Date.now() - 600;
      roundUiReady = true;
    }
  }

  function handleClick(event) {
    var button = event.target.closest && event.target.closest('button');
    if (!button || !root.contains(button)) return;
    button.blur();
    if (button.id === 'g2-feed-btn') feedOne(false);
    else if (button.id === 'g2-eat-btn') tryEat();
    else if (button.id === 'g2-replay') {
      if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
      if (NS.Audio) NS.Audio.playClip('g2_want_' + current.food.id + '_' + current.target, '我想吃' + current.target + current.food.unit + current.food.name + '！');
    } else if (button.classList.contains('g2-food-slot')) takeBackOne();
    else if (button.classList.contains('next-button')) makeRound();
    else if (button.classList.contains('play-again')) resetAndLeave(true);
    else if (button.classList.contains('go-home')) resetAndLeave(false);
  }

  function keydown(event) {
    if (NS.Guard && NS.Guard.isBlockingInput && NS.Guard.isBlockingInput()) return;
    if (!active || event.repeat) return;
    var target = event.target;
    if (target && (target.tagName === 'BUTTON' || target.tagName === 'INPUT')) return;
    var modal = root && root.querySelector('.modal-backdrop');
    if (modal && Date.now() >= modalUnlockAt && (event.code === 'Space' || event.code === 'Enter')) {
      event.preventDefault();
      var playAgain = root.querySelector('.play-again');
      if (playAgain && !playAgain.disabled) playAgain.click();
      return;
    }
    if (complete) {
      if (event.code !== 'Space' && event.code !== 'Enter') return;
      event.preventDefault();
      var next = root.querySelector('.next-button');
      if (next) {
        if (Date.now() - completionAt >= 600) next.click();
      } else if (Date.now() - completionAt >= 2000) {
        ensureRoundCompleteUi();
      }
      return;
    }
    if (event.code === 'Space') {
      event.preventDefault();
      feedOne(true);
    } else if (event.code === 'Backspace') {
      event.preventDefault();
      takeBackOne();
    } else if (event.code === 'Enter') {
      event.preventDefault();
      tryEat();
    }
  }

  function mount(container, gameApi) {
    root = container;
    api = gameApi;
    active = true;
    firstRound = true;
    lastN = 0;
    recentTargets = [];
    lastBuddyId = null;
    lastFoodId = null;
    lastSpaceTime = 0;
    roundToken = 0;
    if (NS.Audio && NS.Audio.preloadClips) {
      NS.Audio.preloadClips(['num_1', 'num_2', 'num_3', 'num_4', 'num_5', 'num_6', 'num_7', 'num_8', 'num_9', 'num_10', 'hint_next', 'g2_empty', 'g2_few_1', 'g2_few_2', 'g2_many_1', 'g2_many_2', 'g2_zero', 'g2_eat_' + childId(), 'star5_' + childId()]);
    }
    root.addEventListener('click', handleClick);
    global.addEventListener('keydown', keydown);
    makeRound();
  }

  function unmount() {
    roundToken += 1;
    if (NS.Audio && NS.Audio.stopSpeech) NS.Audio.stopSpeech();
    active = false;
    clearTimers();
    starAwardedForRound = false;
    roundUiReady = false;
    recentTargets = [];
    lastN = 0;
    lastBuddyId = null;
    lastFoodId = null;
    global.removeEventListener('keydown', keydown);
    if (root) {
      root.removeEventListener('click', handleClick);
      root.innerHTML = '';
    }
    root = null;
    current = null;
  }

  function onGuardResume() {
    if (active && complete && !roundUiReady) ensureRoundCompleteUi();
  }

  NS.Game2 = { mount: mount, unmount: unmount, onGuardResume: onGuardResume };
})(window);
