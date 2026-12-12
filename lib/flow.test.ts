import assert from "node:assert/strict";
import test from "node:test";
import {
  accountFor,
  adminOverview,
  adminResetPassword,
  annulClaim,
  authenticate,
  castVote,
  createClaim,
  feedFor,
  registerUser,
  removeUser,
  setRelationship,
  setUserAdmin,
} from "./domain";
import { resetMemoryStore } from "./store";

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);

test("claims, votes and relationship rules persist per record", async () => {
  delete process.env.BLOB_READ_WRITE_TOKEN;
  (process.env as Record<string, string | undefined>).NODE_ENV = "test";
  resetMemoryStore();
  const ana = await registerUser({
    username: "Ana",
    password: "secreto1",
    image: null,
    ip: "203.0.113.10",
  });
  const luis = await registerUser({
    username: "Luis",
    password: "secreto2",
    image: null,
    ip: "203.0.113.11",
  });
  await assert.rejects(
    () => registerUser({ username: "ana", password: "secreto3", image: null, ip: "203.0.113.12" }),
    /pillado/,
  );

  const logged = await authenticate("Ana", "secreto1", "203.0.113.20");
  assert.equal(logged.id, ana.id);
  await assert.rejects(() => authenticate("Ana", "no-vale", "203.0.113.21"), /incorrectos/);

  const round = await createClaim({
    userId: ana.id,
    type: "cubata",
    quantity: 2,
    images: [{ bytes: jpeg, type: "image/jpeg" }],
  });
  assert.equal(round.me.xp, 50);
  assert.equal(round.me.stats.cubata, 2);
  assert.equal(round.claim.sentence, "Ana ha canjeado x2 cubatas");
  assert.equal(round.me.rank.id, "colega");
  assert.ok(round.rankUp);

  const proposal = await createClaim({
    userId: ana.id,
    type: "mvp",
    quantity: 1,
    images: [{ bytes: jpeg, type: "image/jpeg" }],
  });
  assert.equal(proposal.claim.status, "pending");
  assert.equal(proposal.me.xp, 50);
  await assert.rejects(
    () =>
      createClaim({
        userId: ana.id,
        type: "mvp",
        quantity: 1,
        images: [{ bytes: jpeg, type: "image/jpeg" }],
      }),
    /pendiente/,
  );

  const voted = await castVote(luis.id, proposal.claim.id, "favor");
  assert.equal(voted.claim.status, "approved");
  assert.equal(voted.claim.xpAwarded, 300);
  const anaAfter = await accountFor(ana.id);
  assert.equal(anaAfter.me.xp, 350);
  assert.equal(anaAfter.me.stats.mvp, 1);

  await setRelationship(ana.id, luis.id);
  await assert.rejects(
    () =>
      createClaim({
        userId: ana.id,
        type: "lio",
        quantity: 1,
        images: [{ bytes: jpeg, type: "image/jpeg" }],
      }),
    /relación/,
  );
  const paired = await accountFor(luis.id);
  assert.equal(paired.me.relationship?.partnerName, "Ana");
  assert.equal(paired.me.relationship?.bonusXp, 0);
  await setRelationship(ana.id, null);
  const single = await accountFor(ana.id);
  assert.equal(single.me.relationship, null);
  assert.equal(single.me.admin, true);
  assert.equal((await accountFor(luis.id)).me.admin, false);
  assert.equal(JSON.stringify(single).includes("passwordHash"), false);
  await assert.rejects(() => adminOverview(luis.id), /admin/);

  await annulClaim(ana.id, round.claim.id, "foto de otra noche");
  const afterAnnul = await accountFor(ana.id);
  assert.equal(afterAnnul.me.xp, 300);
  assert.equal(afterAnnul.me.stats.cubata, 0);
  const wall = await feedFor(ana.id);
  assert.equal(wall.feed.some((item) => item.id === round.claim.id), false);

  await adminResetPassword(ana.id, luis.id, "nueva12345");
  await authenticate("Luis", "nueva12345", "203.0.113.30");
  await setUserAdmin(ana.id, luis.id, true);
  await setUserAdmin(luis.id, ana.id, false);
  await assert.rejects(() => setUserAdmin(luis.id, luis.id, false), /al menos un admin/);
  await removeUser(luis.id, ana.id);
  await assert.rejects(() => accountFor(ana.id), /sesión|no está|no vale/);
});
