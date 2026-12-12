import assert from "node:assert/strict";
import test from "node:test";
import {
  decideMvp,
  MVP_WINDOW_MS,
  rankForXp,
  relationshipBonus,
  relationshipWeeks,
  RELATIONSHIP_WEEK_MS,
} from "./game";

test("ranks move only at thresholds", () => {
  assert.equal(rankForXp(0).current.id, "novato");
  assert.equal(rankForXp(49).current.id, "novato");
  assert.equal(rankForXp(50).current.id, "colega");
  assert.equal(rankForXp(50).level, 2);
  assert.equal(rankForXp(6499).current.id, "leyenda");
  assert.equal(rankForXp(6500).current.id, "rey");
  assert.equal(rankForXp(9000).next, null);
  assert.equal(rankForXp(9000).progress, 1);
  assert.equal(rankForXp(50).xpToNext, 100);
});

test("relationship bonus is whole weeks only", () => {
  const start = Date.parse("2026-01-01T00:00:00.000Z");
  assert.equal(relationshipWeeks(new Date(start).toISOString(), start + RELATIONSHIP_WEEK_MS - 1), 0);
  assert.equal(relationshipBonus(new Date(start).toISOString(), start + RELATIONSHIP_WEEK_MS), 20);
  assert.equal(relationshipBonus(new Date(start).toISOString(), start + RELATIONSHIP_WEEK_MS * 3), 60);
  assert.equal(relationshipBonus(null, start), 0);
  assert.equal(relationshipBonus(new Date(start).toISOString(), start - 1000), 0);
});

test("MVP accepts at 50 percent and rejects when it becomes impossible", () => {
  const created = 0;
  assert.equal(decideMvp({ favor: 2, contra: 0, eligible: 4, createdAtMs: created, nowMs: 1 }), "approved");
  assert.equal(decideMvp({ favor: 2, contra: 1, eligible: 5, createdAtMs: created, nowMs: 1 }), "pending");
  assert.equal(decideMvp({ favor: 3, contra: 0, eligible: 5, createdAtMs: created, nowMs: 1 }), "approved");
  assert.equal(decideMvp({ favor: 2, contra: 3, eligible: 5, createdAtMs: created, nowMs: 1 }), "rejected");
  assert.equal(decideMvp({ favor: 1, contra: 0, eligible: 1, createdAtMs: created, nowMs: 1 }), "approved");
  assert.equal(decideMvp({ favor: 0, contra: 1, eligible: 1, createdAtMs: created, nowMs: 1 }), "rejected");
});

test("MVP with nobody else to vote stays pending until 48h, then rejects", () => {
  assert.equal(decideMvp({ favor: 0, contra: 0, eligible: 0, createdAtMs: 0, nowMs: 1000 }), "pending");
  assert.equal(
    decideMvp({ favor: 0, contra: 0, eligible: 0, createdAtMs: 0, nowMs: MVP_WINDOW_MS }),
    "rejected",
  );
  assert.equal(
    decideMvp({ favor: 1, contra: 0, eligible: 4, createdAtMs: 0, nowMs: MVP_WINDOW_MS }),
    "rejected",
  );
  assert.equal(
    decideMvp({ favor: 2, contra: 0, eligible: 4, createdAtMs: 0, nowMs: MVP_WINDOW_MS + 5 }),
    "approved",
  );
});
