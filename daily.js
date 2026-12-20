import { combined, theoreticalPrice } from "./calculation.js";
import { getQuote } from "./liveMarkets.js";
import { options } from "./options.js";

export function localDay(date) {
  const d = new Date(date);
  const pad = (n) => String(n).padStart(2, "0");
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
}

export function dayGroups(events, now, league = "") {
  const days = new Map();
  const seen = new Set();
  for (const m of events) {
    if (
      (league && m.l !== league) ||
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

export function eligibleDates(days) {
  return [...days.keys()].filter((d) => days.get(d).length >= 2).sort();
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

export const levels = [
  {
    name: "Menor riesgo",
    rule: "Cuota mínima 1,40",
    accepts: (price) => price >= 1.4,
  },
  {
    name: "Riesgo medio",
    rule: "Cuota mayor que 2,00",
    accepts: (price) => price > 2,
  },
  { name: "Mayor riesgo", rule: "", accepts: () => true },
];

// Match the ticket's precision and its all-or-nothing use of theoretical odds.
function quoteCard(legs) {
  const simulate = legs.some((leg) => leg.price == null);
  const { price } = combined(
    "",
    legs.map((leg) =>
      String(simulate ? theoreticalPrice(leg.prob) : leg.price),
    ),
  );
  return { price, simulate };
}

function bestCard(candidates, index, size, maxProbability) {
  const chosen = [];
  let best = null;
  // Candidates are sorted by probability. Skip entire branches once even
  // repeating the strongest remaining leg cannot beat the current card.
  function search(start, probability) {
    const remaining = size - chosen.length;
    if (!remaining) {
      if (probability > maxProbability) return;
      const { price, simulate } = quoteCard(chosen);
      if (!price || !levels[index].accepts(price)) return;
      const legs = [...chosen].sort(
        (a, b) => Date.parse(a.m.date) - Date.parse(b.m.date),
      );
      best = { index, legs, probability, price, simulate };
      return;
    }
    for (let i = start; i <= candidates.length - remaining; i++) {
      const leg = candidates[i];
      const upper = probability * (leg.prob / 100) ** remaining;
      if (best && upper <= best.probability + 1e-12) break;
      if (chosen.some((p) => p.m.id === leg.m.id)) continue;
      chosen.push(leg);
      search(i + 1, probability * (leg.prob / 100));
      chosen.pop();
    }
  }
  search(0, 1);
  return best;
}

export function proposals(matches, now = Date.now()) {
  if (matches.length < 2) return [];
  const used = new Map();
  const cards = [];
  for (const [index, pool] of pools.entries()) {
    const candidates = [];
    for (const m of matches) {
      const markets = options(m);
      const base = [...m.p, m.btts, m.over, 100 - m.over, 100 - m.btts];
      for (const k of pool) {
        const prob = typeof k === "number" ? base[k] : markets[k]?.prob;
        if (
          !(prob > 0 && prob < 100) ||
          (index === 2 && prob > 55) ||
          used.get(m.id)?.has(k)
        )
          continue;
        candidates.push({ m, k, prob, price: getQuote(m, k, now) });
      }
    }
    candidates.sort(
      (a, b) => b.prob - a.prob || Date.parse(a.m.date) - Date.parse(b.m.date),
    );
    const limit = cards.at(-1)?.probability ?? 1;
    let card;
    for (
      let size = Math.min(index + 2, matches.length);
      size >= 2 && !card;
      size--
    ) {
      card = bestCard(candidates, index, size, limit);
    }
    if (!card) continue;
    for (const { m, k } of card.legs) {
      if (!used.has(m.id)) used.set(m.id, new Set());
      used.get(m.id).add(k);
    }
    cards.push(card);
  }
  return cards;
}
