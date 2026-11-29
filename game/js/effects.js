// SILHOUETTE CLASH — effects.js
// Everything that makes a hit feel like a hit: hitstop (logic freezes, the
// picture does not), screen shake, hit particles, the Perfect Clash
// shockwave + slow motion, block sparks, reflect bursts and the KO sequence.
// Particles are capped at 24 and pruned every frame, so a full screen of
// sparks never drags the frame rate.
(function (global) {
  'use strict';

  function hexToHsl(hex) {
    var r = parseInt(hex.slice(1, 3), 16) / 255;
    var g = parseInt(hex.slice(3, 5), 16) / 255;
    var b = parseInt(hex.slice(5, 7), 16) / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h: h, s: s * 100, l: Math.min(85, l * 100 + Config.PARTICLE_COLOR_LIGHTNESS_BOOST) };
  }

  function EffectsSystem() {
    this.particles = [];
    this.hitstopFrames = 0;   // logic freeze, counted in frames
    this.shakeFrames = 0;
    this.shakeAmp = 0;
    this.shakeT = 0;
    this.slowmoMs = 0;        // remaining slow-motion time
    this.shockwave = null;    // {x, y, t, durationMs, maxRadius}
    this.vignetteMs = 0;
    this.flashColor = null;
    this.flashMs = 0;
    this.flashMax = 1;
    this.koActive = false;
    this.koT = 0;
    this.grayMs = 0;
    this.clashRays = [];      // 24 radial lines from a Perfect Clash
    this.fpsSamples = [];     // recent frame times (ms) for the fps probe
  }

  EffectsSystem.prototype.isHitstop = function () {
    return this.hitstopFrames > 0;
  };

  EffectsSystem.prototype.triggerHitstop = function (ms) {
    var frames = Math.max(1, Math.round(ms / (1000 / Config.FPS)));
    if (frames > this.hitstopFrames) this.hitstopFrames = frames;
  };

  EffectsSystem.prototype.triggerShake = function (kind) {
    var s = Config.SHAKE[kind] || Config.SHAKE.light;
    this.shakeAmp = s.amp;
    this.shakeFrames = s.frames;
    this.shakeT = 0;
  };

  EffectsSystem.prototype.getShakeOffset = function () {
    if (this.shakeFrames <= 0) return { dx: 0, dy: 0 };
    var k = this.shakeFrames / (this.shakeFrames + this.shakeT || 1);
    var amp = this.shakeAmp * k;
    var a = this.shakeT * 1.7;
    return { dx: Math.sin(a * 3.1) * amp, dy: Math.cos(a * 2.3) * amp * 0.7 };
  };

  EffectsSystem.prototype.spawnParticles = function (x, y, count, colorHex) {
    var hsl = hexToHsl(colorHex || '#FFFFFF');
    for (var i = 0; i < count; i++) {
      if (this.particles.length >= Config.PARTICLE_MAX) this.particles.shift();
      var ang = Math.random() * Math.PI * 2;
      var spd = Config.PARTICLE_SPEED * (0.4 + Math.random() * 0.9);
      this.particles.push({
        x: x, y: y,
        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 1.5,
        life: Config.PARTICLE_LIFETIME_MS, maxLife: Config.PARTICLE_LIFETIME_MS,
        size: Config.PARTICLE_SIZE_PX * (0.7 + Math.random() * 0.8),
        color: 'hsl(' + Math.round(hsl.h) + ',' + Math.round(hsl.s) + '%,' +
          Math.round(hsl.l) + '%)',
        spark: Math.random() < 0.4
      });
    }
  };

  EffectsSystem.prototype.spawnHitParticles = function (x, y, count, colorHex) {
    this.spawnParticles(x, y, count, colorHex);
  };

  // A hit of a given tier: hitstop + shake + particles (count formula locked).
  EffectsSystem.prototype.onHit = function (kind, x, y, damage, colorHex, isKo) {
    var stop = kind === 'light' ? Config.HITSTOP_LIGHT_MS :
      kind === 'heavy' ? Config.HITSTOP_HEAVY_MS :
      kind === 'special' ? Config.HITSTOP_SPECIAL_MS : Config.HITSTOP_ULTIMATE_MS;
    this.triggerHitstop(stop);
    this.triggerShake(kind);
    var count = Math.min(Config.PARTICLE_MAX,
      Config.PARTICLE_BASE + Math.floor(damage / Config.PARTICLE_PER_DAMAGE));
    if (isKo) count = Config.PARTICLE_MAX;
    this.spawnParticles(x, y, count, colorHex);
  };

  EffectsSystem.prototype.onBlock = function (x, y) {
    this.triggerHitstop(40);
    this.triggerShake('light');
    this.spawnParticles(x, y, 6, '#65CFFF');
  };

  EffectsSystem.prototype.onReflect = function (x, y) {
    this.triggerHitstop(Config.HITSTOP_SPECIAL_MS);
    this.triggerShake('special');
    this.spawnParticles(x, y, 16, '#FFF2A1');
  };

  EffectsSystem.prototype.onClash = function (x, y) {
    this.triggerHitstop(Config.HITSTOP_LIGHT_MS);
    this.spawnParticles(x, y, 10, '#FFFFFF');
  };

  // Perfect Clash: 400ms of 0.15x slow motion, a 220px shockwave, 24 rays,
  // a 120ms edge flash. The game adds the energy and the stagger.
  EffectsSystem.prototype.onPerfectClash = function (x, y) {
    this.slowmoMs = Config.PERFECT_CLASH_SLOWMO_MS;
    this.shockwave = { x: x, y: y, t: 0, durationMs: Config.PERFECT_CLASH_SHOCKWAVE_MS,
      maxRadius: Config.PERFECT_CLASH_SHOCKWAVE_MAX_RADIUS };
    this.vignetteMs = Config.PERFECT_CLASH_VIGNETTE_MS;
    this.clashRays = [];
    for (var i = 0; i < Config.PERFECT_CLASH_PARTICLE_COUNT; i++) {
      var ang = (i / Config.PERFECT_CLASH_PARTICLE_COUNT) * Math.PI * 2;
      this.clashRays.push({ ang: ang, len: 26 + Math.random() * 40 });
    }
    this.spawnParticles(x, y, 12, '#FFFFFF');
  };

  EffectsSystem.prototype.onKo = function (loser) {
    this.koActive = true;
    this.koT = 0;
    this.grayMs = Config.KO_GRAYSCALE_MS;
    this.triggerHitstop(Config.KO_HITSTOP_MS);
    this.triggerShake('ultimate');
    this.spawnParticles(loser.x, loser.y - loser.def.hurtH * 0.5,
      Config.PARTICLE_MAX, '#FFFFFF');
  };

  EffectsSystem.prototype.flash = function (color, ms) {
    this.flashColor = color;
    this.flashMs = ms;
    this.flashMax = ms;
  };

  // Advance all effect timers by one logic frame (dt in ms, usually 16.67).
  EffectsSystem.prototype.update = function (dtMs) {
    if (this.hitstopFrames > 0) this.hitstopFrames--;
    if (this.shakeFrames > 0) { this.shakeFrames--; this.shakeT++; }
    if (this.slowmoMs > 0) this.slowmoMs -= dtMs;
    if (this.vignetteMs > 0) this.vignetteMs -= dtMs;
    if (this.flashMs > 0) this.flashMs -= dtMs;
    if (this.grayMs > 0) this.grayMs -= dtMs;
    if (this.koActive) this.koT += dtMs;
    if (this.shockwave) {
      this.shockwave.t += dtMs;
      if (this.shockwave.t >= this.shockwave.durationMs) this.shockwave = null;
    }
    // Particles: integrate, fade, and actually remove the dead ones.
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      p.life -= dtMs;
      if (p.life <= 0) { this.particles.splice(i, 1); continue; }
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.25;
    }
  };

  EffectsSystem.prototype.timeScale = function () {
    return this.slowmoMs > 0 ? Config.PERFECT_CLASH_SLOWMO_SPEED : 1;
  };

  EffectsSystem.prototype.resetRound = function () {
    this.particles = [];
    this.hitstopFrames = 0;
    this.shakeFrames = 0;
    this.slowmoMs = 0;
    this.shockwave = null;
    this.vignetteMs = 0;
    this.flashMs = 0;
    this.flashColor = null;
    this.koActive = false;
    this.koT = 0;
    this.grayMs = 0;
    this.clashRays = [];
  };

  global.EffectsSystem = EffectsSystem;
})(typeof window !== 'undefined' ? window : globalThis);
