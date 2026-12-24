// Names people use for large companies, and questions the records cannot answer.
import test from "node:test"; import assert from "node:assert/strict";
import { known, KNOWN } from "../src/known.js"; import { leiOk, names, readCompany } from "../src/core.js";
const of = (q) => known(q, names({}, q))?.name || null;
test("every known LEI is well formed", () => { for (const l of Object.keys(KNOWN)) assert.ok(leiOk(l), l); assert.ok(Object.keys(KNOWN).length > 100); });
test("a name in daily use leads to one company", () => { for (const [q, n] of [["What is the LEI of Lufthansa?", "Lufthansa"], ["Company number of GSK", "GSK"], ["Is Nintendo a registered company?", "Nintendo"], ["Is Maersk still active?", "Maersk"]]) assert.equal(of(q), n, q); });
test("a longer name is searched as written", () => { for (const q of ["Is Apple Records Ltd still active?", "What is the LEI of Shell Energy Retail Limited?", "Is Visa Kitchens Limited registered?"]) assert.equal(of(q), null, q); });
test("a question about people or money is not answered with a status", async () => { const r = await readCompany(async () => { throw new Error("nothing is read"); }, {}, "Who is the CEO of Nokia?", {}); assert.equal(r.status, "bad_input"); assert.match(r.answer, /chief executive/); });
