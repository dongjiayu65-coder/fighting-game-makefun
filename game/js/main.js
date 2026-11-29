// SILHOUETTE CLASH — main.js
// Entry point: finds the canvas, builds the Game, and runs the fixed-step
// loop (60 logic frames per second, accumulator-based). Slow motion scales
// how fast the accumulator fills; hitstop is handled inside Game.step.
// URL hooks (test-only, never part of normal play):
//   ?autotest=flow|demo|ladder|clash|input|fps|all — run a self-test, report
//     to console and document.title, then draw the final frame.
//   ?shot=select|clash|ko|ult|demo|battle — pose a deterministic scene and
//     freeze it for a screenshot.
(function () {
  'use strict';

  var canvas = document.getElementById('game');
  var game = new Game(canvas);
  var params = new URLSearchParams(window.location.search);
  var autotest = params.get('autotest');
  var shot = params.get('shot');

  // The demo attract timer counts real idle time; a fresh page counts as
  // activity at load so the title does not jump straight into a demo.
  game.lastInputAt = Date.now();

  if (autotest) {
    // Tests drive step() synchronously; no rAF loop needed.
    setTimeout(function () {
      game.runAutotest(autotest);
    }, 50);
    return;
  }

  if (shot) {
    setTimeout(function () {
      game.poseShot(shot);
    }, 50);
  }

  var last = performance.now();
  var acc = 0;
  var STEP = 1000 / Config.FPS;

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = now - last;
    last = now;
    if (dt > 250) dt = 250; // tab was in the background; do not spiral
    if (game.frozen) {
      game.render();
      return;
    }
    acc += dt * game.effects.timeScale();
    var guard = 0;
    while (acc >= STEP && guard < 5) {
      game.step(STEP);
      acc -= STEP;
      guard++;
    }
    if (guard >= 5) acc = 0;
    game.render();
  }

  requestAnimationFrame(frame);
})();
