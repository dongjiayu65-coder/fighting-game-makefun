// SILHOUETTE CLASH — game.js
// Game: the state machine that owns screens, rounds, the timer, AI wiring,
// Demo mode, and the Perfect Clash payoff. Screens: title, select, stage,
// intro, battle, roundEnd, result. One logic frame is exactly 1/60s; the
// rAF loop in main.js feeds it, and the autotest harness calls step()
// directly, so tests and real play run the same code.
(function (global) {
  'use strict';

  function Game(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = new InputManager();
    this.input.attach();
    this.effects = new EffectsSystem();
    this.screen = 'title';
    this.frame = 0;
    this.timeMs = 0; // wall-clock-ish game time for animations
    this.frozen = false; // shot posing: render but do not advance logic

    this.menuIndex = 0;
    this.singlePlayer = true;
    this.selP1 = 2; // VOLT FANG default
    this.selP2 = 1;
    this.selectStep = 0;
    this.difficultyIndex = 1; // NORMAL
    this.difficulty = 'NORMAL';
    this.stageIndex = 0;
    this.stageCountdownMs = Config.STAGE_SELECT_COUNTDOWN_SEC * 1000;
    this.stageId = 'IRON_TEMPLE';

    this.p1 = null;
    this.p2 = null;
    this.aiP1 = null;
    this.aiP2 = null;
    this.demo = false;
    this.round = 1;
    this.roundTimeLeft = Config.ROUND_TIME_SEC;
    this.roundStartFrame = 0;
    this.bannerText = null;
    this.bannerSize = 72;
    this.bannerColor = '#FFF4DF';
    this.bannerScale = 1;
    this.phaseTimer = 0; // ms inside intro / roundEnd phases
    this.phase = null;   // 'roundText' | 'fightText' | 'koText' | 'black' | 'roundWin' | 'intermission'
    this.matchWinner = null;
    this.roundWinner = null;
    this.hpDelay1 = 100;
    this.hpDelay2 = 100;
    this.announceText = null;
    this.announceAlpha = 0;
    this.announceMs = 0;
    this.readWindowUntil = -1;
    this.readWindowTarget = null;
    this.readWindowIntent = null;
    this.lastInputAt = Date.now();
    this.testBot = { p1: false, p2: false };
    this.botLastLight = { p1: -100, p2: -100 };

    this.stats = {
      errors: [],
      perfectClashes: 0, clashes: 0, reflects: 0, kos: 0,
      rounds: [], // {durationSec, winner}
      matches: 0,
      attacks: { light: 0, heavy: 0, special: 0, ultimate: 0 },
      hits: 0, blocks: 0,
      attacksP1: { light: 0, heavy: 0, special: 0, ultimate: 0 },
      attacksP2: { light: 0, heavy: 0, special: 0, ultimate: 0 },
      hitsP1: 0, hitsP2: 0, blocksP1: 0, blocksP2: 0
    };
    var self = this;
    window.addEventListener('error', function (e) {
      self.stats.errors.push(String(e.message || e.error || 'error'));
    });
    global.__game = this;
  }

  Game.prototype.setBanner = function (text, size, color, scale) {
    this.bannerText = text;
    this.bannerSize = size || 72;
    this.bannerColor = color || '#FFF4DF';
    this.bannerScale = scale || 1;
  };

  Game.prototype.clearBanner = function () { this.bannerText = null; };

  Game.prototype.announce = function (text, color, ms) {
    this.announceText = text;
    this.announceColor = color || '#FFE27A';
    this.announceMs = ms || 900;
    this.announceAlpha = 1;
  };

  // ---- Match setup ----

  Game.prototype.startMatch = function (p1Char, p2Char, stageId, singlePlayer, difficulty) {
    this.singlePlayer = !!singlePlayer;
    this.difficulty = difficulty || 'NORMAL';
    this.stageId = stageId || 'IRON_TEMPLE';
    this.p1 = new Fighter(p1Char, 0, 400);
    this.p2 = new Fighter(p2Char, 1, 880);
    if (p1Char === p2Char) this.p2.p2alt = true;
    this.aiP1 = null;
    this.aiP2 = null;
    if (this.demo) {
      this.aiP1 = new AIController('NORMAL');
      this.aiP2 = new AIController('NORMAL');
    } else if (this.singlePlayer) {
      this.aiP2 = new AIController(this.difficulty);
    }
    this.effects.resetRound();
    this.round = 1;
    this.roundTimeLeft = Config.ROUND_TIME_SEC;
    this.roundStartFrame = this.frame;
    this.matchWinner = null;
    this.roundWinner = null;
    this.hpDelay1 = 100;
    this.hpDelay2 = 100;
    this.clearBanner();
    this.screen = 'intro';
    this.phase = 'roundText';
    this.phaseTimer = 0;
    this.setBanner('ROUND 1', Config.ROUND_TEXT_PX);
  };

  // Jump straight into a battle (tests and shot posing skip the menus).
  Game.prototype.debugStartBattle = function (p1Char, p2Char, stageId) {
    this.demo = false;
    this.singlePlayer = false;
    this.stageId = stageId || 'IRON_TEMPLE';
    this.p1 = new Fighter(p1Char, 0, 400);
    this.p2 = new Fighter(p2Char, 1, 880);
    if (p1Char === p2Char) this.p2.p2alt = true;
    this.aiP1 = null;
    this.aiP2 = null;
    this.effects.resetRound();
    this.round = 1;
    this.roundTimeLeft = Config.ROUND_TIME_SEC;
    this.roundStartFrame = this.frame;
    this.matchWinner = null;
    this.hpDelay1 = 100;
    this.hpDelay2 = 100;
    this.clearBanner();
    this.screen = 'battle';
    this.phase = null;
  };

  Game.prototype.startDemo = function () {
    this.demo = true;
    var chars = Config.CHARACTERS;
    var c1 = chars[Math.floor(Math.random() * chars.length)].id;
    var c2 = chars[Math.floor(Math.random() * chars.length)].id;
    var stage = Config.STAGES[Math.floor(Math.random() * Config.STAGES.length)].id;
    this.startMatch(c1, c2, stage, false, 'NORMAL');
  };

  Game.prototype.resetRound = function () {
    this.p1.resetForRound(400);
    this.p2.resetForRound(880);
    this.effects.resetRound();
    this.roundTimeLeft = Config.ROUND_TIME_SEC;
    this.roundStartFrame = this.frame;
    this.hpDelay1 = 100;
    this.hpDelay2 = 100;
    this.clearBanner();
    this.screen = 'intro';
    this.phase = 'roundText';
    this.phaseTimer = 0;
    this.setBanner('ROUND ' + this.round, Config.ROUND_TEXT_PX);
  };

  // ---- Perfect Clash payoff (called by combat.js) ----
  Game.prototype.onPerfectClash = function (att, def) {
    var midX = (att.x + def.x) / 2;
    var midY = att.y - att.def.hurtH * 0.6;
    this.effects.onPerfectClash(midX, midY);
    att.gainEnergy(Config.PERFECT_CLASH_ENERGY_GAIN_PCT);
    def.gainEnergy(Config.PERFECT_CLASH_ENERGY_GAIN_PCT);
    att.enterStagger(Config.CLASH_STAGGER_FRAMES);
    // Read window: for 1s the defender sees the attacker's next intent.
    this.readWindowUntil = this.frame + Config.FPS;
    this.readWindowTarget = att;
    this.readWindowIntent = ['light', 'heavy', 'special'][Math.floor(Math.random() * 3)];
    this.stats.perfectClashes++;
    this.announce('PERFECT CLASH!', '#FFE27A', 1000);
  };

  // ---- Round / match flow ----

  Game.prototype.endRound = function (winner, reason) {
    var durationSec = (this.frame - this.roundStartFrame) / Config.FPS;
    this.stats.rounds.push({ durationSec: Math.round(durationSec * 10) / 10, winner: winner ? winner.def.name : 'DRAW', reason: reason });
    if (reason === 'draw') {
      this.roundWinner = null;
      this.screen = 'roundEnd';
      this.phase = 'roundWin';
      this.phaseTimer = 0;
      this.setBanner(Config.TEXT.DRAW, 56);
      return;
    }
    this.roundWinner = winner;
    winner.wins++;
    winner.state = 'win';
    winner.timer = 0;
    this.screen = 'roundEnd';
    this.phase = 'koText';
    this.phaseTimer = 0;
    if (reason === 'ko') {
      this.setBanner(Config.TEXT.KO, Config.KO_TEXT_PX, '#FFCB45', Config.KO_TEXT_OVERSHOOT);
    } else {
      this.setBanner(Config.TEXT.TIME_UP, 72, '#FFCB45');
    }
  };

  Game.prototype.endMatch = function () {
    this.matchWinner = this.p1.wins >= Config.MATCH_WINS_REQUIRED ? this.p1 : this.p2;
    this.stats.matches++;
    // Single-player ladder: winning steps the difficulty up one tier.
    if (this.singlePlayer && this.matchWinner === this.p1) {
      var order = Config.AI_TIERS_ORDER;
      var i = order.indexOf(this.difficulty);
      if (i >= 0 && i < order.length - 1) this.difficulty = order[i + 1];
    }
    this.screen = 'result';
    this.phaseTimer = 0;
    this.clearBanner();
  };

  // ---- Input routing ----

  // The "mash light" bot: walk into range, then press light on a fixed beat.
  Game.prototype.mashCommand = function (self, opp, slot) {
    var cmd = { left: false, right: false, up: false, down: false,
      light: false, heavy: false, block: false, special: false, blockPressed: false };
    if (self.state === 'idle' || self.state === 'walk') {
      var dist = Math.abs(self.x - opp.x);
      // Attack from 120px: inside the light's reach (range + both half
      // hurtboxes ≈ 150px) yet outside the push-apart minimum gap (85px),
      // so the bot can actually throw the punch it walks in for.
      if (dist > 120) {
        if (opp.x > self.x) cmd.right = true; else cmd.left = true;
      } else if (this.frame - this.botLastLight[slot] >= 7) {
        this.botLastLight[slot] = this.frame;
        cmd.light = true;
      }
    }
    return cmd;
  };

  Game.prototype.battleCommands = function () {
    var c1, c2;
    if (this.testBot.p1) c1 = this.mashCommand(this.p1, this.p2, 'p1');
    else if (this.aiP1) c1 = this.aiP1.update(this.p1, this.p2, this.frame);
    else c1 = this.input.getCommand(0);
    if (this.testBot.p2) c2 = this.mashCommand(this.p2, this.p1, 'p2');
    else if (this.aiP2) c2 = this.aiP2.update(this.p2, this.p1, this.frame);
    else c2 = this.input.getCommand(1);
    return [c1, c2];
  };

  // ---- One logic frame (1/60s) ----

  Game.prototype.step = function (dtMs) {
    var dt = dtMs || 1000 / Config.FPS;
    this.frame++;
    this.timeMs += dt;
    this.effects.update(dt);
    if (this.announceMs > 0) {
      this.announceMs -= dt;
      this.announceAlpha = Math.max(0, this.announceMs / 900);
      if (this.announceMs <= 0) this.announceText = null;
    }

    // Hitstop freezes all logic (rendering still runs).
    if (this.effects.isHitstop()) {
      this.input.endFrame();
      return;
    }

    // Track activity for the attract timer.
    if (this.input.anyPressed()) this.lastInputAt = Date.now();

    switch (this.screen) {
      case 'title': this.stepTitle(dt); break;
      case 'select': this.stepSelect(dt); break;
      case 'stage': this.stepStage(dt); break;
      case 'intro': this.stepIntro(dt); break;
      case 'battle': this.stepBattle(dt); break;
      case 'roundEnd': this.stepRoundEnd(dt); break;
      case 'result': this.stepResult(dt); break;
    }

    // Delayed health-bar catch-up (~250ms orange linger).
    if (this.p1 && this.p2) {
      if (this.hpDelay1 > this.p1.hp) this.hpDelay1 = Math.max(this.p1.hp, this.hpDelay1 - 0.6);
      if (this.hpDelay2 > this.p2.hp) this.hpDelay2 = Math.max(this.p2.hp, this.hpDelay2 - 0.6);
    }
    this.input.endFrame();
  };

  Game.prototype.stepTitle = function (dt) {
    var mc = this.input.menuCommand(0);
    if (mc.up || mc.down) {
      this.menuIndex = (this.menuIndex + 1) % 2;
    } else if (this.input.anyPressed()) {
      this.singlePlayer = this.menuIndex === 0;
      this.selP1 = 2; this.selP2 = 1;
      this.selectStep = 0;
      this.screen = 'select';
    }
    // Attract mode: 15s of silence starts a demo match.
    if (Date.now() - this.lastInputAt > Config.ATTRACT_IDLE_SEC * 1000) {
      this.startDemo();
    }
  };

  Game.prototype.stepSelect = function (dt) {
    var n = Config.CHARACTERS.length;
    if (this.singlePlayer) {
      if (this.selectStep === 0) {
        var mc0 = this.input.menuCommand(0);
        if (mc0.left) this.selP1 = (this.selP1 + n - 1) % n;
        if (mc0.right) this.selP1 = (this.selP1 + 1) % n;
        if (mc0.confirm) this.selectStep = 1;
      } else {
        var mcD = this.input.menuCommand(0);
        if (mcD.left) this.difficultyIndex = (this.difficultyIndex + 2) % 3;
        if (mcD.right) this.difficultyIndex = (this.difficultyIndex + 1) % 3;
        if (mcD.confirm) {
          this.difficulty = Config.AI_TIERS_ORDER[this.difficultyIndex];
          this.selP2 = Math.floor(Math.random() * n);
          this.stageIndex = 0;
          this.stageCountdownMs = Config.STAGE_SELECT_COUNTDOWN_SEC * 1000;
          this.screen = 'stage';
        }
      }
    } else {
      if (this.selectStep === 0) {
        var mc1 = this.input.menuCommand(0);
        if (mc1.left) this.selP1 = (this.selP1 + n - 1) % n;
        if (mc1.right) this.selP1 = (this.selP1 + 1) % n;
        if (mc1.confirm) this.selectStep = 1;
      } else {
        var mc2 = this.input.menuCommand(1);
        if (mc2.left) this.selP2 = (this.selP2 + n - 1) % n;
        if (mc2.right) this.selP2 = (this.selP2 + 1) % n;
        if (mc2.confirm) {
          this.stageIndex = 0;
          this.stageCountdownMs = Config.STAGE_SELECT_COUNTDOWN_SEC * 1000;
          this.screen = 'stage';
        }
      }
    }
  };

  Game.prototype.stepStage = function (dt) {
    this.stageCountdownMs -= dt;
    var mc = this.input.menuCommand(0);
    if (mc.left) this.stageIndex = (this.stageIndex + Config.STAGES.length - 1) % Config.STAGES.length;
    if (mc.right) this.stageIndex = (this.stageIndex + 1) % Config.STAGES.length;
    if (mc.confirm || this.stageCountdownMs <= 0) {
      var p1Char = Config.CHARACTERS[this.selP1].id;
      var p2Char = Config.CHARACTERS[this.selP2].id;
      this.startMatch(p1Char, p2Char, Config.STAGES[this.stageIndex].id,
        this.singlePlayer, this.difficulty);
    }
  };

  Game.prototype.stepIntro = function (dt) {
    this.phaseTimer += dt;
    if (this.phase === 'roundText' && this.phaseTimer >= Config.ROUND_TEXT_MS) {
      this.phase = 'fightText';
      this.phaseTimer = 0;
      this.setBanner(Config.TEXT.FIGHT, Config.FIGHT_TEXT_PX, '#FFE27A');
    } else if (this.phase === 'fightText' && this.phaseTimer >= Config.FIGHT_TEXT_MS) {
      this.clearBanner();
      this.screen = 'battle';
      this.phase = null;
      this.roundStartFrame = this.frame;
    }
    // Idle sway during the intro.
    if (this.p1) { this.p1.update(this.p2, this.frame); this.p2.update(this.p1, this.frame); }
  };

  Game.prototype.stepBattle = function (dt) {
    var cmds = this.battleCommands();
    this.p1.applyCommand(cmds[0], this.frame);
    this.p2.applyCommand(cmds[1], this.frame);
    this.p1.update(this.p2, this.frame);
    this.p2.update(this.p1, this.frame);
    // Diagnostic: time the AI fighter spends in each state.
    if (!this.stats.stateTimeP2) this.stats.stateTimeP2 = {};
    var st2 = this.p2.state;
    this.stats.stateTimeP2[st2] = (this.stats.stateTimeP2[st2] || 0) + 1;
    // Count attacks on their first startup frame (diagnostics only; the
    // timer resets at each phase change, so only count phase transitions
    // out of startup's first frame by watching the move start).
    if (this.p1.state === 'attack' && this.p1.timer === 1 && this.p1.phase === 'startup') { this.stats.attacks[this.p1.moveKind]++; this.stats.attacksP1[this.p1.moveKind]++; }
    if (this.p2.state === 'attack' && this.p2.timer === 1 && this.p2.phase === 'startup') { this.stats.attacks[this.p2.moveKind]++; this.stats.attacksP2[this.p2.moveKind]++; }
    this.pushApart();
    Combat.resolveFrame(this, this.p1, this.p2, this.frame);

    // Timer.
    this.roundTimeLeft -= dt / 1000;
    if (this.roundTimeLeft <= 0) {
      this.roundTimeLeft = 0;
      if (this.p1.hp === this.p2.hp) {
        this.endRound(null, 'draw');
      } else {
        this.endRound(this.p1.hp > this.p2.hp ? this.p1 : this.p2, 'time');
      }
      return;
    }
    if (this.p1.hp <= 0 || this.p2.hp <= 0) {
      var winner = this.p1.hp > 0 ? this.p1 : this.p2;
      if (this.p1.hp <= 0 && this.p2.hp <= 0) {
        this.endRound(null, 'draw');
      } else {
        this.endRound(winner, 'ko');
      }
    }
  };

  Game.prototype.pushApart = function () {
    var a = this.p1, b = this.p2;
    if (a.state === 'ko' || b.state === 'ko') return;
    var ha = a.getHurtbox(), hb = b.getHurtbox();
    if (ha.x < hb.x + hb.w && ha.x + ha.w > hb.x) {
      var overlap = Math.min(ha.x + ha.w, hb.x + hb.w) - Math.max(ha.x, hb.x);
      if (overlap > 0) {
        var push = overlap / 2 + 0.5;
        if (a.x < b.x) { a.x -= push; b.x += push; }
        else { a.x += push; b.x -= push; }
        a.x = Math.max(Config.STAGE_MIN_X, Math.min(Config.STAGE_MAX_X, a.x));
        b.x = Math.max(Config.STAGE_MIN_X, Math.min(Config.STAGE_MAX_X, b.x));
      }
    }
  };

  Game.prototype.stepRoundEnd = function (dt) {
    this.phaseTimer += dt;
    // Keep the loser falling and the winner posing.
    if (this.p1) { this.p1.update(this.p2, this.frame); this.p2.update(this.p1, this.frame); }
    if (this.phase === 'koText' && this.phaseTimer >= Config.KO_TEXT_MS) {
      this.phase = 'black';
      this.phaseTimer = 0;
      this.clearBanner();
    } else if (this.phase === 'black' && this.phaseTimer >= Config.KO_TO_RESULT_MS) {
      this.phase = 'roundWin';
      this.phaseTimer = 0;
      if (this.roundWinner) this.setBanner(this.roundWinner.def.name + ' — ' + Config.TEXT.ROUND_WIN, 56, '#F7C936');
    } else if (this.phase === 'roundWin' && this.phaseTimer >= 1000) {
      this.phase = 'intermission';
      this.phaseTimer = 0;
      this.clearBanner();
    } else if (this.phase === 'intermission' && this.phaseTimer >= Config.ROUND_INTERMISSION_MS) {
      if (this.roundWinner && (this.roundWinner.wins >= Config.MATCH_WINS_REQUIRED)) {
        this.endMatch();
      } else {
        if (this.roundWinner) this.round++;
        this.resetRound();
      }
    }
  };

  Game.prototype.stepResult = function (dt) {
    this.phaseTimer += dt;
    if (this.demo) {
      if (this.phaseTimer >= 3000) this.startDemo();
      if (this.input.anyPressed()) {
        this.demo = false;
        this.screen = 'title';
        this.lastInputAt = Date.now();
      }
      return;
    }
    var c1 = this.input.getCommand(0);
    var c2 = this.input.getCommand(1);
    if (c1.light || c2.light || c1.heavy || c2.heavy) {
      // Rematch: same characters, same stage.
      this.p1.wins = 0; this.p2.wins = 0;
      this.round = 1;
      this.startMatch(this.p1.charId, this.p2.charId, this.stageId,
        this.singlePlayer, this.difficulty);
    } else if (c1.block || c2.block) {
      this.screen = 'select';
      this.selectStep = 0;
    } else if (c1.special || c2.special) {
      this.screen = 'title';
      this.lastInputAt = Date.now();
    }
  };

  // ---- Rendering ----

  Game.prototype.render = function () {
    var ctx = this.ctx;
    ctx.save();
    ctx.clearRect(0, 0, Config.CANVAS_WIDTH, Config.CANVAS_HEIGHT);
    if (this.screen === 'title') {
      UI.drawTitle(ctx, this);
    } else if (this.screen === 'select') {
      UI.drawSelect(ctx, this);
    } else if (this.screen === 'stage') {
      UI.drawStageSelect(ctx, this);
    } else {
      // intro / battle / roundEnd / result all show the fight scene.
      if (this.p1 && this.p2) {
        Render.drawFrame(ctx, this, this.timeMs);
        UI.drawHUD(ctx, this);
        UI.drawAnnouncer(ctx, this);
        if (this.demo) UI.drawDemoLabel(ctx, this.timeMs);
      }
      if (this.screen === 'result') UI.drawResult(ctx, this);
    }
    ctx.restore();
  };

  // ---- Shot posing (deterministic scenes for screenshots) ----

  Game.prototype.poseShot = function (name) {
    this.frozen = true;
    if (name === 'select') {
      this.singlePlayer = false;
      this.selP1 = 0; this.selP2 = 1;
      this.selectStep = 1;
      this.screen = 'select';
    } else if (name === 'clash') {
      this.debugStartBattle('VOLT_FANG', 'AEGIS', 'IRON_TEMPLE');
      this.p1.x = 560; this.p2.x = 720;
      this.p1.facing = 1; this.p2.facing = -1;
      this.p1.energy = 62; this.p2.energy = 58;
      this.p1.state = 'attack'; this.p1.moveKind = 'heavy'; this.p1.phase = 'active'; this.p1.timer = 2;
      this.p2.state = 'block'; this.p2.timer = 3;
      this.onPerfectClash(this.p1, this.p2);
      this.effects.shockwave.t = 150;
      this.effects.vignetteMs = 60;
      this.setBanner(null);
    } else if (name === 'ko') {
      this.debugStartBattle('BOULDER', 'BLADE_WISP', 'NEON_CIRCUIT');
      this.p1.x = 560; this.p2.x = 760;
      this.p1.facing = 1; this.p2.facing = -1;
      this.p2.hp = 0;
      this.p2.state = 'ko'; this.p2.timer = 30; this.p2.koAngle = 0.8;
      this.p1.state = 'win'; this.p1.timer = 10;
      this.hpDelay2 = 0;
      this.effects.grayMs = 400;
      this.effects.triggerShake('ultimate');
      this.setBanner(Config.TEXT.KO, Config.KO_TEXT_PX, '#FFCB45', Config.KO_TEXT_OVERSHOOT);
    } else if (name === 'ult') {
      this.debugStartBattle('VOLT_FANG', 'AEGIS', 'IRON_TEMPLE');
      this.p1.x = 560; this.p2.x = 720;
      this.p1.facing = 1; this.p2.facing = -1;
      this.p1.energy = 0;
      this.p2.energy = 40;
      this.p1.state = 'attack'; this.p1.moveKind = 'ultimate'; this.p1.phase = 'active'; this.p1.timer = 3;
      this.p2.state = 'hitstun'; this.p2.timer = 5; this.p2.staggerFrames = 40; this.p2.flash = 4;
      this.p2.hp = 52; this.hpDelay2 = 78;
      this.effects.flash('#FFE27A', 100);
      this.effects.spawnParticles(720, 480, 24, '#FF7135');
      this.announce('OVERLOAD SURGE!', '#FFE27A', 900);
    } else if (name === 'demo') {
      this.startDemo();
      this.frozen = false;
      for (var i = 0; i < 700; i++) this.step();
      this.frozen = true;
    } else { // 'battle' default: a live mid-fight frame
      this.debugStartBattle('BLADE_WISP', 'VOLT_FANG', 'IRON_TEMPLE');
      this.testBot.p1 = true;
      this.aiP2 = new AIController('NORMAL');
      this.frozen = false;
      for (var j = 0; j < 420; j++) this.step();
      this.frozen = true;
      this.testBot.p1 = false;
      this.aiP2 = null;
    }
    this.render();
  };

  // ---- Autotest harness (URL ?autotest=... drives these) ----

  Game.prototype.runAutotest = function (kind) {
    var out = { kind: kind, pass: true, notes: [] };
    try {
      if (kind === 'flow') this.testFlow(out);
      else if (kind === 'demo') this.testDemo(out);
      else if (kind === 'diag') this.testDiag(out);
      else if (kind === 'ladder') this.testLadder(out);
      else if (kind === 'clash') this.testClash(out);
      else if (kind === 'input') this.testInput(out);
      else if (kind === 'fps') this.testFps(out);
      else if (kind === 'all') {
        var self = this;
        ['flow', 'demo', 'clash', 'input', 'fps', 'ladder'].forEach(function (k) {
          var sub = { kind: k, pass: true, notes: [] };
          try { self['test' + k[0].toUpperCase() + k.slice(1)](sub); }
          catch (e) { sub.pass = false; sub.notes.push('EXCEPTION ' + e.message); }
          out.notes.push(k + ':' + (sub.pass ? 'PASS' : 'FAIL') + ' ' + sub.notes.join(' | '));
          if (!sub.pass) out.pass = false;
        });
      }
    } catch (e) {
      out.pass = false;
      out.notes.push('EXCEPTION ' + e.message);
      this.stats.errors.push(String(e.message));
    }
    out.errors = this.stats.errors.length;
    var title = 'AUTOTEST ' + kind.toUpperCase() + ' ' + (out.pass ? 'PASS' : 'FAIL') +
      ' errors=' + out.errors + ' || ' + out.notes.join(' || ');
    document.title = title;
    console.log(title);
    console.log(JSON.stringify(out));
    this.render();
    return out;
  };

  Game.prototype.tap = function (code) {
    this.input.injectTap(code);
    this.step();
  };

  Game.prototype.stepN = function (n) {
    for (var i = 0; i < n; i++) this.step();
  };

  Game.prototype.testFlow = function (out) {
    // Title -> select -> stage -> intro -> battle -> result -> rematch -> title.
    this.screen = 'title';
    this.menuIndex = 0;
    this.lastInputAt = Date.now();
    this.tap('Enter');
    if (this.screen !== 'select') { out.pass = false; out.notes.push('title did not advance, screen=' + this.screen); return; }
    this.tap('KeyF'); // P1 confirms VOLT FANG
    if (this.selectStep !== 1) { out.pass = false; out.notes.push('select step0 did not confirm'); return; }
    this.tap('KeyF'); // difficulty NORMAL
    if (this.screen !== 'stage') { out.pass = false; out.notes.push('difficulty did not confirm, screen=' + this.screen); return; }
    this.tap('KeyF'); // stage confirm
    if (this.screen !== 'intro') { out.pass = false; out.notes.push('stage did not confirm, screen=' + this.screen); return; }
    this.stepN(70); // through ROUND + FIGHT
    if (this.screen !== 'battle') { out.pass = false; out.notes.push('intro did not reach battle, screen=' + this.screen); return; }
    this.testBot.p1 = true;
    var cap = 60 * 60 * 5, n = 0;
    while (this.screen !== 'result' && n < cap) { this.step(); n++; }
    this.testBot.p1 = false;
    if (this.screen !== 'result') { out.pass = false; out.notes.push('battle never reached result after ' + n + ' frames'); return; }
    out.notes.push('match finished in ' + n + ' frames, score ' + this.p1.wins + '-' + this.p2.wins);
    this.tap('KeyF'); // rematch
    if (this.screen !== 'intro') { out.pass = false; out.notes.push('rematch did not restart, screen=' + this.screen); return; }
    this.stepN(70);
    if (this.screen !== 'battle') { out.pass = false; out.notes.push('rematch intro did not reach battle'); return; }
    // Force-quit the rematch to the title via the result screen path.
    this.p1.wins = 1;
    this.p2.hp = 0;
    this.stepN(600);
    if (this.screen === 'result') this.tap('KeyR');
    if (this.screen !== 'title') { out.pass = false; out.notes.push('did not return to title, screen=' + this.screen); return; }
    out.notes.push('full flow OK, zero errors');
  };

  Game.prototype.testDemo = function (out) {
    this.startDemo();
    var cap = 60 * 60 * 6, n = 0;
    while (this.screen !== 'result' && n < cap) { this.step(); n++; }
    if (this.screen !== 'result') { out.pass = false; out.notes.push('demo never finished a match in ' + n + ' frames'); return; }
    var rounds = this.stats.rounds.slice(-3);
    var durs = rounds.map(function (r) { return r.durationSec; });
    out.notes.push('demo match in ' + n + ' frames; rounds=' + JSON.stringify(durs) +
      ' perfectClashes=' + this.stats.perfectClashes + ' score=' + this.p1.wins + '-' + this.p2.wins +
      ' attacks=' + JSON.stringify(this.stats.attacks) + ' hits=' + this.stats.hits +
      ' blocks=' + this.stats.blocks + ' clashScheduled=' +
      ((this.aiP1 ? this.aiP1.clashScheduled : 0) + (this.aiP2 ? this.aiP2.clashScheduled : 0)));
    var bad = durs.filter(function (d) { return d < 5 || d > 60; });
    if (bad.length > 0) { out.pass = false; out.notes.push('round duration out of 5-60s: ' + JSON.stringify(durs)); }
    if (this.stats.perfectClashes < 1) { out.pass = false; out.notes.push('no Perfect Clash happened in demo match'); }
  };

  Game.prototype.testDiag = function (out) {
    // One match, mash bot as P1, with per-side numbers. Tier from ?tier=.
    var tier = 'EASY';
    try {
      var q = new URLSearchParams(window.location.search).get('tier');
      if (q && Config.AI_TIERS[q]) tier = q;
    } catch (e) { /* keep EASY */ }
    var before = JSON.parse(JSON.stringify(this.stats));
    this.testBot.p1 = true;
    this.startMatch('VOLT_FANG', 'VOLT_FANG', 'IRON_TEMPLE', true, tier);
    var cap = 60 * 60 * 5, n = 0;
    while (this.screen !== 'result' && n < cap) { this.step(); n++; }
    this.testBot.p1 = false;
    if (this.screen !== 'result') { out.pass = false; out.notes.push('diag match never finished'); return; }
    var s = this.stats;
    var d = function (a, b) { return a - b; };
    out.notes.push('diag ' + tier + ' match: winner=' + (this.matchWinner === this.p1 ? 'BOT' : 'AI') +
      ' frames=' + n + ' score=' + this.p1.wins + '-' + this.p2.wins +
      ' P1attacks=' + JSON.stringify(s.attacksP1) + ' P2attacks=' + JSON.stringify(s.attacksP2) +
      ' P1hits=' + d(s.hitsP1, before.hitsP1) + ' P2hits=' + d(s.hitsP2, before.hitsP2) +
      ' P1blocked=' + d(s.blocksP1, before.blocksP1) + ' P2blocked=' + d(s.blocksP2, before.blocksP2) +
      ' clashes=' + d(s.perfectClashes, before.perfectClashes) +
      ' branches=' + JSON.stringify(this.aiP2 ? this.aiP2.branchCounts : null) +
      ' states=' + JSON.stringify(this.stats.stateTimeP2 || {}) +
      ' rounds=' + JSON.stringify(this.stats.rounds.slice(-3).map(function (r) { return r.durationSec; })));
  };

  Game.prototype.testLadder = function (out) {
    var tiers = ['EASY', 'NORMAL', 'HARD'];
    var matches = 6;
    for (var t = 0; t < tiers.length; t++) {
      var wins = 0, totalRounds = 0, durSum = 0;
      for (var m = 0; m < matches; m++) {
        this.testBot.p1 = true;
        this.startMatch('VOLT_FANG', 'VOLT_FANG', 'IRON_TEMPLE', true, tiers[t]);
        var cap = 60 * 60 * 5, n = 0;
        while (this.screen !== 'result' && n < cap) { this.step(); n++; }
        this.testBot.p1 = false;
        if (this.screen !== 'result') { out.pass = false; out.notes.push(tiers[t] + ' match ' + m + ' never finished'); return; }
        if (this.matchWinner === this.p1) wins++;
        var rs = this.stats.rounds.slice(-3);
        totalRounds += rs.length;
        for (var r = 0; r < rs.length; r++) durSum += rs[r].durationSec;
      }
      var avgDur = totalRounds ? Math.round(durSum / totalRounds * 10) / 10 : 0;
      out.notes.push(tiers[t] + ': mash-bot won ' + wins + '/' + matches +
        ' avgRound=' + avgDur + 's');
      if (tiers[t] === 'EASY' && wins < 3) { out.pass = false; out.notes.push('EASY too hard for mash bot'); }
      if (tiers[t] === 'NORMAL' && (wins < 1 || wins > 5)) { out.pass = false; out.notes.push('NORMAL not near-even for mash bot'); }
      if (tiers[t] === 'HARD' && wins > 2) { out.pass = false; out.notes.push('HARD too easy for mash bot'); }
    }
  };

  Game.prototype.testClash = function (out) {
    // Frame-precise: block pressed 5 frames before Active -> triggers;
    // 6 frames before -> does not. A press issued when N frames of startup
    // remain lands N-1 frames before the Active frame (the press step itself
    // advances the timer), so the trials use leads 6 and 7.
    function trial(game, pressLead) {
      game.debugStartBattle('VOLT_FANG', 'AEGIS', 'IRON_TEMPLE');
      var before = game.stats.perfectClashes;
      game.p1.x = 560; game.p2.x = 700;
      game.p1.facing = 1; game.p2.facing = -1;
      game.p1.startAttack('heavy', game.frame);
      var pressed = false, done = false, steps = 0;
      while (!done && steps < 120) {
        // Press block when exactly `pressLead` frames of startup remain.
        if (!pressed && game.p1.phase === 'startup' &&
            (game.p1.moves.heavy.startup - game.p1.timer) === pressLead) {
          game.input.injectPress('Semicolon');
          pressed = true;
        }
        game.step();
        steps++;
        if (game.p1.phase === 'active' || game.stats.perfectClashes > before) done = true;
        if (game.p1.state !== 'attack') done = true;
      }
      game.input.injectRelease('Semicolon');
      return { triggered: game.stats.perfectClashes > before, pressed: pressed, steps: steps };
    }
    var a = trial(this, 6);
    var b = trial(this, 7);
    out.notes.push('press@-5f triggered=' + a.triggered + ' (pressed=' + a.pressed + ')');
    out.notes.push('press@-6f triggered=' + b.triggered + ' (pressed=' + b.pressed + ')');
    if (!a.triggered) { out.pass = false; out.notes.push('5-frame window did NOT trigger'); }
    if (b.triggered) { out.pass = false; out.notes.push('6-frame press wrongly triggered'); }
  };

  Game.prototype.testInput = function (out) {
    var codes = ['KeyA', 'KeyD', 'KeyF', 'KeyG', 'ArrowLeft', 'ArrowRight', 'KeyK', 'KeyL'];
    for (var i = 0; i < codes.length; i++) this.input.injectPress(codes[i]);
    var c1 = this.input.getCommand(0);
    var c2 = this.input.getCommand(1);
    var ok = c1.left && c1.right && c1.light && c1.heavy &&
      c2.left && c2.right && c2.light && c2.heavy;
    out.notes.push('8 keys held: P1 L/R/light/heavy=' + [c1.left, c1.right, c1.light, c1.heavy].join('/') +
      ' P2=' + [c2.left, c2.right, c2.light, c2.heavy].join('/'));
    if (!ok) out.pass = false;
    // Edges clear after one frame.
    this.input.endFrame();
    var e1 = this.input.getCommand(0);
    if (e1.light) { out.pass = false; out.notes.push('edge did not clear after endFrame'); }
    for (var j = 0; j < codes.length; j++) this.input.injectRelease(codes[j]);
    // Attack fires on the press frame: tap light, step once, fighter attacks.
    this.debugStartBattle('VOLT_FANG', 'AEGIS', 'IRON_TEMPLE');
    this.input.injectTap('KeyF');
    this.step();
    if (this.p1.state !== 'attack' || this.p1.moveKind !== 'light') {
      out.pass = false;
      out.notes.push('light did not fire on the press frame (state=' + this.p1.state + ')');
    } else {
      out.notes.push('light fired on the press frame OK');
    }
  };

  Game.prototype.testFps = function (out) {
    this.debugStartBattle('VOLT_FANG', 'BLADE_WISP', 'NEON_CIRCUIT');
    this.testBot.p1 = true;
    this.aiP2 = new AIController('NORMAL');
    var t0 = performance.now();
    var N = 600;
    for (var i = 0; i < N; i++) {
      this.effects.spawnParticles(640, 450, 24, '#FFFFFF');
      this.step();
      this.render();
    }
    var t1 = performance.now();
    this.testBot.p1 = false;
    this.aiP2 = null;
    var avg = (t1 - t0) / N;
    out.notes.push('600 steps+render with max particles: avg ' + avg.toFixed(2) + 'ms/frame' +
      ' (60fps budget 16.67ms), particles alive=' + this.effects.particles.length);
    if (avg > 16.67) { out.pass = false; out.notes.push('frame cost over 60fps budget'); }
  };

  global.Game = Game;
})(typeof window !== 'undefined' ? window : globalThis);
