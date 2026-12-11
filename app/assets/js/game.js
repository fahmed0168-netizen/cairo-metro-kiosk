/* Game loop: the queue, the passenger at the window, printing, handing the ticket over. */
(function () {
  var M = window.METRO, N = window.NET;
  var S, R;
  var passengers = [];
  var cash = 0, served = 0, complaints = 0;
  var shiftLen = 8, shiftOver = false, summaryTimer = null;
  var printed = null;      // { dest, fare, senior }
  var ticketT = 0;
  var last = 0;
  var hud = {};
  var toastTimer = 0;
  var actionMode = "none";
  var paused = false;

  function $(id) { return document.getElementById(id); }

  function showErr(msg) {
    var e = $("err");
    e.style.display = "block";
    e.textContent += msg + "\n";
  }

  window.onerror = function (msg, src, line) {
    showErr("Error: " + msg + " @" + line);
  };

  function toast(msg) {
    var t = $("toast");
    t.textContent = msg;
    t.style.display = "block";
    toastTimer = 2.2;
  }

  function randDest() {
    var ids = Object.keys(M.stations);
    var id;
    do { id = ids[Math.floor(Math.random() * ids.length)]; } while (id === M.windowStation);
    return id;
  }

  function makePassenger(variant, z) {
    var ch = window.CHARS.make(variant);
    ch.root.position.set((Math.random() - 0.5) * 0.3, 0, z);
    ch.root.rotation.y = 0;
    ch.senior = Math.random() < 0.22;
    ch.wants = randDest();
    ch.kind = Math.random() < 0.18 ? "pass" : "single";
    ch.term = Math.random() < 0.5 ? "quarterly" : "yearly";
    ch.state = "arriving";
    ch.targetZ = -1.9;
    ch.patience = 0;
    ch.maxPatience = 52 + Math.random() * 18;
    ch.reachTimer = 0;
    S.scene.add(ch.root);
    return ch;
  }

  function queueSlots() {
    // where waiting passengers stand, from the window backwards
    return [-1.9, -2.85, -3.75, -4.6];
  }

  function fillQueue() {
    var slots = queueSlots();
    var i = 0;
    while (passengers.length < 4) {
      var p = makePassenger(Math.floor(Math.random() * 12) + passengers.length, slots[passengers.length]);
      p.slot = passengers.length;
      passengers.push(p);
    }
    for (var k = 0; k < passengers.length; k++) passengers[k].slot = k;
  }

  function front() { return passengers[0] || null; }

  function setSubtitle(ar) {
    var s = $("subtitle");
    if (!ar) { s.style.display = "none"; return; }
    s.style.display = "block";
    s.querySelector(".ar").textContent = ar;
  }

  function updateHud() {
    hud.cash.textContent = cash;
    hud.served.textContent = served;
    hud.complaints.textContent = complaints;
    hud.queue.textContent = Math.max(0, passengers.length - 1);
  }

  function setAction(mode) {
    actionMode = mode;
    var b = $("actionBtn");
    if (mode === "none") { b.style.display = "none"; return; }
    b.style.display = "block";
    if (mode === "kiosk") b.textContent = "افتح الشاشة";
    else if (mode === "hand") b.textContent = "سلّم التذكرة";
  }

  function startRequest(p) {
    var st = M.stations[p.wants];
    var seniorLine = p.senior ? " (معاش)" : "";
    if (p.kind === "pass") {
      var termAr = M.subscriptions[p.term].labelAr;
      setSubtitle("لو سمحت، عايز اشتراك " + termAr + " ومعايا الأوراق");
    } else {
      setSubtitle("لو سمحت، عايز تذكرة لـ " + st.ar + seniorLine);
    }
    p.state = "waiting";
    p.patience = 0;
    $("patience").style.display = "block";
    setAction("kiosk");
  }

  function snd(name, arg) {
    try { if (window.SFX && window.SFX[name]) window.SFX[name](arg); } catch (e) {}
  }

  function onPrintOrder(order) {
    snd("print");
    if (!front() || front().state !== "waiting") { toast("مفيش حد على الشباك"); return; }
    printed = { type: order.type || "single", dest: order.dest, fare: order.fare, term: order.term };
    ticketT = 0;
    R.ticket.visible = true;
    R.ticket.position.set(0.55, 1.135, -0.9);
    window.KIOSK.close();
    setAction("none");
    setTimeout(function () { setAction("hand"); }, 700);
    toast(order.type === "pass"
      ? ("اتعمل اشتراك " + M.subscriptions[order.term].labelAr + " · " + order.fare.price + " ج.م")
      : ("اتطبع تذكرة لـ " + M.stations[order.dest].ar + " · " + order.fare.price + " ج.م"));
  }

  function handOver() {
    var p = front();
    if (!p || !printed) return;
    p.state = "taking";
    p.reachEnd = Date.now() + 900;
    setAction("none");
    R.ticket.visible = false;
    snd("tear");
    setTimeout(function () { snd("paper"); }, 260);
  }

  function resolveTicket(p) {
    var st = M.stations[p.wants];
    var ok = printed.type === "pass"
      ? (p.kind === "pass" && p.term === printed.term)
      : (p.kind === "single" && printed.dest === p.wants);
    if (ok) {
      cash += printed.fare.price;
      served++;
      snd("sale");
      setSubtitle("شكراً");
      toast("+" + printed.fare.price + " ج.م");
    } else {
      complaints++;
      snd("complain");
      setSubtitle(printed.type === "pass"
        ? "ده مش الاشتراك اللي طلبته!"
        : "ده مش المكان اللي طلبته! طبعت تذكرة لـ " + M.stations[printed.dest].ar);
      toast("شكوى: التذكرة غلط");
    }
    printed = null;
    p.state = "leaving";
    p.targetZ = -6.5;
    updateHud();
    setTimeout(function () { setSubtitle(null); }, 1600);
    checkShiftEnd();
  }

  function updatePassengers(dt) {
    for (var i = 0; i < passengers.length; i++) {
      var p = passengers[i];
      var slot = queueSlots()[i] || -4.5;
      var moving = false;

      if (p.state === "leaving") {
        p.root.position.z -= 1.25 * dt;
        moving = true;
        if (p.root.position.z < -6.4) {
          S.scene.remove(p.root);
          passengers.splice(i, 1);
          i--;
          continue;
        }
      } else if (p.state === "arriving") {
        var dz = slot - p.root.position.z;
        if (Math.abs(dz) > 0.05) {
          p.root.position.z += Math.sign(dz) * Math.min(Math.abs(dz), 1.15 * dt);
          moving = true;
        }
        if (Math.abs(slot - p.root.position.z) <= 0.06) {
          p.root.position.z = slot;
          if (i === 0) startRequest(p); else p.state = "waiting_behind";
        }
      } else if (p.state === "waiting_behind") {
        if (i === 0) startRequest(p);
      } else if (p.state === "waiting" || p.state === "taking") {
        var dz2 = slot - p.root.position.z;
        if (Math.abs(dz2) > 0.06) {
          p.root.position.z += Math.sign(dz2) * Math.min(Math.abs(dz2), 0.7 * dt);
          moving = true;
        }
      }

      var talk = (p.state === "waiting" && i === 0) ? 1 : 0;
      var reach = 0;
      if (p.state === "taking") {
        var left = (p.reachEnd - Date.now()) / 900;
        reach = Math.min(1, Math.max(0, 1 - left));
        if (left <= 0) { resolveTicket(p); }
      }

      window.CHARS.pose(p, dt, { walk: moving ? 1 : 0, walkRate: 5.6, talk: talk, reach: reach });

      if (moving) {
        p.stepT = (p.stepT || 0) + dt;
        if (p.stepT > 0.46) { p.stepT = 0; snd("step", i !== 0); }
      } else { p.stepT = 0.2; }

      if (i === 0 && p.state === "waiting") {
        p.patience += dt;
        var frac = 1 - p.patience / p.maxPatience;
        if (frac <= 0) {
          complaints++;
          setSubtitle("أنا مستعجل، سيبك");
          toast("المسافر مشي من الطابور");
          p.state = "leaving";
          setAction("none");
          window.KIOSK.close();
          printed = null;
          R.ticket.visible = false;
          updateHud();
          setTimeout(function () { setSubtitle(null); }, 1500);
          $("patience").style.display = "none";
          checkShiftEnd();
        } else {
          var f = $("patienceFill");
          f.style.width = (frac * 100) + "%";
          f.style.background = frac > 0.45 ? "#6fd07a" : (frac > 0.2 ? "#e8c53a" : "#d8352a");
        }
      }
    }

    while (passengers.length < 4 && !shiftOver) {
      var np = makePassenger(Math.floor(Math.random() * 12), -6.2);
      np.state = "arriving";
      passengers.push(np);
    }
    for (var k = 0; k < passengers.length; k++) passengers[k].slot = k;
  }

  function animateTicket(dt) {
    if (!R.ticket.visible) return;
    ticketT += dt;
    var t = Math.min(1, ticketT / 0.7);
    R.ticket.position.z = -0.90 + t * 0.14;
    R.ticket.position.y = 1.135 + Math.sin(t * Math.PI) * 0.006;
  }

  function animateArms(dt) {
    var a = R.arms;
    var f = front();
    var reach = 0;
    if (f && f.state === "taking") reach = Math.min(1, Math.max(0, 1 - (f.reachEnd - Date.now()) / 900));
    a.right.rotation.x = 0.18 - reach * 0.55;
    a.right.position.z = -0.30 - reach * 0.16;
    a.left.rotation.x = 0.18 - reach * 0.2;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000 || 0.016));
    last = now;

    adaptQuality(dt * 1000);

    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) $("toast").style.display = "none";
    }

    var tJs = window.__perf ? performance.now() : 0;
    updatePassengers(dt);
    window.CROWD.update(dt);
    animateTicket(dt);
    animateArms(dt);
    if (window.__perf) {
      window.__perf.js += performance.now() - tJs;
      window.__perf.frames++;
      window.__perf.ms += dt * 1000;
    }

    // gentle camera life
    var t = now / 1000;
    if (!window.__noSway) {
      R.camera.position.y = 1.28 + Math.sin(t * 0.7) * 0.004;
      R.camera.rotation.y = Math.sin(t * 0.23) * 0.006;
    }

    S.renderer.render(S.scene, R.camera);
  }

  function fit() {
    var w = window.innerWidth, h = window.innerHeight;
    var c = $("gl");
    c.style.width = w + "px"; c.style.height = h + "px";
    window.SCENE.resize(w, h, scale);
    if (window.KIOSK && window.KIOSK.isOpen) window.KIOSK.resizeMap();
  }

  // adaptive render scale: start sharp, drop steps when frames are slow, floor 0.35
  var scales = [0.85, 0.7, 0.55, 0.45, 0.35];
  var scaleIdx = 0;
  var scale = scales[0];
  var frameAvg = 16, frameCount = 0;

  var crowdByScale = [10, 8, 6, 4, 2];

  function setCrowdForScale() {
    if (window.CROWD) window.CROWD.setTarget(crowdByScale[scaleIdx]);
  }

  function adaptQuality(ms) {
    frameAvg = frameAvg * 0.9 + ms * 0.1;
    frameCount++;
    if (frameCount < 45) return;
    if (frameAvg > 34 && scaleIdx < scales.length - 1) {
      scaleIdx++; scale = scales[scaleIdx]; frameCount = 0; frameAvg = 16; fit();
      setCrowdForScale();
    } else if (frameAvg < 17 && scaleIdx > 0) {
      scaleIdx--; scale = scales[scaleIdx]; frameCount = 0; frameAvg = 16; fit();
      setCrowdForScale();
    } else {
      frameCount = 0;
    }
  }

  function starsFor() {
    var total = served + complaints;
    if (total === 0) return 1;
    var acc = served / total;
    if (complaints === 0 && served >= shiftLen) return 5;
    if (acc >= 0.85) return 4;
    if (acc >= 0.7) return 3;
    if (acc >= 0.5) return 2;
    return 1;
  }

  function showSummary() {
    var total = served + complaints;
    var acc = total ? Math.round(served / total * 100) : 0;
    var stars = starsFor();
    var s = "";
    for (var i = 1; i <= 5; i++) s += (i <= stars ? "★" : "<span class='off'>★</span>");
    $("sumStars").innerHTML = s;
    $("sumServed").textContent = served;
    $("sumComplaints").textContent = complaints;
    $("sumCash").textContent = cash + " ج.م";
    $("sumAcc").textContent = acc + "%";
    var notes = {
      5: "شغل نظيف. مفيش شكاوى والفلوس مظبوطة.",
      4: "وردية حلوة. واحد أو اتنين مشيوا زعلانين.",
      3: "نص نص. تذاكر غلط كتير أو ناس مشيت.",
      2: "كانت صعبة. الطابور قفش أكتر من مرة.",
      1: "الشباك زحم عليك. جرّب تاني."
    };
    $("sumNote").textContent = notes[stars];
    snd("chime");
    $("summary").classList.add("on");
    setAction("none");
    setSubtitle(null);
    $("patience").style.display = "none";
  }

  function checkShiftEnd() {
    if (shiftOver) return;
    if (served + complaints < shiftLen) return;
    shiftOver = true;
    summaryTimer = setTimeout(showSummary, 1900);
  }

  function restartShift() {
    if (summaryTimer) { clearTimeout(summaryTimer); summaryTimer = null; }
    shiftOver = false;
    cash = 0; served = 0; complaints = 0;
    printed = null;
    R.ticket.visible = false;
    $("summary").classList.remove("on");
    $("patience").style.display = "none";
    for (var i = 0; i < passengers.length; i++) S.scene.remove(passengers[i].root);
    passengers.length = 0;
    fillQueue();
    for (var k = 0; k < passengers.length; k++) {
      passengers[k].state = "arriving";
      passengers[k].root.position.z = -6.2 - k * 0.8;
    }
    updateHud();
    toast("وردية جديدة");
  }


  // Frame-cost probe: same scene twice, once with the crowd and once without.
  function runPerf() {
    var e = $("err");
    e.style.display = "block";
    var out = "PERF ";
    function measure(label, ms, done) {
      window.__perf = { js: 0, frames: 0, ms: 0 };
      setTimeout(function () {
        var p = window.__perf;
        window.__perf = null;
        var per = p.frames ? (p.ms / p.frames) : 0;
        var js = p.frames ? (p.js / p.frames) : 0;
        out += label + " vis=" + window.CROWD.visibleCount + " total=" + per.toFixed(1) + "ms js=" + js.toFixed(2) + "ms draws="
          + (S.renderer.info.render.calls) + " tris=" + S.renderer.info.render.triangles + " | ";
        e.textContent = out;
        done();
      }, ms);
    }
    setTimeout(function () {
      measure("crowd" + window.CROWD.count, 2500, function () {
        window.CROWD.setShown(false);
        setTimeout(function () {
          measure("nocrowd", 2500, function () {
            window.CROWD.setShown(true);
            e.textContent = out + " END";
          });
        }, 800);
      });
    }, 2500);
  }

  function boot() {
    hud.cash = $("sCash"); hud.served = $("sServed");
    hud.complaints = $("sComplaints"); hud.queue = $("sQueue");

    S = window.SCENE.build($("gl"));
    R = window.SCENE.ref;

    window.KIOSK.init({ onPrint: onPrintOrder });
    window.GAME = {
      toast: toast,
      get cash() { return cash; },
      get served() { return served; },
      get complaints() { return complaints; }
    };

    fit();
    window.__noSway = !!location.hash;
    if (location.hash === "#cam") { R.camera.position.set(0.2, 2.4, 3.2); R.camera.rotation.set(-0.28, 0, 0); }
    if (location.hash === "#side") { R.camera.position.set(3.0, 1.6, -1.4); R.camera.rotation.set(-0.05, 1.35, 0); }
    if (location.hash === "#hall") { R.camera.position.set(0, 1.95, 0.75); R.camera.rotation.set(-0.14, 0, 0); }
    window.addEventListener("resize", fit);
    window.addEventListener("orientationchange", function () { setTimeout(fit, 250); });

    $("actionBtn").addEventListener("click", function () {
      if (actionMode === "kiosk") window.KIOSK.open();
      else if (actionMode === "hand") handOver();
    });

    $("sumRestart").addEventListener("click", restartShift);
    if (location.hash === "#summary") {
      cash = 1130; served = 7; complaints = 1; updateHud(); shiftOver = true; showSummary();
    }

    window.CHARS.load(function () {
      if (location.hash === "#kiosk") { setTimeout(function () { window.KIOSK.open(); }, 600); }
      if (location.hash === "#pass") { setTimeout(function () { window.KIOSK.open(); window.KIOSK.showPass(); }, 600); }
      if (location.hash === "#pass2") { setTimeout(function () {
        window.KIOSK.open(); window.KIOSK.showPass();
        var t = document.querySelector('.kpass-term[data-term="quarterly"]'); if (t) t.click();
        document.getElementById("kPassNext").click();
      }, 600); }
      if (location.hash === "#pass1b") { setTimeout(function () {
        window.KIOSK.open(); window.KIOSK.showPass();
        var t = document.querySelector('.kpass-term[data-term="yearly"]'); if (t) t.click();
      }, 600); }
      if (location.hash === "#pass3") { setTimeout(function () {
        window.KIOSK.open(); window.KIOSK.showPass();
        var t = document.querySelector('.kpass-term[data-term="yearly"]'); if (t) t.click();
        document.getElementById("kPassNext").click();
        var d = document.querySelectorAll(".kpass-doc"); for (var i = 0; i < d.length; i++) d[i].click();
      }, 600); }
      if (location.hash === "#autoPass") {
        setTimeout(function () {
          var p = front();
          if (p) { p.kind = "pass"; p.term = "quarterly"; startRequest(p); }
          window.KIOSK.open(); window.KIOSK.showPass();
        }, 700);
        setTimeout(function () {
          var terms = document.querySelectorAll(".kpass-term");
          for (var i = 0; i < terms.length; i++) if (terms[i].getAttribute("data-term") === "quarterly") terms[i].click();
          document.getElementById("kPassNext").click();
        }, 1300);
        setTimeout(function () {
          var docs = document.querySelectorAll(".kpass-doc");
          for (var d = 0; d < docs.length; d++) docs[d].click();
          document.getElementById("kPassNext").click();
        }, 1800);
        setTimeout(function () { if (actionMode === "hand") handOver(); }, 3200);
        setTimeout(function () {
          var e = $("err"); e.style.display = "block";
          var iss = document.getElementById("kPassIssue");
          e.textContent = "PASS AUTO cash=" + cash + " served=" + served + " complaints=" + complaints
            + " mode=" + actionMode + " printed=" + (printed ? printed.type : "null")
            + " kopen=" + document.getElementById("kiosk").classList.contains("on")
            + " issueDisabled=" + (iss ? iss.disabled : "na")
            + " docs=" + document.querySelectorAll(".kpass-doc.on, .kpass-doc.sel").length
            + " fstate=" + (front() ? front().state : "none")
            + " fkind=" + (front() ? front().kind : "none");
        }, 7000);
      }
      if (location.hash === "#auto" || location.hash === "#autoWrong") {
        setTimeout(function () { window.KIOSK.open(); }, 600);
        setTimeout(function () {
          var want = front() ? front().wants : M.windowStation;
          var ids = Object.keys(M.stations);
          var pick = location.hash === "#autoWrong" ? ids[3] : want;
          window.KIOSK.setDestination(pick);
        }, 1200);
        setTimeout(function () { document.getElementById("kPrint").click(); }, 1800);
        setTimeout(function () { if (actionMode === "hand") handOver(); }, 3000);

      }
      window.CROWD.init(S.scene);
      window.CROWD.setTarget(crowdByScale[scaleIdx]);
      if (location.hash === "#perf") runPerf();
      $("boot").style.display = "none";
      fillQueue();
      updateHud();
      window.KIOSK.drawScreen();

      last = performance.now();
      requestAnimationFrame(frame);
    }, function (e) {
      showErr("Character load failed: " + e);
      $("boot").textContent = "مش قادر يحمّل الشخصيات.";
    });
  }

  if (document.readyState === "complete" || document.readyState === "interactive") setTimeout(boot, 0);
  else document.addEventListener("DOMContentLoaded", boot);
})();
