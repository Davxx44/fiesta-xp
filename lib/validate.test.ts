import assert from "node:assert/strict";
import test from "node:test";
import { claimSentence } from "./format";
import { parsePassword, parseQuantity, parseUsername } from "./validate";

test("usernames fold accents into one key", () => {
  const a = parseUsername("  María   José ");
  const b = parseUsername("maria jose");
  assert.equal(a.display, "María José");
  assert.equal(a.key, b.key);
  assert.equal(a.key, "maria-jose");
});

test("bad usernames and passwords are refused", () => {
  assert.throws(() => parseUsername("a"), /3 y 20/);
  assert.throws(() => parseUsername("hola!"), /símbolos/);
  assert.throws(() => parsePassword("123"), /6 y 72/);
  assert.equal(parseQuantity("2", "cubata"), 2);
  assert.equal(parseQuantity("9", "mvp"), 1);
  assert.throws(() => parseQuantity("0", "cerveza"), /cantidad/);
});

test("feed sentences match the muro", () => {
  assert.equal(claimSentence("Ana", "cubata", 1, "approved"), "Ana ha canjeado x1 cubata");
  assert.equal(claimSentence("Ana", "chupito", 2, "approved"), "Ana ha canjeado x2 chupitos");
  assert.equal(claimSentence("Luis", "mvp", 1, "pending"), "Luis quiere el MVP de la noche");
  assert.equal(claimSentence("Luis", "mvp", 1, "approved"), "Luis se ha llevado el MVP de la noche");
});
