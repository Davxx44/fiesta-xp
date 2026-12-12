import assert from "node:assert/strict";
import test from "node:test";
import { madridLocalToMs, nightKeyFromMs, nightLabel } from "./nights";

test("saturday night keeps sunday early morning", () => {
  const saturdayNight = madridLocalToMs(2026, 12, 12, 23, 0, 0);
  const sundayDawn = madridLocalToMs(2026, 12, 13, 2, 0, 0);
  assert.equal(nightKeyFromMs(saturdayNight), "2026-12-12");
  assert.equal(nightKeyFromMs(sundayDawn), "2026-12-12");
  assert.equal(nightLabel("2026-12-12"), "Noche del sábado 12 dic");
});

test("the night starts at 10:00 Madrid", () => {
  assert.equal(nightKeyFromMs(madridLocalToMs(2026, 12, 12, 9, 59, 0)), "2026-12-11");
  assert.equal(nightKeyFromMs(madridLocalToMs(2026, 12, 12, 10, 0, 0)), "2026-12-12");
  assert.equal(nightLabel("2026-12-11"), "Noche del viernes 11 dic");
});
