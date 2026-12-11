/* Game loop: the queue, the passenger at the window, printing, handing the ticket over. */
(function () {
  var M = window.METRO, N = window.NET;
  var S, R;
  var passengers = [];
  var cash = 0, served = 0, complaints = 0;
  var shiftLen = 9999, shiftOver = false, summaryTimer = null;
  var outAt = {};   // colour -> clock time its stack ran dry
  // ---- pacing: change these two numbers to make the shift easier or harder ----
  var PATIENCE_WINDOW = 25;    // seconds the passenger at the window waits
  var PATIENCE_QUEUE = 35;     // seconds the ones behind him wait
  var ARRIVAL_SECONDS = 4.5;   // one new passenger walks in this often
  var QUEUE_MAX = 4;           // people in the queue at once
  var spawnTimer = 0;
  var printed = null;      // { dest, fare, senior }
  var ticketT = 0;
  var last = 0;
  var hud = {};
  var toastTimer = 0;
  var actionMode = "none";
  // the day: window opens 5:15, shuts 23:15, one real second is 1.5 game minutes
  var PHASE = "pre";
  var MIN_PER_SEC = 1.5;
  var OPEN_MIN = 5 * 60 + 15;
  var CLOSE_MIN = 23 * 60 + 15;
  var clockMin = 5 * 60;
  var colorAr = { yellow: "أصفر", green: "أخضر", mauve: "موف", red: "أحمر" };
  var changeFault = 0;   // how far off the change was on the last hand-over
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

  // Characters are expensive to build (a skinned clone plus a new material), so a
  // passenger who leaves goes back into the pool instead of being thrown away.
  // A long day would otherwise clone a new model every few seconds.
  var charPool = [];

  function acquireChar(variant) {
    var ch = charPool.pop();
    if (!ch) ch = window.CHARS.make(variant);
    ch.root.visible = true;
    ch.walkW = 0; ch.talkW = 0; ch.reachW = 0;
    ch.root.position.set(0, 0, -6.2);
    ch.root.rotation.set(0, 0, 0);
    return ch;
  }

  function releaseChar(ch) {
    S.scene.remove(ch.root);
    if (charPool.length < 8) charPool.push(ch);
  }

  function makePassenger(variant, z) {
    var ch = acquireChar(variant);
    ch.root.position.set((Math.random() - 0.5) * 0.3, 0, z);
    ch.root.rotation.y = 0;
    ch.senior = Math.random() < 0.22;
    ch.wants = randDest();
    ch.kind = Math.random() < 0.18 ? "pass" : "single";
    ch.term = Math.random() < 0.5 ? "quarterly" : "yearly";
    ch.state = "arriving";
    ch.targetZ = -1.9;
    ch.patience = 0;
    ch.maxPatience = PATIENCE_WINDOW;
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

  function renderChips() {
    var el = $("stockChips");
    if (!el || !window.STOCK) return;
    var rows = window.STOCK.list(), html = "";
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      html += '<span class="chip' + (r.count ? '' : ' out') + '"><i style="background:' + r.css + '"></i>'
        + (r.count ? r.count : "خلص") + '</span>';
    }
    el.innerHTML = html;
  }

  function updateHud() {
    hud.cash.textContent = cash;
    hud.served.textContent = served;
    hud.complaints.textContent = complaints;
    hud.queue.textContent = Math.max(0, passengers.length - 1);
    renderChips();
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
    if (!front() || front().state !== "waiting") { toast("مفيش حد على الشباك"); return; }
    var cname = order.fare.tier ? order.fare.tier.name : order.fare.name;
    if (order.type !== "pass") {
      if (!cname || !window.STOCK.countOf(cname)) {
        snd("complain");
        toast("خلص " + (colorAr[cname] || "الورق") + ". اطبع تذاكر الأول");
        window.STOCK.lampOut();
        return;
      }
      window.STOCK.take(cname, 1);
      if (!window.STOCK.countOf(cname) && !outAt[cname]) outAt[cname] = fmtClock(clockMin);
      updateHud();
    }
    snd("print");
    printed = { type: order.type || "single", dest: order.dest, fare: order.fare, term: order.term };
    if (R.setTicketFace) {
      R.setTicketFace({
        dest: order.type === "pass" ? M.subscriptions[order.term].labelAr : M.stations[order.dest].ar,
        price: order.fare.price,
        senior: !!order.fare.senior,
        paper: order.fare.tier ? order.fare.tier.paper : "#dfe3e8"
      });
    }
    ticketT = 0;
    R.ticket.visible = true;
    R.ticket.position.set(0.55, 1.135, -0.9);
    window.KIOSK.close();
    setAction("none");
    setTimeout(function () { setAction("hand"); }, 700);
    var sale = window.CASH.newSale(order.fare.price, window.__forceChange);
    if (sale.owed > 0) {
      showChange(sale.owed);
      setTimeout(function () { toast("المسافر معاه " + sale.note + " ج.م. الباقي " + sale.owed); }, 900);
    }
    toast(order.type === "pass"
      ? ("اتعمل اشتراك " + M.subscriptions[order.term].labelAr + " · " + order.fare.price + " ج.م")
      : ("اتطبع تذكرة لـ " + M.stations[order.dest].ar + " · " + order.fare.price + " ج.م"));
  }

  function showChange(v) {
    var pill = $("changePill");
    if (!pill) return;
    if (v > 0) { pill.style.display = "block"; $("sChange").textContent = v; }
    else { pill.style.display = "none"; }
  }

  function handOver() {
    var p = front();
    if (!p || !printed) return;
    if (window.CASH.active) {
      var r = window.CASH.handBack();
      changeFault = r.diff;
      showChange(0);
      updateHud();
    }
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
    var cashBad = 0;
    if (ok && changeFault !== 0) { ok = false; cashBad = changeFault; }
    changeFault = 0;
    if (ok) {
      cash += printed.fare.price;
      served++;
      snd("sale");
      setSubtitle("شكراً");
      toast("+" + printed.fare.price + " ج.م");
    } else {
      complaints++;
      snd("complain");
      if (cashBad) {
        setSubtitle(cashBad < 0
          ? ("الباقي ناقص " + (-cashBad) + " ج.م!")
          : ("إنت أديتني " + cashBad + " ج.م زيادة!"));
        toast(cashBad < 0 ? ("شكوى: الباقي ناقص " + (-cashBad) + " ج.م") : ("شكوى: الباقي غلط"));
      } else {
        setSubtitle(printed.type === "pass"
          ? "ده مش الاشتراك اللي طلبته!"
          : "ده مش المكان اللي طلبته! طبعت تذكرة لـ " + M.stations[printed.dest].ar);
        toast("شكوى: التذكرة غلط");
      }
    }
    printed = null;
    p.state = "leaving";
    p.targetZ = -6.5;
    updateHud();
    setTimeout(function () { setSubtitle(null); }, 1600);
    checkShiftEnd();
  }

  function updatePassengers(dt) {
    if (PHASE === "pre") return;
    for (var i = 0; i < passengers.length; i++) {
      var p = passengers[i];
      var slot = queueSlots()[i] || -4.5;
      var moving = false;

      if (p.state === "leaving") {
        p.root.position.z -= 1.25 * dt;
        moving = true;
        if (p.root.position.z < -6.4) {
          releaseChar(p);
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
        var lim = (i === 0) ? PATIENCE_WINDOW : PATIENCE_QUEUE;
        var frac = 1 - p.patience / lim;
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

    spawnTimer = Math.min(spawnTimer + dt, ARRIVAL_SECONDS);
    while (passengers.length < QUEUE_MAX && !shiftOver && spawnTimer >= ARRIVAL_SECONDS) {
      spawnTimer -= ARRIVAL_SECONDS;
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
    var grow = 1 + 1.3 * t;          // larger while it is in his hand
    R.ticket.scale.set(grow, grow, 1);
    // tip it up so the fare faces him instead of lying flat on the counter
    R.ticket.rotation.x = -Math.PI / 2 + t * 1.05;
    R.ticket.position.y = 1.135 + t * 0.10;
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
    updateClock(dt);
    updatePassengers(dt);
    window.CROWD.update(dt);
    animateTicket(dt);
    animateArms(dt);
    window.STOCK.tickLamp();
    if (window.__drive) window.__drive();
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
    var expected = window.CASH.floatTotal + window.CASH.moneyIn;
    var actual = window.CASH.drawerTotal;
    var diff = expected - actual;
    $("tDrawer").textContent = actual + " ج.م";
    $("tExpect").textContent = expected + " ج.م";
    var short = $("tShort"), lost = $("tLost");
    short.className = "t-warn";
    if (diff > 0) short.textContent = "ناقص " + diff + " ج.م من الدرج";
    else if (diff < 0) short.textContent = "زيادة " + (-diff) + " ج.م في الدرج";
    else { short.className = "t-warn ok"; short.textContent = "الدرج مظبوط زي ما هو"; }
    short.style.display = "block";
    if (window.CASH.lost > 0) {
      lost.textContent = "سايب " + window.CASH.lost + " ج.م على الشباك ومش في الدرج";
      lost.style.display = "block";
    } else lost.style.display = "none";

    var rows = window.STOCK.stats(), html = "";
    for (var ri = 0; ri < rows.length; ri++) {
      var r = rows[ri];
      html += '<div class="t-row"><span><i class="sw" style="background:' + r.css + '"></i>' + colorAr[r.name] +
        '</span><b>اتباع ' + r.sold + ' · فاضل ' + r.count + '</b></div>';
      if (outAt[r.name]) html += '<div class="t-warn" style="display:block">خلص ' + colorAr[r.name] + ' الساعة ' + outAt[r.name] + '</div>';
    }
    $("tStock").innerHTML = html;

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
    changeFault = 0;
    printed = null;
    outAt = {};
    clockMin = 5 * 60;
    PHASE = "pre";
    window.CASH.reset();
    window.STOCK.reset();
    showChange(0);
    $("pre").classList.add("on");
    $("actionBtn").style.display = "none";
    renderPreRows();
    updateClock(0);
    updateHud();
    printed = null;
    R.ticket.visible = false;
    $("summary").classList.remove("on");
    $("patience").style.display = "none";
    for (var i = 0; i < passengers.length; i++) releaseChar(passengers[i]);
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


  function fmtClock(min) {
    var h = Math.floor(min / 60) % 24, m = Math.floor(min % 60);
    var hh = ((h + 11) % 12) + 1;
    return hh + ":" + (m < 10 ? "0" + m : m) + (h < 12 ? " ص" : " م");
  }

  function renderPreRows() {
    var rows = window.STOCK.list(), html = "";
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var on = window.STOCK.loadedName === r.name ? " loaded" : "";
      html += '<div class="pre-row' + on + '"><span class="sw" style="background:' + r.css + '"></span>'
        + '<span class="nm">' + colorAr[r.name] + '</span><span class="ct">' + r.count + '</span></div>';
    }
    $("preRows").innerHTML = html;
  }

  function doLoad(i) {
    var rows = window.STOCK.list();
    if (!rows[i]) return;
    window.STOCK.load(rows[i].name);
    snd("paper");
    toast("الطابعة محمّلة " + colorAr[rows[i].name]);
    renderPreRows();
  }

  function doPrint(batch) {
    var r = window.STOCK.print(batch);
    if (!r.ok) { toast("حمّل لون في الطابعة الأول"); snd("complain"); return; }
    snd("print");
    toast("طبع " + window.STOCK.batch + " تذكرة " + colorAr[r.name]);
    renderPreRows();
  }

  function totalStock() {
    var rows = window.STOCK.list(), n = 0;
    for (var i = 0; i < rows.length; i++) n += rows[i].count;
    return n;
  }

  function openWindow() {
    if (PHASE !== "pre") return;
    if (!totalStock()) { toast("مفيش تذاكر. اطبع الأول"); snd("complain"); return; }
    PHASE = "day";
    clockMin = OPEN_MIN;
    toastTimer = 0;
    var tt = $("toast"); if (tt) { tt.style.display = "none"; tt.textContent = ""; }
    $("pre").classList.remove("on");
    window.CROWD.setTarget(crowdByScale[scaleIdx]);
    snd("chime");
    fillQueue();
    updateHud();
  }

  function updateClock(dt) {
    if (PHASE === "day") {
      clockMin += dt * MIN_PER_SEC;
      if (clockMin >= CLOSE_MIN) {
        clockMin = CLOSE_MIN;
        PHASE = "closing";
        shiftOver = true;
        toast("قفلنا. الشباك اتقفل الساعة 11:15");
        summaryTimer = setTimeout(showSummary, 2600);
      }
    }
    var el = $("sClock");
    if (el) el.textContent = fmtClock(clockMin);
    var pc = $("preClock");
    if (pc) pc.textContent = fmtClock(clockMin);
  }

  function tap3d(obj) {
    if (!obj) return;
    var c = $("gl"), r = c.getBoundingClientRect();
    var v = obj.getWorldPosition(new THREE.Vector3()).project(R.camera);
    var x = r.left + (v.x + 1) / 2 * r.width;
    var y = r.top + (1 - v.y) / 2 * r.height;
    var e = new PointerEvent("pointerdown", { clientX: x, clientY: y, bubbles: true });
    c.dispatchEvent(e);
  }

  function onCashEvent(ev) {
    if (ev.ev === "tookNote") { snd("paper"); toast("خدت " + ev.amount + " ج.م"); }
    else if (ev.ev === "drawerOpen") { snd("drawer"); }
    else if (ev.ev === "drawerShut") { snd("drawer"); }
    else if (ev.ev === "took") {
      snd("coin");
      showChange(Math.max(0, ev.left));
      toast("طلعت " + ev.value + " ج.م");
    } else if (ev.ev === "needOpen") { toast("افتح الدرج الأول"); }
    else if (ev.ev === "empty") { toast("مفيش فكة " + ev.value + " في الدرج"); snd("complain"); }
  }

  var _ray = null, _ndc = null;

  function onTap(e) {
    if (PHASE === "closing") return;
    if (!_ray) { _ray = new THREE.Raycaster(); _ndc = new THREE.Vector2(); }
    var c = $("gl"), r = c.getBoundingClientRect();
    _ndc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    _ndc.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    _ray.setFromCamera(_ndc, R.camera);
    var cashHits = _ray.intersectObjects(window.CASH.targets(), false);
    if (cashHits.length) {
      var ev = window.CASH.tap(cashHits[0].object);
      if (ev) onCashEvent(ev);
      return;
    }
    var hits = _ray.intersectObjects(window.STOCK.targets(), false);
    if (hits.length) {
      var o = hits[0].object;
      if (o.userData.batchKey) { doPrint(o.userData.batchKey); return; }
      if (o.userData.printKey) { doPrint(); return; }
      if (o.userData.stockIndex !== undefined) { doLoad(o.userData.stockIndex); return; }
    }
    if (PHASE === "pre" && R.openPick && _ray.intersectObject(R.openPick, false).length) openWindow();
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
      get complaints() { return complaints; },
      get seniorNow() { return !!(front() && front().senior); }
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
      window.STOCK.init(S.scene, M.fares);
      window.CASH.init(S.scene);
      window.CROWD.init(S.scene);
      window.CROWD.setTarget(0);
      if (location.hash === "#pre2") {
        setTimeout(function () {
          var rows = window.STOCK.list();
          for (var i = 0; i < rows.length; i++) { doLoad(i); doPrint(); }
        }, 800);
      }
      if (location.hash === "#pre3") {
        setTimeout(function () {
          var rows = window.STOCK.list();
          for (var i = 0; i < rows.length; i++) { doLoad(i); doPrint(); }
          openWindow();
        }, 800);
      }
      if (location.hash === "#chg" || location.hash === "#chgWrong") {
        var wrong = location.hash === "#chgWrong";
        window.__forceChange = true;
        setTimeout(function () {
          var rows = window.STOCK.list();
          for (var i = 0; i < rows.length; i++) { doLoad(i); doPrint(); }
          openWindow();
        }, 700);
        setTimeout(function () { window.KIOSK.open(); }, 1400);
        setTimeout(function () {
          window.KIOSK.setDestination(front() ? front().wants : M.windowStation);
        }, 2000);
        setTimeout(function () { document.getElementById("kPrint").click(); }, 2500);
        setTimeout(function () {
          tap3d(window.CASH.noteMesh);
          setTimeout(function () { tap3d(window.CASH.drawerBox); }, 350);
          setTimeout(function () {
            (function step() {
              var left = window.CASH.owed - window.CASH.taken;
              if (wrong && left <= 0 && window.CASH.taken === window.CASH.owed) {
                var cs0 = window.CASH.comps;
                for (var j = 0; j < cs0.length; j++) if (cs0[j].userData.noteValue === 5) { tap3d(cs0[j]); break; }
                setTimeout(function () { handOver(); }, 300);
                return;
              }
              if (left <= 0) { handOver(); return; }
              var v = left >= 20 ? 20 : left >= 10 ? 10 : left >= 5 ? 5 : 1;
              var cs = window.CASH.comps, pick = null;
              for (var i = 0; i < cs.length; i++) if (cs[i].userData.noteValue === v) pick = cs[i];
              if (pick) tap3d(pick);
              setTimeout(step, 200);
            })();
          }, 700);
        }, 4200);
      }
      if (location.hash === "#empty") {
        setTimeout(function () {
          var rows = window.STOCK.list();
          for (var i = 0; i < rows.length; i++) if (rows[i].name === "red") doLoad(i);
          doPrint(20);
          openWindow();
          function printKey() {
            var t = window.STOCK.targets();
            for (var j = 0; j < t.length; j++) if (t[j].userData && t[j].userData.printKey) return t[j];
            return null;
          }
          var f = 0, phase = 0, printed = 0;
          window.__drive = function () {
            f++;
            if (phase === 0) { if (f > 20) { phase = 1; f = 0; } return; }
            if (phase === 1) {
              var p = front();
              if (!p || p.state !== "waiting") { f = 0; return; }
              if (!window.STOCK.countOf("red")) {
                window.KIOSK.open();
                window.KIOSK.setDestination("helwan");
                document.getElementById("kPrint").click();
                setTimeout(function () { window.KIOSK.close(); }, 500);
                phase = 4; f = 0; return;
              }
              window.KIOSK.open();
              window.KIOSK.setDestination("helwan");
              document.getElementById("kPrint").click();
              printed++;
              phase = 2; f = 0; return;
            }
            if (phase === 2) { if (f > 14) { if (actionMode === "hand") handOver(); phase = 3; f = 0; } return; }
            if (phase === 3) { if (f > 45) { phase = 1; f = 0; } return; }
            if (phase === 4) { if (f > 100) { phase = 1; f = 0; } return; }
          };
        }, 700);
      }
      if (location.hash === "#tally") {
        setTimeout(function () {
          var rows = window.STOCK.list();
          for (var i = 0; i < rows.length; i++) { doLoad(i); doPrint(); }
          openWindow();
        }, 700);
        function sale(opts) {
          opts = opts || {};
          window.__forceChange = opts.forceChange !== false;
          if (actionMode !== "kiosk") window.KIOSK.open();
          window.KIOSK.setDestination(front() ? front().wants : M.windowStation);
          setTimeout(function () { document.getElementById("kPrint").click(); }, 400);
          if (opts.leaveNote) { setTimeout(function () { handOver(); }, 1200); return; }
          setTimeout(function () {
            tap3d(window.CASH.noteMesh);
            setTimeout(function () { tap3d(window.CASH.drawerBox); }, 300);
            setTimeout(function () {
              (function step() {
                var left = window.CASH.owed - window.CASH.taken;
                if (left <= 0) { handOver(); return; }
                var v = left >= 20 ? 20 : left >= 10 ? 10 : left >= 5 ? 5 : 1;
                var cs = window.CASH.comps, pick = null;
                for (var i = 0; i < cs.length; i++) if (cs[i].userData.noteValue === v) pick = cs[i];
                if (pick) tap3d(pick);
                setTimeout(step, 180);
              })();
            }, 600);
          }, 1400);
        }
        setTimeout(function () { sale({}); }, 1600);
        setTimeout(function () { sale({}); }, 6200);
        setTimeout(function () { sale({ leaveNote: true }); }, 10800);
        setTimeout(function () {
          clockMin = CLOSE_MIN; PHASE = "closing";
          $("pre").classList.remove("on");
          showSummary();
        }, 14200);
      }
      if (location.hash === "#senior") {
        setTimeout(function () {
          var rows = window.STOCK.list();
          for (var i = 0; i < rows.length; i++) { doLoad(i); doPrint(); }
          openWindow();
        }, 700);
        setTimeout(function () {
          var p = front();
          if (p) p.senior = true;
          window.__forceChange = true;
          window.KIOSK.open();
          window.KIOSK.setDestination(p && p.wants ? p.wants : "helwan");
          setTimeout(function () { document.getElementById("kPrint").click(); }, 500);
          setTimeout(function () {
            tap3d(window.CASH.noteMesh);
            setTimeout(function () { tap3d(window.CASH.drawerBox); }, 300);
            setTimeout(function () {
              (function step() {
                var left = window.CASH.owed - window.CASH.taken;
                if (left <= 0) { handOver(); return; }
                var v = left >= 20 ? 20 : left >= 10 ? 10 : left >= 5 ? 5 : 1;
                var cs = window.CASH.comps, pick = null;
                for (var i = 0; i < cs.length; i++) if (cs[i].userData.noteValue === v) pick = cs[i];
                if (pick) tap3d(pick);
                setTimeout(step, 180);
              })();
            }, 600);
          }, 1900);
          setTimeout(function () {
            clockMin = CLOSE_MIN; PHASE = "closing";
            $("pre").classList.remove("on");
            showSummary();
          }, 5200);
        }, 1600);
      }
      if (location.hash === "#perf") runPerf();
      $("boot").style.display = "none";
      $("pre").classList.add("on");
      $("actionBtn").style.display = "none";
      $("gl").addEventListener("pointerdown", onTap);
      renderPreRows();
      updateClock(0);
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
