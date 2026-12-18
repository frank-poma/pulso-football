import test from "node:test";
import assert from "node:assert/strict";
import { calculate, remaining } from "./calculation.js";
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
import { combined } from "./calculation.js";
import { compatible, holds, options } from "./options.js";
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

import { dayGroups, localDay, proposals } from "./daily.js";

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
