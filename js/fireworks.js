(function (global) {
  'use strict';
  var NS = global.NumberSense = global.NumberSense || {};
  var canvas = null;
  var ctx = null;
  var raf = 0;
  var particles = [];
  var rockets = [];
  var endAt = 0;
  var lastBurstAt = 0;
  var colors = ['#ff6f91', '#ffd166', '#67d5a5', '#65b9f1', '#b28cf4', '#ff9d62'];
  function resize() {
    if (!canvas) return;
    var ratio = Math.max(1, Math.min(2, global.devicePixelRatio || 1));
    canvas.width = Math.floor(global.innerWidth * ratio);
    canvas.height = Math.floor(global.innerHeight * ratio);
    canvas.style.width = global.innerWidth + 'px'; canvas.style.height = global.innerHeight + 'px';
    ctx = canvas.getContext('2d');
    if (ctx) ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  function createBurst(x, y) {
    var color = colors[Math.floor(Math.random() * colors.length)];
    var amount = 30 + Math.floor(Math.random() * 18);
    for (var i = 0; i < amount; i += 1) {
      var angle = Math.PI * 2 * i / amount + Math.random() * .12;
      var speed = 1.5 + Math.random() * 3.4;
      particles.push({ x: x, y: y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, decay: .012 + Math.random() * .009, color: color, size: 1.5 + Math.random() * 2.4 });
    }
    try { if (NS.Audio) NS.Audio.playFireworkBurst(); } catch (error) {}
  }
  function launchRocket() {
    rockets.push({ x: 80 + Math.random() * Math.max(100, global.innerWidth - 160), y: global.innerHeight + 12, targetY: 90 + Math.random() * global.innerHeight * .45, speed: 6 + Math.random() * 2, color: colors[Math.floor(Math.random() * colors.length)] });
  }
  function frame(now) {
    if (!ctx) return;
    ctx.clearRect(0, 0, global.innerWidth, global.innerHeight);
    if (now < endAt) {
      if (now - lastBurstAt > 650) { launchRocket(); lastBurstAt = now; }
      if (Math.random() < .025) launchRocket();
    }
    rockets = rockets.filter(function (rocket) {
      rocket.y -= rocket.speed;
      ctx.beginPath(); ctx.arc(rocket.x, rocket.y, 2.5, 0, Math.PI * 2); ctx.fillStyle = rocket.color; ctx.fill();
      if (rocket.y <= rocket.targetY) { createBurst(rocket.x, rocket.y); return false; }
      return true;
    });
    particles = particles.filter(function (particle) {
      particle.x += particle.vx; particle.y += particle.vy; particle.vy += .045; particle.vx *= .995; particle.life -= particle.decay;
      ctx.globalAlpha = Math.max(0, particle.life);
      ctx.beginPath(); ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2); ctx.fillStyle = particle.color; ctx.shadowBlur = 10; ctx.shadowColor = particle.color; ctx.fill(); ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
      return particle.life > 0;
    });
    if (now < endAt || rockets.length || particles.length) raf = global.requestAnimationFrame(frame); else stop();
  }
  function launch(durationMs) {
    if (!canvas) canvas = global.document.getElementById('fireworks-canvas');
    if (!canvas) return;
    if (!ctx) resize();
    stop();
    particles = []; rockets = []; endAt = performance.now() + (durationMs || 4500); lastBurstAt = performance.now() - 500;
    raf = global.requestAnimationFrame(frame);
  }
  function stop() {
    if (raf) global.cancelAnimationFrame(raf);
    raf = 0; particles = []; rockets = [];
    if (ctx && canvas) { ctx.clearRect(0, 0, global.innerWidth, global.innerHeight); ctx.globalAlpha = 1; }
  }
  global.addEventListener('resize', resize);
  NS.Fireworks = { launch: launch, stop: stop };
})(window);
