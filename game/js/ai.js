// SILHOUETTE CLASH — ai.js
// AIController: perceive -> decide -> command.
//
// Decision structure (designer's AI-tuning prescription, 2026-11-29):
//   Rule A — deterministic punish window (HIGHEST priority, per frame):
//     opponent in Recovery, inside the first 70% of that recovery, AI in
//     light range -> light attack. Reads the CURRENT frame's opponent state,
//     bypassing the reaction-delay buffer entirely. NORMAL fires 100% of the
//     time the condition holds (EASY 60%, HARD 100%).
//   Rule B — per-frame block check: opponent in Startup, timer >=
//     startup - reactionFrames, in range -> roll blockPct once per attack;
//     once decided, hold block until the opponent's Active phase ends.
//   Rule C — distance management: closer than safeDistancePx while the
//     opponent is in Startup -> retreat; farther than pursuitDist -> advance.
//   Rule D — priority table: A punish > Perfect Clash attempt > B block >
//     ultimate (energy full) > C distance > pressure light (attackIntervalPct
//     per decision cycle) > random (randomPct) > pursuit (remainder).
// Slow decisions run on a short decision cycle (EASY 6f, NORMAL/HARD 3f);
// rules A/B and the clash press run EVERY frame, because a 5-frame Perfect
// Clash window cannot be hit from a 6-frame decision cycle.
(function (global) {
  'use strict';

  function AIController(tier) {
    this.tier = tier;
    this.cfg = Config.AI_TIERS[tier] || Config.AI_TIERS.NORMAL;
    this.command = { left: false, right: false, up: false, down: false,
      light: false, heavy: false, block: false, special: false,
      blockPressed: false };
    this.decisionTimer = 0;
    // Decision interval by tier: the perception delay (not the decision
    // rate) is what keeps a tier human; rules A/B run every frame anyway.
    this.decisionFrames = tier === 'EASY' ? 6 : 3;
    this.blockHoldFrames = 0;  // how many more frames to keep holding block
    this.ultReadyAtFrame = -1; // earliest frame the AI will spend a full bar
    this.idleFrames = 0;
    this.lastSeenAttackStart = -1; // opponent attack already rolled for clash
    this.clashPressAt = -1;        // frame to press block for a timed clash
    this.clashAttackStart = -1;    // attack the scheduled clash press belongs to
    this.clashScheduled = 0;       // clash presses scheduled (diagnostics)
    this.rhythmBlockAt = -1;       // frame to start a rhythm block
    this.rhythmBlockFrames = 8;    // how long a rhythm block holds
    this.blockRolledAttack = -1;   // attackStartFrame Rule B already rolled for
    // Diagnostics for the prescription's implementation checks.
    this.branchCounts = { retreat: 0, ult: 0, punish: 0, answer: 0, preempt: 0,
      special: 0, random: 0, pursuit: 0, decisions: 0, busyDecisions: 0,
      handlerFires: 0, answerCond: 0, answerRollFail: 0,
      startupSeen: 0, freeFrames: 0, pressure: 0, ruleB: 0, ruleBHold: 0 };
    this.punishFrames = [];        // frames Rule A fired (punish determinism)
    this.blockDecisionFrames = []; // frames Rule B decided to block
    this.reactionSamples = [];     // {attackStart, commandFrame, kind}
    this.lastHp = 100;             // own hp last frame (hit detection)
    this.retreatUntil = -1;        // frame until which to back off after a hit
  }

  AIController.prototype.setTier = function (tier) {
    this.tier = tier;
    this.cfg = Config.AI_TIERS[tier] || Config.AI_TIERS.NORMAL;
    this.decisionFrames = tier === 'EASY' ? 6 : 3;
  };

  // Snapshot of everything the AI is allowed to "see" this frame.
  // This is the CURRENT frame's state: rules A/B read it directly (the
  // prescription's Rule A explicitly bypasses the reaction-delay buffer,
  // and Rule B's gate encodes the reaction delay as a timing condition).
  AIController.prototype.perceive = function (self, opp) {
    var dist = Math.abs(self.x - opp.x);
    return {
      frame: 0,
      distancePx: dist,
      selfHp: self.hp, oppHp: opp.hp,
      hpDiff: opp.hp - self.hp,
      selfEnergy: self.energy, oppEnergy: opp.energy,
      oppState: opp.state, oppMoveKind: opp.moveKind, oppPhase: opp.phase,
      oppTimer: opp.timer,
      oppStartup: opp.state === 'attack' ? (opp.moves[opp.moveKind] || {}).startup || 0 : 0,
      oppAttackStartFrame: opp.attackStartFrame,
      oppInStartup: opp.state === 'attack' && opp.phase === 'startup',
      oppInActive: opp.state === 'attack' && opp.phase === 'active',
      oppIsBlocking: opp.state === 'block',
      toward: opp.x > self.x ? 'right' : 'left',
      selfState: self.state
    };
  };

  function towardCommand(dir) {
    var cmd = { left: false, right: false, up: false, down: false,
      light: false, heavy: false, block: false, special: false,
      blockPressed: false };
    if (dir === 'left') cmd.left = true; else cmd.right = true;
    return cmd;
  }

  function emptyCommand() {
    return { left: false, right: false, up: false, down: false,
      light: false, heavy: false, block: false, special: false,
      blockPressed: false };
  }

  // Slow decision (every decisionFrames frames): ultimate, distance
  // management, pressure light, random behaviour, pursuit. Rules A/B and
  // the clash press are handled per frame in update(), before this runs.
  AIController.prototype.decide = function (self, opp, frame) {
    var p = this.perceive(self, opp);
    p.frame = frame;
    var cfg = this.cfg;
    var cmd = emptyCommand();
    this.branchCounts.decisions++;
    var selfFreeDecide = self.state === 'idle' || self.state === 'walk' ||
      self.state === 'crouch' || self.state === 'block';
    if (!selfFreeDecide) this.branchCounts.busyDecisions++;

    // Retreating after a hit: step away from the opponent.
    if (frame < this.retreatUntil) {
      this.branchCounts.retreat++;
      return towardCommand(p.toward === 'left' ? 'right' : 'left');
    }

    // A rhythm block is pending or running: do not start an attack that
    // would still be running when the block is due. Idling here is what
    // lets the block actually happen — without it the AI's own light
    // occupies the block window and the shield never comes up.
    if (this.rhythmBlockAt >= 0 && frame < this.rhythmBlockAt + 8) {
      return cmd; // idle a beat
    }

    // Spend a full energy bar on the ultimate (tier-dependent eagerness).
    // Only spend it when it can actually land: a 20+ frame startup thrown
    // into a jab gets interrupted for free, and two whiffed ultimates are
    // what lost the NORMAL ladder match. Safe when the opponent is not
    // mid-attack and either out of jab range or stuck in hitstun.
    if (p.selfEnergy >= 100) {
      var usePct = cfg.ultUsePct !== undefined ? cfg.ultUsePct : (100 - (cfg.ultDelayPct || 0));
      var safeToUlt = !(p.oppInStartup || p.oppInActive) &&
        (p.distancePx > 150 || p.oppState === 'hitstun' ||
         p.oppState === 'blockstun' || p.oppState === 'clashFreeze');
      if (Math.random() * 100 < usePct && p.distancePx < 220 && safeToUlt) {
        this.branchCounts.ult++;
        cmd.special = true;
        return cmd;
      }
    }

    // Attack range is the move's range plus both fighters' half hurtboxes
    // (about 70-85px): a light with range 68 lands from ~150px away. Using
    // just the range value as the threshold leaves the AI standing inside
    // the opponent's reach while waiting to get "in range" itself.
    var lightReach = (self.moves.light.range || 60) + 100;
    var heavyReach = (self.moves.heavy.range || 60) + 100;

    // Rule C — distance management. Too close while the opponent winds up:
    // back off instead of walking into the hit. Too far: close the gap.
    if (p.distancePx < (cfg.safeDistancePx || 90) && p.oppInStartup) {
      this.branchCounts.retreat++;
      return towardCommand(p.toward === 'left' ? 'right' : 'left');
    }
    if (p.distancePx > (cfg.pursuitDist || 150)) {
      this.branchCounts.pursuit++;
      return towardCommand(p.toward);
    }

    // Priority 6 — pressure channel: a light attack per decision cycle
    // when in light range and nothing higher-priority fired, so the AI
    // keeps pressuring instead of standing still.
    if (p.distancePx <= lightReach &&
        Math.random() * 100 < (cfg.attackIntervalPct || 0)) {
      this.branchCounts.pressure++;
      cmd.light = true;
      return cmd;
    }

    // Random vs pursuit behaviour. Attacks are range-gated: swinging
    // from outside the move's reach only whiffs, and whiffed attacks are
    // what starved the Perfect Clash window of real chances. (lightReach /
    // heavyReach are the true reaches defined above, range + half hurtboxes.)
    if (Math.random() * 100 < cfg.randomPct) {
      this.branchCounts.random++;
      var roll = Math.random();
      if (roll < 0.24) {
        // In range, walking toward the opponent is wasted frames: hit.
        if (p.distancePx <= lightReach) return this.attackOrHesitate({ light: true }, p);
        return towardCommand(p.toward);
      }
      if (roll < 0.50) {
        if (p.distancePx <= lightReach) return this.attackOrHesitate({ light: true }, p);
        return towardCommand(p.toward);
      }
      if (roll < 0.65) {
        if (p.distancePx <= heavyReach) return this.attackOrHesitate({ heavy: true }, p);
        return towardCommand(p.toward);
      }
      if (roll < 0.72 && p.distancePx > 200) { cmd.up = true; return cmd; }
      if (roll < 0.78) { cmd.down = true; return cmd; }
      if (roll < 0.88) {
        // Walk-away outcome: sometimes throw a punish-style light instead
        // (punishPct of the time, in range) — the random branch's share of
        // the pressure game, so the AI does not just drift away. Counted
        // as pressure, NOT as a Rule A punish: the punish metric stays
        // pure (deterministic recovery-window punishes only).
        if (p.distancePx <= lightReach &&
            Math.random() * 100 < (cfg.punishPct || 0)) {
          this.branchCounts.pressure++;
          return this.attackOrHesitate({ light: true }, p);
        }
        return towardCommand(p.toward === 'left' ? 'right' : 'left');
      }
      // Idle a beat: same punish-style light with punishPct when in range.
      if (p.distancePx <= lightReach &&
          Math.random() * 100 < (cfg.punishPct || 0)) {
        this.branchCounts.pressure++;
        return this.attackOrHesitate({ light: true }, p);
      }
      return cmd; // idle a beat
    }

    // Pursuit: close the gap, then hit. Falling behind makes it push harder.
    this.branchCounts.pursuit++;
    var push = p.hpDiff > (cfg.pursuitHpDiff !== undefined ? cfg.pursuitHpDiff : 15);
    if (p.distancePx > heavyReach) {
      if (Math.random() < 0.7) return towardCommand(p.toward);
      return this.attackOrHesitate({ light: true }, p);
    }
    // In range: hit, do not walk. Walking toward an opponent already in
    // range just burns the frames a mashing opponent uses to land the next
    // jab — the AI's attack rate was half the bot's for exactly this reason.
    if (p.distancePx < 70 && Math.random() < 0.4) return this.attackOrHesitate({ heavy: true }, p);
    return this.attackOrHesitate({ light: true }, p);
  };

  // Hesitation filter: sometimes the AI steps back, idles, or guards instead
  // of attacking. Keeps rounds near the designed length and stops the AI
  // from looking like a combo machine.
  AIController.prototype.attackOrHesitate = function (attack, p) {
    var hesitatePct = this.cfg.hesitatePct !== undefined ? this.cfg.hesitatePct :
      (this.tier === 'EASY' ? 55 : this.tier === 'HARD' ? 18 : 15);
    if (Math.random() * 100 >= hesitatePct) {
      var cmd = emptyCommand();
      if (attack.light) cmd.light = true;
      if (attack.heavy) cmd.heavy = true;
      return cmd;
    }
    var roll = Math.random();
    if (roll < 0.5) return towardCommand(p.toward === 'left' ? 'right' : 'left');
    if (roll < 0.7) {
      var guard = emptyCommand();
      guard.block = true;
      guard.blockPressed = true;
      this.blockHoldFrames = 6;
      return guard;
    }
    return emptyCommand();
  };

  // Called once per logic frame. Rules A/B, the Perfect Clash press and
  // HARD pre-emption run EVERY frame on the CURRENT opponent state; the
  // slow decision (decide) runs on its short cycle below.
  AIController.prototype.update = function (self, opp, frame) {
    var snap = this.perceive(self, opp);
    snap.frame = frame;

    // After taking a hit, sometimes take a short step back instead of
    // instantly trading again. It must stay short: a long retreat against an
    // opponent walking at the same speed never opens distance, it just
    // spends the whole match fleeing while the opponent keeps hitting from
    // the same range.
    if (self.hp < this.lastHp) {
      var retreatFrames = this.tier === 'NORMAL' ? 6 : 8;
      if (Math.random() < 0.5) this.retreatUntil = frame + retreatFrames;
    }
    this.lastHp = self.hp;

    var selfFree = self.state === 'idle' || self.state === 'walk' ||
      self.state === 'crouch' || self.state === 'block';
    if (selfFree) this.branchCounts.freeFrames++;
    var dist = snap.distancePx;

    // --- New opponent attack detected (current state, this frame) ---
    // One defensive roll per opponent attack, made when the startup is
    // first seen. Only the actual block/clash rolls need the fighter free.
    if (opp.state === 'attack' && opp.phase === 'startup') this.branchCounts.startupSeen++;
    if (opp.state === 'attack' && opp.phase === 'startup' &&
        opp.attackStartFrame !== this.lastSeenAttackStart) {
      this.lastSeenAttackStart = opp.attackStartFrame;
      this.branchCounts.handlerFires++;
      if (selfFree) {
        var oppMove = opp.moves[opp.moveKind] || {};
        var oppRange = typeof oppMove.range === 'number' ? oppMove.range : 90;
        var oppActive = oppMove.active || 5;
        var inReach = dist <= oppRange + 80;
        // Only slow moves (startup >= 10) are worth timing a clash against:
        // a 3-7 frame jab is over before any human — or any honestly delayed
        // AI — could react to it, and letting the AI clash every jab turns
        // the match into a clash metronome (64 clashes in one HARD match).
        var clashable = (oppMove.startup || 0) >= 10;
        if (clashable && inReach && Math.random() * 100 < this.cfg.clashPct) {
          // Press 2 frames before Active. The timing is computed from the
          // CURRENT startup timer, so it lands in the 5-frame window.
          var framesLeft = (oppMove.startup || 0) - opp.timer;
          var noise = Math.floor(Math.random() * 5) - 2;
          this.clashPressAt = frame + Math.max(0, framesLeft - 2 + noise);
          this.clashAttackStart = opp.attackStartFrame;
          this.clashScheduled++;
        } else if ((oppMove.startup || 0) <= 8 && inReach) {
          // Rhythm block: a jab is too fast to block on reaction, but a
          // rhythmic opponent throws the next one on a predictable cycle
          // (startup+active+recovery). Time a short block to start 5 frames
          // before the next jab's Active phase, anchored on the opponent's
          // attack-start frame (not on when the AI happened to perceive it).
          // The 18-frame hold covers a jab delayed a few frames by hitstun.
          // Blocking the jab costs 2 chip instead of 7, and blockstun ends
          // just as the opponent starts the following jab — the AI's own
          // light then interrupts it.
          var guardPct = this.tier === 'EASY' ? 25 : this.tier === 'HARD' ? 80 : 70;
          if (Math.random() * 100 < guardPct) {
            var cycle = (oppMove.startup || 7) + (oppMove.active || 4) +
              (oppMove.recovery || 11);
            this.rhythmBlockAt = opp.attackStartFrame + cycle +
              (oppMove.startup || 7) - 5;
            this.rhythmBlockFrames = 18;
          }
        }
      }
    }

    // A scheduled rhythm block starts now (the block-hold branch below
    // turns it into block commands for its duration).
    if (this.rhythmBlockAt >= 0 && frame >= this.rhythmBlockAt) {
      this.rhythmBlockAt = -1;
      this.blockHoldFrames = this.rhythmBlockFrames;
    }
    // A scheduled clash press fires now. It re-stamps the block edge even
    // mid-block: the fighter's applyCommand treats a fresh blockPressed as
    // a discrete press, and the clash window is judged on that press frame.
    if (this.clashPressAt >= 0 && frame >= this.clashPressAt) {
      this.clashPressAt = -1;
      this.blockHoldFrames = 6;
      this.reactionSamples.push({ attackStart: this.clashAttackStart, commandFrame: frame, kind: 'clash' });
      this.command = emptyCommand();
      this.command.block = true;
      this.command.blockPressed = true;
      return this.command;
    }

    // Keep holding a block we already committed to.
    if (this.blockHoldFrames > 0) {
      this.blockHoldFrames--;
      this.command = emptyCommand();
      this.command.block = true;
      return this.command;
    }

    // --- Rule A: deterministic punish window (current state, no delay) ---
    // Opponent in Recovery, inside the first 70% of it, AI in light range
    // -> light attack. NORMAL fires 100% of the time the condition holds;
    // EASY rolls 60% (it must sometimes miss, so a beginner can win).
    var lightReach = (self.moves.light.range || 60) + 100;
    if (selfFree && opp.state === 'attack' && opp.phase === 'recovery') {
      var oppMvA = opp.moves[opp.moveKind] || {};
      var recTotal = oppMvA.recovery || 11;
      if (opp.timer < recTotal * 0.7 && dist <= lightReach) {
        var triggerPct = this.cfg.punishTriggerPct !== undefined ? this.cfg.punishTriggerPct : 100;
        if (Math.random() * 100 < triggerPct) {
          this.branchCounts.punish++;
          this.punishFrames.push(frame);
          var pcmd = emptyCommand();
          pcmd.light = true;
          this.command = pcmd;
          return this.command;
        }
      }
    }

    // --- Rule B: per-frame block check (current state) ---
    // Eligible once the startup is within reactionFrames of ending; roll
    // blockPct ONCE per attack; once decided, hold block until the
    // opponent's Active phase ends (hold = remaining startup + active).
    if (selfFree && opp.state === 'attack' && opp.phase === 'startup') {
      var oppMvB = opp.moves[opp.moveKind] || {};
      var oppRangeB = typeof oppMvB.range === 'number' ? oppMvB.range : 90;
      var oppStartupB = oppMvB.startup || 0;
      var oppActiveB = oppMvB.active || 5;
      if (opp.timer >= oppStartupB - (this.cfg.reactionFrames || 0) &&
          dist <= oppRangeB + 80 &&
          this.blockRolledAttack !== opp.attackStartFrame) {
        this.blockRolledAttack = opp.attackStartFrame;
        if (Math.random() * 100 < this.cfg.blockPct) {
          this.branchCounts.ruleB++;
          this.blockHoldFrames = Math.max(4, (oppStartupB - opp.timer) + oppActiveB);
          this.blockDecisionFrames.push(frame);
          this.reactionSamples.push({ attackStart: opp.attackStartFrame, commandFrame: frame, kind: 'block' });
          this.command = emptyCommand();
          this.command.block = true;
          // Fast moves: the decision point is already inside the 5-frame
          // Perfect Clash window (e.g. a 4-frame jab: deciding at timer 0
          // presses 4 frames before Active), so a fresh press would turn
          // every successful block into a free Perfect Clash (12-26 per
          // match vs the designed 2-3). Hold instead of pressing: the AI
          // still blocks the hit (2 chip) but earns no clash payoff.
          // Slow moves press normally — the press lands outside the window.
          var framesToActive = oppStartupB - opp.timer;
          if (framesToActive <= Config.PERFECT_CLASH_WINDOW_FRAMES) {
            this.branchCounts.ruleBHold++;
            this.command.blockPressed = false;
          } else {
            this.command.blockPressed = true;
          }
          return this.command;
        }
      }
    }

    // --- HARD pre-emption: jab the opponent out of their startup ---
    // (Rule A for the Startup phase; HARD only, current state.)
    if (this.tier === 'HARD' && selfFree &&
        opp.state === 'attack' && opp.phase === 'startup' &&
        dist < 110 && Math.random() * 100 < (this.cfg.predictivePct || 0)) {
      this.branchCounts.preempt++;
      var hcmd = emptyCommand();
      hcmd.light = true;
      this.command = hcmd;
      return this.command;
    }

    // Decide only while free to act, but let the decision timer keep
    // counting while busy: a decision made mid-attack issues a one-frame
    // edge that evaporates, yet freezing the timer until the fighter is free
    // leaves the AI idle for frames after every move ends while a mashing
    // opponent re-presses every frame. With the timer running through the
    // move, a fresh decision is ready the very frame the AI becomes free.
    var selfFreeNow = self.state === 'idle' || self.state === 'walk' ||
      self.state === 'crouch' || self.state === 'block';
    this.decisionTimer++;
    if (selfFreeNow) {
      if (this.decisionTimer >= (this.decisionFrames || Config.AI_DECISION_FRAMES) || this.command === null) {
        // Jitter the next interval: a fixed decision cycle phase-locks with
        // a rhythmic opponent, so the punish window is either always caught
        // or always missed (one NORMAL match had 34 punishes, the next 3).
        // HARD decides every 3 frames already, so it only jitters 0-1.
        var jitter = this.tier === 'HARD' ? Math.floor(Math.random() * 2)
          : Math.floor(Math.random() * 3);
        this.decisionTimer = -jitter;
        var fresh = this.decide(self, opp, frame);
        // Edge fields only live on the decision frame.
        this.command = fresh;
      } else {
        // Hold movement/block, drop one-frame edges.
        this.command.light = false;
        this.command.heavy = false;
        this.command.special = false;
        this.command.blockPressed = false;
        this.command.up = false;
      }
    }
    return this.command;
  };

  global.AIController = AIController;
})(typeof window !== 'undefined' ? window : globalThis);
