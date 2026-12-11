/* Station graph: shortest path in stations across all lines, transfers included. */
window.NET = (function () {
  var M = window.METRO;
  var adj = {};          // station id -> [neighbour ids]
  var stationLines = {}; // station id -> [line id]
  var i, j;

  function addEdge(a, b) {
    if (!adj[a]) adj[a] = [];
    if (!adj[b]) adj[b] = [];
    if (adj[a].indexOf(b) < 0) adj[a].push(b);
    if (adj[b].indexOf(a) < 0) adj[b].push(a);
  }

  for (i = 0; i < M.lines.length; i++) {
    var line = M.lines[i];
    for (j = 0; j < line.stations.length; j++) {
      var id = line.stations[j];
      if (!stationLines[id]) stationLines[id] = [];
      if (stationLines[id].indexOf(line.id) < 0) stationLines[id].push(line.id);
      if (j > 0) addEdge(line.stations[j - 1], id);
    }
  }

  // breadth first search: fewest stations travelled
  function path(fromId, toId) {
    if (fromId === toId) return [fromId];
    var queue = [fromId], seen = {}, prev = {};
    seen[fromId] = true;
    while (queue.length) {
      var cur = queue.shift();
      var nb = adj[cur] || [];
      for (var k = 0; k < nb.length; k++) {
        var n = nb[k];
        if (seen[n]) continue;
        seen[n] = true;
        prev[n] = cur;
        if (n === toId) {
          var out = [n], p = cur;
          while (p !== undefined && p !== fromId) { out.push(p); p = prev[p]; }
          out.push(fromId);
          out.reverse();
          return out;
        }
        queue.push(n);
      }
    }
    return null;
  }

  function stationsTravelled(fromId, toId) {
    var p = path(fromId, toId);
    return p ? p.length - 1 : -1;
  }

  function tierFor(count) {
    for (var k = 0; k < M.fares.length; k++) if (count <= M.fares[k].maxStations) return M.fares[k];
    return M.fares[M.fares.length - 1];
  }

  function fareFor(fromId, toId, senior) {
    var count = stationsTravelled(fromId, toId);
    var tier = tierFor(count);
    var price = tier.price;
    if (senior) price = Math.ceil(price * M.seniorFactor); // half, rounded up: 5 / 6 / 8 / 10
    return { stations: count, tier: tier, price: price, senior: !!senior, path: path(fromId, toId) };
  }

  // which lines a journey uses, in order, for the ticket printout
  function linesOfPath(p) {
    var out = [];
    if (!p) return out;
    for (var k = 1; k < p.length; k++) {
      var ls = stationLines[p[k]] || [];
      var shared = [];
      for (var q = 0; q < ls.length; q++) {
        var l = ls[q];
        if (stationLines[p[k - 1]].indexOf(l) >= 0) shared.push(l);
      }
      var pick = shared.length ? shared[0] : (ls.length ? ls[0] : null);
      if (pick && out.indexOf(pick) < 0) out.push(pick);
    }
    return out;
  }

  return {
    adj: adj,
    stationLines: stationLines,
    path: path,
    stationsTravelled: stationsTravelled,
    tierFor: tierFor,
    fareFor: fareFor,
    linesOfPath: linesOfPath
  };
})();
