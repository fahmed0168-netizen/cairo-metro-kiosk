/* Cash: the note the passenger puts down, the change he owes, and the drawer the
   money actually goes into. Nothing here is automatic: he takes the note, opens
   the drawer, picks notes out, and hands the change back. */
window.CASH = (function () {
  var S = null;
  var NOTES = [1, 5, 10, 20, 50];   // coins for 1 and 5, notes above
  var drawer = {};          // note value -> how many are in the drawer
  var floatTotal = 0;
  var open = false;
  var group = null, lid = null, comps = [], noteMesh = null, noteTex = null;
  var state = { active: false, note: 0, owed: 0, hand: [], taken: 0 };
  var cashTaken = 0;        // notes the player has taken from the tray this sale
  var lostOnCounter = 0;    // money the player never picked up off the tray
  var hundreds = 0;         // notes with no compartment of their own
  var moneyIn = 0;          // every note he actually picked up, minus change handed back

  function box(w, h, d, mat, x, y, z) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    return m;
  }

  function noteTexture(value, tint) {
    var c = document.createElement("canvas");
    c.width = 96; c.height = 48;
    var g = c.getContext("2d");
    g.fillStyle = tint; g.fillRect(0, 0, 96, 48);
    g.fillStyle = "rgba(0,0,0,0.18)"; g.fillRect(6, 6, 84, 36);
    g.fillStyle = "#20242c"; g.font = "bold 24px sans-serif"; g.textAlign = "center";
    g.fillText(String(value), 48, 34);
    var t = new THREE.CanvasTexture(c);
    t.minFilter = THREE.LinearFilter;
    return t;
  }

  function init(scene) {
    S = scene;
    drawer[1] = 110; drawer[5] = 40; drawer[10] = 15; drawer[20] = 2; drawer[50] = 0;
    floatTotal = 0;
    for (var k in drawer) floatTotal += Number(k) * drawer[k];

    group = new THREE.Group();
    var body = box(0.5, 0.12, 0.3, new THREE.MeshLambertMaterial({ color: 0x4a4f57 }), 0, 0, 0);
    group.add(body);
    lid = box(0.5, 0.03, 0.3, new THREE.MeshLambertMaterial({ color: 0x5d636c }), 0, 0.075, 0);
    group.add(lid);
    // five compartments, coins for 1 and 5, notes above; shown when the drawer is out
    var xs = [-0.2, -0.1, 0, 0.1, 0.2];
    var coinMat = new THREE.MeshLambertMaterial({ color: 0xc9b06a });
    var noteMat = new THREE.MeshLambertMaterial({ color: 0x2b2f36 });
    for (var i = 0; i < NOTES.length; i++) {
      var m;
      if (NOTES[i] <= 5) {
        m = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.014, 12), coinMat);
        m.position.set(xs[i], 0.075, 0.03);
      } else {
        m = box(0.075, 0.02, 0.15, noteMat, xs[i], 0.068, 0.02);
      }
      m.userData.noteValue = NOTES[i];
      m.visible = false;
      group.add(m);
      comps.push(m);
    }
    group.position.set(-0.30, 1.055, -0.66);
    group.userData.drawer = true;
    scene.add(group);
    group.visible = false;      // hidden until the counter is in play

    // the note the passenger puts down, lying on the tray
    noteMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.08), new THREE.MeshBasicMaterial({ transparent: true }));
    noteMesh.rotation.x = -Math.PI / 2;
    noteMesh.position.set(0.05, 1.001, -0.72);
    noteMesh.visible = false;
    scene.add(noteMesh);
  }

  function newSale(fare, forceChange) {
    state.active = true;
    state.hand = [];
    state.taken = 0;
    // the smallest note the passenger could plausibly hand over
    var pays = 5;
    var opts = [5, 10, 20, 50, 100];
    var idx = 0;
    for (var i = 0; i < opts.length; i++) if (opts[i] >= fare) { idx = i; break; }
    // sometimes he hands over the next note up and wants change back
    if ((forceChange || Math.random() < 0.45) && idx + 1 < opts.length) idx++;
    pays = opts[idx];
    state.note = pays;
    state.owed = pays - fare;
    cashTaken = 0;
    noteTex = noteTexture(pays, pays >= 50 ? "#c9d2e0" : (pays >= 20 ? "#e3c98a" : "#cfd8c4"));
    noteMesh.material.map = noteTex;
    noteMesh.material.needsUpdate = true;
    noteMesh.visible = state.owed > 0;   // exact money needs no change
    group.visible = state.owed > 0;
    setOpen(false);
    return { note: state.note, owed: state.owed };
  }

  function setOpen(v) {
    open = v;
    for (var i = 0; i < comps.length; i++) comps[i].visible = v;
    if (lid) lid.visible = !v;
    group.position.z = v ? -0.50 : -0.66;
  }

  function targets() {
    if (!state.active) return [];
    var t = [];
    if (noteMesh.visible) t.push(noteMesh);
    if (state.owed > 0) { t.push(group); for (var i = 0; i < comps.length; i++) t.push(comps[i]); }
    return t;
  }

  // returns a short event name the game can turn into a message
  function tap(obj) {
    if (!state.active) return null;
    if (obj === noteMesh) {
      if (!noteMesh.visible) return null;
      cashTaken = state.note;
      noteMesh.visible = false;
      return { ev: "tookNote", amount: state.note };
    }
    if (obj === group) {
      if (state.owed <= 0) return null;
      setOpen(!open);
      return { ev: open ? "drawerOpen" : "drawerShut" };
    }
    if (obj.userData && obj.userData.noteValue) {
      if (!open) { setOpen(true); return { ev: "drawerOpen" }; }
      var v = obj.userData.noteValue;
      if (!drawer[v]) return { ev: "empty", value: v };
      drawer[v]--;
      state.hand.push(v);
      state.taken += v;
      return { ev: "took", value: v, taken: state.taken, left: state.owed - state.taken };
    }
    return null;
  }

  function handBack() {
    if (!state.active) return null;
    var diff = state.taken - state.owed;
    function putIn(v) {
      if (drawer[v] !== undefined) drawer[v]++;
      else hundreds += v;
    }
    if (state.owed <= 0) {
      putIn(state.note);
      moneyIn += state.note;
    } else if (cashTaken > 0) {
      putIn(cashTaken);
      moneyIn += cashTaken - state.taken;
    } else {
      // he never picked the note up: that money is still lying on the counter
      lostOnCounter += state.note;
    }
    var res = { diff: diff, took: cashTaken, change: state.taken, ok: diff === 0 };
    state.active = false;
    noteMesh.visible = false;
    setOpen(false);
    group.visible = false;
    return res;
  }

  function reset() {
    drawer[1] = 110; drawer[5] = 40; drawer[10] = 15; drawer[20] = 2; drawer[50] = 0;
    hundreds = 0; moneyIn = 0; lostOnCounter = 0;
    floatTotal = 0;
    for (var k in drawer) floatTotal += Number(k) * drawer[k];
    cancel();
  }

  function cancel() {
    state.active = false;
    noteMesh.visible = false;
    setOpen(false);
    group.visible = false;
  }

  return {
    init: init, newSale: newSale, targets: targets, tap: tap, handBack: handBack, cancel: cancel, reset: reset,
    get owed() { return state.owed; },
    get taken() { return state.taken; },
    get handTotal() { return state.taken; },
    get active() { return state.active; },
    get cashTaken() { return cashTaken; },
    get drawerTotal() {
      var n = hundreds;
      for (var k in drawer) n += Number(k) * drawer[k];
      return n;
    },
    get floatTotal() { return floatTotal; },
    get lost() { return lostOnCounter; },
    get moneyIn() { return moneyIn; },
    get noteMesh() { return noteMesh; },
    get drawerBox() { return group; },
    get comps() { return comps; },
    addCash: function (v) { return v; }
  };
})();
