import { options } from "./options.js";

export function localDay(date) {
  const d = new Date(date);
  const pad = (n) => String(n).padStart(2, "0");
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
}

export function dayGroups(events, now) {
  const days = new Map();
  const seen = new Set();
  for (const m of events) {
    if (
      m.status !== "pre" ||
      !m.timeValid ||
      !(Date.parse(m.date) > now) ||
      seen.has(m.id) ||
      !m.samples?.length ||
      !(Math.min(...m.samples) >= 3)
    )
      continue;
    seen.add(m.id);
    const date = localDay(m.date);
    if (!days.has(date)) days.set(date, []);
    days.get(date).push(m);
  }
  return days;
}

// Different market pools prevent the same strongest pick from filling every card.
const pools = [
  ["dc:1X", "dc:X2", "total:over:1.5", "total:under:3.5"],
  [0, 2, 3, 4, 5, 6],
  [
    0,
    1,
    2,
    3,
    4,
    5,
    6,
    "hcp:home:-1.5",
    "hcp:away:-1.5",
    "total:over:3.5",
    "over:home:1.5",
    "over:away:1.5",
    "clean:home",
    "clean:away",
  ],
];
export function proposals(matches) {
  if (matches.length < 2) return [];
  const used = new Map();
  const cards = [];
  for (const [index, pool] of pools.entries()) {
    const candidates = [];
    for (const m of matches) {
      const markets = options(m);
      const base = [...m.p, m.btts, m.over, 100 - m.over, 100 - m.btts];
      const best = pool
        .map((k) => ({
          m,
          k,
          prob: typeof k === "number" ? base[k] : markets[k]?.prob,
        }))
        .filter(
          (p) =>
            p.prob > 0 &&
            p.prob < 100 &&
            (index !== 2 || p.prob <= 55) &&
            !used.get(m.id)?.has(p.k),
        )
        .sort((a, b) => b.prob - a.prob)[0];
      if (best) candidates.push(best);
    }
    candidates.sort(
      (a, b) => b.prob - a.prob || Date.parse(a.m.date) - Date.parse(b.m.date),
    );
    const legs = candidates
      .slice(0, index + 2)
      .sort((a, b) => Date.parse(a.m.date) - Date.parse(b.m.date));
    if (legs.length < 2) continue;
    for (const { m, k } of legs) {
      if (!used.has(m.id)) used.set(m.id, new Set());
      used.get(m.id).add(k);
    }
    const probability = legs.reduce(
      (product, p) => (product * p.prob) / 100,
      1,
    );
    cards.push({ legs, probability });
  }
  return cards.sort((a, b) => b.probability - a.probability);
}
