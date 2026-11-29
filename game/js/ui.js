// SILHOUETTE CLASH — ui.js
// HUD and menu screens, drawn on the same canvas. HUD rules from the art
// brief: flat colours, no gradients on the bars; the freshly lost chunk of
// a health bar lingers orange for ~250ms; the timer is a big two-digit
// number in a gold frame and turns red under 10 seconds; round dots sit
// under each bar. At 320x180 the bars, timer and dots must still read.
(function (global) {
  'use strict';

  var UI = {};
  var OUTLINE = '#191820';
  var WHITE = '#FFF4DF';

  function text(ctx, s, x, y, font, color, align, stroke) {
    ctx.font = font;
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    if (stroke) {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = Math.max(3, parseInt(font, 10) / 12);
      ctx.strokeText(s, x, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
  }

  function bar(ctx, x, y, w, h, frac, color, delayFrac) {
    ctx.fillStyle = '#4C414D';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
    if (delayFrac > frac) {
      ctx.fillStyle = '#F4A261';
      ctx.fillRect(x, y, w * delayFrac, h);
    }
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w * Math.max(0, frac), h);
  }

  function hpColor(hp) {
    if (hp < 25) return '#FF414D';
    if (hp < 50) return '#FFCB45';
    return '#72E06A';
  }

  UI.drawHUD = function (ctx, game) {
    var p1 = game.p1, p2 = game.p2;
    // Health bars: P1 drains left-to-right from the left, P2 mirrored.
    var f1 = p1.hp / 100, f2 = p2.hp / 100;
    var d1 = game.hpDelay1 / 100, d2 = game.hpDelay2 / 100;
    bar(ctx, 40, 30, 480, 28, f1, hpColor(p1.hp), d1);
    // P2 bar fills from the right.
    ctx.fillStyle = '#4C414D';
    ctx.fillRect(760, 30, 480, 28);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3;
    ctx.strokeRect(760, 30, 480, 28);
    if (d2 > f2) {
      ctx.fillStyle = '#F4A261';
      ctx.fillRect(760 + 480 * (1 - d2), 30, 480 * d2, 28);
    }
    ctx.fillStyle = hpColor(p2.hp);
    ctx.fillRect(760 + 480 * (1 - f2), 30, 480 * f2, 28);
    // Names.
    text(ctx, p1.def.name, 44, 76, 'bold 20px Arial, Helvetica, sans-serif', WHITE, 'left', true);
    var p2name = game.singlePlayer ? 'CPU — ' + p2.def.name : p2.def.name;
    text(ctx, p2name, 1236, 76, 'bold 20px Arial, Helvetica, sans-serif', WHITE, 'right', true);
    // Energy bars.
    bar(ctx, 40, 100, 320, 14, p1.energy / 100, '#FFD23F', 0);
    bar(ctx, 920, 100, 320, 14, p2.energy / 100, '#FFD23F', 0);
    text(ctx, 'ENERGY', 44, 126, 'bold 13px Arial, Helvetica, sans-serif', '#FFFFFF', 'left');
    text(ctx, 'ENERGY', 1236, 126, 'bold 13px Arial, Helvetica, sans-serif', '#FFFFFF', 'right');
    // Timer: big two digits in a gold frame, red under 10 seconds.
    var t = Math.max(0, Math.ceil(game.roundTimeLeft));
    ctx.fillStyle = '#191820';
    ctx.fillRect(600, 18, 80, 64);
    ctx.strokeStyle = t <= 10 ? '#FF414D' : '#F7C936';
    ctx.lineWidth = 4;
    ctx.strokeRect(600, 18, 80, 64);
    text(ctx, (t < 10 ? '0' : '') + t, 640, 52, 'bold 44px Arial, Helvetica, sans-serif',
      t <= 10 ? '#FF414D' : WHITE, 'center', false);
    // Round dots under each bar.
    for (var d = 0; d < 2; d++) {
      ctx.beginPath();
      ctx.arc(540 + d * 26, 96, 9, 0, Math.PI * 2);
      ctx.fillStyle = p1.wins > d ? '#F7C936' : '#29252F';
      ctx.fill();
      ctx.strokeStyle = '#FFF4DF'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath();
      ctx.arc(714 + d * 26, 96, 9, 0, Math.PI * 2);
      ctx.fillStyle = p2.wins > d ? '#F7C936' : '#29252F';
      ctx.fill();
      ctx.strokeStyle = '#FFF4DF'; ctx.lineWidth = 2; ctx.stroke();
    }
    // Clash / ultimate callouts.
    if (game.announceText) {
      var a = game.announceAlpha;
      ctx.save();
      ctx.globalAlpha = a;
      text(ctx, game.announceText, 640, 200, 'bold 44px Arial, Helvetica, sans-serif',
        game.announceColor || '#FFE27A', 'center', true);
      ctx.restore();
    }
  };

  function menuShell(ctx, title) {
    ctx.fillStyle = '#191820';
    ctx.fillRect(0, 0, Config.CANVAS_WIDTH, Config.CANVAS_HEIGHT);
    // Dusk band behind the title.
    var g = ctx.createLinearGradient(0, 0, 0, 500);
    g.addColorStop(0, '#60467F');
    g.addColorStop(1, '#E37860');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, Config.CANVAS_WIDTH, 460);
    ctx.fillStyle = '#29252F';
    ctx.fillRect(0, 460, Config.CANVAS_WIDTH, 340);
    text(ctx, title, 640, 120, 'bold 64px Arial, Helvetica, sans-serif', WHITE, 'center', true);
  }

  UI.drawTitle = function (ctx, game) {
    menuShell(ctx, Config.TEXT.TITLE);
    text(ctx, Config.TEXT.SUBTITLE, 640, 180, 'bold 22px Arial, Helvetica, sans-serif', '#FFD23F', 'center', true);
    // Mode choice.
    var modes = [Config.TEXT.MODE_1P, Config.TEXT.MODE_2P];
    for (var i = 0; i < 2; i++) {
      var y = 320 + i * 70;
      var sel = game.menuIndex === i;
      if (sel) {
        ctx.fillStyle = '#F7C936';
        ctx.fillRect(440, y - 26, 400, 52);
      }
      text(ctx, modes[i], 640, y, 'bold 32px Arial, Helvetica, sans-serif',
        sel ? '#191820' : WHITE, 'center', !sel);
    }
    text(ctx, 'P1: WASD MOVE · F LIGHT · G HEAVY · H BLOCK · R SPECIAL', 640, 520,
      'bold 18px Arial, Helvetica, sans-serif', '#FFFFFF', 'center');
    text(ctx, 'P2: ARROWS MOVE · K LIGHT · L HEAVY · ; BLOCK · O SPECIAL', 640, 552,
      'bold 18px Arial, Helvetica, sans-serif', '#FFFFFF', 'center');
    var blink = (Math.floor(Date.now() / 500) % 2 === 0);
    if (blink) {
      text(ctx, 'PRESS ANY KEY TO START', 640, 640, 'bold 24px Arial, Helvetica, sans-serif', '#FFE27A', 'center', true);
    }
    text(ctx, 'NO INPUT FOR 15s STARTS A DEMO MATCH', 640, 700, '16px Arial, Helvetica, sans-serif', '#B9A8C9', 'center');
  };

  // Mini silhouette portrait for the select screen (reuses the same body
  // language as the in-fight drawing, at a smaller scale).
  function drawPortrait(ctx, ch, cx, cy, scale, p2alt) {
    var fake = {
      charId: ch.id, def: ch, p2alt: !!p2alt, playerIndex: 0,
      state: 'idle', timer: 0, x: cx, y: cy, facing: 1,
      flash: 0, koAngle: 0, idleSeed: 1.3, moves: Config.MOVES[ch.id],
      reflectUntilFrame: -1, noTag: true
    };
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cy);
    Render.drawFighter(ctx, fake, 1200, { frame: 0, singlePlayer: false, readWindowUntil: -1 });
    ctx.restore();
  }

  UI.drawSelect = function (ctx, game) {
    menuShell(ctx, Config.TEXT.SELECT);
    var chars = Config.CHARACTERS;
    var cellW = 280, gap = 20;
    var total = chars.length * cellW + (chars.length - 1) * gap;
    var x0 = (Config.CANVAS_WIDTH - total) / 2;
    for (var i = 0; i < chars.length; i++) {
      var cx = x0 + i * (cellW + gap);
      var sel1 = game.selP1 === i, sel2 = game.selP2 === i;
      ctx.fillStyle = sel1 || sel2 ? '#3A2E4F' : '#241F33';
      ctx.fillRect(cx, 220, cellW, 400);
      ctx.strokeStyle = sel1 ? '#FFD23F' : sel2 ? '#65C9F5' : '#574C65';
      ctx.lineWidth = sel1 || sel2 ? 5 : 2;
      ctx.strokeRect(cx, 220, cellW, 400);
      drawPortrait(ctx, chars[i], cx + cellW / 2, 560, 0.72, sel2 && !sel1);
      text(ctx, chars[i].name, cx + cellW / 2, 250, 'bold 24px Arial, Helvetica, sans-serif', WHITE, 'center', true);
      text(ctx, chars[i].title, cx + cellW / 2, 282, '15px Arial, Helvetica, sans-serif', '#FFD23F', 'center');
      // Mini stat line.
      var mv = Config.MOVES[chars[i].id];
      text(ctx, 'LIGHT ' + mv.light.damage + '  ·  HEAVY ' + mv.heavy.damage + '  ·  ULT ' + mv.ultimate.damage,
        cx + cellW / 2, 596, '13px Arial, Helvetica, sans-serif', '#FFFFFF', 'center');
      if (sel1) text(ctx, 'P1', cx + 24, 240, 'bold 20px Arial, Helvetica, sans-serif', '#FFD23F', 'left', true);
      if (sel2) text(ctx, game.singlePlayer ? 'CPU' : 'P2', cx + cellW - 24, 240, 'bold 20px Arial, Helvetica, sans-serif', '#65C9F5', 'right', true);
    }
    var step = game.selectStep;
    if (game.singlePlayer) {
      if (step === 0) text(ctx, 'P1 — A/D TO PICK · F TO CONFIRM', 640, 660, 'bold 20px Arial, Helvetica, sans-serif', WHITE, 'center', true);
      else if (step === 1) {
        text(ctx, Config.TEXT.SELECT_DIFFICULTY, 640, 660, 'bold 20px Arial, Helvetica, sans-serif', WHITE, 'center', true);
        var diffs = ['EASY', 'NORMAL', 'HARD'];
        for (var d = 0; d < 3; d++) {
          var dx = 490 + d * 150;
          if (game.difficultyIndex === d) {
            ctx.fillStyle = '#F7C936';
            ctx.fillRect(dx - 60, 690, 120, 40);
          }
          text(ctx, diffs[d], dx, 710, 'bold 20px Arial, Helvetica, sans-serif',
            game.difficultyIndex === d ? '#191820' : WHITE, 'center', game.difficultyIndex !== d);
        }
      }
    } else {
      if (step === 0) text(ctx, 'P1 — A/D TO PICK · F TO CONFIRM', 640, 660, 'bold 20px Arial, Helvetica, sans-serif', WHITE, 'center', true);
      else if (step === 1) text(ctx, 'P2 — ARROWS TO PICK · K TO CONFIRM', 640, 660, 'bold 20px Arial, Helvetica, sans-serif', WHITE, 'center', true);
    }
  };

  UI.drawStageSelect = function (ctx, game) {
    menuShell(ctx, Config.TEXT.STAGE);
    var stages = Config.STAGES;
    for (var i = 0; i < stages.length; i++) {
      var cx = 340 + i * 300;
      var sel = game.stageIndex === i;
      ctx.save();
      // Thumbnail: the stage's own static layer, shrunk.
      ctx.beginPath();
      ctx.rect(cx - 130, 240, 260, 170);
      ctx.clip();
      ctx.drawImage(Stage.staticLayer(stages[i].id), cx - 130, 240, 260, 170);
      ctx.restore();
      ctx.strokeStyle = sel ? '#F7C936' : '#574C65';
      ctx.lineWidth = sel ? 5 : 2;
      ctx.strokeRect(cx - 130, 240, 260, 170);
      text(ctx, stages[i].name, cx, 450, 'bold 24px Arial, Helvetica, sans-serif', WHITE, 'center', true);
    }
    var left = Math.max(0, Math.ceil(game.stageCountdownMs / 1000));
    text(ctx, 'AUTO-SELECT IN ' + left + ' · A/D TO PICK · F TO CONFIRM', 640, 560,
      'bold 20px Arial, Helvetica, sans-serif', WHITE, 'center', true);
  };

  UI.drawAnnouncer = function (ctx, game) {
    if (!game.bannerText) return;
    var scale = game.bannerScale || 1;
    ctx.save();
    ctx.translate(640, 360);
    ctx.scale(scale, scale);
    text(ctx, game.bannerText, 0, 0, 'bold ' + (game.bannerSize || 72) + 'px Arial, Helvetica, sans-serif',
      game.bannerColor || WHITE, 'center', true);
    ctx.restore();
  };

  UI.drawResult = function (ctx, game) {
    ctx.fillStyle = 'rgba(16,12,24,0.88)';
    ctx.fillRect(0, 0, Config.CANVAS_WIDTH, Config.CANVAS_HEIGHT);
    var winner = game.matchWinner;
    var name = winner ? winner.def.name : '';
    text(ctx, name + ' ' + Config.TEXT.WIN_SUFFIX, 640, 220, 'bold 64px Arial, Helvetica, sans-serif', '#F7C936', 'center', true);
    if (winner) {
      text(ctx, '"' + winner.def.quote + '"', 640, 300, 'italic 24px Arial, Helvetica, sans-serif', WHITE, 'center');
      text(ctx, 'ROUNDS  ' + game.p1.wins + ' — ' + game.p2.wins, 640, 360, 'bold 24px Arial, Helvetica, sans-serif', WHITE, 'center');
    }
    text(ctx, Config.TEXT.REMATCH + '  —  PRESS F / K', 640, 480, 'bold 22px Arial, Helvetica, sans-serif', WHITE, 'center', true);
    text(ctx, Config.TEXT.TO_SELECT + '  —  PRESS H / ;', 640, 530, 'bold 22px Arial, Helvetica, sans-serif', WHITE, 'center', true);
    text(ctx, Config.TEXT.TO_TITLE + '  —  PRESS R / O', 640, 580, 'bold 22px Arial, Helvetica, sans-serif', WHITE, 'center', true);
  };

  UI.drawDemoLabel = function (ctx, timeMs) {
    var blink = (Math.sin(timeMs / 1000 * (Math.PI * 2 / Config.ATTRACT_LABEL_BLINK_SEC)) + 1) / 2;
    ctx.save();
    ctx.globalAlpha = Config.ATTRACT_LABEL_OPACITY * (0.5 + 0.5 * blink);
    text(ctx, Config.TEXT.DEMO_LABEL, 1180, 780, 'bold 18px Arial, Helvetica, sans-serif', WHITE, 'right', true);
    ctx.restore();
  };

  global.UI = UI;
})(typeof window !== 'undefined' ? window : globalThis);
