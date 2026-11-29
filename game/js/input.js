// SILHOUETTE CLASH — input.js
// Keyboard sampling for both players. One listener keeps a live set of held
// codes and a per-frame set of freshly pressed codes (edge triggers). The
// two key groups live on opposite halves of the keyboard, so eight keys held
// at once still register independently — the ghost-key test proves it.
// Test hooks: injectPress / injectRelease let the autotest harness drive the
// game through the exact same path a real keyboard uses.
(function (global) {
  'use strict';

  function InputManager() {
    this.down = {};        // code -> true while held
    this.justPressed = {}; // code -> true only on the frame it went down
    this.anyKeyAt = 0;     // timestamp (ms) of the last key/mouse activity
    this._listenersOn = false;
  }

  InputManager.prototype.attach = function () {
    if (this._listenersOn) return;
    this._listenersOn = true;
    var self = this;
    window.addEventListener('keydown', function (e) {
      if (e.repeat) return;
      self.press(e.code);
      self.anyKeyAt = Date.now();
      // Keep arrows / space from scrolling the page while fighting.
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' ||
          e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'Space') {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', function (e) {
      self.release(e.code);
      self.anyKeyAt = Date.now();
    });
    window.addEventListener('mousedown', function () {
      self.anyKeyAt = Date.now();
      self.press('MouseClick');
    });
    window.addEventListener('mouseup', function () {
      self.release('MouseClick');
    });
    window.addEventListener('blur', function () {
      self.down = {};
    });
  };

  // Record a fresh press (edge). Called by the real listener and by tests.
  InputManager.prototype.press = function (code) {
    if (!this.down[code]) this.justPressed[code] = true;
    this.down[code] = true;
  };

  InputManager.prototype.release = function (code) {
    this.down[code] = false;
  };

  // Test-only injection: same path as a physical key, minus the DOM event.
  InputManager.prototype.injectPress = function (code) { this.press(code); };
  InputManager.prototype.injectRelease = function (code) { this.release(code); };
  InputManager.prototype.injectTap = function (code) {
    this.press(code);
    this.release(code);
  };

  InputManager.prototype.isDown = function (code) { return !!this.down[code]; };
  InputManager.prototype.wasPressed = function (code) { return !!this.justPressed[code]; };

  // Any fresh edge this frame, whatever the key — used for title/demo exit.
  InputManager.prototype.anyPressed = function () {
    for (var code in this.justPressed) {
      if (this.justPressed[code]) return true;
    }
    return false;
  };

  // Build one player's logical command for this frame. `pressed` fields are
  // edge-triggered (true only on the frame the key went down); the rest are
  // held-state booleans. Attack keys fire on the very frame they are pressed.
  InputManager.prototype.getCommand = function (playerIndex) {
    var map = playerIndex === 0 ? Config.CONTROLS.P1 : Config.CONTROLS.P2;
    return {
      left: this.isDown(map.left), right: this.isDown(map.right),
      up: this.isDown(map.up), down: this.isDown(map.down),
      block: this.isDown(map.block),
      light: this.wasPressed(map.light), heavy: this.wasPressed(map.heavy),
      special: this.wasPressed(map.special),
      blockPressed: this.wasPressed(map.block),
      upPressed: this.wasPressed(map.up),
      leftPressed: this.wasPressed(map.left), rightPressed: this.wasPressed(map.right)
    };
  };

  // Menu navigation helper: left/right/confirm edges for a given player.
  InputManager.prototype.menuCommand = function (playerIndex) {
    var map = playerIndex === 0 ? Config.CONTROLS.P1 : Config.CONTROLS.P2;
    var confirm = this.wasPressed(map.light) || this.wasPressed(map.heavy) ||
      this.wasPressed('Enter') || this.wasPressed('NumpadEnter');
    return {
      left: this.wasPressed(map.left) || this.wasPressed('ArrowLeft'),
      right: this.wasPressed(map.right) || this.wasPressed('ArrowRight'),
      up: this.wasPressed(map.up) || this.wasPressed('ArrowUp'),
      down: this.wasPressed(map.down) || this.wasPressed('ArrowDown'),
      confirm: confirm,
      back: this.wasPressed('Escape')
    };
  };

  // Called at the end of every logic frame: edges live exactly one frame.
  InputManager.prototype.endFrame = function () {
    this.justPressed = {};
  };

  global.InputManager = InputManager;
})(typeof window !== 'undefined' ? window : globalThis);
