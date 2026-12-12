import assert from "node:assert/strict";
import test from "node:test";
import { registerUser, setUserAdmin } from "./domain";
import { createHighlight, deleteHighlight, listHighlights } from "./highlights";
import { madridLocalToMs } from "./nights";
import { resetMemoryStore } from "./store";

test("highlights share a Madrid night and only the owner or an admin deletes them", async () => {
  delete process.env.BLOB_READ_WRITE_TOKEN;
  (process.env as Record<string, string | undefined>).NODE_ENV = "test";
  resetMemoryStore();
  const ana = await registerUser({ username: "Ana", password: "secreto1", image: null, ip: "198.51.100.10" });
  const luis = await registerUser({ username: "Luis", password: "secreto2", image: null, ip: "198.51.100.11" });
  const saturday = await createHighlight({
    userId: ana.id,
    kind: "image",
    url: "data:image/jpeg;base64,YQ==",
    pathname: `highlights-media/${ana.id}/sabado.jpg`,
    capturedAtMs: madridLocalToMs(2026, 12, 12, 23, 0, 0),
  });
  const dawn = await createHighlight({
    userId: luis.id,
    kind: "video",
    url: "data:video/mp4;base64,YQ==",
    pathname: `highlights-media/${luis.id}/domingo.mp4`,
    posterUrl: "data:image/jpeg;base64,YQ==",
    posterPath: `highlights-media/${luis.id}/domingo.jpg`,
    capturedAtMs: madridLocalToMs(2026, 12, 13, 2, 0, 0),
  });
  const listed = await listHighlights(ana.id);
  assert.equal(listed.nights.length, 1);
  assert.equal(listed.nights[0]?.label, "Noche del sábado 12 dic");
  assert.equal(listed.nights[0]?.count, 2);
  const night = await listHighlights(ana.id, saturday.nightKey);
  assert.deepEqual(night.items.map((item) => item.id), [saturday.id, dawn.id]);
  await assert.rejects(() => deleteHighlight(luis.id, saturday.id), /admin|subió/);
  await deleteHighlight(ana.id, saturday.id);
  await setUserAdmin(ana.id, luis.id, true);
  await deleteHighlight(luis.id, dawn.id);
  assert.equal((await listHighlights(ana.id)).nights.length, 0);
});
