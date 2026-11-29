// SILHOUETTE CLASH — render.js
// Draws the fight: stage, fighters, hit sparks, shockwaves, flashes. Every
// fighter is drawn procedurally from their own shape language — barrel
// grappler, slim scarfed ninja, big-gloved boxer, square armored robot —
// so each silhouette reads even in pure black. Poses change with the state
// machine (idle bob, walk cycle, jump tuck, crouch, attack extension,
// block guard, hitstun lean, KO fall). The HUD lives in ui.js.
(function (global) {
  'use strict';

  var OUTLINE = '#191820';

  function limb(ctx, x1, y1, x2, y2, w, color) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = w + 4;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }

  function blob(ctx, x, y, rx, ry, color, stroke) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    if (stroke) { ctx.strokeStyle = OUTLINE; ctx.lineWidth = stroke; ctx.stroke(); }
  }

  function box(ctx, x, y, w, h, color, stroke) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    if (stroke) { ctx.strokeStyle = OUTLINE; ctx.lineWidth = stroke; ctx.strokeRect(x, y, w, h); }
  }

  var Render = {};

  // Pose: joint targets for the current state. All lengths scale with the
  // character's visual height so the four silhouettes stay distinct.
  function poseFor(f, timeMs) {
    var h = f.def.visualH;
    var leg = h * 0.32, torso = h * 0.36, headR = h * 0.085;
    var bob = Math.sin(timeMs / 300 + f.idleSeed) * h * 0.008;
    var p = {
      leg: leg, torso: torso, headR: headR, bob: bob,
      lean: 0, hipY: -leg, shoulderY: -(leg + torso),
      headX: 0, headY: -(leg + torso + headR * 1.1),
      frontArm: null, backArm: null, // {hx, hy, fx, fy, glove}
      frontLeg: null, backLeg: null, // {kx, ky, fx, fy}
      crouch: 0
    };
    var s = f.state;
    var st = f.timer;
    var w = f.def.visualW;
    // Idle / walk baseline legs.
    var step = s === 'walk' ? Math.sin(st * 0.45) * w * 0.22 : 0;
    var spread = w * 0.28;
    p.frontLeg = { kx: spread * 0.6 + step, ky: -leg * 0.5, fx: spread + step, fy: 0 };
    p.backLeg = { kx: -spread * 0.6 - step, ky: -leg * 0.5, fx: -spread - step, fy: 0 };
    p.frontArm = { hx: w * 0.18, hy: p.shoulderY + torso * 0.25, fx: w * 0.30, fy: p.shoulderY + torso * 0.55 };
    p.backArm = { hx: -w * 0.16, hy: p.shoulderY + torso * 0.25, fx: -w * 0.26, fy: p.shoulderY + torso * 0.55 };

    if (s === 'crouch') {
      p.crouch = leg * 0.35;
      p.hipY = -leg + p.crouch;
      p.shoulderY = -(leg + torso) + p.crouch;
      p.headY = -(leg + torso + headR * 1.1) + p.crouch;
      p.frontLeg = { kx: spread * 0.8, ky: -leg * 0.4 + p.crouch, fx: spread * 1.1, fy: 0 };
      p.backLeg = { kx: -spread * 0.9, ky: -leg * 0.4 + p.crouch, fx: -spread * 1.2, fy: 0 };
    } else if (s === 'jump') {
      p.frontLeg = { kx: spread * 0.5, ky: -leg * 0.35, fx: spread * 0.7, fy: -leg * 0.15 };
      p.backLeg = { kx: -spread * 0.5, ky: -leg * 0.3, fx: -spread * 0.6, fy: -leg * 0.1 };
      p.lean = 0.12;
    } else if (s === 'attack') {
      var mv = f.moves[f.moveKind] || {};
      var reach = (mv.range || 60) * 0.9;
      var ext = f.phase === 'active' ? 1 : f.phase === 'startup' ? 0.45 : 0.55;
      var fy = p.shoulderY + torso * 0.3;
      if (f.moveKind === 'light') {
        p.frontArm = { hx: w * 0.18, hy: fy, fx: reach * ext, fy: fy - torso * 0.1 };
        p.lean = 0.16 * ext;
      } else if (f.moveKind === 'heavy') {
        p.frontArm = { hx: w * 0.18, hy: fy - torso * 0.35, fx: reach * ext, fy: fy + torso * 0.25 };
        p.backArm = { hx: -w * 0.16, hy: fy - torso * 0.3, fx: reach * ext * 0.8, fy: fy + torso * 0.3 };
        p.lean = 0.22 * ext;
      } else if (f.moveKind === 'special') {
        if (f.charId === 'BLADE_WISP') {
          p.frontArm = { hx: w * 0.18, hy: fy, fx: reach * ext, fy: fy - torso * 0.5 };
          p.backArm = { hx: -w * 0.16, hy: fy, fx: -reach * ext * 0.5, fy: fy + torso * 0.2 };
          p.lean = 0.3 * ext;
        } else if (f.charId === 'AEGIS') {
          p.frontArm = { hx: w * 0.2, hy: fy, fx: w * 0.5, fy: fy - torso * 0.2 };
          p.backArm = { hx: -w * 0.2, hy: fy, fx: -w * 0.45, fy: fy - torso * 0.2 };
        } else {
          p.frontArm = { hx: w * 0.18, hy: fy - torso * 0.4, fx: w * 0.2, fy: fy - torso * 1.0 };
          p.backArm = { hx: -w * 0.16, hy: fy - torso * 0.4, fx: -w * 0.2, fy: fy - torso * 1.0 };
          p.lean = -0.1 * ext;
        }
      } else { // ultimate: big wind-up, both arms out
        p.frontArm = { hx: w * 0.18, hy: fy, fx: reach * ext, fy: fy - torso * 0.4 };
        p.backArm = { hx: -w * 0.16, hy: fy, fx: -reach * ext * 0.6, fy: fy - torso * 0.3 };
        p.lean = 0.25 * ext;
      }
    } else if (s === 'block') {
      p.frontArm = { hx: w * 0.18, hy: p.shoulderY + torso * 0.2, fx: w * 0.32, fy: p.shoulderY - torso * 0.15 };
      p.backArm = { hx: -w * 0.16, hy: p.shoulderY + torso * 0.2, fx: w * 0.28, fy: p.shoulderY + torso * 0.3 };
      p.lean = -0.08;
    } else if (s === 'blockstun' || s === 'hitstun' || s === 'stagger') {
      p.lean = -0.28;
      p.headX = -w * 0.12;
      p.frontArm = { hx: w * 0.18, hy: p.shoulderY + torso * 0.25, fx: -w * 0.1, fy: p.shoulderY + torso * 0.6 };
      p.backArm = { hx: -w * 0.16, hy: p.shoulderY + torso * 0.25, fx: -w * 0.35, fy: p.shoulderY + torso * 0.5 };
    } else if (s === 'win') {
      p.frontArm = { hx: w * 0.18, hy: p.shoulderY + torso * 0.25, fx: w * 0.3, fy: p.shoulderY - torso * 0.9 };
      p.backArm = { hx: -w * 0.16, hy: p.shoulderY + torso * 0.25, fx: -w * 0.3, fy: p.shoulderY - torso * 0.7 };
    }
    return p;
  }

  function drawFighter(ctx, f, timeMs, game) {
    var c = f.def.colors;
    var main = f.p2alt ? f.def.alt.main : c.main;
    var accent = f.p2alt ? f.def.alt.accent : c.accent;
    var h = f.def.visualH, w = f.def.visualW;
    var p = poseFor(f, timeMs);

    ctx.save();
    ctx.translate(f.x, f.y);
    // Contact shadow (always on the ground, never under a jumping fighter's feet).
    ctx.fillStyle = 'rgba(33,29,41,0.30)';
    ctx.beginPath();
    ctx.ellipse(0, 2, w * 0.55, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    if (f.state === 'ko') ctx.rotate(f.koAngle);
    else ctx.rotate(p.lean);
    ctx.scale(f.facing, 1);
    ctx.translate(0, p.bob * (f.state === 'idle' ? 1 : 0.3));

    var skin = c.skin || '#F2B181';
    var flashOn = f.flash > 0;
    var bodyColor = flashOn ? '#FFFFFF' : main;

    // Back leg, back arm (drawn first).
    limb(ctx, 0, p.hipY, p.backLeg.kx, p.backLeg.ky, h * 0.045, c.dark || '#24243F');
    limb(ctx, p.backLeg.kx, p.backLeg.ky, p.backLeg.fx, p.backLeg.fy, h * 0.04, c.dark || '#24243F');
    limb(ctx, 0, p.shoulderY, p.backArm.hx, p.backArm.hy, h * 0.04, bodyColor);
    limb(ctx, p.backArm.hx, p.backArm.hy, p.backArm.fx, p.backArm.fy, h * 0.038, bodyColor);

    // Torso — shape language per character.
    if (f.charId === 'BOULDER') {
      // Barrel chest, wide and low.
      blob(ctx, 0, p.shoulderY + p.torso * 0.55, w * 0.52, p.torso * 0.62, bodyColor, 5);
      // Big belt with a gold buckle.
      ctx.fillStyle = c.belt;
      ctx.fillRect(-w * 0.48, p.hipY - 14, w * 0.96, 20);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3;
      ctx.strokeRect(-w * 0.48, p.hipY - 14, w * 0.96, 20);
      ctx.fillStyle = c.buckle;
      ctx.fillRect(-13, p.hipY - 12, 26, 16);
      ctx.strokeRect(-13, p.hipY - 12, 26, 16);
    } else if (f.charId === 'AEGIS') {
      // Square armored torso + shoulder plates.
      box(ctx, -w * 0.42, p.shoulderY, w * 0.84, p.torso * 1.05, bodyColor, 5);
      box(ctx, -w * 0.52, p.shoulderY - 6, w * 0.2, p.torso * 0.3, c.steel, 4);
      box(ctx, w * 0.32, p.shoulderY - 6, w * 0.2, p.torso * 0.3, c.steel, 4);
      // Chest light strip.
      ctx.fillStyle = c.visor;
      ctx.fillRect(-w * 0.2, p.shoulderY + p.torso * 0.45, w * 0.4, 8);
    } else {
      // Slim / athletic torso.
      ctx.beginPath();
      ctx.moveTo(-w * 0.30, p.shoulderY + 4);
      ctx.quadraticCurveTo(-w * 0.36, p.shoulderY + p.torso * 0.6, -w * 0.22, p.hipY);
      ctx.lineTo(w * 0.22, p.hipY);
      ctx.quadraticCurveTo(w * 0.36, p.shoulderY + p.torso * 0.6, w * 0.30, p.shoulderY + 4);
      ctx.closePath();
      ctx.fillStyle = bodyColor;
      ctx.fill();
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 5; ctx.stroke();
    }

    // Front leg.
    limb(ctx, 0, p.hipY, p.frontLeg.kx, p.frontLeg.ky, h * 0.045, skin);
    limb(ctx, p.frontLeg.kx, p.frontLeg.ky, p.frontLeg.fx, p.frontLeg.fy, h * 0.04, skin);

    // Front arm.
    limb(ctx, 0, p.shoulderY, p.frontArm.hx, p.frontArm.hy, h * 0.04, bodyColor);
    limb(ctx, p.frontArm.hx, p.frontArm.hy, p.frontArm.fx, p.frontArm.fy, h * 0.038, bodyColor);

    // Fists / gloves.
    var gloveR = h * 0.055;
    if (f.charId === 'VOLT_FANG') {
      blob(ctx, p.frontArm.fx, p.frontArm.fy, gloveR * 1.5, gloveR * 1.3, accent, 4);
      blob(ctx, p.backArm.fx, p.backArm.fy, gloveR * 1.3, gloveR * 1.1, accent, 4);
    } else if (f.charId === 'AEGIS') {
      // Hammer: handle in the front hand, big square head.
      if (f.state === 'attack' || f.state === 'idle' || f.state === 'walk') {
        var hx = p.frontArm.fx, hy = p.frontArm.fy;
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(f.state === 'attack' && f.moveKind === 'heavy' ? -0.9 : 0.5);
        ctx.fillStyle = '#8A6D2B';
        ctx.fillRect(-3, -h * 0.22, 6, h * 0.3);
        ctx.fillStyle = c.hammer;
        ctx.fillRect(-w * 0.42, -h * 0.30, w * 0.84, h * 0.09);
        ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3;
        ctx.strokeRect(-w * 0.42, -h * 0.30, w * 0.84, h * 0.09);
        ctx.fillStyle = accent;
        ctx.fillRect(-w * 0.42, -h * 0.27, w * 0.84, 5);
        ctx.restore();
      } else {
        blob(ctx, p.frontArm.fx, p.frontArm.fy, gloveR, gloveR, c.steel, 3);
      }
    } else if (f.charId === 'BLADE_WISP') {
      blob(ctx, p.frontArm.fx, p.frontArm.fy, gloveR * 0.8, gloveR * 0.8, skin, 3);
    } else {
      blob(ctx, p.frontArm.fx, p.frontArm.fy, gloveR * 1.2, gloveR * 1.2, accent, 4);
      blob(ctx, p.backArm.fx, p.backArm.fy, gloveR * 1.1, gloveR * 1.1, accent, 4);
    }

    // Head + face, per character.
    var hy2 = p.headY + p.headX * 0;
    if (f.charId === 'AEGIS') {
      box(ctx, -w * 0.2, hy2 - p.headR * 1.1, w * 0.4, p.headR * 2.1, bodyColor, 4);
      ctx.fillStyle = c.visor;
      ctx.fillRect(-w * 0.16, hy2 - p.headR * 0.25, w * 0.32, 7);
    } else if (f.charId === 'BLADE_WISP') {
      blob(ctx, p.headX, hy2, p.headR * 0.95, p.headR * 1.05, skin, 4);
      // Hood.
      ctx.beginPath();
      ctx.arc(p.headX, hy2 - p.headR * 0.25, p.headR * 1.05, Math.PI, 0);
      ctx.fillStyle = bodyColor; ctx.fill();
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 4; ctx.stroke();
      // Long twin scarf tails streaming behind.
      var wave = Math.sin(timeMs / 180 + f.idleSeed) * 6;
      ctx.strokeStyle = c.decor;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-w * 0.1, hy2 + p.headR * 0.4);
      ctx.quadraticCurveTo(-w * 0.7, hy2 + p.headR * 0.6 + wave, -w * 1.05, hy2 + p.headR * 1.1 + wave);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-w * 0.1, hy2 + p.headR * 0.7);
      ctx.quadraticCurveTo(-w * 0.6, hy2 + p.headR * 1.0 - wave, -w * 0.9, hy2 + p.headR * 1.5 - wave);
      ctx.stroke();
      // Katana on the back.
      ctx.save();
      ctx.translate(-w * 0.15, p.shoulderY + p.torso * 0.2);
      ctx.rotate(-0.7);
      ctx.fillStyle = c.blade;
      ctx.fillRect(-4, -h * 0.28, 8, h * 0.5);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.strokeRect(-4, -h * 0.28, 8, h * 0.5);
      ctx.restore();
    } else if (f.charId === 'VOLT_FANG') {
      blob(ctx, p.headX, hy2, p.headR, p.headR * 1.05, skin, 4);
      // Red headband with tails.
      ctx.fillStyle = c.main;
      ctx.fillRect(-p.headR, hy2 - p.headR * 0.75, p.headR * 2, 9);
      var wave2 = Math.sin(timeMs / 160 + f.idleSeed) * 5;
      ctx.strokeStyle = c.main;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-p.headR * 0.8, hy2 - p.headR * 0.5);
      ctx.quadraticCurveTo(-p.headR * 2.2, hy2 - p.headR * 0.2 + wave2, -p.headR * 3.0, hy2 + p.headR * 0.4 + wave2);
      ctx.stroke();
    } else {
      // BOULDER: shaved head, beard, topknot.
      blob(ctx, p.headX, hy2, p.headR * 1.05, p.headR * 1.05, skin, 4);
      ctx.fillStyle = c.hair;
      ctx.beginPath(); ctx.arc(p.headX, hy2 + p.headR * 0.55, p.headR * 0.7, 0, Math.PI); ctx.fill();
      ctx.beginPath(); ctx.arc(p.headX, hy2 - p.headR * 1.05, 6, 0, Math.PI * 2); ctx.fill();
    }

    // Eyes (front-facing slit).
    if (f.charId !== 'AEGIS') {
      ctx.fillStyle = OUTLINE;
      ctx.fillRect(p.headX + p.headR * 0.3, hy2 - p.headR * 0.15, 5, 3);
    }

    ctx.restore();

    // Attack-range swipe: the hitbox made visible during Active frames.
    if (f.state === 'attack' && f.phase === 'active') {
      var hb = f.getActiveHitbox();
      if (hb) {
        ctx.save();
        ctx.globalAlpha = 0.4;
        ctx.fillStyle = main;
        ctx.beginPath();
        var cx = f.x + f.facing * (f.def.hurtW / 2);
        ctx.moveTo(cx, f.y - f.def.hurtH * 0.75);
        ctx.arc(cx, f.y - f.def.hurtH * 0.75, hb.w + 30,
          f.facing > 0 ? -0.7 : Math.PI - 0.7, f.facing > 0 ? 0.7 : Math.PI + 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // AEGIS Reflect shield ring.
    if (f.charId === 'AEGIS' && game && game.frame <= f.reflectUntilFrame && f.state === 'attack') {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = '#FFF2A1';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(f.x, f.y - f.def.hurtH * 0.5, f.def.hurtW * 0.85, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = '#FFF2A1';
      ctx.fill();
      ctx.restore();
    }

    // P1 / P2 tag above the head (mirror matches are told apart by more than colour).
    if (!f.noTag) {
      ctx.save();
      ctx.font = 'bold 15px Arial, Helvetica, sans-serif';
      ctx.textAlign = 'center';
      var tag = f.playerIndex === 0 ? 'P1' : (game && game.singlePlayer && f.playerIndex === 1 ? 'CPU' : 'P2');
      ctx.fillStyle = f.playerIndex === 0 ? '#FFD23F' : '#65C9F5';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 3;
      ctx.strokeText(tag, f.x, f.y - f.def.visualH - 14);
      ctx.fillText(tag, f.x, f.y - f.def.visualH - 14);
      ctx.restore();
    }

    // Read-window intent icon after a Perfect Clash (0.5s, above the foe).
    if (game && game.readWindowUntil > game.frame && game.readWindowTarget === f) {
      ctx.save();
      ctx.globalAlpha = 0.95;
      ctx.font = 'bold 26px Arial, Helvetica, sans-serif';
      ctx.textAlign = 'center';
      var icon = game.readWindowIntent === 'heavy' ? 'HEAVY!' :
        game.readWindowIntent === 'special' ? 'SPECIAL!' : 'LIGHT!';
      ctx.fillStyle = '#FFE27A';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 4;
      ctx.strokeText(icon, f.x, f.y - f.def.visualH - 44);
      ctx.fillText(icon, f.x, f.y - f.def.visualH - 44);
      ctx.restore();
    }
  }

  function drawParticles(ctx, fx) {
    for (var i = 0; i < fx.particles.length; i++) {
      var p = fx.particles[i];
      var a = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      if (p.spark) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 2.2, p.y - p.vy * 2.2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawShockwave(ctx, fx) {
    if (!fx.shockwave) return;
    var s = fx.shockwave;
    var k = s.t / s.durationMs;
    var r = s.maxRadius * (1 - Math.pow(1 - k, 2));
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - k);
    ctx.strokeStyle = '#FFE7BB';
    ctx.lineWidth = 10 * (1 - k) + 2;
    ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#FF9A3C';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(s.x, s.y, r * 0.85, 0, Math.PI * 2); ctx.stroke();
    // 24 radial rays.
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    for (var i = 0; i < fx.clashRays.length; i++) {
      var ray = fx.clashRays[i];
      var len = ray.len * (1 + k * 3);
      ctx.beginPath();
      ctx.moveTo(s.x + Math.cos(ray.ang) * r * 0.4, s.y + Math.sin(ray.ang) * r * 0.4);
      ctx.lineTo(s.x + Math.cos(ray.ang) * (r * 0.4 + len), s.y + Math.sin(ray.ang) * (r * 0.4 + len));
      ctx.stroke();
    }
    ctx.restore();
  }

  // Full frame: stage, fighters (leftmost first), effects, flashes. HUD is
  // drawn by ui.js on top, unshaken.
  Render.drawFrame = function (ctx, game, timeMs) {
    var fx = game.effects;
    ctx.save();
    var off = fx.getShakeOffset();
    ctx.translate(off.dx, off.dy);
    Stage.drawBackground(ctx, game.stageId, timeMs);
    var a = game.p1, b = game.p2;
    var first = a.x <= b.x ? a : b;
    var second = first === a ? b : a;
    Render.drawFighter(ctx, first, timeMs, game);
    Render.drawFighter(ctx, second, timeMs, game);
    drawParticles(ctx, fx);
    drawShockwave(ctx, fx);
    ctx.restore();

    // KO grayscale wash.
    if (fx.grayMs > 0) {
      ctx.save();
      ctx.globalAlpha = 0.3 * (fx.grayMs / Config.KO_GRAYSCALE_MS);
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, Config.CANVAS_WIDTH, Config.CANVAS_HEIGHT);
      ctx.restore();
    }
    // Perfect Clash edge flash.
    if (fx.vignetteMs > 0) {
      var vk = fx.vignetteMs / Config.PERFECT_CLASH_VIGNETTE_MS;
      ctx.save();
      ctx.globalAlpha = vk * 0.5;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 26;
      ctx.strokeRect(0, 0, Config.CANVAS_WIDTH, Config.CANVAS_HEIGHT);
      ctx.restore();
    }
    // Ultimate full-screen flash.
    if (fx.flashMs > 0) {
      ctx.save();
      ctx.globalAlpha = 0.55 * (fx.flashMs / fx.flashMax);
      ctx.fillStyle = fx.flashColor || '#FFFFFF';
      ctx.fillRect(0, 0, Config.CANVAS_WIDTH, Config.CANVAS_HEIGHT);
      ctx.restore();
    }
  };

  Render.drawFighter = drawFighter;
  global.Render = Render;
})(typeof window !== 'undefined' ? window : globalThis);
