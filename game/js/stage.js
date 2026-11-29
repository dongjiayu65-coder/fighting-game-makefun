// SILHOUETTE CLASH — stage.js
// Two stages, drawn entirely with Canvas 2D calls — no images, no assets.
// Iron Temple: dusk temple courtyard (GPT palette, layered sky -> mountains
// -> roofs -> walls -> stone ground). Neon Circuit: dark-blue circuit board
// with pulsing neon tubes. Static layers are pre-rendered once per stage
// switch onto an offscreen canvas; only the cheap animated bits (lantern
// glow, tube pulse) are drawn live each frame.
(function (global) {
  'use strict';

  var cache = {}; // stageId -> offscreen canvas of the static layer

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawTempleStatic(ctx) {
    var W = Config.CANVAS_WIDTH, H = Config.CANVAS_HEIGHT, G = Config.GROUND_Y;
    // Sky: dusk gradient.
    var sky = ctx.createLinearGradient(0, 0, 0, 430);
    sky.addColorStop(0, '#60467F');
    sky.addColorStop(0.45, '#A95778');
    sky.addColorStop(1, '#E37860');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, 430);
    // Sun low on the horizon.
    var sun = ctx.createRadialGradient(880, 330, 8, 880, 330, 120);
    sun.addColorStop(0, '#FF9566');
    sun.addColorStop(0.5, 'rgba(255,149,102,0.55)');
    sun.addColorStop(1, 'rgba(255,149,102,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(740, 190, 280, 280);
    ctx.fillStyle = '#FF9566';
    ctx.beginPath(); ctx.arc(880, 330, 46, 0, Math.PI * 2); ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = '#C47793';
    var clouds = [[180, 120, 130], [520, 80, 100], [1050, 150, 150], [300, 200, 90], [760, 110, 80]];
    for (var i = 0; i < clouds.length; i++) {
      var cl = clouds[i];
      ctx.beginPath();
      ctx.ellipse(cl[0], cl[1], cl[2], 16, 0, 0, Math.PI * 2);
      ctx.ellipse(cl[0] + 40, cl[1] + 6, cl[2] * 0.6, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Far and near mountains.
    ctx.fillStyle = '#654C7B';
    ctx.beginPath();
    ctx.moveTo(0, 400); ctx.lineTo(180, 250); ctx.lineTo(340, 400);
    ctx.lineTo(560, 270); ctx.lineTo(760, 400); ctx.lineTo(980, 290);
    ctx.lineTo(1150, 400); ctx.lineTo(1280, 330); ctx.lineTo(1280, 430);
    ctx.lineTo(0, 430); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#513C67';
    ctx.beginPath();
    ctx.moveTo(0, 430); ctx.lineTo(120, 330); ctx.lineTo(300, 430);
    ctx.lineTo(520, 350); ctx.lineTo(720, 430); ctx.lineTo(940, 360);
    ctx.lineTo(1120, 430); ctx.lineTo(1280, 380); ctx.lineTo(1280, 470);
    ctx.lineTo(0, 470); ctx.closePath(); ctx.fill();
    // Temple roofs and pagoda silhouettes.
    ctx.fillStyle = '#45354F';
    ctx.fillRect(90, 380, 220, 60);
    ctx.beginPath();
    ctx.moveTo(70, 384); ctx.lineTo(200, 330); ctx.lineTo(330, 384); ctx.closePath(); ctx.fill();
    ctx.fillRect(970, 360, 220, 80);
    ctx.beginPath();
    ctx.moveTo(950, 364); ctx.lineTo(1080, 300); ctx.lineTo(1210, 364); ctx.closePath(); ctx.fill();
    // Pagoda (right of center, behind the fighters).
    ctx.fillStyle = '#38364E';
    ctx.fillRect(600, 300, 80, 150);
    var py = 300;
    for (var t = 0; t < 3; t++) {
      ctx.beginPath();
      ctx.moveTo(580 - t * 4, py + 4); ctx.lineTo(640, py - 26); ctx.lineTo(700 + t * 4, py + 4);
      ctx.closePath(); ctx.fill();
      py -= 34;
    }
    // Courtyard wall, shrubs, wooden beams.
    ctx.fillStyle = '#574C65';
    ctx.fillRect(0, 440, W, 70);
    ctx.fillStyle = '#78697E';
    ctx.fillRect(0, 440, W, 8);
    ctx.fillStyle = '#63413D';
    ctx.fillRect(0, 500, W, 10);
    ctx.fillStyle = '#435544';
    var bushes = [60, 300, 560, 830, 1090, 1230];
    for (var b = 0; b < bushes.length; b++) {
      ctx.beginPath(); ctx.arc(bushes[b], 505, 26, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(bushes[b] + 22, 508, 18, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#303E35';
    ctx.fillRect(0, 512, W, 4);
    // Windows glowing.
    ctx.fillStyle = '#FFD58A';
    ctx.fillRect(140, 458, 26, 30); ctx.fillRect(1050, 458, 26, 30);
    // Stone ground.
    var ground = ctx.createLinearGradient(0, 510, 0, 800);
    ground.addColorStop(0, '#C19679');
    ground.addColorStop(0.5, '#B18469');
    ground.addColorStop(1, '#986C57');
    ctx.fillStyle = ground;
    ctx.fillRect(0, 510, W, 290);
    // Flagstone seams.
    ctx.strokeStyle = '#886353';
    ctx.lineWidth = 2;
    for (var s = 0; s < 12; s++) {
      var sx = s * 110 + 30;
      ctx.beginPath(); ctx.moveTo(sx, 540); ctx.lineTo(sx - 24, 800); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(0, 600); ctx.lineTo(W, 590); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 720); ctx.lineTo(W, 730); ctx.stroke();
    // Foreground strip at the very bottom (never covers feet).
    ctx.fillStyle = '#514352';
    ctx.fillRect(0, 770, W, 30);
  }

  function drawNeonStatic(ctx) {
    var W = Config.CANVAS_WIDTH, H = Config.CANVAS_HEIGHT;
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#070B2A');
    bg.addColorStop(0.6, '#0D1445');
    bg.addColorStop(1, '#131B52');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    // Circuit grid.
    ctx.strokeStyle = 'rgba(64,224,208,0.16)';
    ctx.lineWidth = 1;
    for (var gx = 0; gx <= W; gx += 64) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
    }
    for (var gy = 0; gy <= H; gy += 64) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
    }
    // Circuit traces with nodes.
    ctx.strokeStyle = 'rgba(0,229,255,0.45)';
    ctx.lineWidth = 3;
    var traces = [
      [[40, 180], [260, 180], [320, 240], [560, 240]],
      [[1240, 140], [1020, 140], [960, 200], [760, 200]],
      [[120, 420], [300, 420], [360, 360], [620, 360]],
      [[1160, 460], [980, 460], [920, 400], [700, 400]]
    ];
    for (var i = 0; i < traces.length; i++) {
      var pts = traces[i];
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0], pts[j][1]);
      ctx.stroke();
      for (var k = 0; k < pts.length; k++) {
        ctx.fillStyle = '#00E5FF';
        ctx.beginPath(); ctx.arc(pts[k][0], pts[k][1], 6, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Distant skyline blocks.
    ctx.fillStyle = '#0A1030';
    var blocks = [[60, 300, 90, 210], [220, 340, 70, 170], [420, 320, 110, 190],
      [760, 330, 80, 180], [920, 310, 100, 200], [1120, 340, 90, 170]];
    for (var b2 = 0; b2 < blocks.length; b2++) {
      ctx.fillRect(blocks[b2][0], blocks[b2][1], blocks[b2][2], blocks[b2][3]);
    }
    // Ground: reflective dark floor.
    var fl = ctx.createLinearGradient(0, 510, 0, 800);
    fl.addColorStop(0, '#141B4A');
    fl.addColorStop(1, '#070A24');
    ctx.fillStyle = fl;
    ctx.fillRect(0, 510, W, 290);
    ctx.strokeStyle = 'rgba(255,45,149,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 560); ctx.lineTo(W, 560); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 700); ctx.lineTo(W, 700); ctx.stroke();
  }

  var Stage = {
    list: Config.STAGES,

    getById: function (id) {
      for (var i = 0; i < Config.STAGES.length; i++) {
        if (Config.STAGES[i].id === id) return Config.STAGES[i];
      }
      return Config.STAGES[0];
    },

    // Static layer, cached per stage.
    staticLayer: function (stageId) {
      if (cache[stageId]) return cache[stageId];
      var c = makeCanvas(Config.CANVAS_WIDTH, Config.CANVAS_HEIGHT);
      var ctx = c.getContext('2d');
      if (stageId === 'NEON_CIRCUIT') drawNeonStatic(ctx); else drawTempleStatic(ctx);
      cache[stageId] = c;
      return c;
    },

    // Full background draw: static layer + live animated accents.
    drawBackground: function (ctx, stageId, timeMs) {
      ctx.drawImage(this.staticLayer(stageId), 0, 0);
      if (stageId === 'NEON_CIRCUIT') {
        // Six neon tubes pulsing on a 1.5s cycle.
        var pulse = 0.55 + 0.45 * Math.sin((timeMs / 1000) * (Math.PI * 2 / 1.5));
        var tubes = [
          [100, 120, 300, '#00E5FF'], [520, 90, 240, '#FF2D95'], [880, 130, 300, '#00E5FF'],
          [180, 640, 260, '#FF2D95'], [640, 660, 280, '#B967FF'], [1020, 620, 220, '#00E5FF']
        ];
        for (var i = 0; i < tubes.length; i++) {
          var t = tubes[i];
          ctx.save();
          ctx.globalAlpha = 0.35 + 0.55 * pulse;
          ctx.strokeStyle = t[3];
          ctx.lineWidth = 5;
          ctx.shadowColor = t[3];
          ctx.shadowBlur = 18;
          ctx.beginPath(); ctx.moveTo(t[0], t[1]); ctx.lineTo(t[0] + t[2], t[1]); ctx.stroke();
          ctx.restore();
        }
      } else {
        // Temple: lantern glow breathes on a 3s cycle; two hanging lanterns.
        var breath = 0.6 + 0.4 * Math.sin((timeMs / 1000) * (Math.PI * 2 / 3));
        var lanterns = [[430, 470], [850, 470]];
        for (var j = 0; j < lanterns.length; j++) {
          var lx = lanterns[j][0], ly = lanterns[j][1];
          ctx.save();
          ctx.globalAlpha = breath;
          var glow = ctx.createRadialGradient(lx, ly, 4, lx, ly, 60);
          glow.addColorStop(0, 'rgba(255,182,77,0.85)');
          glow.addColorStop(1, 'rgba(255,182,77,0)');
          ctx.fillStyle = glow;
          ctx.fillRect(lx - 60, ly - 60, 120, 120);
          ctx.restore();
          ctx.fillStyle = '#FFB64D';
          rr(ctx, lx - 12, ly - 16, 24, 32, 8); ctx.fill();
          ctx.strokeStyle = '#302631'; ctx.lineWidth = 2; ctx.stroke();
          ctx.fillStyle = '#302631';
          ctx.fillRect(lx - 3, ly - 24, 6, 8);
          ctx.fillRect(lx - 3, ly + 16, 6, 8);
        }
        // Dust motes drifting in the golden light.
        ctx.fillStyle = 'rgba(255,220,160,0.5)';
        for (var d = 0; d < 14; d++) {
          var dx = (d * 173 + (timeMs / 40) % 1280) % 1280;
          var dy = 300 + ((d * 97) % 220) + Math.sin(timeMs / 900 + d) * 8;
          ctx.beginPath(); ctx.arc(dx, dy, 2, 0, Math.PI * 2); ctx.fill();
        }
      }
      // Ground line.
      ctx.strokeStyle = 'rgba(25,24,32,0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, Config.GROUND_Y);
      ctx.lineTo(Config.CANVAS_WIDTH, Config.GROUND_Y);
      ctx.stroke();
    }
  };

  global.Stage = Stage;
  global.StageRR = rr;
})(typeof window !== 'undefined' ? window : globalThis);
