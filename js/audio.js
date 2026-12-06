(function (global) {
  'use strict';
  var NS = global.NumberSense = global.NumberSense || {};
  var muted = false;
  var context = null;
  var voice = null;
  var voiceScore = 0;
  var speakToken = 0;
  var activeUtterance = null;
  var fallbackTimer = null;
  var voicePlayer = null;
  var preloaded = {};
  var blobUrlCache = {};
  var voicePlaying = false;
  var pendingAutoplay = null;
  var silentBufferPlayed = false;
  var chineseDigits = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

  try {
    if (global.Audio) {
      voicePlayer = new global.Audio();
      voicePlayer.preload = 'auto';
      voicePlayer.playsInline = true;
      voicePlayer.setAttribute('playsinline', '');
      voicePlayer.setAttribute('webkit-playsinline', '');
    }
  } catch (error) { voicePlayer = null; }

  function voiceLabel(item) {
    return String((item && item.name) || '') + ' ' + String((item && item.voiceURI) || '');
  }

  function scoreVoice(item) {
    var lang = String((item && item.lang) || '').replace('_', '-');
    if (!/^zh-cn$/i.test(lang)) return 0;
    var label = voiceLabel(item);
    var score = 20;
    var premiumName = /(Xiaoyi|Xiaoxiao|Yunxia|Xiaoshuang|Xiaohan|Xiaomeng|Xiaochen|Natural|Neural|Online)/i;
    if (premiumName.test(label)) score = /Microsoft/i.test(label) ? 115 : 100;
    if (/Google/i.test(label)) score = Math.max(score, 80);
    if (/(Tingting|Meijia|Sinji)/i.test(label)) score = Math.max(score, 60);
    if (/(Yaoyao|Huihui)/i.test(label)) score = Math.max(score, 20);
    return score;
  }

  function chooseVoice() {
    voice = null;
    voiceScore = 0;
    try {
      if (!global.speechSynthesis || !global.speechSynthesis.getVoices) return;
      var voices = global.speechSynthesis.getVoices() || [];
      for (var i = 0; i < voices.length; i += 1) {
        var score = scoreVoice(voices[i]);
        if (score > voiceScore) {
          voice = voices[i];
          voiceScore = score;
        }
      }
    } catch (error) {
      voice = null;
      voiceScore = 0;
    }
  }
  chooseVoice();
  try { if (global.speechSynthesis) global.speechSynthesis.onvoiceschanged = chooseVoice; } catch (error) {}

  function getContext() {
    if (muted) return null;
    try {
      if (!context) {
        var Ctx = global.AudioContext || global.webkitAudioContext;
        if (!Ctx) return null;
        context = new Ctx();
      }
      if (context.state === 'suspended' && context.resume) {
        var resumed = context.resume();
        if (resumed && resumed.catch) resumed.catch(function () {});
      }
      return context;
    } catch (error) { return null; }
  }

  function unlock() {
    var ctx = getContext();
    if (ctx && !silentBufferPlayed) {
      try {
        var buffer = ctx.createBuffer(1, 1, 22050);
        var source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);
        silentBufferPlayed = true;
      } catch (error) {}
    }
    if (pendingAutoplay !== null && !voicePlaying && !muted) {
      var queued = pendingAutoplay;
      pendingAutoplay = null;
      playClipSequence(queued.clipIds, queued.fallbackText, queued.options);
    }
  }

  function isBrightVoice() {
    if (!voice) return false;
    return voiceScore >= 80 && /(Google|Natural|Neural|Online)/i.test(voiceLabel(voice));
  }

  function addGentleCommaPauses(text) {
    return String(text).replace(/([,，、])/g, '$1 ');
  }

  function clearFallback() {
    if (fallbackTimer !== null) {
      global.clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
  }

  function cancelVoicePlayback() {
    voicePlaying = false;
    if (!voicePlayer) return;
    voicePlayer.onended = null;
    voicePlayer.onerror = null;
    voicePlayer.onloadedmetadata = null;
    voicePlayer.onplaying = null;
    try { voicePlayer.pause(); } catch (error) {}
  }

  function cancelSpeechPlayback() {
    activeUtterance = null;
    try { if (global.speechSynthesis) global.speechSynthesis.cancel(); } catch (error) {}
  }

  function stopSpeech() {
    speakToken += 1;
    pendingAutoplay = null;
    clearFallback();
    activeUtterance = null;
    cancelVoicePlayback();
    cancelSpeechPlayback();
  }

  function speak(text, options) {
    speakToken += 1;
    var token = speakToken;
    clearFallback();
    cancelVoicePlayback();
    cancelSpeechPlayback();
    var onEnd = options && options.onEnd;
    var done = false;
    function finish() {
      if (done || token !== speakToken) return;
      done = true;
      clearFallback();
      activeUtterance = null;
      if (onEnd) onEnd();
    }

    if (muted || !text || !global.speechSynthesis || !global.SpeechSynthesisUtterance) {
      if (muted && global.speechSynthesis) {
        try { global.speechSynthesis.cancel(); } catch (error) {}
      }
      if (onEnd) fallbackTimer = global.setTimeout(finish, options && options.mutedDelayMs ? options.mutedDelayMs : 400);
      return;
    }
    try {
      if (voiceScore < 80) chooseVoice();
      var polishedVoice = isBrightVoice();
      var utterance = new global.SpeechSynthesisUtterance(polishedVoice ? String(text) : addGentleCommaPauses(text));
      utterance.lang = voice && voice.lang ? voice.lang : 'zh-CN';
      utterance.pitch = polishedVoice ? 1.03 : 1.0;
      utterance.rate = polishedVoice ? 0.96 : 0.94;
      if (voice) utterance.voice = voice;
      activeUtterance = utterance;
      utterance.onend = finish;
      utterance.onerror = finish;
      var timeoutMs = (options && options.fallbackMs) || Math.max(1400, Math.min(6000, String(text).length * 320 + 1000));
      fallbackTimer = global.setTimeout(finish, timeoutMs);
      global.speechSynthesis.speak(utterance);
    } catch (error) {
      finish();
    }
  }

  function playClipSequence(clipIds, fallbackText, options) {
    pendingAutoplay = null;
    var list = Array.isArray(clipIds) ? clipIds.filter(Boolean) : [clipIds].filter(Boolean);
    speakToken += 1;
    var token = speakToken;
    clearFallback();
    cancelSpeechPlayback();
    var onEnd = options && options.onEnd;
    var done = false;
    var index = 0;

    function scheduleSafetyTimeout(ms) {
      clearFallback();
      fallbackTimer = global.setTimeout(onSafetyTimeout, ms);
    }

    function onSafetyTimeout() {
      if (done || token !== speakToken) return;
      if (voicePlayer && !voicePlayer.paused && !voicePlayer.ended && voicePlayer.currentTime > 0 &&
          (!isFinite(voicePlayer.duration) || voicePlayer.currentTime < voicePlayer.duration - 0.15)) {
        scheduleSafetyTimeout(3000);
        return;
      }
      finish();
    }

    function finish() {
      if (done || token !== speakToken) return;
      done = true;
      clearFallback();
      activeUtterance = null;
      cancelVoicePlayback();
      if (onEnd) onEnd();
    }

    function finishAfterDelay(delay) {
      fallbackTimer = global.setTimeout(function () { finish(); }, delay);
    }

    function fallbackToTts() {
      if (token !== speakToken || done) return;
      clearFallback();
      cancelVoicePlayback();
      if (!global.speechSynthesis || !global.SpeechSynthesisUtterance) {
        finishAfterDelay((options && options.mutedDelayMs) || 450);
      } else if (index === 0) {
        speak(fallbackText, options);
      } else {
        finish();
      }
    }

    function next() {
      if (token !== speakToken || done) return;
      clearFallback();
      index += 1;
      if (index >= list.length) {
        finish();
        return;
      }
      playCurrent();
    }

    function playCurrent() {
      if (token !== speakToken || done || !voicePlayer) return;
      clearFallback();
      voicePlayer.onended = null;
      voicePlayer.onerror = null;
      voicePlayer.onloadedmetadata = null;
      voicePlayer.onplaying = null;
      try { voicePlayer.pause(); } catch (error) {}
      voicePlayer.src = resolveClipSrc(list[index]);
      voicePlayer.onended = next;
      voicePlayer.onerror = fallbackToTts;
      var syncDurationTimer = function () {
        if (done || token !== speakToken || !voicePlayer) return;
        if (isFinite(voicePlayer.duration) && voicePlayer.duration > 0) {
          scheduleSafetyTimeout(Math.ceil(voicePlayer.duration * 1000) + 4500);
        }
      };
      voicePlayer.onloadedmetadata = syncDurationTimer;
      voicePlayer.onplaying = syncDurationTimer;
      voicePlaying = true;
      scheduleSafetyTimeout((options && options.fallbackMs) || 15000);
      function handlePlayError(err) {
        if (token !== speakToken || done) return;
        if (err && err.name === 'AbortError') return;
        if (err && err.name === 'NotAllowedError') {
          pendingAutoplay = { clipIds: list.slice(index), fallbackText: fallbackText, options: onEnd ? null : options };
          if (onEnd) {
            finishAfterDelay((options && options.mutedDelayMs) || 450);
          } else {
            voicePlaying = false;
            clearFallback();
          }
          return;
        }
        fallbackToTts();
      }
      try {
        var promise = voicePlayer.play();
        if (promise && promise.catch) {
          promise.catch(handlePlayError);
        }
      } catch (error) {
        handlePlayError(error);
      }
    }

    if (muted) {
      cancelVoicePlayback();
      cancelSpeechPlayback();
      if (onEnd) finishAfterDelay((options && options.mutedDelayMs) || 400);
      return;
    }
    if (!voicePlayer || !list.length) {
      speak(fallbackText, options);
      return;
    }
    playCurrent();
  }

  function playClip(clipId, fallbackText, options) {
    playClipSequence([clipId], fallbackText, options);
  }

  function resolveClipSrc(id) {
    var inline = NS.AudioInline && NS.AudioInline[id];
    if (!inline) return 'audio/' + id + '.mp3';
    if (blobUrlCache[id]) return blobUrlCache[id];
    try {
      if (global.Blob && global.URL && global.URL.createObjectURL && global.atob) {
        var comma = inline.indexOf(',');
        var b64 = comma >= 0 ? inline.slice(comma + 1) : inline;
        var binary = global.atob(b64);
        var bytes = new Uint8Array(binary.length);
        for (var i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        var blob = new global.Blob([bytes], { type: 'audio/mpeg' });
        blobUrlCache[id] = global.URL.createObjectURL(blob);
        return blobUrlCache[id];
      }
    } catch (error) {}
    return inline;
  }

  function preloadClips(clipIds) {
    if (muted || !global.Audio) return;
    var list = Array.isArray(clipIds) ? clipIds : [clipIds];
    for (var i = 0; i < list.length; i += 1) {
      var id = list[i];
      if (!id || preloaded[id] || (NS.AudioInline && NS.AudioInline[id])) continue;
      try {
        var pre = new global.Audio();
        pre.preload = 'auto';
        pre.src = 'audio/' + id + '.mp3';
        preloaded[id] = pre;
      } catch (error) {}
    }
  }

  function speakCount(n, options) { playClip('num_' + n, chineseDigits[n] || String(n), options); }

  function tone(frequency, duration, volume, type, when, endFrequency) {
    var ctx = getContext();
    if (!ctx) return;
    try {
      var start = ctx.currentTime + (when || 0);
      var oscillator = ctx.createOscillator();
      var filter = ctx.createBiquadFilter();
      var gain = ctx.createGain();
      var attack = Math.min(0.06, Math.max(0.018, duration * 0.14));
      var sustainAt = start + Math.max(attack, duration * 0.38);
      var end = start + duration;
      oscillator.type = type || 'triangle';
      oscillator.frequency.setValueAtTime(frequency, start);
      if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, end);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(type === 'triangle' ? 2350 : 2150, start);
      filter.frequency.linearRampToValueAtTime(1850, start + duration * 0.78);
      filter.Q.setValueAtTime(0.7, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), start + attack);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume * 0.72), sustainAt);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      oscillator.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(end + 0.04);
    } catch (error) {}
  }

  function playCountNote(k) {
    var notes = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99, 880];
    var frequency = notes[Math.max(0, Math.min(9, k - 1))];
    tone(frequency, 0.42, 0.075, 'triangle', 0);
    tone(frequency * 2, 0.3, 0.026, 'sine', 0.015);
  }
  function playSoftChime(k) {
    var frequency = [293.66, 349.23, 392, 440, 523.25][Math.max(0, Math.min(4, k - 1))];
    tone(frequency, 0.28, 0.045, 'triangle', 0);
    tone(frequency * 1.5, 0.22, 0.018, 'sine', 0.035);
  }
  function playChomp(step) {
    var n = Math.max(1, Math.min(10, step || 1));
    tone(310 + n * 18, 0.11, 0.065, 'triangle', 0, 510 + n * 20);
    tone(220 + n * 12, 0.09, 0.045, 'sine', 0.065, 145);
  }
  function playRoundComplete() {
    [261.63, 329.63, 392].forEach(function (frequency, index) { tone(frequency, 0.65, 0.065, 'triangle', index * 0.12); });
  }
  function playStarGain() {
    [523.25, 659.25, 783.99, 1046.5].forEach(function (frequency, index) { tone(frequency, 0.42, 0.055, 'triangle', index * 0.09); });
  }
  function playFireworkBurst() {
    tone(170, 0.18, 0.05, 'sine', 0, 80);
    [880, 1174.66, 1567.98].forEach(function (frequency, index) { tone(frequency, 0.3, 0.025, 'triangle', 0.05 + index * 0.05); });
  }
  function setMuted(value) {
    muted = !!value;
    if (muted) {
      stopSpeech();
    }
  }
  function getVoiceInfo() {
    var info = {
      name: voice ? (voice.name || '') : '',
      lang: voice ? (voice.lang || '') : '',
      voiceURI: voice ? (voice.voiceURI || '') : '',
      score: voiceScore,
      highPriority: voiceScore >= 80
    };
    return Object.freeze ? Object.freeze(info) : info;
  }

  function registerUnlockListeners() {
    var events = ['touchstart', 'pointerdown', 'click', 'keydown'];
    var targets = [global.document, global];
    targets.forEach(function (target) {
      if (!target || !target.addEventListener) return;
      events.forEach(function (eventName) {
        try {
          target.addEventListener(eventName, unlock, { capture: true, passive: true });
        } catch (error) {
          target.addEventListener(eventName, unlock, true);
        }
      });
    });
    if (global.document && global.document.addEventListener) {
      global.document.addEventListener('WeixinJSBridgeReady', unlock, false);
    }
  }

  NS.Audio = {
    unlock: unlock,
    preloadClips: preloadClips,
    playClip: playClip,
    playClipSequence: playClipSequence,
    speak: speak,
    speakCount: speakCount,
    playCountNote: playCountNote,
    playSoftChime: playSoftChime,
    playChomp: playChomp,
    playRoundComplete: playRoundComplete,
    playStarGain: playStarGain,
    playFireworkBurst: playFireworkBurst,
    stopSpeech: stopSpeech,
    setMuted: setMuted,
    isMuted: function () { return muted; },
    isInlineClip: function (id) { return !!(NS.AudioInline && NS.AudioInline[id]); },
    warm: function () { getContext(); },
    getVoiceInfo: getVoiceInfo
  };
  registerUnlockListeners();
})(window);
