// Half-goal lines cannot end in a push. Markets use 90-minute scores.
const cache = new WeakMap();
function mass(rate) {
  const p = [Math.exp(-rate)];
  for (let k = 1; k < 24; k++) p.push((p[k - 1] * rate) / k);
  return p;
}
export function holds(k, x, y, h = 0, a = 0) {
  if (typeof k === "number")
    return [
      x > y,
      x === y,
      x < y,
      x * y > 0,
      x + y > 2,
      x + y <= 2,
      x * y === 0,
      x + y > h + a,
      x + y === h + a,
      x > h,
      x === h,
      y > a,
      y === a,
    ][k];
  const [kind, side, n] = k.split(":");
  const goals = side === "home" ? x : y;
  switch (kind) {
    case "dc":
      return side === "1X" ? x >= y : side === "X2" ? x <= y : x !== y;
    case "hcp":
      return (side === "home" ? x - y : y - x) + Number(n) > 0;
    case "total":
      return side === "over" ? x + y > Number(n) : x + y < Number(n);
    case "over":
      return goals > Number(n);
    case "under":
      return goals < Number(n);
    case "exact":
      return x === Number(side) && y === Number(n);
    case "parity":
      return (x + y) % 2 === Number(side);
    case "clean":
      return (side === "home" ? y : x) === 0;
    default:
      return true;
  }
}
export function compatible(m, keys) {
  const scorers = (side) =>
    keys.filter(
      (k) => typeof k === "string" && k.startsWith("player-" + side + ":"),
    ).length;
  const h = m.hg || 0,
    a = m.ag || 0;
  const minHome = Math.max(h, scorers("home")),
    minAway = Math.max(a, scorers("away"));
  const limit = Math.max(minHome, minAway) + 10;
  for (let x = minHome; x <= limit; x++)
    for (let y = minAway; y <= limit; y++)
      if (keys.every((k) => holds(k, x, y, h, a))) return true;
  return false;
}
const comma = (n) => String(n).replace(".", ",");
export function options(m) {
  if (cache.has(m)) return cache.get(m);
  const h = m.hg || 0,
    a = m.ag || 0;
  const home = mass(m.goals[0]),
    away = mass(m.goals[1]);
  // Aggregate the score distribution once, even when filtering a full season.
  const scores = [],
    margins = new Map(),
    totals = [];
  let even = 0;
  home.forEach((u, i) =>
    away.forEach((v, j) => {
      const x = h + i,
        y = a + j,
        w = u * v;
      margins.set(x - y, (margins.get(x - y) || 0) + w);
      totals[x + y] = (totals[x + y] || 0) + w;
      if ((x + y) % 2 === 0) even += w;
      scores.push([x, y, w]);
    }),
  );
  function probability(k) {
    const [kind, side, line] = k.split(":");
    if (kind === "hcp") {
      let win = 0;
      for (const [diff, weight] of margins)
        if ((side === "home" ? diff : -diff) + Number(line) > 0) win += weight;
      return win;
    }
    if (kind === "clean") return side === "home" ? away[0] : home[0];
    if (kind === "parity") return side === "0" ? even : 1 - even;
    const total = kind === "total";
    const dist = total ? totals : side === "home" ? home : away;
    const offset = total ? 0 : side === "home" ? h : a;
    const under = dist.reduce(
      (p, w, n) => (n + offset < Number(line) ? p + w : p),
      0,
    );
    return (total ? side : kind) === "under" ? under : 1 - under;
  }
  const result = {};
  function add(k, label, group, prob) {
    if (prob == null) prob = 100 * probability(k);
    result[k] = { k, label, group, prob: Math.round(prob * 10) / 10 };
  }
  const dc = "Doble oportunidad";
  add("dc:1X", "1X · Local o empate", dc, 100 - m.p[2]);
  add("dc:X2", "X2 · Empate o visitante", dc, 100 - m.p[0]);
  add("dc:12", "12 · Sin empate", dc, 100 - m.p[1]);
  const live = m.status === "in";
  const margin = live ? Math.max(2.5, Math.abs(h - a) + 1.5) : 2.5;
  const lastTotal = live ? Math.max(5.5, h + a + 3.5) : 5.5;
  const lines = new Set();
  for (let line = -margin; line <= margin; line++) lines.add(line);
  const totalsToShow = new Set();
  for (let line = 0.5; line <= lastTotal; line++) totalsToShow.add(line);
  if (live && m.offer?.live) {
    for (const key of Object.keys(m.offer.prices)) {
      const [kind, side, line] = key.split(":");
      if (kind === "hcp")
        lines.add(side === "home" ? Number(line) : -Number(line));
      if (kind === "total") totalsToShow.add(Number(line));
    }
  }
  for (const line of [...lines].sort((a, b) => a - b)) {
    for (const [side, name, value] of [
      ["home", "Local", line],
      ["away", "Visitante", -line],
    ]) {
      // A half-goal handicap matches a 1X2 outcome or its complement.
      const prob =
        value === -0.5
          ? m.p[side === "home" ? 0 : 2]
          : value === 0.5
            ? 100 - m.p[side === "home" ? 2 : 0]
            : null;
      add(
        "hcp:" + side + ":" + value,
        name + " " + (value > 0 ? "+" : "") + comma(value),
        "Hándicap",
        prob,
      );
    }
  }
  for (const n of [...totalsToShow].sort((a, b) => a - b)) {
    if (n > h + a)
      for (const side of ["over", "under"]) {
        const index = side === "over" ? 4 : 5;
        const k = n === 2.5 ? index : "total:" + side + ":" + n;
        add(
          k,
          (side === "over" ? "Más" : "Menos") + " de " + comma(n) + " goles",
          "Goles totales",
          n === 2.5 ? (index === 4 ? m.over : 100 - m.over) : null,
        );
      }
  }
  for (const [side, name, scored, against] of [
    ["home", "Local", h, a],
    ["away", "Visitante", a, h],
  ]) {
    const limit = live ? Math.max(3.5, scored + 2.5) : 3.5;
    for (let n = 0.5; n <= limit; n++) {
      if (scored > n) continue;
      for (const direction of ["over", "under"])
        add(
          direction + ":" + side + ":" + n,
          name +
            " " +
            (direction === "over" ? "más" : "menos") +
            " de " +
            comma(n),
          "Goles por equipo",
        );
    }
    if (against === 0)
      add("clean:" + side, name + " sin recibir gol", "Portería a cero");
  }
  add("parity:0", "Total par (incluye 0)", "Par o impar");
  add("parity:1", "Total impar", "Par o impar");
  for (const [x, y, w] of scores.sort((a, b) => b[2] - a[2]).slice(0, 12))
    add(
      "exact:" + x + ":" + y,
      "Marcador " + x + " – " + y,
      "Marcador exacto",
      w * 100,
    );
  cache.set(m, result);
  return result;
}

export const filterMarkets = [
  ["dc:1X", "Local o empate"],
  ["dc:X2", "Empate o visitante"],
  ["dc:12", "Sin empate"],
  ...[-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].flatMap((n) =>
    ["home", "away"].map((s) => [
      "hcp:" + s + ":" + n,
      "Hándicap " +
        (s === "home" ? "local" : "visita") +
        " " +
        (n > 0 ? "+" : "") +
        comma(n),
    ]),
  ),
  ...[0.5, 1.5, 3.5, 4.5, 5.5].flatMap((n) =>
    ["over", "under"].map((s) => [
      "total:" + s + ":" + n,
      (s === "over" ? "Más" : "Menos") + " de " + comma(n) + " goles",
    ]),
  ),
  ["clean:home", "Local sin recibir gol"],
  ["clean:away", "Visitante sin recibir gol"],
  ["parity:0", "Total par"],
  ["parity:1", "Total impar"],
];
