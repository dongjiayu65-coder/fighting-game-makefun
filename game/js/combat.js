// SILHOUETTE CLASH — combat.js
// Per-frame hit resolution. Priority, highest first:
//   Perfect Clash > ordinary Clash > Mirror Reflect > block reduction > hit.
// One frame resolves both fighters independently (they can trade hits), unless
// a Clash freezes both. Damage, energy, hitstop, shake and particles are all
// settled here and handed to the Effects system as events.
(function (global) {
  'use strict';

  var Combat = {};

  function rectsOverlap(a, b) {
    return a && b && a.x < b.x + b.w && a.x + a.w > b.x &&
      a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function facingAttacker(att, def) {
    return (def.x - att.x) * att.facing > 0;
  }

  // The defender pressed block inside the 5-frame window before the attack's
  // Active phase began. `frame` is the current game frame.
  function isPerfectClashWindow(att, def) {
    if (!def.isBlocking()) return false;
    var start = att.activeStartFrame;
    if (start < 0) return false;
    var pressed = def.blockPressedFrame;
    return pressed >= start - Config.PERFECT_CLASH_WINDOW_FRAMES && pressed <= start;
  }

  // Damage after block reduction (rounded, minimum 1 on a blocked hit).
  function blockedDamage(raw, reductionPct) {
    return Math.max(1, Math.round(raw * (100 - reductionPct) / 100));
  }

  function hitstopFor(kind) {
    if (kind === 'light') return Config.HITSTOP_LIGHT_MS;
    if (kind === 'heavy') return Config.HITSTOP_HEAVY_MS;
    if (kind === 'special') return Config.HITSTOP_SPECIAL_MS;
    return Config.HITSTOP_ULTIMATE_MS;
  }

  function hitstunFor(kind, mv) {
    if (mv && mv.staggerSec) return Math.round(mv.staggerSec * Config.FPS);
    return Config.HITSTUN[kind] || Config.HITSTUN.light;
  }

  // Apply one landed hit. Returns 'ko' when the defender's HP hits zero.
  function applyHit(game, att, def, mv, kind, rawDamage, isMultiTick) {
    var fx = game.effects;
    var hitX = def.x - def.facing * (def.def.hurtW / 2);
    var hitY = def.y - def.def.hurtH * 0.6;

    // Energy: attacker gains on a landed hit, defender gains on being hit.
    att.gainEnergy(Config.ENERGY_GAIN_ON_HIT);
    def.gainEnergy(Config.ENERGY_GAIN_ON_HIT_TAKEN);
    if (kind === 'light' && att.charId === 'AEGIS' && mv.energyOnHit) {
      att.gainEnergy(mv.energyOnHit);
    }

    var died = def.takeDamage(rawDamage);
    var stun = hitstunFor(kind, mv);
    game.stats.hits++;
    if (att.playerIndex === 0) game.stats.hitsP1++; else game.stats.hitsP2++;
    if (died) {
      def.enterKo();
      fx.onKo(def, att);
      game.stats.kos++;
    } else {
      def.enterHitstun(stun, kind);
    }
    // Knockback: VOLT FANG heavy shoves the defender back.
    if (mv.knockback) {
      def.x += att.facing * mv.knockback;
      if (def.x < Config.STAGE_MIN_X) def.x = Config.STAGE_MIN_X;
      if (def.x > Config.STAGE_MAX_X) def.x = Config.STAGE_MAX_X;
    }
    // BLADE WISP heavy dashes through on hit.
    if (mv.dashPx) {
      att.x += att.facing * mv.dashPx;
      if (att.x < Config.STAGE_MIN_X) att.x = Config.STAGE_MIN_X;
      if (att.x > Config.STAGE_MAX_X) att.x = Config.STAGE_MAX_X;
    }
    // Feedback (multi-hit ticks only spark on the first and last tick, so a
    // four-hit special does not stack four full hitstops into glue).
    if (!isMultiTick || att.multiTick === 1 || att.multiTick === 4) {
      fx.onHit(kind, hitX, hitY, rawDamage, def.def.colors.main, died);
    } else {
      fx.spawnHitParticles(hitX, hitY, 4, def.def.colors.main);
    }
    // Ultimate impact flash, coloured per character.
    if (kind === 'ultimate') {
      if (mv.flash === 'gold') fx.flash('#FFD23F', 200);
      else if (mv.flash === 'yellow') fx.flash('#FFE27A', 150);
      else if (mv.flash === 'dark') fx.flash('#241A3F', 300);
    }
    return died ? 'ko' : 'hit';
  }

  // A blocked hit: reduced damage, blockstun, block energy (AEGIS: flat 8%).
  function applyBlock(game, att, def, mv, kind, rawDamage) {
    var blockDef = def.moves.block;
    var dmg = blockedDamage(rawDamage, blockDef.reduction);
    def.takeDamage(dmg);
    game.stats.blocks++;
    if (att.playerIndex === 0) game.stats.blocksP2++; else game.stats.blocksP1++;
    def.gainEnergy(def.charId === 'AEGIS'
      ? Config.ENERGY_GAIN_AEGIS_BLOCK : Config.ENERGY_GAIN_ON_BLOCK);
    att.gainEnergy(Config.ENERGY_GAIN_ON_HIT);
    var stun = Config.BLOCKSTUN[def.charId] || 10;
    def.enterBlockstun(stun);
    var hitX = def.x - def.facing * (def.def.hurtW / 2);
    var hitY = def.y - def.def.hurtH * 0.6;
    game.effects.onBlock(hitX, hitY);
    return 'block';
  }

  // Resolve one attacker's Active hitbox against one defender this frame.
  // Returns 'perfect' | 'clash' | 'hit' | 'block' | 'reflect' | 'ko' | null.
  function resolveOne(game, att, def, frame) {
    var box = att.getActiveHitbox();
    if (!box) return null;
    var hurt = def.getHurtbox();
    if (!rectsOverlap(box, hurt)) return null;
    if (!facingAttacker(att, def)) return null;
    var kind = att.moveKind;
    var mv = att.moves[kind];

    // Thousand Cuts: four ticks spread across the Active phase.
    if (kind === 'special' && att.charId === 'BLADE_WISP') {
      var tickEvery = Math.max(1, Math.floor(mv.active / mv.hits));
      var tickIndex = Math.floor(att.timer / tickEvery) + 1;
      if (tickIndex > mv.hits) tickIndex = mv.hits;
      if (tickIndex <= att.multiTick) return null; // this tick already landed
      att.multiTick = tickIndex;
      // A blocked tick still counts as blocked (chip + blockstun) once.
      if (def.isBlocking() && facingAttacker(att, def)) {
        applyBlock(game, att, def, mv, kind, mv.damagePerHit);
        return 'block';
      }
      applyHit(game, att, def, mv, kind, mv.damagePerHit, true);
      return 'hit';
    }

    if (att.hitApplied) return null;

    // AEGIS Reflect: an incoming hit inside the window bounces back at 1.5x.
    if (def.charId === 'AEGIS' && frame <= def.reflectUntilFrame && def.state === 'attack') {
      att.hitApplied = true;
      var reflected = Math.round((mv.damage || 0) * def.moves.special.reflect);
      att.takeDamage(reflected);
      att.gainEnergy(Config.ENERGY_GAIN_ON_HIT_TAKEN);
      if (att.hp <= 0) {
        att.enterKo();
        game.effects.onKo(att, def);
        game.stats.kos++;
        return 'ko';
      }
      att.enterHitstun(hitstunFor(kind, mv), kind);
      var rx = att.x - att.facing * (att.def.hurtW / 2);
      game.effects.onReflect(rx, att.y - att.def.hurtH * 0.6);
      game.stats.reflects++;
      return 'reflect';
    }

    // Perfect Clash: defender pressed block in the 5-frame window.
    if (isPerfectClashWindow(att, def)) {
      att.hitApplied = true;
      game.onPerfectClash(att, def);
      return 'perfect';
    }

    // Ordinary block.
    if (def.isBlocking() && facingAttacker(att, def)) {
      att.hitApplied = true;
      return applyBlock(game, att, def, mv, kind, mv.damage || 0);
    }

    // Clean hit.
    att.hitApplied = true;
    // AEGIS ultimate counter bonus: +20 when it lands inside the foe's Active.
    var dmg = mv.damage || 0;
    if (kind === 'ultimate' && att.charId === 'AEGIS' && mv.counterBonus &&
        def.state === 'attack' && def.phase === 'active') {
      dmg += mv.counterBonus;
    }
    return applyHit(game, att, def, mv, kind, dmg, false);
  }

  // Full per-frame resolution for a pair of fighters.
  Combat.resolveFrame = function (game, a, b, frame) {
    if (!a.isVulnerable() && !b.isVulnerable()) return;
    var aBox = a.getActiveHitbox();
    var bBox = b.getActiveHitbox();
    if (!aBox && !bBox) return;

    // Both Active at once and the boxes cross: ordinary Clash, no damage.
    if (aBox && bBox) {
      var aHurt = a.getHurtbox();
      var bHurt = b.getHurtbox();
      if ((rectsOverlap(aBox, bHurt) && rectsOverlap(bBox, aHurt)) ||
          rectsOverlap(aBox, bBox)) {
        a.hitApplied = true;
        b.hitApplied = true;
        a.state = 'clashFreeze'; a.timer = 0; a.moveKind = null; a.phase = null;
        b.state = 'clashFreeze'; b.timer = 0; b.moveKind = null; b.phase = null;
        game.effects.onClash((a.x + b.x) / 2, a.y - a.def.hurtH * 0.6);
        game.stats.clashes++;
        return;
      }
    }

    // Resolve each direction independently (trades are possible).
    if (aBox) resolveOne(game, a, b, frame);
    if (bBox && b.state !== 'ko') resolveOne(game, b, a, frame);
  };

  Combat.rectsOverlap = rectsOverlap;
  Combat.isPerfectClashWindow = isPerfectClashWindow;
  global.Combat = Combat;
})(typeof window !== 'undefined' ? window : globalThis);
