/* The ticket window: room, counter, glass, monitor, ticket rolls, printer, queue area. */
window.SCENE = (function () {
  var S = {};

  function canvasTex(w, h, draw) {
    var c = document.createElement("canvas");
    c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    var t = new THREE.CanvasTexture(c);
    t.anisotropy = 1;
    return t;
  }

  function graniteTex() {
    return canvasTex(128, 128, function (g, w, h) {
      g.fillStyle = "#8a7768"; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 2600; i++) {
        var v = 90 + Math.random() * 110;
        g.fillStyle = "rgba(" + (v + 20) + "," + (v + 6) + "," + (v - 8) + ",0.55)";
        g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
      }
    });
  }

  function floorTex() {
    return canvasTex(128, 128, function (g, w, h) {
      g.fillStyle = "#8d8a82"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#7d7a72";
      for (var y = 0; y < h; y += 32) for (var x = 0; x < w; x += 32) {
        if (((x / 32) + (y / 32)) % 2 === 0) g.fillRect(x, y, 32, 32);
      }
      g.strokeStyle = "rgba(40,40,40,0.35)"; g.lineWidth = 1;
      for (var i = 0; i <= w; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
    });
  }

  function wallTex() {
    return canvasTex(64, 64, function (g, w, h) {
      g.fillStyle = "#d9d2c4"; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 500; i++) {
        g.fillStyle = "rgba(150,140,125," + (0.04 + Math.random() * 0.06) + ")";
        g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
    });
  }

  function paperTex() {
    return canvasTex(64, 32, function (g, w, h) {
      g.fillStyle = "#e8c53a"; g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(0,0,0,0.18)";
      for (var y = 6; y < h; y += 7) g.fillRect(4, y, w - 8, 1);
    });
  }

  function box(w, h, d, mat, x, y, z) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    return m;
  }

  function build(canvas) {
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x1a1a1e);
    S.renderer = renderer;

    var scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x2a2a2e, 6, 18);
    S.scene = scene;

    var cam = new THREE.PerspectiveCamera(58, 16 / 9, 0.05, 40);
    cam.position.set(0, 1.40, 0.58);
    cam.rotation.set(-0.10, 0, 0);
    S.camera = cam;

    var matWall = new THREE.MeshLambertMaterial({ map: wallTex() });
    var matFloor = new THREE.MeshLambertMaterial({ map: floorTex() });
    var matGranite = new THREE.MeshLambertMaterial({ map: graniteTex() });
    var matWood = new THREE.MeshLambertMaterial({ color: 0x6d4c33 });
    var matDark = new THREE.MeshLambertMaterial({ color: 0x22242a });
    var matMetal = new THREE.MeshLambertMaterial({ color: 0x9aa0a6 });
    var matPaper = new THREE.MeshLambertMaterial({ map: paperTex() });

    // floor and ceiling
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), matFloor);
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    var ceil = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshLambertMaterial({ color: 0xbfb9ad }));
    ceil.rotation.x = Math.PI / 2; ceil.position.y = 3.2;
    scene.add(ceil);

    // back wall behind the player, and the far wall the passengers come from
    var wallBack = box(24, 3.4, 0.2, matWall, 0, 1.7, 2.2); scene.add(wallBack);
    var wallFar = box(24, 3.4, 0.2, matWall, 0, 1.7, -9.5); scene.add(wallFar);
    var wallL = box(0.2, 3.4, 14, matWall, -6.5, 1.7, -3.6); scene.add(wallL);
    var wallR = box(0.2, 3.4, 14, matWall, 6.5, 1.7, -3.6); scene.add(wallR);

    // fluorescent tube over the counter
    var tube = box(1.6, 0.08, 0.14, new THREE.MeshBasicMaterial({ color: 0xfff6e0 }), 0, 3.05, -1.1);
    scene.add(tube);

    // ---- counter ----
    var counterTop = box(3.4, 0.09, 0.72, matGranite, 0, 0.95, -0.9);
    scene.add(counterTop);
    var counterFront = box(3.4, 0.95, 0.1, matWood, 0, 0.47, -1.2);
    scene.add(counterFront);
    var counterSideL = box(0.1, 0.95, 0.72, matWood, -1.7, 0.47, -0.9);
    var counterSideR = box(0.1, 0.95, 0.72, matWood, 1.7, 0.47, -0.9);
    scene.add(counterSideL); scene.add(counterSideR);

    // ---- glass partition with a serving gap ----
    var glassMat = new THREE.MeshLambertMaterial({ color: 0xbdd3d8, transparent: true, opacity: 0.28, depthWrite: false });
    var glassH = 0.95, glassY = 0.95 + glassH / 2, glassZ = -0.62;
    scene.add(box(1.05, glassH, 0.03, glassMat, -1.05, glassY, glassZ));
    scene.add(box(1.05, glassH, 0.03, glassMat, 1.05, glassY, glassZ));
    scene.add(box(0.95, 0.34, 0.03, glassMat, 0, glassY + 0.30, glassZ)); // above the opening
    var frameMat = new THREE.MeshLambertMaterial({ color: 0x8a8f96 });
    scene.add(box(3.4, 0.06, 0.06, frameMat, 0, 0.95, glassZ));
    scene.add(box(3.4, 0.06, 0.06, frameMat, 0, 1.9, glassZ));
    // vertical bars, like the kiosk in the photo
    for (var bx = -1.5; bx <= 1.5001; bx += 0.25) {
      if (Math.abs(bx) < 0.42) continue;
      scene.add(box(0.025, glassH, 0.025, frameMat, bx, glassY, glassZ + 0.02));
    }
    // the serving tray in the gap
    scene.add(box(0.62, 0.03, 0.26, matMetal, 0, 0.965, glassZ - 0.06));

    // invisible pick plane over the glass: tapping the window opens it
    var openPick = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.95), new THREE.MeshBasicMaterial({ visible: false }));
    openPick.position.set(0, 1.42, glassZ + 0.05);
    scene.add(openPick);
    S.openPick = openPick;

    // ---- monitor ----
    var screenCanvas = document.createElement("canvas");
    screenCanvas.width = 256; screenCanvas.height = 160;
    S.screenCanvas = screenCanvas;
    S.screenCtx = screenCanvas.getContext("2d");
    var screenTex = new THREE.CanvasTexture(screenCanvas);
    screenTex.minFilter = THREE.LinearFilter;
    S.screenTex = screenTex;

    var monitor = new THREE.Group();
    monitor.add(box(0.52, 0.34, 0.03, matDark, 0, 0, 0));
    var screen = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.28), new THREE.MeshBasicMaterial({ map: screenTex }));
    screen.position.set(0, 0.005, 0.017);
    monitor.add(screen);
    var stand = box(0.06, 0.12, 0.06, matDark, 0, -0.2, -0.02);
    monitor.add(stand);
    monitor.position.set(-0.62, 1.16, -0.82);
    monitor.rotation.set(-0.12, 0.22, 0);
    scene.add(monitor);
    S.monitor = monitor;
    S.screenMesh = screen;

    // ---- keyboard, rolls, printer ----
    var kb = box(0.42, 0.03, 0.15, new THREE.MeshLambertMaterial({ color: 0x2b2b30 }), 0.28, 1.0, -0.72);
    kb.rotation.x = -0.06;
    scene.add(kb);
    for (var i = 0; i < 3; i++) {
      var roll = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 14), matPaper);
      roll.position.set(0.98 - i * 0.02, 1.0 + i * 0.05, -0.86 + i * 0.03);
      scene.add(roll);
    }
    var printer = box(0.34, 0.16, 0.26, new THREE.MeshLambertMaterial({ color: 0x3a3f45 }), 0.55, 1.06, -0.98);
    scene.add(printer);
    var slot = box(0.24, 0.012, 0.02, new THREE.MeshBasicMaterial({ color: 0x101014 }), 0.55, 1.12, -0.85);
    scene.add(slot);

    // a ticket that slides out of the printer, with the fare printed on its face
    var tCan = document.createElement("canvas");
    tCan.width = 256; tCan.height = 144;
    var tTex = new THREE.CanvasTexture(tCan);
    tTex.minFilter = THREE.LinearFilter;
    var ticket = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.09), new THREE.MeshLambertMaterial({ map: tTex }));
    ticket.rotation.x = -Math.PI / 2;
    ticket.position.set(0.55, 1.135, -0.90);
    ticket.visible = false;
    scene.add(ticket);
    S.ticket = ticket;
    S.setTicketFace = function (info) {
      var g = tCan.getContext("2d"), w = tCan.width, h = tCan.height;
      g.fillStyle = info.paper || "#e8c53a"; g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(0,0,0,0.10)";
      for (var y = 20; y < h; y += 22) g.fillRect(0, y, w, 1);
      g.fillStyle = "#1b1f27";
      g.textAlign = "center";
      g.font = "bold 30px sans-serif";
      g.fillText("مترو القاهرة", w / 2, 40);
      g.font = "bold 28px sans-serif";
      g.fillText(info.dest || "", w / 2, 82);
      g.font = "bold 34px sans-serif";
      g.fillText(String(info.price) + " ج.م" + (info.senior ? " · معاش" : ""), w / 2, 126);
      tTex.needsUpdate = true;
    };

    // ---- the hall the passengers stand in ----
    var pillarMat = new THREE.MeshLambertMaterial({ color: 0xc9c2b4 });
    for (var p = -1; p <= 1; p += 2) {
      scene.add(box(0.3, 3.2, 0.3, pillarMat, p * 2.6, 1.6, -3.4));
    }
    // poster of the network on the far wall
    var posterCanvas = document.createElement("canvas");
    posterCanvas.width = 128; posterCanvas.height = 96;
    var pg = posterCanvas.getContext("2d");
    pg.fillStyle = "#f2efe6"; pg.fillRect(0, 0, 128, 96);
    pg.strokeStyle = "#2f6fb0"; pg.lineWidth = 3; pg.beginPath(); pg.moveTo(40, 10); pg.lineTo(40, 86); pg.stroke();
    pg.strokeStyle = "#a8324a"; pg.beginPath(); pg.moveTo(14, 18); pg.lineTo(60, 18); pg.lineTo(60, 60); pg.stroke();
    pg.strokeStyle = "#3f8f4a"; pg.beginPath(); pg.moveTo(14, 78); pg.lineTo(96, 78); pg.stroke();
    pg.fillStyle = "#333"; pg.font = "bold 10px sans-serif"; pg.fillText("مترو القاهرة", 12, 92);
    var posterTex = new THREE.CanvasTexture(posterCanvas);
    var poster = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.1), new THREE.MeshLambertMaterial({ map: posterTex }));
    poster.position.set(0, 2.0, -9.38);
    scene.add(poster);

    // ---- lights: two only, no shadows ----
    scene.add(new THREE.AmbientLight(0xffffff, 0.30));
    var hemi = new THREE.HemisphereLight(0xfff4e0, 0x4a4640, 0.85);
    scene.add(hemi);
    var dir = new THREE.DirectionalLight(0xfff0d8, 0.55);
    dir.position.set(-2.5, 4.5, -1.5);
    scene.add(dir);
    var lamp = new THREE.PointLight(0xfff2d0, 0.5, 6);
    lamp.position.set(0, 2.6, -1.1);
    scene.add(lamp);

    // ---- the clerk's own forearms, seen from the player's eyes ----
    var skinMat = new THREE.MeshLambertMaterial({ color: 0xc99a72 });
    var sleeveMat = new THREE.MeshLambertMaterial({ color: 0x35566f });
    var arms = new THREE.Group();
    var armL = new THREE.Group(), armR = new THREE.Group();
    function forearm(sign) {
      var g = new THREE.Group();
      var sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.34), sleeveMat);
      sleeve.position.set(0, 0, -0.17);
      var hand = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.075, 0.19), skinMat);
      hand.position.set(0, -0.005, -0.44);
      g.add(sleeve); g.add(hand);
      g.position.set(sign * 0.30, -0.34, -0.42);
      g.rotation.set(0.18, sign * -0.16, 0);
      return g;
    }
    armL.add(forearm(-1));
    armR.add(forearm(1));
    arms.add(armL); arms.add(armR);
    cam.add(arms);
    S.arms = { group: arms, left: armL, right: armR };

    S.mats = { wall: matWall, floor: matFloor, granite: matGranite, paper: matPaper, metal: matMetal };
    return S;
  }

  function resize(w, h, scale) {
    var rw = Math.max(320, Math.round(w * scale));
    var rh = Math.max(180, Math.round(h * scale));
    S.renderer.setSize(rw, rh, false);
    S.camera.aspect = w / h;
    S.camera.updateProjectionMatrix();
  }

  return { build: build, resize: resize, ref: S };
})();
