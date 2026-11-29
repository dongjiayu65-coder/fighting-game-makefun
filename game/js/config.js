// SILHOUETTE CLASH — config.js
// Single source of truth for every locked number in the design package.
// Values marked LOCKED come straight from the design doc; TUNABLE ones are
// engineering details the design left open. No network, no assets here.
(function (global) {
  'use strict';

  var Config = {};

  // ---- Canvas & basics (LOCKED) ----
  Config.CANVAS_WIDTH = 1280;
  Config.CANVAS_HEIGHT = 800;
  Config.GROUND_Y = 680;
  Config.FPS = 60;

  // ---- Match rules (LOCKED) ----
  Config.MATCH_WINS_REQUIRED = 2; // Best of 3
  Config.ROUND_TIME_SEC = 60;
  Config.ROUND_INTERMISSION_MS = 3000;
  Config.STARTING_HP = 100;
  Config.STARTING_ENERGY_PCT = 0;

  // ---- Controls (LOCKED) ----
  Config.CONTROLS = {
    P1: { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS',
          light: 'KeyF', heavy: 'KeyG', block: 'KeyH', special: 'KeyR' },
    P2: { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown',
          light: 'KeyK', heavy: 'KeyL', block: 'Semicolon', special: 'KeyO' }
  };

  // ---- Attract / demo mode (LOCKED) ----
  Config.ATTRACT_IDLE_SEC = 15;
  Config.ATTRACT_LABEL_BLINK_SEC = 1.2;
  Config.ATTRACT_LABEL_OPACITY = 0.6;

  // ---- Perfect Clash (LOCKED) ----
  Config.PERFECT_CLASH_WINDOW_FRAMES = 5;
  Config.PERFECT_CLASH_SLOWMO_MS = 400;
  Config.PERFECT_CLASH_SLOWMO_SPEED = 0.15;
  Config.PERFECT_CLASH_SHOCKWAVE_MS = 350;
  Config.PERFECT_CLASH_SHOCKWAVE_MAX_RADIUS = 220;
  Config.PERFECT_CLASH_PARTICLE_COUNT = 24;
  Config.PERFECT_CLASH_ENERGY_GAIN_PCT = 15;
  Config.PERFECT_CLASH_VIGNETTE_MS = 120;
  Config.CLASH_READ_WINDOW_MS = 1000;
  Config.CLASH_STAGGER_FRAMES = 18; // 0.3s at 60fps
  Config.CLASH_FREEZE_FRAMES = 10;

  // ---- Energy (LOCKED; AEGIS block gain is exclusive 8%, NOT stacked) ----
  Config.ENERGY_GAIN_ON_HIT = 8;
  Config.ENERGY_GAIN_ON_HIT_TAKEN = 5;
  Config.ENERGY_GAIN_ON_BLOCK = 4;
  Config.ENERGY_GAIN_AEGIS_BLOCK = 8;
  Config.ENERGY_MAX = 100;

  // ---- Hitstop (LOCKED: light 80 / heavy 120 / special 120 / ultimate 200 ms) ----
  Config.HITSTOP_LIGHT_MS = 80;
  Config.HITSTOP_HEAVY_MS = 120;
  Config.HITSTOP_SPECIAL_MS = 120;
  Config.HITSTOP_ULTIMATE_MS = 200;

  // ---- Screen shake (LOCKED) ----
  Config.SHAKE = {
    light:   { amp: 3,  frames: 4 },
    heavy:   { amp: 8,  frames: 8 },
    special: { amp: 14, frames: 12 },
    ultimate:{ amp: 22, frames: 18 }
  };

  // ---- Particles (LOCKED formula, TUNABLE render details) ----
  Config.PARTICLE_BASE = 8;
  Config.PARTICLE_PER_DAMAGE = 3; // floor(damage / 3)
  Config.PARTICLE_MAX = 24;
  Config.PARTICLE_LIFETIME_MS = 300;
  Config.PARTICLE_SIZE_PX = 3;
  Config.PARTICLE_SPEED = 6;

  // ---- KO sequence (LOCKED) ----
  Config.KO_HITSTOP_MS = 200;
  Config.KO_FALL_DEG = 90;
  Config.KO_FALL_MS = 500;
  Config.KO_GRAYSCALE_MS = 600;
  Config.KO_TEXT_PX = 120;
  Config.KO_TEXT_OVERSHOOT = 1.15;
  Config.KO_TEXT_MS = 800;
  Config.KO_TO_RESULT_MS = 400;

  // ---- Round intro (LOCKED) ----
  Config.ROUND_TEXT_PX = 72;
  Config.ROUND_TEXT_MS = 600;
  Config.FIGHT_TEXT_PX = 96;
  Config.FIGHT_TEXT_MS = 400;

  // ---- Stage select (LOCKED) ----
  Config.STAGE_SELECT_COUNTDOWN_SEC = 5;

  // ---- Movement (TUNABLE) ----
  Config.JUMP_VELOCITY = -12;
  Config.GRAVITY = 0.6;
  Config.WALK_SPEED = { BOULDER: 2.2, BLADE_WISP: 3.6, VOLT_FANG: 3.0, AEGIS: 2.6 };
  Config.STAGE_MIN_X = 90;
  Config.STAGE_MAX_X = 1190;
  Config.CROUCH_HURT_SCALE = 0.6;

  // ---- Hitstun frames (TUNABLE, derived from stagger seconds in the tables) ----
  // Light hitstun is short on purpose: a 12-frame lockdown after every jab
  // lets a mashing opponent keep the AI in hitstun forever; 9 frames still
  // reads as a real hit and keeps the pace up.
  Config.HITSTUN = { light: 9, heavy: 20, special: 26, ultimate: 40 };
  Config.BLOCKSTUN = { BOULDER: 12, BLADE_WISP: 8, VOLT_FANG: 10, AEGIS: 8 };

  // ---- Moves (LOCKED, design doc section 4; AEGIS uses GLASS ORACLE numbers) ----
  Config.MOVES = {
    BOULDER: {
      light:    { name: 'Granite Jab',      damage: 6,  startup: 6,  active: 4,  recovery: 10, range: 70 },
      heavy:    { name: 'Mountain Fall',    damage: 18, startup: 18, active: 6,  recovery: 24, range: 90, armorLastFrame: true },
      block:    { name: 'Iron Wall',        startup: 2, reduction: 80 },
      special:  { name: 'Boulder Crush',    damage: 30, startup: 22, active: 8,  recovery: 30, range: 110, cost: 35, staggerSec: 0.5 },
      ultimate: { name: 'Golden Avalanche', damage: 45, startup: 28, active: 10, recovery: 35, range: 140, cost: 100, staggerSec: 1.0, flash: 'gold' }
    },
    BLADE_WISP: {
      light:    { name: 'Wind Slit',        damage: 4,  startup: 3,  active: 3,  recovery: 6,  range: 55, chainGap: 2, maxChain: 3 },
      heavy:    { name: 'Phantom Slash',    damage: 14, startup: 10, active: 5,  recovery: 16, range: 65, dashPx: 20 },
      block:    { name: 'Mist Veil',        startup: 1, reduction: 70, blockCancel: true },
      special:  { name: 'Thousand Cuts',    damagePerHit: 5.5, hits: 4, totalDamage: 22, startup: 14, active: 18, recovery: 20, range: 70, cost: 35 },
      ultimate: { name: 'Void Requiem',     damage: 40, startup: 16, active: 12, recovery: 26, range: 'teleport', cost: 100, staggerSec: 0.8, flash: 'dark' }
    },
    VOLT_FANG: {
      light:    { name: 'Spark Knuckle',    damage: 7,  startup: 7,  active: 4,  recovery: 11, range: 68 },
      heavy:    { name: 'Thunder Smash',    damage: 20, startup: 16, active: 5,  recovery: 22, range: 85, knockback: 30, staggerSec: 0.4 },
      block:    { name: 'Volt Guard',       startup: 3, reduction: 75 },
      special:  { name: 'Chain Lightning',  damage: 28, startup: 20, active: 6,  recovery: 26, range: 100, cost: 45 },
      ultimate: { name: 'Overload Surge',   damage: 48, startup: 24, active: 8,  recovery: 32, range: 120, cost: 100, staggerSec: 0.6, flash: 'yellow', flashMs: 150 }
    },
    AEGIS: {
      light:    { name: 'Servo Strike',     damage: 5,  startup: 5,  active: 4,  recovery: 9,  range: 60, energyOnHit: 3 },
      heavy:    { name: 'Hammer Fall',      damage: 16, startup: 14, active: 7,  recovery: 20, range: 75 },
      block:    { name: 'Crystal Aegis',    startup: 2, reduction: 85, blockEnergy: 8 },
      special:  { name: 'Aegis Reflect',    reflect: 1.5, startup: 10, active: 8, recovery: 18, range: 50, cost: 35 },
      ultimate: { name: 'Verdict Slam',     damage: 38, counterBonus: 20, startup: 20, active: 10, recovery: 28, range: 90, cost: 100, staggerSec: 0.7 }
    }
  };

  // ---- Characters: Quick frame data + GPT visual body (integration-notes §1) ----
  // visualH/visualW are GPT pixel heights/widths; hurtW/hurtH are Quick hurtboxes.
  Config.CHARACTERS = [
    { id: 'BOULDER', name: 'BOULDER', title: 'THE UNMOVING MOUNTAIN',
      quote: 'The mountain does not move for the wind.',
      style: 'Heavy tank: shortest, widest, high damage, armor.',
      counter: 'Beats BLADE WISP. Loses to VOLT FANG.',
      visualH: 246, visualW: 175, hurtW: 100, hurtH: 220,
      colors: { main: '#168F91', dark: '#126B70', accent: '#65B84B', decor: '#A9D35E',
                belt: '#382F2B', buckle: '#E9BB52', skin: '#F2B181', hair: '#254A3E' },
      alt: { main: '#B96536', accent: '#F0B85D' } },
    { id: 'BLADE_WISP', name: 'BLADE WISP', title: 'THE SILENT BLADE',
      quote: 'You never saw the second cut.',
      style: 'Speed assassin: fastest attacks, 3-hit chains, teleport ultimate.',
      counter: 'Beats VOLT FANG. Loses to BOULDER.',
      visualH: 270, visualW: 85, hurtW: 60, hurtH: 260,
      colors: { main: '#303458', dark: '#24243F', accent: '#9253B9', decor: '#A66AE0',
                cloth: '#505680', skin: '#F3BF9F', blade: '#CBD0DF', sheath: '#191820' },
      alt: { main: '#B72F64', accent: '#F08AAD' } },
    { id: 'VOLT_FANG', name: 'VOLT FANG', title: 'THE LIVING STORM',
      quote: 'That was barely a warm-up.',
      style: 'Balanced striker: knockback, electric arcs.',
      counter: 'Beats BOULDER. Loses to BLADE WISP.',
      visualH: 300, visualW: 95, hurtW: 85, hurtH: 230,
      colors: { main: '#E63935', dark: '#A91F2D', accent: '#FF7135', decor: '#FFC05C',
                skin: '#F4B078', wraps: '#FFF0D6', hair: '#302128' },
      alt: { main: '#2878DB', accent: '#65C9F5' } },
    { id: 'AEGIS', name: 'AEGIS', title: 'THE SHIELD THAT REMEMBERS',
      quote: 'Every strike you made, I recorded.',
      style: 'Defensive counter: strongest block, reflect, fast energy.',
      counter: 'Beats BLADE WISP. Loses to VOLT FANG.',
      visualH: 336, visualW: 145, hurtW: 75, hurtH: 240,
      colors: { main: '#F7C936', dark: '#D99A20', accent: '#A6ABB5', decor: '#D1D4DA',
                steel: '#737985', joint: '#252831', visor: '#FFF2A1', hammer: '#545965' },
      alt: { main: '#437FC4', accent: '#C6D9ED' } }
  ];

  Config.characterById = function (id) {
    for (var i = 0; i < Config.CHARACTERS.length; i++) {
      if (Config.CHARACTERS[i].id === id) return Config.CHARACTERS[i];
    }
    return Config.CHARACTERS[0];
  };

  // ---- Stages (Iron Temple + Neon Circuit implemented; Shattered Spire stretch) ----
  Config.STAGES = [
    { id: 'IRON_TEMPLE', name: 'Iron Temple', breathSec: 3 },
    { id: 'NEON_CIRCUIT', name: 'Neon Circuit', pulseSec: 1.5 }
  ];

  // ---- AI difficulty tiers ----
  // Reaction/block/clash/damage/frame numbers are LOCKED by the design doc.
  // Tuned 2026-11-29 per the designer's AI-tuning prescription (see
  // ~/workspace/makefun/fighting/ai-tuning-prescription.md): NORMAL reaction
  // 150ms/9f -> 120ms/7f, randomPct 50 -> 30, pursuitPct 50 -> 40,
  // pursuitHpDiff 15 -> 8; new per-tier punish/pressure/distance fields.
  // punishTriggerPct = probability Rule A (deterministic punish window) fires
  // when its condition is met (EASY 60 / NORMAL 100 / HARD 100).
  // attackIntervalPct = per-decision-cycle probability of a pressure light
  // when in light range and no higher-priority rule fires.
  // punishPct = share of the random branch's idle/walk outcomes that throw
  // a punish-style light instead (EASY 15 / NORMAL 30; HARD uses
  // predictivePct instead).
  // pursuitDist / safeDistancePx = Rule C distance management (px).
  // EASY deviates from the tuning prescription (blockPct 25 -> 10,
  // punishTriggerPct 60 -> 10): with the prescription values the mash-bot
  // won 0-2/6 and punish ran 18-36/match, against the prescription's own
  // targets (bot wins 5-6, punish 2-8). The bot attacks every 19 frames, so
  // punish opportunities are ~40/match and a 60% trigger cannot yield 2-8.
  // See repair-acceptance.md section 3. NORMAL/HARD keep prescription values.
  Config.AI_TIERS = {
    EASY:   { reactionMs: 300, reactionFrames: 18, blockPct: 10, clashPct: 10,
              randomPct: 70, pursuitPct: 30, pursuitDist: 100, pursuitHpDiff: 20,
              ultDelayPct: 50, ultDelaySec: 2,
              punishPct: 15, punishTriggerPct: 10, attackIntervalPct: 20,
              safeDistancePx: 70, hesitatePct: 55 },
    NORMAL: { reactionMs: 120, reactionFrames: 7, blockPct: 55, clashPct: 35,
              randomPct: 30, pursuitPct: 40, pursuitHpDiff: 8, pursuitDist: 130,
              ultUsePct: 80, ultWindowSec: 1,
              punishPct: 30, punishTriggerPct: 100, attackIntervalPct: 40,
              safeDistancePx: 90, hesitatePct: 15 },
    HARD:   { reactionMs: 50, reactionFrames: 3, blockPct: 80, clashPct: 65,
              randomPct: 20, predictivePct: 80,
              ultUsePct: 95, ultWindowSec: 0.3,
              punishTriggerPct: 100, attackIntervalPct: 60,
              safeDistancePx: 110, hesitatePct: 18 }
  };
  Config.AI_DECISION_FRAMES = 6;
  Config.AI_TIERS_ORDER = ['EASY', 'NORMAL', 'HARD'];

  // ---- Fixed on-screen text (LOCKED, English) ----
  Config.TEXT = {
    TITLE: 'SILHOUETTE CLASH',
    SUBTITLE: 'A TWO-PLAYER FIGHTING GAME',
    MODE_1P: '1 PLAYER',
    MODE_2P: '2 PLAYERS',
    SELECT: 'CHARACTER SELECT',
    SELECT_DIFFICULTY: 'SELECT DIFFICULTY',
    STAGE: 'SELECT STAGE',
    FIGHT: 'FIGHT!',
    KO: 'K.O.',
    TIME_UP: 'TIME UP',
    ROUND_WIN: 'ROUND WIN',
    DRAW: 'DRAW — REPLAY ROUND',
    REMATCH: 'REMATCH',
    TO_SELECT: 'CHARACTER SELECT',
    TO_TITLE: 'TITLE SCREEN',
    DEMO_LABEL: 'DEMO MODE — PRESS ANY KEY',
    WIN_SUFFIX: 'WINS!',
    VICTORY_QUOTES: {
      BOULDER: 'The mountain does not move for the wind.',
      BLADE_WISP: 'You never saw the second cut.',
      VOLT_FANG: 'That was barely a warm-up.',
      AEGIS: 'Every strike you made, I recorded.'
    }
  };

  global.Config = Config;
})(typeof window !== 'undefined' ? window : globalThis);
