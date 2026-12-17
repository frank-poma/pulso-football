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
