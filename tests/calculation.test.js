import test from "node:test";
import assert from "node:assert/strict";
import { calculate, remaining } from "../web/scripts/calculation.js";
test("Separa cobro, beneficio y probabilidad implícita", () => {
  const result = calculate("100", "1,85");
  assert.equal(result.payout, 185);
  assert.equal(result.profit, 85);
  assert.equal(result.implied, 100 / 1.85);
  assert.equal(calculate("10,01", "1.5").payout, 15.02);
  assert.equal(calculate("0.10", "2.05").profit, 0.11);
});
test("No calcula con datos inválidos", () => {
  for (const price of ["", "1", "0.99", "3,1.5", "1e2", "-4", "2.1234"])
    assert.equal(calculate("20", price).payout, null);
  for (const amount of ["", "0", "-1", "0.001", "1e4"])
    assert.equal(calculate(amount, "3").profit, null);
});
test("Usa el momento de inicio, incluidos los cruces de fecha y zona horaria", () => {
  const date = "2026-12-20T16:30:00Z";
  assert.equal(
    remaining(date, Date.parse("2026-12-19T11:05:00-05:00")),
    "24h 25m",
  );
  assert.equal(remaining(date, Date.parse(date) - 59000), "< 1 min");
  assert.equal(remaining(date, Date.parse(date) - 35 * 60000), "35 min");
  assert.equal(remaining(date, Date.parse(date)), "Por iniciar");
});
import { combined } from "../web/scripts/calculation.js";
import { compatible, holds, options } from "../web/scripts/options.js";
test("Combinadas con redondeo único y cuotas editables", () => {
  const r = combined("100", ["1,85", "2.10"]);
  assert.equal(r.price, 3.885);
  assert.equal(r.payout, 388.5);
  assert.equal(r.profit, 288.5);
  assert.equal(combined("0,01", ["1.50", "1.50"]).payout, 0.02);
  for (const prices of [[], ["2", "1"], ["", "2"]])
    assert.equal(combined("20", prices).payout, undefined);
  assert.equal(combined("10", ["100000", "100000", "100000"]).overflow, true);
});
test("Hándicap, goles y marcadores compatibles a 90 minutos", () => {
  const m = { goals: [1.6, 1.4], p: [45, 25, 30], over: 58 };
  const markets = options(m);
  assert.equal(markets["dc:1X"].prob, 70);
  assert.equal(
    markets["hcp:away:1.5"].prob + markets["hcp:home:-1.5"].prob,
    100,
  );
  assert.equal(holds("hcp:home:-1.5", 2, 1), false);
  assert.equal(holds("hcp:home:-1.5", 3, 1), true);
  assert.equal(compatible(m, [0, 2]), false);
  assert.equal(
    compatible(m, ["player-home:A", "player-home:B", "exact:1:0"]),
    false,
  );
  assert.equal(compatible(m, ["player-away:C", "clean:home"]), false);
  assert.equal(compatible(m, [0, "total:under:0.5"]), false);
  assert.equal(compatible(m, [0, "exact:2:1", 3]), true);
  assert.equal(compatible(m, ["clean:home", 3]), false);
  assert.equal(compatible(m, ["dc:1X", "dc:X2", "dc:12"]), false);
});
test("El directo incluye el marcador y descarta totales resueltos", () => {
  const m = { hg: 2, ag: 1, p: [70, 20, 10], goals: [0.6, 0.4], over: 100 };
  const live = options(m);
  assert.equal(live[4], undefined);
  assert.equal(live["clean:away"], undefined);
  assert.equal(live["exact:2:1"].prob, 36.8);
  assert.equal(compatible(m, [7, "exact:2:1"]), false);
});
test("Cada mercado adicional coincide con los marcadores que lo cumplen", () => {
  const m = { goals: [1.2, 0.79], hg: 0, ag: 1, p: [26, 30, 44], over: 59 };
  const grid = [];
  let u = Math.exp(-m.goals[0]);
  for (let x = 0; x < 22; x++) {
    let v = Math.exp(-m.goals[1]);
    for (let y = 0; y < 22; y++) {
      grid.push([x, y + 1, u * v]);
      v *= m.goals[1] / (y + 1);
    }
    u *= m.goals[0] / (x + 1);
  }
  for (const { k, prob } of Object.values(options(m))) {
    if (
      typeof k === "number" ||
      k.startsWith("dc:") ||
      (k.startsWith("hcp:") && k.endsWith("0.5"))
    )
      continue;
    const actual = grid.reduce(
      (a, [x, y, w]) => (holds(k, x, y, 0, 1) ? a + w : a),
      0,
    );
    assert.equal(prob, Math.round(actual * 1000) / 10, k);
  }
});

