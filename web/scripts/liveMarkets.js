import { compatible, options } from "./options.js";

export const minProbability = 55;
export const minPrice = 1.4;

export function getQuote(m, k, now) {
  const offer = m.offer;
  if (!offer) return null;
  const age = now - Date.parse(offer.checked);
  if (!Number.isFinite(age) || age < -5000) return null;
  if (m.status === "in") {
    if (
      !m.live?.available ||
      !offer.live ||
      age > 45000 ||
      offer.score?.[0] !== m.hg ||
      offer.score?.[1] !== m.ag
    )
      return null;
    // A further goal is equivalent to exceeding the next half-goal line.
    if (k === 7 || k === 8) {
      const line = m.hg + m.ag + 0.5;
      k = line === 2.5 ? k - 3 : `total:${k === 7 ? "over" : "under"}:${line}`;
    }
  } else if (
    m.status !== "pre" ||
    offer.live ||
    age > 3600000 ||
    !(Date.parse(m.date) > now)
  )
    return null;
  const price = offer.prices[k];
  return Number.isFinite(price) && price > 1 ? price : null;
}

export function liveRanking(m, primary, now) {
  const age = now - Date.parse(m.live?.checked);
  if (
    m.status !== "in" ||
    !m.live?.available ||
    !Number.isFinite(age) ||
    age > 95000 ||
    Math.min(...m.samples) < 3
  )
    return [];
  const runaway = Math.abs(m.hg - m.ag) >= 3;
  const candidates = primary.filter(({ k }) => !runaway || k > 2);
  for (const p of Object.values(options(m))) {
    if (typeof p.k !== "string") continue;
    const [kind, , line] = p.k.split(":");
    if (kind === "hcp") {
      // A half-goal handicap just restates a win or double chance.
      if (Math.abs(Number(line)) === 0.5) continue;
    } else if (kind === "over" || kind === "under") {
      // For a scoreless team facing a lead, this duplicates both teams to score.
      if (line === "0.5" && m.hg + m.ag > 0) continue;
    } else if (kind !== "total") continue;
    candidates.push(p);
  }
  const ranked = [];
  const seen = new Set();
  const shortlist = [];
  for (const p of candidates) {
    if (!(p.prob >= minProbability && p.prob < 100)) continue;
    const price = getQuote(m, p.k, now);
    const fair = 100 / p.prob;
    // Don't substitute theoretical prices for a published price below the cutoff.
    if (price ? price < minPrice || price <= fair : fair < minPrice) continue;
    const edge = price ? p.prob - 100 / price : 0;
    shortlist.push({
      ...p,
      price,
      edge,
      priority: p.prob + Math.min(10, edge),
    });
  }
  shortlist.sort(
    (a, b) =>
      Number(!!b.price) - Number(!!a.price) ||
      b.priority - a.priority ||
      b.prob - a.prob,
  );
  for (const p of shortlist) {
    if (seen.has(p.group)) continue;
    const keys = [...ranked, p].map((pick) => pick.k);
    if (!compatible(m, keys)) continue;
    seen.add(p.group);
    ranked.push(p);
    if (ranked.length === 3) break;
  }
  return ranked;
}
