/* Stock: the tickets he prints before the window opens.
   Four stacks of paper sit on the counter, one per fare colour. Tap a stack to
   load that colour into the printer, tap the printer to print a batch. The
   stacks are the real state: their height is the count, and an empty stack is an
   empty tray with a coloured rim. */
window.STOCK = (function () {
  var S = null;
  var cols = [];          // { name, css, paper, count, printed, sold, stack, tray, x }
  var printerBtn = null, lamp = null;
  var keysList = [];
  var loaded = null;
  var BATCH = 50;

  function box(w, h, d, mat, x, y, z) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    return m;
  }

  function init(scene, fares) {
    S = scene;
    var x0 = -1.12, dz = -0.66;
    for (var i = 0; i < fares.length; i++) {
      var f = fares[i];
      var x = x0 + i * 0.19;
      var tray = box(0.19, 0.012, 0.15, new THREE.MeshLambertMaterial({ color: f.css }), x, 0.957, dz);
      scene.add(tray);
      var stack = box(0.15, 0.02, 0.11, new THREE.MeshLambertMaterial({ map: paperTex(f.paper) }), x, 0.97, dz);
      stack.userData.stockIndex = i;
      scene.add(stack);
      cols.push({ name: f.name, css: f.css, paper: f.paper, count: 0, printed: 0, sold: 0, stack: stack, tray: tray, x: x });
    }
    // the printer's print key and its colour lamp
    // the print key plus three batch keys, 20 / 50 / 100, laid out on the printer
    printerBtn = box(0.11, 0.02, 0.07, new THREE.MeshLambertMaterial({ color: 0x9aa0a6 }), 0.55, 1.152, -0.92);
    printerBtn.userData.printKey = true;
    scene.add(printerBtn);
    var keys = [[0.20, -0.99, 20], [0.20, -0.92, 50], [0.20, -0.85, 100]];
    for (var k = 0; k < keys.length; k++) {
      var kb = box(0.035, 0.016, 0.05, new THREE.MeshLambertMaterial({ color: k === 1 ? 0xffd75e : 0x7c838c }),
        keys[k][0], 1.15, keys[k][1]);
      kb.userData.batchKey = keys[k][2];
      keysList.push(kb);
      scene.add(kb);
    }
    lamp = box(0.035, 0.02, 0.035, new THREE.MeshBasicMaterial({ color: 0x333333 }), 0.42, 1.15, -1.02);
    scene.add(lamp);
  }

  function paperTex(hex) {
    var c = document.createElement("canvas");
    c.width = 32; c.height = 32;
    var g = c.getContext("2d");
    g.fillStyle = hex; g.fillRect(0, 0, 32, 32);
    g.fillStyle = "rgba(0,0,0,0.16)";
    for (var y = 4; y < 32; y += 7) g.fillRect(3, y, 26, 1);
    return new THREE.CanvasTexture(c);
  }

  function redrawStack(c) {
    var h = c.count > 0 ? 0.018 + Math.min(1, c.count / 100) * 0.1 : 0.004;
    c.stack.scale.y = h / 0.02;
    c.stack.position.y = 0.963 + h / 2;
    c.stack.visible = c.count > 0;
  }

  function setCount(name, n) {
    for (var i = 0; i < cols.length; i++) if (cols[i].name === name) {
      cols[i].count = Math.max(0, n);
      redrawStack(cols[i]);
    }
  }

  function load(name) {
    for (var i = 0; i < cols.length; i++) if (cols[i].name === name) {
      loaded = cols[i];
      lamp.material.color.setHex(parseInt(loaded.css.slice(1), 16));
      return true;
    }
    return false;
  }

  // returns { ok, name, count } so the game can react with sound and messages
  function print(batch) {
    if (!loaded) return { ok: false, why: "noload" };
    if (batch) BATCH = batch;
    loaded.count += BATCH;
    loaded.printed += BATCH;
    redrawStack(loaded);
    return { ok: true, name: loaded.name, count: loaded.count };
  }

  function take(name, n) {
    for (var i = 0; i < cols.length; i++) if (cols[i].name === name) {
      if (cols[i].count < n) return false;
      cols[i].count -= n;
      cols[i].sold += n;
      redrawStack(cols[i]);
      return true;
    }
    return false;
  }

  function countOf(name) {
    for (var i = 0; i < cols.length; i++) if (cols[i].name === name) return cols[i].count;
    return 0;
  }

  function list() {
    return cols.map(function (c) { return { name: c.name, css: c.css, count: c.count }; });
  }

  function stats() {
    return cols.map(function (c) {
      return { name: c.name, css: c.css, count: c.count, printed: c.printed, sold: c.sold };
    });
  }

  var lampBlink = 0, lampBase = 0x333333;
  function lampOut() {
    if (!lamp) return;
    lampBlink = 6;
    lamp.material.color.setHex(0xd8352a);
  }

  function reset() {
    for (var i = 0; i < cols.length; i++) {
      cols[i].count = 0; cols[i].printed = 0; cols[i].sold = 0;
      redrawStack(cols[i]);
    }
    loaded = null;
    lampBlink = 0;
    if (lamp) lamp.material.color.setHex(0x333333);
  }

  function targets() {
    var t = [];
    for (var i = 0; i < cols.length; i++) t.push(cols[i].stack, cols[i].tray);
    t.push(printerBtn);
    for (var k = 0; k < keysList.length; k++) t.push(keysList[k]);
    return t;
  }

  return {
    init: init, print: print, take: take, countOf: countOf, list: list, stats: stats, lampOut: lampOut,
    tickLamp: function () {
      if (!lampBlink || !lamp) return;
      lampBlink--;
      if (lampBlink % 2 === 0) lamp.material.color.setHex(0xd8352a);
      else lamp.material.color.setHex(lampBase);
    },
    load: load, setCount: setCount, targets: targets, reset: reset,
    get loadedName() { return loaded ? loaded.name : null; },
    get batch() { return BATCH; }
  };
})();