import { dayGroups, localDay, proposals } from "../web/scripts/daily.js";

function fixture(id, date, changes = {}) {
  return {
    id,
    date,
    status: "pre",
    timeValid: true,
    samples: [6, 5],
    p: [48, 27, 25],
    over: 52,
    btts: 56,
    goals: [1.7, 1.1],
    ...changes,
  };
}

test("Combinadas por fecha local, incluso si cambia la fecha UTC", () => {
  const previous = process.env.TZ;
  try {
    process.env.TZ = "America/Lima";
    const now = Date.parse("2026-12-18T11:00Z");
    const events = [
      fixture("a", "2026-12-18T22:00Z"),
      fixture("b", "2026-12-19T04:59Z"),
      fixture("c", "2026-12-19T05:00Z"),
    ];
    const days = dayGroups(events, now);
    assert.equal(localDay(events[1].date), "2026-12-18");
    assert.equal(days.get("2026-12-18").length, 2);
    assert.equal(proposals(days.get("2026-12-19")).length, 0);
    const plans = proposals(days.get("2026-12-18"));
    assert.equal(plans.length, 3);
    for (const card of plans)
      assert.deepEqual(
        card.legs.map((p) => p.m.id),
        ["a", "b"],
      );
    process.env.TZ = "Europe/Madrid";
    assert.equal(dayGroups(events, now).get("2026-12-19").length, 2);
  } finally {
    if (previous == null) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});

test("Excluye partidos ya iniciados, sin horario, repetidos o con muestra insuficiente", () => {
  const start = "2030-02-20T14:00Z";
  const games = [
    fixture(1, start),
    fixture(1, start),
    fixture(2, start, { status: "in" }),
    fixture(3, start, { status: "post" }),
    fixture(4, start, { timeValid: false }),
    fixture(5, start, { samples: [2, 8] }),
  ];
  const before = dayGroups(games, Date.parse(start) - 1);
  assert.equal(before.get(localDay(start)).length, 1);
  assert.equal(dayGroups(games, Date.parse(start)).size, 0);
  assert.deepEqual(proposals([]), []);
});

test("Ordena por probabilidad conjunta, con un mercado por partido y sin duplicar selecciones", () => {
  const day = Array.from({ length: 7 }, (_, i) =>
    fixture(i, "2029-01-01T1" + i + ":00Z"),
  );
  const cards = proposals(day);
  assert.deepEqual(
    cards.map((c) => c.legs.length),
    [2, 3, 4],
  );
  const seen = new Set();
  let last = 1;
  for (const { probability, legs } of cards) {
    assert.ok(probability <= last && probability > 0);
    assert.ok(
      Math.abs(probability - legs.reduce((n, l) => n * (l.prob / 100), 1)) <
        1e-10,
    );
    last = probability;
    assert.equal(new Set(legs.map((l) => l.m.id)).size, legs.length);
    for (const { m, k } of legs) {
      const selection = m.id + "|" + k;
      assert.ok(!seen.has(selection));
      seen.add(selection);
    }
  }
});

import { getQuote, liveRanking } from "../web/scripts/liveMarkets.js";
import { eligibleDates } from "../web/scripts/daily.js";

test("El calendario, las tres propuestas y sus cuotas se limitan a la liga elegida", () => {
  const now = Date.parse("2030-04-02T12:00:00Z");
  const games = ["esp.1", "eng.1", "eng.1", "esp.1", "esp.1", "ger.1"].map(
    (l, i) =>
      fixture(i, i < 3 ? "2030-04-03T13:00Z" : "2030-04-04T13:00Z", { l }),
  );
  for (const league of ["esp.1", "eng.1"]) {
    const days = dayGroups(games, now, league);
    const dates = eligibleDates(days);
    assert.equal(dates.length, 1);
    const cards = proposals(days.get(dates[0]));
    assert.equal(cards.length, 3);
    for (const card of cards)
      assert.ok(
        card.legs.every(
          ({ m }) => m.l === league && localDay(m.date) === dates[0],
        ),
      );
  }
  assert.deepEqual(eligibleDates(dayGroups(games, now, "ger.1")), []);
  assert.equal(eligibleDates(dayGroups(games, now)).length, 2);
});

const liveTime = Date.parse("2030-06-03T17:13:00Z");
function inPlay(hg, ag, prices = {}) {
  const checked = new Date(liveTime).toISOString();
  return fixture("live", "2030-06-03T16:00:00Z", {
    hg,
    ag,
    status: "in",
    goals: [0.63, 0.45],
    p: [60, 21, 19],
    live: { checked, available: true },
    offer: { live: true, checked, score: [hg, ag], prices, source: "Test" },
  });
}
test("Con tres o más goles de ventaja, el top descarta la victoria y sus equivalentes", () => {
  for (const [hg, ag] of [
    [3, 0],
    [0, 3],
    [6, 2],
    [2, 7],
  ]) {
    const m = inPlay(hg, ag);
    // Even a candidate inside the usual probability window must be suppressed.
    const primary = [
      { k: hg > ag ? 0 : 2, prob: 65, group: "Resultado final" },
    ];
    const top = liveRanking(m, primary, liveTime);
    assert.ok(top.length > 0 && top.length <= 3);
    assert.ok(
      top.every((p) => typeof p.k === "string" && !p.k.endsWith(":-0.5")),
    );
    assert.ok(
      compatible(
        m,
        top.map((p) => p.k),
      ),
    );
    assert.ok(top.every((p) => p.prob >= 55 && 100 / p.prob >= 1.4));
    assert.equal(new Set(top.map((p) => p.group)).size, top.length);
  }
  assert.ok(
    liveRanking(
      inPlay(2, 0),
      [{ k: 0, prob: 65, group: "Resultado final" }],
      liveTime,
    ).some((p) => p.k === 0),
  );
});
test("Una cuota en vivo exige marcador y hora vigentes, y mejora la cuota teórica", () => {
  const key = "total:over:6.5";
  const m = inPlay(5, 1, { [key]: 1.81 });
  const top = liveRanking(m, [], liveTime);
  assert.equal(top[0].k, key);
  assert.equal(top[0].price, 1.81);
  assert.ok(top[0].edge > 0);
  assert.equal(getQuote(m, 7, liveTime), 1.81);
  assert.equal(getQuote(m, key, liveTime + 46000), null);
  assert.equal(getQuote({ ...m, ag: 2 }, key, liveTime), null);
  assert.equal(
    getQuote({ ...m, offer: { ...m.offer, live: false } }, key, liveTime),
    null,
  );
  for (const price of [1.1, 1.41]) {
    const low = inPlay(5, 1, { [key]: price });
    assert.ok(!liveRanking(low, [], liveTime).some((p) => p.k === key));
  }
  assert.deepEqual(liveRanking(m, [], liveTime + 96000), []);
  assert.deepEqual(
    liveRanking({ ...m, goals: [0.01, 0.01], offer: null }, [], liveTime),
    [],
  );
});

test("Aplica el mínimo de cada nivel a la cuota total que llega al boleto", () => {
  const now = Date.parse("2030-04-02T12:00Z");
  const date = "2030-04-02T16:00Z";
  function priced(id, low, medium) {
    const prices = {};
    for (const k of ["dc:1X", "dc:X2", "total:over:1.5", "total:under:3.5"])
      prices[k] = low;
    for (const k of [0, 2, 3, 4, 5, 6]) prices[k] = medium;
    return fixture(id, date, {
      offer: { checked: new Date(now).toISOString(), prices, source: "Test" },
    });
  }
  const a = priced("a", 1.12, 1.25);
  const b = priced("b", 1.25, 1.6);
  const exact = proposals([a, b], now);
  assert.deepEqual(
    exact.map((c) => c.index),
    [0, 2],
  );
  assert.equal(exact[0].price, 1.4);
  assert.equal(exact[0].simulate, false);
  const above = proposals([a, priced("b", 1.24, 1.61)], now);
  assert.deepEqual(
    above.map((c) => c.index),
    [1, 2],
  );
  assert.equal(above[0].price, 2.0125);
  assert.equal(above[0].simulate, false);
  assert.equal(above[1].index, 2);
});

test("Busca mercados alternativos si las favoritas quedan debajo del mínimo teórico", () => {
  const matches = ["a", "b"].map((id) =>
    fixture(id, "2030-04-03T17:00Z", {
      p: [84, 12, 4],
      goals: [2.4, 0.6],
      over: 58,
      btts: 42,
    }),
  );
  const [low, medium, high] = proposals(matches);
  assert.ok(low.simulate && low.price >= 1.4);
  assert.ok(medium.simulate && medium.price > 2);
  assert.ok(!low.legs.every((l) => l.k === "dc:1X"));
  assert.ok(!medium.legs.every((l) => l.k === 0));
  assert.ok(high.legs.every((l) => l.prob <= 55));
});
