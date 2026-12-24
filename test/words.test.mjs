// Requests worded as other people word them. The companies in the extracts are invented.
import test from "node:test"; import assert from "node:assert/strict";
import { names, land } from "../src/core.js"; import { wantsFields, sayFields, givenExtract } from "../src/asked.js";
const E = { legal_name: "Oakmere Tools Limited", lei: "529900T8BM49AURSDO55", jurisdiction: "GB", entity_status: "ACTIVE", lei_status: "ISSUED", register_number: "01234567", city: "Leeds", hq_city: "York", registered_address: "1 Mill Lane, Leeds, GB", headquarters_address: "2 Dock Road, York, GB", created: "1999-05-04" };
test("a long name with dashes and a legal form is read whole", () => assert.equal(names({}, "Hi, vendor onboarding: confirm BIANCHI MARIO & C. - TRASPORTI - S.R.L. exists in Italy and its registration status.")[0], "BIANCHI MARIO & C. - TRASPORTI - S.R.L."));
test("words that open a request are not companies", () => { const n = names({}, "Look up the registry entry for Oakmere AB in Sweden: number, status, address."); assert.equal(n[0], "Oakmere AB"); assert.ok(!n.includes("Look")); });
test("every field asked for is given, and only those", () => {
  const q = "Provide the exact registered legal name, jurisdiction, entity status, and headquarters city of Oakmere Tools Limited."; assert.ok(wantsFields(q));
  assert.equal(sayFields(q, E, land), "Legal name: Oakmere Tools Limited; jurisdiction: the United Kingdom (GB); entity status: active; headquarters: York");
  assert.match(sayFields("Look up Oakmere Tools: number, status, address.", E, land), /^Oakmere Tools Limited: entity status: active; registration number: 01234567; registered address: 1 Mill Lane, Leeds, GB$/);
  assert.ok(!wantsFields("Is Oakmere Tools Limited active?")); assert.ok(!wantsFields("When was Oakmere Tools Limited incorporated?"));
});
test("extracts given in the question are judged without a look-up", () => {
  assert.match(givenExtract('KYB check: the applicant gives name "Harbour Lane Ltd", number 08123456, but the register returns "HARBOUR LANES LIMITED", number 08123465, status Active. Approve or reject?').answer, /^Do not approve yet: neither.*two digits swapped/);
  assert.match(givenExtract('The registry extract shows status "Dissolved" on 3 February 2024 but the contract was signed on 12 May 2024. What does that mean?').answer, /no longer existed.*99 days/);
  assert.match(givenExtract("A GLEIF record shows entity status ACTIVE and LEI registration status LAPSED since 2023. Is the company dissolved?").answer, /^No\./);
  for (const q of ["Is Siemens AG still active?", "What is the LEI of Apple Inc?", 'A supplier says it is "Siemens Energy AG", HRB 11111, Munich. Does that match the register?']) assert.equal(givenExtract(q), null, q);
});
