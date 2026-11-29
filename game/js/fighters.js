// SILHOUETTE CLASH — fighters.js
// One fighter: frame data, state machine, hurtbox / hitbox, damage intake.
// States: idle, walk, jump, crouch, attack (light/heavy/special/ultimate with
// startup/active/recovery phases), block, blockstun, hitstun, stagger,
// clashFreeze, ko, win. Feet stay on GROUND_Y; facing flips to the opponent
// whenever the fighter is free to act.
(function (global) {
  'use strict';

  function Fighter(charId, playerIndex, startX) {
    var def = Config.characterById(charId);
    this.charId = charId;
    this.def = def;
    this.moves = Config.MOVES[charId];
    this.playerIndex = playerIndex; // 0 = P1, 1 = P2
    this.x = startX;
    this.y = Config.GROUND_Y;      // feet
    this.vx = 0;
    this.vy = 0;
    this.facing = playerIndex === 0 ? 1 : -1;
    this.hp = Config.STARTING_HP;
    this.energy = Config.STARTING_ENERGY_PCT;
    this.wins = 0;
    this.state = 'idle';
    this.timer = 0;      // frames spent in the current state/phase
    this.moveKind = null; // 'light' | 'heavy' | 'special' | 'ultimate'
    this.phase = null;   // 'startup' | 'active' | 'recovery' (attack only)
    this.onGround = true;
    this.flash = 0;      // hit-flash frames left (white overlay)
    this.koAngle = 0;
    this.blockPressedFrame = -1000; // game frame the block key last went down
    this.blockStartFrame = -1000;   // frame the current block began
    this.attackStartFrame = -1000;  // frame the current attack began
    this.activeStartFrame = -1000;  // frame the current attack entered Active
    this.hitApplied = false;        // single-hit moves land once per Active
    this.multiTick = 0;             // Thousand Cuts: how many of 4 hits landed
    this.chainCount = 0;            // BLADE WISP light chain (max 3)
    this.reflectUntilFrame = -1;    // AEGIS Reflect window end (game frames)
    this.teleported = false;        // Void Requiem teleports once per cast
    this.staggerFrames = 0;
    this.walkSpeed = Config.WALK_SPEED[charId] || 3.0;
    this.idleSeed = Math.random() * Math.PI * 2;
    this.p2alt = false; // mirror-match alternate palette
  }

  Fighter.prototype.isBusy = function () {
    return this.state === 'attack' || this.state === 'hitstun' ||
      this.state === 'blockstun' || this.state === 'stagger' ||
      this.state === 'clashFreeze' || this.state === 'ko' || this.state === 'win';
  };

  Fighter.prototype.isBlocking = function () {
    return this.state === 'block';
  };

  Fighter.prototype.isVulnerable = function () {
    return this.state !== 'ko' && this.state !== 'win' && this.state !== 'clashFreeze';
  };

  Fighter.prototype.resetForRound = function (startX) {
    this.x = startX;
    this.y = Config.GROUND_Y;
    this.vx = 0; this.vy = 0;
    this.facing = this.playerIndex === 0 ? 1 : -1;
    this.hp = Config.STARTING_HP;
    this.energy = Config.STARTING_ENERGY_PCT;
    this.state = 'idle';
    this.timer = 0;
    this.moveKind = null; this.phase = null;
    this.onGround = true;
    this.flash = 0; this.koAngle = 0;
    this.hitApplied = false; this.multiTick = 0; this.chainCount = 0;
    this.reflectUntilFrame = -1; this.teleported = false;
  };

  // Hurtbox follows the Quick widths/heights; crouching shrinks height.
  Fighter.prototype.getHurtbox = function () {
    var w = this.def.hurtW;
    var h = this.def.hurtH;
    if (this.state === 'crouch') h = Math.round(h * Config.CROUCH_HURT_SCALE);
    if (this.state === 'ko') h = Math.round(h * 0.35);
    return { x: this.x - w / 2, y: this.y - h, w: w, h: h };
  };

  // Active hitbox: only while an attack is in its Active phase. It extends
  // `range` pixels forward from the fighter's front edge.
  Fighter.prototype.getActiveHitbox = function () {
    if (this.state !== 'attack' || this.phase !== 'active') return null;
    var mv = this.moves[this.moveKind];
    if (!mv) return null;
    if (this.moveKind === 'special' && this.charId === 'AEGIS') return null; // reflect has no hitbox
    var range = mv.range;
    if (range === 'teleport') range = 90; // Void Requiem lands point-blank
    var h = Math.round(this.def.hurtH * 0.5);
    var front = this.x + this.facing * (this.def.hurtW / 2);
    var x = this.facing > 0 ? front : front - range;
    return { x: x, y: this.y - this.def.hurtH * 0.75, w: range, h: h, kind: this.moveKind };
  };

  Fighter.prototype.gainEnergy = function (pct) {
    this.energy = Math.min(Config.ENERGY_MAX, this.energy + pct);
  };

  Fighter.prototype.startAttack = function (kind, frame) {
    this.state = 'attack';
    this.moveKind = kind;
    this.phase = 'startup';
    this.timer = 0;
    this.attackStartFrame = frame;
    this.activeStartFrame = -1000;
    this.hitApplied = false;
    this.multiTick = 0;
    this.teleported = false;
    // AEGIS Reflect: the special opens an 8-frame window that bounces hits.
    if (kind === 'special' && this.charId === 'AEGIS') {
      var smv = this.moves.special;
      this.reflectUntilFrame = frame + smv.startup + smv.active;
    }
    if (kind === 'special' && this.charId === 'BLADE_WISP') this.multiTick = 0;
  };

  Fighter.prototype.enterHitstun = function (frames, kind) {
    // IRON MONK heavy armor: the last startup frame cannot be interrupted.
    if (this.state === 'attack' && this.moveKind === 'heavy' &&
        this.charId === 'BOULDER' && this.phase === 'startup' &&
        this.timer >= this.moves.heavy.startup - 1) {
      return false; // armor absorbs the interrupt (damage still applies)
    }
    this.state = 'hitstun';
    this.moveKind = null; this.phase = null;
    this.timer = 0;
    this.staggerFrames = frames;
    this.flash = 4;
    return true;
  };

  Fighter.prototype.enterBlockstun = function (frames) {
    this.state = 'blockstun';
    this.moveKind = null; this.phase = null;
    this.timer = 0;
    this.staggerFrames = frames;
  };

  Fighter.prototype.enterStagger = function (frames) {
    if (this.state === 'ko') return;
    this.state = 'stagger';
    this.moveKind = null; this.phase = null;
    this.timer = 0;
    this.staggerFrames = frames;
  };

  Fighter.prototype.enterKo = function () {
    this.state = 'ko';
    this.moveKind = null; this.phase = null;
    this.timer = 0;
    this.koAngle = 0;
  };

  Fighter.prototype.takeDamage = function (amount) {
    this.hp = Math.max(0, this.hp - amount);
    return this.hp <= 0;
  };

  // Input -> requested state changes. Only free states may start a new action.
  Fighter.prototype.applyCommand = function (cmd, frame) {
    if (!this.isVulnerable()) return;
    if (this.state === 'ko' || this.state === 'win' || this.state === 'clashFreeze') return;

    // Block is held: entering block records the exact press frame (clash math).
    // A fresh block edge re-stamps the press frame even mid-block: the AI's
    // timed clash press is a discrete press, and it must count as one even
    // when a previous block hold is still running.
    if (cmd.block) {
      if (cmd.blockPressed) {
        this.blockPressedFrame = frame;
        this.blockStartFrame = frame;
      }
      if (this.state !== 'block' && this.state !== 'blockstun' &&
          (this.state === 'idle' || this.state === 'walk' || this.state === 'crouch' ||
           (this.state === 'attack' && this.charId === 'BLADE_WISP' && this.moves.block.blockCancel))) {
        this.state = 'block';
        this.moveKind = null; this.phase = null;
        this.timer = 0;
      }
      return; // holding block suppresses everything else this frame
    }
    if (this.state === 'block') {
      this.state = 'idle';
      this.timer = 0;
    }

    var free = this.state === 'idle' || this.state === 'walk' ||
      this.state === 'crouch' || this.state === 'jump';

    if (free) {
      if (cmd.light) {
        this.startAttack('light', frame);
        return;
      }
      if (cmd.heavy) {
        this.startAttack('heavy', frame);
        return;
      }
      if (cmd.special) {
        var mv = this.moves.special;
        if (this.energy >= Config.ENERGY_MAX) {
          this.energy = 0;
          this.startAttack('ultimate', frame);
        } else if (this.energy >= mv.cost) {
          this.energy -= mv.cost;
          this.startAttack('special', frame);
        }
        return;
      }
    }

    // BLADE WISP light chain: re-press light inside Active (gap <= 2 frames).
    if (this.state === 'attack' && this.moveKind === 'light' &&
        this.charId === 'BLADE_WISP' && this.phase === 'active' && cmd.light &&
        this.chainCount < this.moves.light.maxChain - 1) {
      this.chainCount++;
      this.phase = 'startup';
      this.timer = 0;
      this.hitApplied = false;
      this.attackStartFrame = frame;
      return;
    }

    // Movement (grounded states only).
    if (this.state === 'idle' || this.state === 'walk' || this.state === 'crouch') {
      if (cmd.up && this.onGround && this.state !== 'crouch') {
        this.state = 'jump';
        this.vy = Config.JUMP_VELOCITY;
        this.onGround = false;
        this.timer = 0;
        return;
      }
      if (cmd.down) {
        if (this.state !== 'crouch') { this.state = 'crouch'; this.timer = 0; }
      } else if (this.state === 'crouch') {
        this.state = 'idle'; this.timer = 0;
      }
      if (cmd.left || cmd.right) {
        var dir = cmd.left ? -1 : 1;
        // Walk toward/away: facing decides forward vs backward, speed same.
        this.vx = dir * this.walkSpeed;
        if (this.state !== 'walk') { this.state = 'walk'; this.timer = 0; }
      } else {
        this.vx = 0;
        if (this.state === 'walk') { this.state = 'idle'; this.timer = 0; }
      }
    }
  };

  // Advance one logic frame: timers, phases, gravity, facing.
  Fighter.prototype.update = function (opp, frame) {
    this.timer++;
    if (this.flash > 0) this.flash--;

    // Face the opponent whenever free to act.
    if (!this.isBusy() && opp) {
      this.facing = opp.x >= this.x ? 1 : -1;
    }

    switch (this.state) {
      case 'attack': {
        var mv = this.moves[this.moveKind];
        if (!mv) { this.state = 'idle'; this.timer = 0; break; }
        var startup = mv.startup, active = mv.active, recovery = mv.recovery;
        if (this.phase === 'startup' && this.timer >= startup) {
          this.phase = 'active';
          this.timer = 0;
          this.activeStartFrame = frame;
          // Void Requiem: teleport behind the opponent as Active begins.
          if (this.moveKind === 'ultimate' && this.charId === 'BLADE_WISP' && opp && !this.teleported) {
            this.teleported = true;
            this.x = opp.x - opp.facing * (this.def.hurtW / 2 + this.def.hurtW / 2 + 10);
            this.facing = opp.x >= this.x ? 1 : -1;
          }
        } else if (this.phase === 'active' && this.timer >= active) {
          this.phase = 'recovery';
          this.timer = 0;
        } else if (this.phase === 'recovery' && this.timer >= recovery) {
          this.state = 'idle';
          this.moveKind = null; this.phase = null;
          this.timer = 0;
          this.chainCount = 0;
        }
        break;
      }
      case 'hitstun':
      case 'blockstun':
      case 'stagger':
        if (this.timer >= this.staggerFrames) {
          this.state = 'idle';
          this.timer = 0;
        }
        break;
      case 'clashFreeze':
        if (this.timer >= Config.CLASH_FREEZE_FRAMES) {
          this.state = 'idle';
          this.timer = 0;
        }
        break;
      case 'jump': {
        this.vy += Config.GRAVITY;
        this.y += this.vy;
        this.x += this.vx;
        if (this.y >= Config.GROUND_Y) {
          this.y = Config.GROUND_Y;
          this.vy = 0;
          this.onGround = true;
          this.state = 'idle';
          this.timer = 0;
        }
        break;
      }
      case 'ko': {
        var target = Config.KO_FALL_DEG * Math.PI / 180 * this.facing;
        var t = Math.min(1, this.timer / (Config.KO_FALL_MS / 16.67));
        this.koAngle = target * t * t * (3 - 2 * t);
        break;
      }
      default:
        break;
    }

    // Ground movement for walk states.
    if (this.state === 'walk') {
      this.x += this.vx;
    }
    // Clamp to the stage.
    if (this.x < Config.STAGE_MIN_X) this.x = Config.STAGE_MIN_X;
    if (this.x > Config.STAGE_MAX_X) this.x = Config.STAGE_MAX_X;
  };

  global.Fighter = Fighter;
})(typeof window !== 'undefined' ? window : globalThis);
