// What happens when a source is slow, fails once, or refuses.
import test from "node:test"; import assert from "node:assert/strict";
import { askModel, getJson } from "../src/kit.js";
const U = "https://example.org/x", ok = (v) => new Response(JSON.stringify(v)), hang = (s) => new Promise((_, no) => { const t = setTimeout(no, 20000, new Error("late")); s.addEventListener("abort", () => { clearTimeout(t); no(s.reason); }); });
test("a silent source is asked a second time after three seconds, and the first reply wins", async () => { let n = 0; const t = Date.now();
  assert.deepEqual(await getJson(async (_, o) => (++n === 1 ? hang(o.signal) : ok({ n })), U, {}, 5000), { n: 2 }); assert.ok(Date.now() - t < 4000); });
test("a server error is tried once more; a 404 is not", async () => { let n = 0;
  assert.deepEqual(await getJson(async () => (++n === 1 ? new Response("", { status: 503 }) : ok({ n })), U), { n: 2 });
  n = 0; await assert.rejects(getJson(async () => { n++; return new Response("", { status: 404 }); }, U), /HTTP 404/); assert.equal(n, 1); });
test("two failures end the read", async () => { let n = 0; await assert.rejects(getJson(async () => { n++; return new Response("", { status: 500 }); }, U), /HTTP 500/); assert.equal(n, 2); });
test("a model that stays silent is given up and the record's own sentence is the answer", async () => { const t = Date.now();
  assert.equal(await askModel({ run: () => new Promise(() => {}) }, "s", "q", "low", 200), null); assert.ok(Date.now() - t < 1500);
  assert.equal((await askModel({ run: async () => ({ response: "hello" }) }, "s", "q")).text, "hello"); });
