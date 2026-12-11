/* Crowd: people moving through the hall behind the queue, plus a small knot
   waiting by the wall. They never block the window and never pop in or out:
   each one paces a fixed lane and turns at the ends, pausing now and then the
   way people do in a station hall.
   Posing is the expensive part on a weak phone, so the whole crowd is posed at
   20 Hz instead of every frame and the count follows the render-scale tier. */
window.CROWD = (function () {
  var list = [];
  var scene = null;
  var poseClock = 0;
  var target = 0;
  var shown = true;
  var clock = 0;

  var LANES = [-6.1, -6.8, -7.5, -8.2];
  var SPAN = 5.2;

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

  function faceAlongX(ch, dir) {
    ch.root.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
  }

  function makeWalker() {
    var ch = window.CHARS.make(Math.floor(Math.random() * 12));
    ch.kind = "walk";
    ch.dir = Math.random() < 0.5 ? -1 : 1;
    ch.speed = rnd(0.40, 0.92);
    ch.walkRate = rnd(4.6, 6.4);
    ch.root.position.set(rnd(-SPAN, SPAN), 0, pick(LANES));
    faceAlongX(ch, ch.dir);
    ch.pauseT = Math.random() < 0.4 ? rnd(1.2, 5) : 0;
    ch.root.scale.multiplyScalar(rnd(0.94, 1.06));
    scene.add(ch.root);
    return ch;
  }

  function makeStander() {
    var ch = window.CHARS.make(Math.floor(Math.random() * 12));
    ch.kind = "stand";
    var side = Math.random() < 0.5 ? -1 : 1;
    ch.root.position.set(side * rnd(3.0, 5.0), 0, rnd(-6.0, -7.6));
    ch.root.rotation.y = rnd(-0.5, 0.5);          // facing the counter
    ch.talkBase = Math.random() < 0.55 ? rnd(0.35, 1) : 0;
    ch.talkPhase = Math.random() * 6.28;
    ch.shift = Math.random() * 6.28;
    ch.root.scale.multiplyScalar(rnd(0.94, 1.06));
    scene.add(ch.root);
    return ch;
  }

  function grow() {
    // keep roughly three walkers for every stander
    var stands = 0, walks = 0, i;
    for (i = 0; i < list.length; i++) { if (list[i].kind === "stand") stands++; else walks++; }
    var wantStands = Math.max(1, Math.round(target * 0.2));
    var wantWalks = Math.max(0, target - wantStands);
    while (walks < wantWalks) { list.push(makeWalker()); walks++; }
    while (stands < wantStands) { list.push(makeStander()); stands++; }
  }

  function init(s) { scene = s; }

  function setTarget(n) {
    target = n;
    if (!scene || !window.CHARS || !window.CHARS.loaded) return;
    if (n > list.length) grow();
    for (var i = 0; i < list.length; i++) {
      var on = i < n;
      list[i].root.visible = on && shown;
      list[i].active = on;
    }
  }

  function setShown(v) {
    shown = v;
    for (var i = 0; i < list.length; i++) list[i].root.visible = v && list[i].active !== false;
  }

  function update(dt) {
    if (!scene || !shown || !target) return;
    clock += dt;
    poseClock += dt;
    var doPose = poseClock >= 0.05;
    if (doPose) poseClock = 0;

    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (!c.root.visible) continue;
      var walk = 0;

      if (c.kind === "walk") {
        if (c.pauseT > 0) {
          c.pauseT -= dt;
        } else {
          c.root.position.x += c.dir * c.speed * dt;
          walk = 1;
          if (c.root.position.x > SPAN && c.dir > 0) { c.root.position.x = SPAN; c.dir = -1; faceAlongX(c, c.dir); c.pauseT = rnd(0, 1.6); }
          else if (c.root.position.x < -SPAN && c.dir < 0) { c.root.position.x = -SPAN; c.dir = 1; faceAlongX(c, c.dir); c.pauseT = rnd(0, 1.6); }
          else if (Math.random() < 0.0016) { c.pauseT = rnd(1.5, 4.5); }   // stop and look around
        }
      } else {
        // standing: weight shifts from side to side, and some of them talk
        c.root.position.y = Math.sin(clock * 0.9 + c.shift) * 0.004;
      }

      if (doPose) {
        var talk = c.kind === "stand"
          ? c.talkBase * (0.5 + 0.5 * Math.sin(clock * 0.55 + c.talkPhase))
          : 0;
        window.CHARS.pose(c, 0.05, {
          walk: walk,
          walkRate: c.walkRate || 5.2,
          talk: talk,
          reach: 0
        });
      }
    }
  }

  return {
    init: init,
    setTarget: setTarget,
    setShown: setShown,
    update: update,
    get count() { return target; },
    get visibleCount() {
      var n = 0;
      for (var i = 0; i < list.length; i++) if (list[i].root.visible) n++;
      return n;
    }
  };
})();
