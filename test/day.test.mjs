import test from "node:test"; import assert from "node:assert/strict"; import { localDay } from "../src/core.js";
test("a stamp that is midnight abroad gives the company's own day", () => {
  for (const [stamp, day] of [["2024-08-31T22:00:00Z", "2024-09-01"], ["2026-12-09T15:00:00Z", "2026-12-10"], ["2011-10-04T18:30:00Z", "2011-10-05"], ["2025-10-23T12:00:00Z", "2025-10-23"], ["2019-01-04T05:00:00Z", "2019-01-04"], ["2020-12-31T23:00:00.000Z", "2021-01-01"], ["1999-05-06", "1999-05-06"], [null, null]]) assert.equal(localDay(stamp), day);
});
