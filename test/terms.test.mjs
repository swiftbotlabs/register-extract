// A question about a word gets its meaning; a question about a thing still goes to the records.
import test from "node:test"; import assert from "node:assert/strict";
import { general, meaning } from "../src/kit.js"; import { TERMS } from "../src/terms.js";
test("every entry can be reached and is a full sentence", () => { for (const [re, answer] of TERMS) { new RegExp(re, "i"); assert.match(answer, /^.{40,}[.]$/s); assert.ok(answer.length < 520, answer.slice(0, 40)); } });
test("a question that names something is never answered from the table", () => { for (const q of ["What is the AQI in Oslo?", "What is the MX record of example.com?", "What is the LEI of Siemens?", "What is the TVL of Curve?", "What is the hashprice now?", "What is the nonce of 0x1234567890?"]) { assert.equal(meaning(q, TERMS), null, q); assert.equal(general(q), false, q); } });
