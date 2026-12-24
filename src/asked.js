// What a request asks for, field by field, and questions that bring their own register extract.
import { plain } from "./core.js";
const day = (d) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : null);
const low = (s) => String(s || "").toLowerCase();
// label, the words that ask for it, and how it is read from a record row (land() writes a jurisdiction in words)
const FIELDS = [
  ["legal name", /\b(?:legal|registered|official|company|entity|full|exact) names?\b|\bname of the (?:company|entity)\b/i, (e) => e.legal_name],
  ["LEI", /\bLEI\b(?! (?:registration )?status| renew)|\blegal entity identifier\b/i, (e) => e.lei],
  ["jurisdiction", /\bjurisdictions?\b|\bcountry of (?:incorporation|registration|formation)\b|\b(?:which|what) (?:country|state)\b/i, (e, land) => land(e.jurisdiction)],
  ["entity status", /\b(?:entity|company|registration|corporate|current|legal|operating)? ?status\b|\bactive or\b/i, (e) => low(e.entity_status)],
  ["LEI registration", /\bLEI (?:registration )?status\b|\bregistration status of (?:the|its) LEI\b/i, (e) => low(e.lei_status)],
  ["registration number", /\b(?:registration|register|registry|registered|company|entity|incorporation|national|local|business)(?: registration)? (?:numbers?|no\b|id\b|ids\b|identifiers?)|\bnational registration\b|\b(?:KvK|CRN|HRB|SIREN|CVR|EIN|OGRN)\b|(?<!LEI )\bnumber\b(?=\s*(?:,|and\b|;|\.|\?|$))/i, (e) => e.register_number],
  ["created", /\b(?:incorporation|formation|creation|founding|registration|established|incorporated) dates?\b|\bdate of (?:incorporation|formation|creation|registration)\b|\bwhen (?:was|were|it was) \b[^?]*\b(?:incorporated|formed|created|founded|registered)\b/i, (e) => day(e.created)],
  ["legal form", /\b(?:legal|company|entity|corporate) (?:form|type)\b/i, (e) => e.form_name],
  ["headquarters", /\bhead ?quarters?\b|\bHQ\b|\bhead office\b/i, (e, land, t) => (/\b(?:headquarters?|HQ|head office)(?: (?:legal )?(?:city|town|location(?:'s)? city))\b|\bcity of (?:its |the )?(?:headquarters|head office)\b/i.test(t) ? e.hq_city : e.headquarters_address) || e.hq_city || e.registered_address],
  ["registered address", /\b(?:registered|legal|official) (?:office|address|seat)\b|(?<!headquarters? )\baddress\b/i, (e) => e.registered_address],
  ["legal city", /\b(?:legal|registered) (?:city|town|location)\b|\bcity ?(?:\/|and|,) ?country\b|\blegal address city\b/i, (e, land) => [e.city, String(e.jurisdiction || "").slice(0, 2)].filter(Boolean).join(", ")],
  ["parent", /\bparent\b|\bowner(?:ship)?\b/i, (e) => e.direct_parent || e.ultimate_parent],
  ["next LEI renewal", /\brenew/i, (e) => day(e.lei_next_renewal)],
  ["last updated", /\blast (?:updated?|verified)\b|\bupdate date\b/i, (e) => day(e.record_last_updated)],
];
export const fieldsAsked = (t) => FIELDS.filter(([, re]) => re.test(t));
// three things asked for, or two in an order such as "return the legal name and the city"
export function wantsFields(t) { const n = fieldsAsked(t).length; return n >= 3 || (n >= 2 && /\b(return|provide|give|report|list|state|extract|supply|include|fetch|look up|verify its|get)\b/i.test(t)); }
export function sayFields(t, e, land) { const F = fieldsAsked(t); return (F.some(([k]) => k === "legal name") ? "" : `${e.legal_name}: `) + F.map(([label, , get]) => `${label}: ${get(e, land, t) || "not recorded"}`).join("; ").replace(/^legal/, "Legal"); }
const M = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const dates = (t) => [...t.matchAll(/\b(\d{4})-(\d\d)-(\d\d)\b|\b(\d{1,2})(?:st|nd|rd|th)? ([A-Z][a-z]{2})[a-z]*\.?,? (\d{4})\b|\b([A-Z][a-z]{2})[a-z]*\.? (\d{1,2}),? (\d{4})\b/g)].map((m) => { const p = (x) => String(x).padStart(2, "0"), mo = (x) => p(M.indexOf(low(x)) + 1), d = m[1] ? m[0] : m[4] ? `${m[6]}-${mo(m[5])}-${p(m[4])}` : `${m[9]}-${mo(m[7])}-${p(m[8])}`; return { d, i: m.index }; }).filter((x) => !/-00/.test(x.d));
const swapped = (a, b) => { const x = a.replace(/\W/g, ""), y = b.replace(/\W/g, ""); if (x === y || x.length !== y.length) return false; const D = [...x].map((c, i) => (c === y[i] ? -1 : i)).filter((i) => i >= 0); return D.length === 2 && x[D[0]] === y[D[1]] && x[D[1]] === y[D[0]]; };
// scenarios whose facts are all in the question; null when there is something to look up
export function givenExtract(q) {
  const t = String(q).replace(/[“”]/g, '"'), own = (answer, record) => ({ status: "ok", final: true, source: "the facts in the question; no register was read", answer, record, fields: {} });
  if (/\b(entity )?status\b[^.?]{0,20}\bactive\b/i.test(t) && /\blapsed\b/i.test(t) && !/\b[0-9A-Z]{18}\d{2}\b/.test(t) && /\?/.test(t) && !/\b(of|for|is|does) [A-Z][\w&.-]+ [A-Z]/.test(t.replace(/\b(LEI|GLEIF|ACTIVE|LAPSED)\b/g, ""))) return own("No. Entity status ACTIVE says the company still exists. LAPSED only says its LEI was not renewed in time, so the reference data has not been confirmed since. Check the national company register for its present status, and ask the company to renew the LEI.", { entity_status: "ACTIVE", lei_status: "LAPSED" });
  const end = t.match(/\b(dissolved|struck off|deregistered|ceased|removed from the register|liquidated)\b/i), sign = t.match(/\b(signed|executed|entered into|concluded|dated|invoiced?|issued)\b/i), D = dates(t);
  if (end && sign && D.length === 2 && /\?/.test(t)) { const near = (m) => [...D].sort((a, b) => Math.abs(a.i - m.index) - Math.abs(b.i - m.index))[0]; let e = near(end), s = near(sign); if (e === s) s = D.find((x) => x !== e);
    const days = Math.round((Date.parse(s.d) - Date.parse(e.d)) / 864e5); return own(days > 0 ? `The company no longer existed when it was signed: it was ${low(end[1])} on ${day(e.d)}, ${days} days before ${day(s.d)}. A dissolved company cannot enter a contract, so it is not bound by it. Stop payments, and find out whether it was restored to the register or who signed in its place.` : `The company still existed when it was signed: ${day(s.d)} is ${-days} days before it was ${low(end[1])} on ${day(e.d)}. The contract was validly made, but no one is left to perform it now unless a successor took it over or the company is restored.`, { ended: e.d, signed: s.d, days_between: days }); }
  const names = [...t.matchAll(/"([^"]{3,120})"/g)].map((m) => m[1]).filter((n) => /[a-z]{2}/i.test(n) && !/^(active|dissolved|inactive|lapsed|issued)$/i.test(n)), num = [...t.matchAll(/\b(?:number|no\.?|reg(?:istration)?\.?(?: number| no\.?)?|HRB|CRN)\s*:?\s*([A-Z]{0,3} ?\d[\d. /-]{3,}\d)\b/gi)].map((m) => m[1].trim());
  if (names.length === 2 && num.length === 2 && /\b(register|registry|record|extract|Companies House)\b/i.test(t) && /\b(return|show|say|state|give|has|list|hold|approve|reject|match|accept)/i.test(t)) { const sameN = plain(names[0]) === plain(names[1]), sameNo = num[0].replace(/\W/g, "") === num[1].replace(/\W/g, "");
    return own(sameN && sameNo ? `Match: the name and the number ${num[0]} agree with the register.` : `Do not approve yet${sameNo ? ": the number agrees, but the name does not" : sameN ? ": the name agrees, but the number does not" : ": neither the name nor the number agrees"}. ${sameN ? "" : `The applicant gives "${names[0]}", the register "${names[1]}". `}${sameNo ? "" : `The numbers are ${num[0]} and ${num[1]}${swapped(num[0], num[1]) ? ", with two digits swapped, which may be a typing error" : ""}. `}Ask for the certificate of incorporation and look the correct number up again; an active status does not repair a mismatch.`, { name_given: names[0], name_registered: names[1], number_given: num[0], number_registered: num[1] }); }
  return null;
}
