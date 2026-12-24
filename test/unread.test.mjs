// A source that did not answer is never reported as "no record": the reply says that part could not be read.
import test from "node:test";
import assert from "node:assert/strict";
import { flaw } from "../src/kit.js";
import worker from "../src/index.js";
console.log = () => {};
const ent = (name, id, j = "GB", o = {}) => ({ id, attributes: { lei: id, entity: { legalName: { name }, otherNames: [], registeredAs: o.number || "01234567", registeredAt: { id: "RA000585" }, jurisdiction: j, category: "GENERAL", legalForm: { id: "H0PO" }, status: o.status || "ACTIVE", creationDate: "1999-04-01T00:00:00Z", legalAddress: { addressLines: ["1 High Street"], city: "Leeds", country: j }, headquartersAddress: { addressLines: ["1 High Street"], city: "Leeds", country: j } }, registration: { status: "ISSUED" } } });
async function ask(query, routes) {
  const real = globalThis.fetch, st = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => st(f, ms > 0 && ms <= 1500 ? 1 : ms, ...a);
  globalThis.fetch = async (u) => { u = decodeURIComponent(String(u)); for (const [re, body, status = 200] of routes) if (re.test(u)) return new Response(JSON.stringify(body), { status }); return new Response("busy", { status: 500 }); };
  try { return await (await worker.fetch(new Request(`https://x/v1/company?${new URLSearchParams({ query })}`), {}, { waitUntil() {} })).json(); } finally { globalThis.fetch = real; globalThis.setTimeout = st; }
}
const A = ent("Oakmere Tools Limited", "213800AAAAAAAAAAAA01"), NONE = { data: [] }, NO = [/brreg/, { page: { totalElements: 0 } }], FR = [/recherche-entreprises/, { results: [] }];
test("a search that failed is not a company without a record", async () => {
  const Q = "Is Oakmere Tools Limited registered?";
  const none = await ask(Q, [[/gleif/, NONE], NO, FR]); assert.equal(none.status, "not_found"); assert.match(none.answer, /No register record matches/);
  for (const routes of [[[/legalName/, NONE], NO, FR], [[/legalName/, {}], [/fulltext/, NONE], NO, FR]]) { const r = await ask(Q, routes); assert.equal(r.status, "error"); assert.match(r.answer, /could not be read just now/); assert.doesNotMatch(r.answer, /No register record matches/); }
  const P = "Is Oakmere Tools registered?", noNorway = await ask(P, [[/gleif/, NONE], FR]); assert.equal(noNorway.status, "error"); assert.match(noNorway.answer, /the Norwegian register could not be read/);
  const noFrance = await ask(P, [[/gleif/, NONE], NO]); assert.equal(noFrance.status, "not_found"); assert.match(noFrance.answer, /the French register did not reply just now/);
});
test("a British Limited is not looked for in the Norwegian and French registers", async () => { const r = await ask("Is Oakmere Tools Limited registered?", [[/gleif/, NONE]]); assert.equal(r.status, "not_found"); assert.doesNotMatch(r.answer, /did not reply|could not be read/); });
test("half of the search failed: a company with a similar name is not taken instead", async () => {
  const near = ent("Oakmere Tools Holdings Limited", "213800AAAAAAAAAAAA02"), Q = "What is the register number of Oakmere Hand Tools Holdings Limited?";
  const r = await ask(Q, [[/fulltext/, { data: [near] }], NO, FR]); assert.equal(r.status, "error"); assert.doesNotMatch(r.answer, /01234567/);
});
test("the parent record failed: the company is not said to have no parent", async () => {
  const Q = "Who owns Oakmere Tools Limited?", up = [/filter/, { data: [A] }];
  assert.match((await ask(Q, [up, [/parent/, {}, 404]])).answer, /No parent company is on record/);
  const r = await ask(Q, [up]); assert.match(r.answer, /parent company could not be read just now/); assert.doesNotMatch(r.answer, /No parent company/);
});
test("one of two companies was not read: it is not said to have no record", async () => {
  const r = await ask("Which company is older, Oakmere Tools Limited or Birchfield Nails Limited?", [[/(legalName|fulltext)\]=Oakmere Tools Limited/, { data: [A] }], [/legalName\]=Birchfield Nails Limited/, NONE], NO, FR]);
  assert.match(r.answer, /The record of Birchfield Nails Limited could not be read just now/); assert.doesNotMatch(r.answer, /No register record was found/);
});
test("a model's wording that drops the unread part is not used", () => {
  const r = { status: "ok", record: { a: "yes" }, answer: "A is there. B could not be read just now." };
  assert.match(flaw("A is there.", r, "Are A and B there?") || "", /source was not read/);
  assert.equal(flaw("A is there; B could not be read.", r, "Are A and B there?"), null);
});
test("a name change the register does not hold is not said never to have happened", async () => {
  const d = await ask("What was Oakmere Tools Limited formerly called?", [[/gleif/, { data: [A] }], NO, FR]); assert.match(d.answer, /lists no former name, which does not prove that it never had one/);
});
