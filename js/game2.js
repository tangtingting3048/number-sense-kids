(function (global) {
  'use strict';
  var NS = global.NumberSense = global.NumberSense || {};
  var root = null;
  var api = null;
  var active = false;
  var current = null;
  var fed = 0;
  var complete = false;
  var eating = false;
  var eatenCount = 0;
  var showScaffold = false;
  var isFirstRound = false;
  var overfedGuided = false;
  var justFed = false;
  var feedback = '';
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
  var taughtEat = false;
  var taughtLess = false;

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

  function defaultFeedback() {
    return NS.isTouchDevice && NS.isTouchDevice() ? '点绿色 ＋ 喂食物，点红色 － 拿回，凑够点「开吃啦！」' : '点绿色 ＋ 喂食物，点红色 － 拿回，凑够点「开吃啦！」（也可拍空格键）';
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
    var guideFeed = !eating && !complete && isFirstRound && fed === 0;
    var isOverfed = fed > current.target;
    var guideLess = !eating && !complete && isOverfed && (showScaffold || overfedGuided);
    var guideEat = !eating && !complete && fed === current.target;
    var rows = [];

    for (var r = 0; r < rowCount; r += 1) {
      var rowFull = fed >= (r + 1) * 5;
      var cells = [];
      for (var c = 0; c < 5; c += 1) {
        var idx = r * 5 + c;
        if (idx < fed) {
          var overflow = !eating && !complete && showScaffold && idx >= current.target;
          var eaten = (eating || complete) && idx < eatenCount;
          cells.push('<div class="frame-cell"><button type="button" class="item-slot g2-food-slot clickable' +
            (overflow ? ' is-overflow-item' : '') +
            (eaten ? ' is-eaten' : '') +
            (idx === fed - 1 && justFed ? ' is-counted' : '') + '" data-food-idx="' + idx + '" aria-label="拿回1' + current.food.unit + current.food.name + '">' +
            current.food.svg(idx) + '<span class="count-badge">' + (idx + 1) + '</span>' + (overflow ? '<span class="g2-remove-chip" aria-hidden="true">✕</span>' : '') + '</button></div>');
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
      actionBar.className = 'g2-action-bar' + (eating || complete ? ' is-hidden' : '');
      actionBar.innerHTML = eating || complete ? '' :
        '<button type="button" class="g2-action-btn g2-feed-btn' + (guideFeed ? ' is-guided' : '') + (fed >= current.plateCapacity ? ' is-dimmed' : '') + '" id="g2-feed-btn">' +
        '<span class="g2-action-main"><span class="g2-btn-icon">' + current.food.svg(99) + '</span><span class="g2-op-badge is-plus">＋</span></span>' +
        '<span class="g2-action-label">喂 1 ' + current.food.unit + '<small class="kbd-hint">空格</small></span>' +
        (guideFeed ? '<span class="g2-hand-pointer" aria-hidden="true">👆</span>' : '') + '</button>' +
        '<button type="button" class="g2-action-btn g2-less-btn' + (fed === 0 ? ' is-dimmed' : '') + (guideLess ? ' is-guided' : '') + '" id="g2-less-btn"' + (fed === 0 ? ' disabled' : '') + '>' +
        '<span class="g2-action-main"><span class="g2-op-badge is-minus">－</span></span>' +
        '<span class="g2-action-label">拿回 1 ' + current.food.unit + '</span>' +
        (guideLess ? '<span class="g2-hand-pointer" aria-hidden="true">👆</span>' : '') + '</button>' +
        '<button type="button" class="g2-action-btn g2-eat-btn' + (fed === 0 ? ' is-dimmed' : '') + (fed === current.target ? ' is-ready' : '') + (guideEat ? ' is-guided' : '') + '" id="g2-eat-btn">' +
        '<span class="g2-action-main"><span class="g2-eat-emoji" aria-hidden="true">😋</span></span>' +
        '<span class="g2-action-label">开吃啦！</span>' +
        (guideEat ? '<span class="g2-hand-pointer" aria-hidden="true">👆</span>' : '') + '</button>';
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
      '<div class="g2-feast-slot" id="g2-feast-slot"></div>' +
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
    if (isFirstRound) {
      NS.Audio.playClipSequence([clip, 'g2_guide_feed'], wantText + '点绿色大按钮，给我喂吃的吧！');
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
    eating = false;
    eatenCount = 0;
    showScaffold = false;
    isFirstRound = firstRound;
    overfedGuided = false;
    justFed = false;
    feedback = defaultFeedback();
    completionAt = 0;
    starAwardedForRound = false;
    roundUiReady = false;
    var buddyId = pickId(BUDDY_IDS, lastBuddyId);
    var foodId = pickId(FOOD_IDS, lastFoodId);
    current = { target: randomTarget(), buddy: itemById(buddyId), food: itemById(foodId) };
    current.plateCapacity = current.target <= 5 ? 5 : 10;
    lastBuddyId = buddyId;
    lastFoodId = foodId;
    renderRound();
    speakWant();
    var roundId = roundToken;
    var isFirst = isFirstRound;
    later(function () {
      if (!active || !current || roundId !== roundToken) return;
      if (NS.Audio && NS.Audio.preloadClips) {
        var clips = ['g2_eat_' + childId()];
        if (isFirst) clips.push('g2_empty', 'g2_few_1');
        if (api && api.getStars && api.getStars() >= 4) clips.push('star5_' + childId());
        NS.Audio.preloadClips(clips);
      }
    }, 900);
    firstRound = false;
  }

  function feedOne(fromSpace) {
    if (NS.Guard && NS.Guard.isBlockingInput && NS.Guard.isBlockingInput()) return;
    if (!active || !current || complete || eating) return;
    if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
    if (fromSpace) {
      var now = Date.now();
      if (now - lastSpaceTime < 380) return;
      lastSpaceTime = now;
    }
    if (fed < current.plateCapacity) {
      fed += 1;
      var token = roundToken;
      var countNow = fed;
      justFed = true;
      if (fed < current.plateCapacity || countNow === current.target) {
        if (countNow === current.target && !taughtEat) {
          feedback = '刚刚好 ' + current.target + ' ' + current.food.unit + '啦！点橙色「开吃啦！」吧 😋';
          renderPlate();
          if (NS.Audio) {
            NS.Audio.playCountNote(countNow);
            NS.Audio.speakCount(countNow, { onEnd: function () {
              if (!active || !current || complete || eating || token !== roundToken || fed !== current.target || taughtEat) return;
              taughtEat = true;
              if (NS.Audio) NS.Audio.playClip('g2_guide_eat', '够啦，点橙色按钮开吃吧！');
            } });
          }
        } else if (countNow >= current.target + 2 && !taughtLess) {
          showScaffold = true;
          overfedGuided = true;
          taughtLess = true;
          feedback = '多出来啦，点红色 － 按钮拿回一个吧！';
          renderPlate();
          if (NS.Audio) {
            NS.Audio.playCountNote(countNow);
            NS.Audio.speakCount(countNow, { onEnd: function () {
              if (!active || !current || complete || eating || token !== roundToken || fed <= current.target) return;
              if (NS.Audio) NS.Audio.playClip('g2_guide_less', '多出来啦，点红色按钮，拿回去一个吧！');
            } });
          }
        } else {
          renderPlate();
          if (NS.Audio) {
            NS.Audio.playCountNote(countNow);
            NS.Audio.speakCount(countNow);
          }
        }
      } else {
        showScaffold = true;
        overfedGuided = true;
        taughtLess = true;
        feedback = '盘子装满啦，点红色 － 按钮拿回一些吧～';
        renderPlate();
        wiggleBuddy();
        if (NS.Audio) NS.Audio.playClip('g2_guide_less', '多出来啦，点红色按钮，拿回去一个吧！');
      }
    } else {
      showScaffold = true;
      overfedGuided = true;
      taughtLess = true;
      feedback = '盘子装满啦，点红色 － 按钮拿回一些吧～';
      renderPlate();
      wiggleBuddy();
      if (NS.Audio) NS.Audio.playClip('g2_guide_less', '多出来啦，点红色按钮，拿回去一个吧！');
    }
  }

  function takeBackOne() {
    if (NS.Guard && NS.Guard.isBlockingInput && NS.Guard.isBlockingInput()) return;
    if (!active || !current || eating || complete || fed <= 0) return;
    if (NS.Audio && NS.Audio.unlock) NS.Audio.unlock();
    fed -= 1;
    justFed = false;
    if (fed <= current.target) overfedGuided = false;
    if (fed === 0) feedback = '盘子空啦，点绿色 ＋ 喂一点吧！';
    else if (fed === current.target) feedback = '刚刚好啦！快点橙色「开吃啦！」吧 😋';
    else if (fed > current.target) feedback = '还有多的哦，继续点红色 － 拿回一点吧！';
    else feedback = '拿回 1 ' + current.food.unit + '啦，还可以继续点绿色 ＋ 喂哦。';
    renderPlate();
    if (NS.Audio) {
      NS.Audio.playSoftChime(Math.max(1, fed));
      if (fed > 0) NS.Audio.speakCount(fed);
      else NS.Audio.playClip('g2_zero', '盘子空啦！');
    }
  }

  function mountFeastHero() {
    if (!root || !current) return;
    var stageCard = root.querySelector('.g2-stage-card');
    var slot = root.querySelector('#g2-feast-slot');
    if (!stageCard || !slot) return;
    stageCard.classList.add('is-feasting');
    slot.innerHTML = '<div class="g2-feast-hero" id="g2-feast-hero">' +
      '<div class="g2-feast-buddy" id="g2-feast-buddy">' + current.buddy.svg(0) +
      '<span class="g2-mouth-chomp" aria-hidden="true"></span><span class="g2-feast-mouth-target" aria-hidden="true"></span>' +
      '<span class="g2-heart heart-one" aria-hidden="true">💛</span><span class="g2-heart heart-two" aria-hidden="true">💛</span><span class="g2-heart heart-three" aria-hidden="true">💛</span>' +
      '</div><div class="g2-feast-banner"><strong class="g2-feast-title">啊呜啊呜～ 开饭啦！</strong>' +
      '<span class="g2-feast-progress" id="g2-feast-progress">吃了 0 / ' + current.target + '</span></div></div>';
  }

  function startEatingScene(token) {
    if (!root || !current) return;
    var n = current.target;
    var stepMs = n <= 4 ? 360 : (n <= 7 ? 270 : 210);
    for (var i = 0; i < n; i += 1) {
      (function (biteIndex) {
        later(function () {
          if (!active || !current || token !== roundToken) return;
          var stageCard = root.querySelector('.g2-stage-card');
          var plateSlot = root.querySelector('.g2-food-slot[data-food-idx="' + biteIndex + '"]');
          var mouth = root.querySelector('.g2-feast-mouth-target');
          var feastBuddy = root.querySelector('#g2-feast-buddy');
          if (!stageCard || !mouth || !feastBuddy) return;
          if (plateSlot) plateSlot.classList.add('is-eaten');
          eatenCount = biteIndex + 1;
          if (plateSlot) {
            var stageRect = stageCard.getBoundingClientRect();
            var slotRect = plateSlot.getBoundingClientRect();
            var mouthRect = mouth.getBoundingClientRect();
            var startX = slotRect.left - stageRect.left + slotRect.width / 2 - 22;
            var startY = slotRect.top - stageRect.top + slotRect.height / 2 - 22;
            var dx = (mouthRect.left + mouthRect.width / 2) - (slotRect.left + slotRect.width / 2);
            var dy = (mouthRect.top + mouthRect.height / 2) - (slotRect.top + slotRect.height / 2);
            var flyer = global.document.createElement('div');
            flyer.className = 'g2-flying-food';
            flyer.style.left = startX + 'px';
            flyer.style.top = startY + 'px';
            flyer.innerHTML = current.food.svg(biteIndex);
            stageCard.appendChild(flyer);
            void flyer.offsetWidth;
            flyer.style.transform = 'translate3d(' + dx + 'px, ' + dy + 'px, 0) scale(0.45)';
            flyer.style.opacity = '0.25';
            later(function () { if (flyer.parentNode) flyer.parentNode.removeChild(flyer); }, 290);
          }
          later(function () {
            if (!active || !current || token !== roundToken) return;
            feastBuddy.classList.remove('is-chomping');
            void feastBuddy.offsetWidth;
            feastBuddy.classList.add('is-chomping');
            later(function () { if (feastBuddy.parentNode) feastBuddy.classList.remove('is-chomping'); }, 240);
            for (var p = 0; p < 5; p += 1) {
              var sparkle = global.document.createElement('span');
              sparkle.className = 'g2-crumb-sparkle';
              sparkle.style.setProperty('--dx', (Math.cos((p + 1) * 1.25) * 28) + 'px');
              sparkle.style.setProperty('--dy', (Math.sin((p + 1) * 1.25) * 25 - 12) + 'px');
              feastBuddy.appendChild(sparkle);
              later(function (particle) { return function () { if (particle.parentNode) particle.parentNode.removeChild(particle); }; }(sparkle), 450);
            }
            var progress = root.querySelector('#g2-feast-progress');
            if (progress) progress.textContent = '吃了 ' + (biteIndex + 1) + ' / ' + n;
            if (NS.Audio && NS.Audio.playChomp) NS.Audio.playChomp(biteIndex + 1);
          }, 160);
        }, 120 + biteIndex * stepMs);
      }(i));
    }
    later(function () {
      if (!active || !current || token !== roundToken || roundUiReady) return;
      finishFeastAndCelebrate(token);
    }, 120 + n * stepMs + 340);
  }

  function finishFeastAndCelebrate(token) {
    if (!active || !current || token !== roundToken || roundUiReady) return;
    eating = false;
    eatenCount = current.target;
    Array.prototype.forEach.call(root.querySelectorAll('.g2-flying-food'), function (flyer) {
      if (flyer.parentNode) flyer.parentNode.removeChild(flyer);
    });
    var hero = root.querySelector('#g2-feast-hero');
    if (hero) {
      hero.classList.add('is-full');
      var title = hero.querySelector('.g2-feast-title');
      if (title) title.textContent = '真好吃！吃饱啦 💛';
    }
    var progress = root.querySelector('#g2-feast-progress');
    if (progress) progress.textContent = '吃了 ' + current.target + ' / ' + current.target;
    renderPlate();
    Array.prototype.forEach.call(root.querySelectorAll('.g2-food-slot'), function (slot) { slot.classList.add('is-eaten'); });
    renderCompletion();
    if (NS.Audio) NS.Audio.playRoundComplete();
    if (!starAwardedForRound) {
      starAwardedForRound = true;
      if (api && api.awardStar) api.awardStar();
    }
    feedback = (api && api.getStars && api.getStars() >= 5) ? '集满 5 颗大星星啦！🎉' : '太棒啦！点「下一题」继续玩吧！';
    var feedbackEl = root.querySelector('#g2-feedback');
    if (feedbackEl) feedbackEl.textContent = feedback;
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

  function tryEat() {
    if (NS.Guard && NS.Guard.isBlockingInput && NS.Guard.isBlockingInput()) return;
    if (!active || !current || eating || complete) return;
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
      overfedGuided = true;
      taughtLess = true;
      feedback = '多出来 ' + (fed - current.target) + ' ' + current.food.unit + '啦，点红色 － 按钮拿回一点吧！';
      renderPlate();
      wiggleBuddy();
      if (NS.Audio) {
        var manyClip = fewTurn % 2 === 0 ? 'g2_guide_less' : 'g2_many_btn';
        fewTurn += 1;
        NS.Audio.playClip(manyClip, feedback);
      }
      return;
    }

    complete = true;
    eating = true;
    eatenCount = 0;
    feedback = '啊呜啊呜～ 小动物开吃啦！😋';
    completionAt = Date.now();
    renderPlate();
    mountFeastHero();
    startEatingScene(roundToken);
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
    clearTimers();
    Array.prototype.forEach.call(root.querySelectorAll('.g2-flying-food'), function (flyer) {
      if (flyer.parentNode) flyer.parentNode.removeChild(flyer);
    });
    eating = false;
    eatenCount = current.target;
    var stageCard = root.querySelector('.g2-stage-card');
    if (stageCard) stageCard.classList.add('is-feasting');
    if (!root.querySelector('#g2-feast-hero')) mountFeastHero();
    var hero = root.querySelector('#g2-feast-hero');
    if (hero) {
      hero.classList.add('is-full');
      var title = hero.querySelector('.g2-feast-title');
      if (title) title.textContent = '真好吃！吃饱啦 💛';
    }
    var progress = root.querySelector('#g2-feast-progress');
    if (progress) progress.textContent = '吃了 ' + current.target + ' / ' + current.target;
    if (!starAwardedForRound) {
      starAwardedForRound = true;
      if (api && api.awardStar) api.awardStar();
    }
    feedback = (api && api.getStars && api.getStars() >= 5) ? '集满 5 颗大星星啦！🎉' : '太棒啦！点「下一题」继续玩吧！';
    renderPlate();
    renderCompletion();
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
    else if (button.id === 'g2-less-btn') takeBackOne();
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
      } else if (!eating && Date.now() - completionAt >= 3000) {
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
    taughtEat = false;
    taughtLess = false;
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
    taughtEat = false;
    taughtLess = false;
    eating = false;
    eatenCount = 0;
    overfedGuided = false;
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
