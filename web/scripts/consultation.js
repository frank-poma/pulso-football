import { options } from "./options.js";

export const normalize = (text) =>
  text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const words = (text) => normalize(text).replace(/[^a-z0-9 ]/g, " ").replace(/ +/g, " ").trim();
const includesPhrase = (text, name) => ` ${text} `.includes(` ${name} `);

export function mentionedTeams(text, teams) {
  const question = words(text);
  const matches = Object.entries(teams).flatMap(([id, aliases]) =>
    aliases.slice(0, 2).map(words).filter((name) => name.length > 2)
      .filter((name) => includesPhrase(question, name))
      .map((name) => ({ id, name })),
  );
  // Manchester United should not also count as Manchester.
  return [...new Set(matches.filter(({ name }) =>
    !matches.some((other) => other.name.length > name.length && includesPhrase(other.name, name)),
  ).map(({ id }) => id))];
}

export function marketChoices(match, values, openMarket) {
  if (!match?.goals || !match.p) return [];
  const basic = ["Gana el local", "Empate", "Gana el visitante", "Ambos anotan",
    "Más de 2,5 goles", "Menos de 2,5 goles", "No anotan ambos"];
  return [...basic.map((label, k) => ({ label, k, prob: values(match)[k], group: "Principales" })),
    ...Object.values(options(match)).filter(({ k }) => typeof k === "string"),
  ].map((choice) => ({ ...choice, open: openMarket(match, choice.k) }));
}

export function inferMarket(text, match, ids) {
  const q = normalize(text).replace(/(\d),(\d)/g, "$1.$2");
  if (/\b(combinada|parlay|corners?|saques de esquina|tarjetas?|doble oportunidad)\b/.test(q)) return null;
  const candidates = [];
  if (/\b(ambos|los dos)\b/.test(q) && /\b(anot(?:a|an|en|e)|marc(?:a|an|en|e))\b/.test(q))
    candidates.push(/\bno\b/.test(q) ? 6 : 3);
  const side = /\blocal\b/.test(q) ? "home" : /\bvisitante\b/.test(q) ? "away"
    : ids.length === 1 && ids[0] === match.h ? "home"
    : ids.length === 1 && ids[0] === match.a ? "away" : null;
  const total = q.match(/\b(mas de|menos de|over|under)\s*(\d+\.\d+)\b|(?:^|\s)([+-])(\d+\.\d+)\s*goles\b/);
  const handicap = q.match(/\bhandicap\b.*?([+-]\d+\.\d+)/);
  if (handicap && side) candidates.push(`hcp:${side}:${Number(handicap[1])}`);
  else if (total) {
    const direction = /menos|under|^-/.test(total[1] || total[3]) ? "under" : "over";
    const line = Number(total[2] || total[4]);
    const teamTotal = /\b(goles (del|de)|marca(?:ra)?|anota(?:ra)?)\b/.test(q) && side;
    candidates.push(teamTotal ? `${direction}:${side}:${line}` :
      line === 2.5 ? (direction === "over" ? 4 : 5) : `total:${direction}:${line}`);
  }
  if (/\b(empate|empatan)\b/.test(q) && /\bo\b/.test(q)) {
    if (side) candidates.push(side === "home" ? "dc:1X" : "dc:X2");
  } else if (/\bempate\b|\bempatan\b/.test(q) && !/\b(sin|no)\b/.test(q)) candidates.push(1);
  if (!/\bo empate\b|\bempate o\b/.test(q) && side &&
      /\b(gana(?:ra)?|victoria|ganar)\b/.test(q) && !/\bno\b/.test(q))
    candidates.push(side === "home" ? 0 : 2);
  const dc = q.match(/\b(1x|x2|12)\b/);
  if (dc) candidates.push("dc:" + dc[1].toUpperCase());
  return candidates.length === 1 ? candidates[0] : null;
}

export const percent = (value) =>
  value === 0 ? "<1 %" : value === 100 ? ">99 %" : value.toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " %";

export function assessment(prob) {
  if (prob >= 60) return "Factible según el modelo";
  if (prob >= 45) return "Incierta según el modelo";
  return "Poco factible según el modelo";
}

export function assessReason(reason, detail, names) {
  if (!reason) return null;
  const q = normalize(reason);
  if (/\b(ambos|los dos)\b/.test(q) && /marc|anot|gol/.test(q) &&
      !/\b(no|nunca|pocos)\b/.test(q) && detail?.length === 2) {
    const counts = detail.map((side) => {
      const games = side.form ?? [];
      const goals = games.map((game) => game.h === side.team ? game.hg : game.ag);
      if (!goals.length || goals.some((n) => !Number.isFinite(n))) return null;
      return { scored: goals.filter((n) => n > 0).length, total: goals.length };
    });
    if (counts.every(Boolean)) {
      const records = counts.map(({ scored, total }, i) => `${names[i]} marcó en ${scored} de ${total}`).join(" y ");
      return records + " partidos recientes. " +
        (counts.every(({ scored, total }) => scored >= total * 0.6)
          ? "Eso respalda el argumento de que ambos suelen marcar."
          : "El registro reciente da un respaldo limitado a que ambos suelan marcar.");
    }
  }
  return "El veredicto se basa en la selección y los datos de Pulso. Ese motivo específico requiere revisarse por separado.";
}
