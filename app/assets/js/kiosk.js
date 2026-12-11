/* The kiosk software the player operates: network map, station picker, fare line, Print. */
window.KIOSK = (function () {
  var M = window.METRO, N = window.NET;
  var coords = {};
  var dest = null;
  var ticketType = "single";
  var tab = "l1";
  var open = false;
  var onPrint = null;
  var el = {};

  // anchors: [station index on that line, x, y] in 0..1 map space
  var anchors = {
    l1: [[0, 0.80, 0.06], [13, 0.50, 0.29], [15, 0.50, 0.37], [16, 0.50, 0.45], [34, 0.42, 0.95]],
    l2: [[0, 0.40, 0.04], [7, 0.50, 0.29], [8, 0.44, 0.34], [10, 0.50, 0.45], [14, 0.19, 0.66], [19, 0.09, 0.95]],
    l3: [[0, 0.96, 0.31], [18, 0.44, 0.34], [19, 0.50, 0.37], [22, 0.30, 0.46], [28, 0.07, 0.19]],
    l3b: [[0, 0.30, 0.46], [5, 0.19, 0.66]]
  };

  function layout() {
    for (var i = 0; i < M.lines.length; i++) {
      var line = M.lines[i];
      var a = anchors[line.id];
      var n = line.stations.length;
      for (var k = 0; k < n; k++) {
        var id = line.stations[k];
        if (coords[id]) continue;
        var x, y, found = false;
        for (var j = 0; j < a.length - 1; j++) {
          if (k >= a[j][0] && k <= a[j + 1][0]) {
            var t = (a[j + 1][0] === a[j][0]) ? 0 : (k - a[j][0]) / (a[j + 1][0] - a[j][0]);
            x = a[j][1] + (a[j + 1][1] - a[j][1]) * t;
            y = a[j][2] + (a[j + 1][2] - a[j][2]) * t;
            found = true;
            break;
          }
        }
        if (!found) { x = a[a.length - 1][1]; y = a[a.length - 1][2]; }
        coords[id] = { x: x, y: y };
      }
    }
  }

  function fareInfo() {
    if (!dest) return null;
    return N.fareFor(M.windowStation, dest, false);
  }

  function drawMap() {
    var c = el.map, g = c.getContext("2d");
    var W = c.width, H = c.height;
    g.clearRect(0, 0, W, H);
    g.fillStyle = "#f7f5ee"; g.fillRect(0, 0, W, H);
    var pad = 10, w = W - pad * 2, h = H - pad * 2;
    function px(p) { return { x: pad + p.x * w, y: pad + p.y * h }; }

    // lines
    for (var i = 0; i < M.lines.length; i++) {
      var line = M.lines[i];
      g.strokeStyle = line.color; g.lineWidth = 3.4; g.lineCap = "round"; g.lineJoin = "round";
      g.beginPath();
      for (var k = 0; k < line.stations.length; k++) {
        var p = px(coords[line.stations[k]]);
        if (k === 0) g.moveTo(p.x, p.y); else g.lineTo(p.x, p.y);
      }
      g.stroke();
    }
    // route highlight
    var f = fareInfo();
    if (f && f.path && f.path.length > 1) {
      g.strokeStyle = "#f0b429"; g.lineWidth = 4.5; g.globalAlpha = 0.95;
      g.beginPath();
      for (var q = 0; q < f.path.length; q++) {
        var pp = px(coords[f.path[q]]);
        if (q === 0) g.moveTo(pp.x, pp.y); else g.lineTo(pp.x, pp.y);
      }
      g.stroke(); g.globalAlpha = 1;
    }
    // station dots
    for (var id in coords) {
      var pt = px(coords[id]);
      var ls = N.stationLines[id] || [];
      var inter = ls.length > 1;
      var col = "#555";
      for (var q = 0; q < M.lines.length; q++) if (M.lines[q].id === ls[0]) col = M.lines[q].color;
      g.beginPath();
      g.arc(pt.x, pt.y, inter ? 4 : 2.1, 0, Math.PI * 2);
      g.fillStyle = inter ? "#ffffff" : col; g.fill();
      g.strokeStyle = inter ? "#2a2a2a" : "#ffffff"; g.lineWidth = inter ? 1.6 : 0.8; g.stroke();
    }
    // origin and destination markers
    function marker(id, color) {
      if (!id || !coords[id]) return;
      var p = px(coords[id]);
      g.beginPath(); g.arc(p.x, p.y, 6.5, 0, Math.PI * 2);
      g.fillStyle = color; g.fill();
      g.strokeStyle = "#ffffff"; g.lineWidth = 2; g.stroke();
    }
    marker(M.windowStation, "#1f6f3f");
    marker(dest, "#d8352a");
  }

  function drawScreen() {
    var c = window.SCENE.ref.screenCanvas;
    if (!c) return;
    var g = window.SCENE.ref.screenCtx;
    var W = c.width, H = c.height;
    g.fillStyle = "#111722"; g.fillRect(0, 0, W, H);
    g.fillStyle = "#1d2637"; g.fillRect(0, 0, W, 22);
    g.fillStyle = "#d8352a"; g.beginPath(); g.arc(13, 11, 7, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#fff"; g.font = "bold 8px sans-serif"; g.fillText("M", 10, 14);
    g.font = "bold 10px sans-serif"; g.fillStyle = "#e8eef7";
    g.fillText("Metro Ticket Kiosk Interface", 26, 14);
    var f = fareInfo();
    g.fillStyle = "#7a1a14"; g.fillRect(W - 74, 4, 68, 14);
    g.fillStyle = "#ffd75e"; g.font = "bold 9px sans-serif";
    g.fillText(f ? (f.price + " EGP") : "— EGP", W - 68, 14);

    // map area
    g.fillStyle = "#f7f5ee"; g.fillRect(8, 28, 130, 96);
    var sx = 8, sy = 28, sw = 130, sh = 96;
    for (var i = 0; i < M.lines.length; i++) {
      var line = M.lines[i];
      g.strokeStyle = line.color; g.lineWidth = 2; g.beginPath();
      for (var k = 0; k < line.stations.length; k++) {
        var p = coords[line.stations[k]];
        var X = sx + p.x * sw, Y = sy + p.y * sh;
        if (k === 0) g.moveTo(X, Y); else g.lineTo(X, Y);
      }
      g.stroke();
    }
    var o = coords[M.windowStation], d = dest ? coords[dest] : null;
    if (o) { g.fillStyle = "#1f6f3f"; g.beginPath(); g.arc(sx + o.x * sw, sy + o.y * sh, 3, 0, 7); g.fill(); }
    if (d) { g.fillStyle = "#d8352a"; g.beginPath(); g.arc(sx + d.x * sw, sy + d.y * sh, 3, 0, 7); g.fill(); }

    // right panel
    g.fillStyle = "#1b2130"; g.fillRect(144, 28, W - 152, 96);
    g.fillStyle = "#9fb0c0"; g.font = "8px sans-serif";
    g.fillText("TICKET TYPE", 150, 40);
    g.fillStyle = "#2a3143"; g.fillRect(150, 44, 30, 26); g.fillRect(184, 44, 30, 26); g.fillRect(218, 44, 30, 26);
    g.fillStyle = "#dfe6f2"; g.font = "bold 12px sans-serif";
    g.fillText("🎫", 158, 62); g.fillText("💳", 192, 62); g.fillText("📄", 226, 62);
    g.fillStyle = "#cfd8e6"; g.font = "8px sans-serif";
    g.fillText("تذكرة", 148, 80); g.fillText("كارت", 186, 80); g.fillText("اشتراك", 220, 80);
    g.fillStyle = "#7f8ea6"; g.fillText("SELECT STATION", 150, 96);
    g.fillStyle = "#dfe6f2"; g.font = "9px sans-serif";
    g.fillText(dest ? M.stations[dest].en.slice(0, 22) : "— tap to choose —", 150, 110);

    // footer
    g.fillStyle = "#151b27"; g.fillRect(0, H - 26, W, 26);
    g.fillStyle = "#7f8ea6"; g.font = "7px sans-serif";
    g.fillText("من", 8, H - 15); g.fillText("إلى", 92, H - 15);
    g.fillStyle = "#dfe6f2"; g.font = "bold 9px sans-serif";
    g.fillText(M.stations[M.windowStation].en.slice(0, 15), 8, H - 5);
    g.fillText(dest ? M.stations[dest].en.slice(0, 16) : "—", 92, H - 5);
    g.fillStyle = dest ? "#d8352a" : "#4a3030"; g.fillRect(W - 54, H - 21, 46, 16);
    g.fillStyle = "#fff"; g.font = "bold 9px sans-serif"; g.fillText("طباعة", W - 46, H - 9);
  }

  function refresh() {
    var f = fareInfo();
    el.origin.textContent = M.stations[M.windowStation].ar + " · " + M.stations[M.windowStation].en;
    el.dest.textContent = dest ? (M.stations[dest].ar + " · " + M.stations[dest].en) : "—";
    if (f) {
      el.fare.innerHTML = '<bdi>' + f.stations + '</bdi> محطة · <bdi>' + f.price + '</bdi> ج.م';
      el.fare.style.background = f.tier.css;
      el.print.disabled = false;
    } else {
      el.fare.textContent = "اختر المحطة";
      el.fare.style.background = "#7a1a14";
      el.print.disabled = true;
    }
    drawMap();
    drawScreen();
    // mark the selected row
    var rows = el.list.querySelectorAll(".k-row");
    for (var i = 0; i < rows.length; i++) {
      rows[i].className = "k-row" + (rows[i].getAttribute("data-id") === dest ? " sel" : "");
    }
  }

  function buildList() {
    var line = null;
    for (var i = 0; i < M.lines.length; i++) if (M.lines[i].id === tab) line = M.lines[i];
    if (!line) line = M.lines[0];
    var html = "";
    for (var k = 0; k < line.stations.length; k++) {
      var id = line.stations[k];
      var st = M.stations[id];
      var inter = (N.stationLines[id] || []).length > 1;
      html += '<div class="k-row' + (id === dest ? " sel" : "") + '" data-id="' + id + '">' +
        '<span class="dot" style="background:' + line.color + '"></span>' +
        '<span><span class="ar">' + st.ar + '</span><br><span class="en">' + st.en +
        (inter ? " · interchange" : "") + '</span></span></div>';
    }
    el.list.innerHTML = html;
    el.list.scrollTop = 0;
    var rows = el.list.querySelectorAll(".k-row");
    for (var r = 0; r < rows.length; r++) {
      rows[r].addEventListener("click", function () {
        dest = this.getAttribute("data-id");
        refresh();
      });
    }
    var tabs = el.tabs.querySelectorAll(".k-tab");
    for (var t = 0; t < tabs.length; t++) {
      tabs[t].className = "k-tab" + (tabs[t].getAttribute("data-tab") === tab ? " on" : "");
      if (tabs[t].getAttribute("data-tab") === tab) tabs[t].style.background = tabs[t].getAttribute("data-color");
      else tabs[t].style.background = "#1b2130";
    }
  }

  function init(opts) {
    onPrint = opts && opts.onPrint;
    el.map = document.getElementById("kMap");
    el.list = document.getElementById("kList");
    el.tabs = document.getElementById("kTabs");
    el.origin = document.getElementById("kOrigin");
    el.dest = document.getElementById("kDest");
    el.fare = document.getElementById("kFare");
    el.print = document.getElementById("kPrint");
    el.pass = document.getElementById("kPass");
    el.passDocs = document.getElementById("kPassDocs");
    el.passTotal = document.getElementById("kPassTotal");
    el.passIssue = document.getElementById("kPassIssue");
    var pterms = el.pass.querySelectorAll(".kpass-term");
    for (var pt = 0; pt < pterms.length; pt++) {
      pterms[pt].addEventListener("click", function () {
        passTerm = this.getAttribute("data-term"); renderPass();
      });
    }
    document.getElementById("kPassCancel").addEventListener("click", hidePass);
    el.passIssue.addEventListener("click", function () {
      var tot = passTotal();
      if (!tot) return;
      hidePass();
      close();
      if (onPrint) onPrint({ type: "pass", term: passTerm, fare: { price: tot }, dest: null });
    });
    el.root = document.getElementById("kiosk");

    layout();

    var tabHtml = "";
    for (var i = 0; i < M.lines.length; i++) {
      if (M.lines[i].branch) continue;
      tabHtml += '<div class="k-tab" data-tab="' + M.lines[i].id + '" data-color="' + M.lines[i].color + '">' + (M.lines[i].nameAr || M.lines[i].name) + '</div>';
    }
    el.tabs.innerHTML = tabHtml;
    var tabs = el.tabs.querySelectorAll(".k-tab");
    for (var t = 0; t < tabs.length; t++) {
      tabs[t].addEventListener("click", function () { tab = this.getAttribute("data-tab"); buildList(); });
    }

    el.print.addEventListener("click", function () {
      var f = fareInfo();
      if (!f || !onPrint) return;
      onPrint({ dest: dest, fare: f, type: ticketType });
    });
    document.getElementById("kClose").addEventListener("click", function () { close(); });

    var types = el.root.querySelectorAll(".k-type");
    for (var k = 0; k < types.length; k++) {
      types[k].addEventListener("click", function () {
        var t = this.getAttribute("data-type");
        if (t === "card") { window.GAME && window.GAME.toast("شحن الكارت مش في النسخة دي"); return; }
        if (t === "pass") { ticketType = "pass"; showPass(); return; }
        ticketType = t;
        for (var j = 0; j < types.length; j++) types[j].className = "k-type" + (types[j].getAttribute("data-type") === t ? " on" : (types[j].getAttribute("data-type") === "single" ? "" : " off"));
      });
    }

    buildList();
    refresh();
  }

  var passTerm = null, passDocs = {};

  function money(n) { return n.toLocaleString("en-US"); }

  function passTotal() {
    if (!passTerm) return null;
    var sub = M.subscriptions;
    return sub[passTerm].price + sub.cardFee + sub.formFee;
  }

  function renderPass() {
    var sub = M.subscriptions;
    var terms = el.pass.querySelectorAll(".kpass-term");
    for (var i = 0; i < terms.length; i++) {
      var t = terms[i].getAttribute("data-term");
      terms[i].className = "kpass-term" + (t === passTerm ? " on" : "");
      terms[i].innerHTML = '<span class="t-price"><bdi>' + money(sub[t].price) + '</bdi> ج.م</span>' +
        '<span class="t-term">' + sub[t].labelAr + '</span>';
    }
    var html = "";
    for (var d = 0; d < sub.documents.length; d++) {
      var doc = sub.documents[d];
      html += '<div class="kpass-doc' + (passDocs[doc.id] ? " got" : "") + '" data-doc="' + doc.id + '">' +
        '<span class="tick"></span><span>' + doc.ar + '<small>' + doc.en + '</small></span></div>';
    }
    el.passDocs.innerHTML = html;
    var rows = el.passDocs.querySelectorAll(".kpass-doc");
    for (var r = 0; r < rows.length; r++) {
      rows[r].addEventListener("click", function () {
        var id = this.getAttribute("data-doc");
        passDocs[id] = !passDocs[id];
        renderPass();
      });
    }
    var all = true;
    for (var k = 0; k < sub.documents.length; k++) if (!passDocs[sub.documents[k].id]) all = false;
    var tot = passTotal();
    el.passTotal.innerHTML = tot
      ? ('الإجمالي <b><bdi>' + money(tot) + '</bdi> ج.م</b>' +
         '<small>اشتراك <bdi>' + money(sub[passTerm].price) + '</bdi> + كارت <bdi>' + sub.cardFee +
         '</bdi> + استمارة <bdi>' + sub.formFee + '</bdi></small>')
      : ('اختر ٣ شهور أو سنة<small>Choose 3 months or 1 year</small>');
    el.passIssue.disabled = !(all && tot);
  }

  function showPass() {
    passTerm = null; passDocs = {};
    el.pass.className = "kpass open";
    renderPass();
  }
  function hidePass() {
    el.pass.className = "kpass";
    ticketType = "single";
    var types = el.root.querySelectorAll(".k-type");
    for (var j = 0; j < types.length; j++) {
      var t = types[j].getAttribute("data-type");
      types[j].className = "k-type" + (t === "single" ? " on" : " off");
    }
  }

  function openPanel() {
    open = true;
    el.root.className = "open";
    resizeMap();
    refresh();
  }
  function close() {
    open = false;
    el.root.className = "";
  }
  function resizeMap() {
    var c = el.map;
    var r = c.getBoundingClientRect();
    c.width = Math.max(200, Math.round(r.width));
    c.height = Math.max(140, Math.round(r.height));
    drawMap();
  }
  function reset() { dest = null; refresh(); }

  return {
    init: init, open: openPanel, close: close, refresh: refresh, reset: reset, showPass: showPass,
    resizeMap: resizeMap, drawScreen: drawScreen,
    get isOpen() { return open; },
    get dest() { return dest; },
    setDestination: function (id) { dest = id; refresh(); }
  };
})();
