// Shared shell of the miners: reads the question, calls the app's own record reader, writes a short verdict-first answer.
// A language model may word the answer, but only from what was read; any figure it adds that is in neither the record nor
// the question makes the reply fall back to the plain template sentence (see numbersOk).
import { metered, bodyOf } from "./budget.js";
const TEXT = (out) => !out ? "" : typeof out.response === "string" ? out.response : out.choices?.[0]?.message?.content
  || (Array.isArray(out.output) ? out.output.filter((o) => o.type === "message").flatMap((o) => o.content || []).map((c) => c.text || "").join("\n") : "");
// Two sizes, to stay inside a daily model allowance: "low" jobs (pick a name, check a draft) go to a small model, "medium"
// jobs (weigh a situation) to a large one. Each list is tried in order until one replies.
const SMALL = ["@cf/google/gemma-4-26b-a4b-it", "@cf/zai-org/glm-4.7-flash"], LARGE = "@cf/openai/gpt-oss-120b";
// A small job that takes longer than 5 seconds, or a large one longer than 15, is given up: the sentence read from the record is then the answer.
export async function askModel(ai, system, input, effort = "low", ms = effort === "low" ? 5000 : 15000) {
  let timer; const late = new Promise((k) => { timer = setTimeout(k, ms, null); });
  try { return await Promise.race([tryModels(ai, system, input, effort), late]); } finally { clearTimeout(timer); }
}
async function tryModels(ai, system, input, effort) {
  for (const id of effort === "low" ? [...SMALL, LARGE] : [LARGE, ...SMALL]) {
    try {
      const t = TEXT(await ai.run(id, id === LARGE ? { instructions: system, input, reasoning: { effort }, max_output_tokens: 900 }
        : { messages: [{ role: "system", content: system }, { role: "user", content: input }], max_tokens: 500, temperature: 0.1, chat_template_kwargs: { enable_thinking: false } }));
      if (t) return { text: String(t), model: id.split("/").pop() };
    } catch (e) { if (/4006|allocation/.test(String(e?.message || e))) return null; /* allowance used up: no model will reply */ }
  }
  return null;
}
// A question that brings its own facts may still name something to look up. Asks a model which it is; true when unsure.
export async function wantsLookup(env, text, what) {
  const unnamed = UNNAMED.test(text.trim()) && !NAMED.test(text); // "A manuscript cites ...": a scenario, not a record to look up
  if (!env?.AI || !(ownData(text) || unnamed)) return true;
  const m = await askModel(env.AI, `Decide how a question must be answered. Reply with one JSON object only: {"lookup": true} if it asks to look up, find or check ${what} against real records; {"lookup": false} if it already gives the facts (a scenario, extract, search result or comparison) and asks for a judgment, rule or explanation.`, text.slice(0, 2000));
  if (!m) return !unnamed; // no model available
  return lastJson(m.text)?.lookup !== false;
}
const UNNAMED = /^(suppose|assume|if)\b|^(a|an|one|two|our) (?:[\w-]+ )?(manuscript|paper|study|review|protocol|pool|vault|stablecoin|miner|mining|validator|farm|fleet|company|supplier|register|extract)\b/i, NAMED = /0x[0-9a-f]{8}|\b10\.\d{4,}\/|\bPMID|\barXiv|\b(index|validator|block) #?\d/i;
export function lastJson(text) {
  const s = String(text || ""), end = s.lastIndexOf("}");
  for (let i = s.indexOf("{"); i >= 0 && i < end; i = s.indexOf("{", i + 1)) { try { return JSON.parse(s.slice(i, end + 1)); } catch { /* next */ } }
  return null;
}
const nums = (s) => (String(s).replace(/(\d),(?=\d{3}\b)/g, "$1").match(/0x[0-9a-f]+|\d+(?:\.\d+)?/gi) || []).map((x) => x.toLowerCase());
// true when every figure in the answer is in the record or the question (or is a plain rounding of one that is)
export function numbersOk(answer, ...sources) {
  const have = new Set(sources.flatMap(nums)), vals = [...have].filter((x) => !x.startsWith("0x")).map(Number);
  return nums(answer).every((n) => {
    if (have.has(n)) return true;
    if (n.startsWith("0x")) return n.length < 42 ? [...have].some((h) => h.startsWith(n)) : false;
    const v = Number(n), d = (n.split(".")[1] || "").length;
    if (d === 0 && v <= 12) return true; // counts and list numbers
    return vals.some((x) => Math.abs(x - v) <= 0.5000001 * 10 ** -d && (d > 0 || x >= 100));
  });
}
const OWN = `Write for a reader who wants the verdict first. One to three short sentences, under 70 words. The question brings its own facts: decide from them and from the rules above, and commit to a clear answer.
Show the one step of arithmetic or logic that decides it. Do not claim to have looked anything up, and do not say that a record is missing. If the facts truly cannot settle it, name the one fact that would. Never state a published figure, price or date from memory: when the question asks for one it does not give, say that it was not looked up.`;
const RULES = `Write for a reader who wants the verdict first. One or two short sentences, under 80 words. Answer exactly what was asked and nothing else:
no source names, no reading time, no advice, no caveats the question did not ask for. Use only the record below and the facts in the question. Never invent a figure, name, hash or date;
if the record does not hold what was asked, say so plainly.
A draft answer written from the record is given; it is correct. First decide whether it already gives what the question asks for, including a clear yes or no if the question needs one.
If it does, reply {"keep": true}. If it leaves out something asked for that the record holds, reply {"keep": false, "answer": "..."} with the full answer: verdict first, then the figures or names behind it, never contradicting the draft.`;
const WEIGH = `Write for a reader who wants the verdict first. One to three short sentences, under 80 words. The question describes a real situation. Decide from its facts together with the record below, and commit to a clear answer.
Where the question states its own figures or facts, use those. Give the one or two facts that decide it. Never invent a figure, name, version or date, and do not mention what the record lacks unless it changes the decision. A draft answer from the record alone is given; it does not know the situation.`;
const side = (t) => (/^\W*(yes|confirmed|right|correct|true|success)\b/i.test(t) ? 1 : /^\W*(no|not|false|wrong|incorrect|invalid|it (?:has )?(?:failed|reverted)|failed|reverted|pending)\b/i.test(t) ? -1 : 0);
const LACKS = /\b(records?|data|information|details)\b[^.]{0,40}\b(does not|do not|doesn.t|lacks?|not contain|cannot|no information)\b|\bnot (present|included|listed|available) in the (provided |given )?(record|data)|\bcannot (be )?(determined?|verif|confirm)/i;
const DOUBT = /\b(?:inconclusive|unclear|uncertain|undetermined)\b/i;
const UNREAD = /\b(?:could|can) ?not (?:all )?be (?:read|counted|reached|checked)\b|\bdid not (?:answer|reply)\b|\bnot read\b/i;
// why a model's wording is not used, or null when it is fine
export function flaw(a, r, question) {
  if (UNREAD.test(r.answer || "") && !UNREAD.test(a)) return "it left out that a source was not read";
  if (r.weigh) return numbersOk(a, cut(r.record, 20000), question, r.answer || "") ? null : "it held a figure that was not in the record";
  if (!numbersOk(a, cut(r.record, 20000), question, r.answer || "")) return "it held a figure that was not in the record";
  if (LACKS.test(a) && !LACKS.test(r.answer || "")) return "it called the record incomplete when it was not";
  if (DOUBT.test(a) && !DOUBT.test(r.answer || "")) return "it called the result open when the record settles it";
  if (side(r.answer || "") && side(a) !== side(r.answer)) return "its opening verdict contradicted the record";
  return null;
}
const cut = (o, n) => JSON.stringify(o).slice(0, n);
// a date that is not on the calendar ("30 February 2024", "2025-13-01"), as the question wrote it, or null
export function noSuchDate(text) {
  const s = String(text || ""), M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], N = "(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)(?:[a-z]{0,6}\\.?)", top = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  for (const m of s.matchAll(/(?<![\w./-])((?:19|20)\d\d)-(\d\d)-(\d\d)(?![\w/-])/g)) if (+m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > top(+m[1], +m[2])) return m[0];
  for (const m of s.matchAll(new RegExp(`(?<![\\d.,-])(\\d{1,2})(?:st|nd|rd|th)? (?:of )?${N},? ((?:19|20)\\d\\d)\\b`, "g"))) if (+m[1] < 1 || +m[1] > top(+m[3], M.indexOf(m[2]) + 1)) return m[0];
  for (const m of s.matchAll(new RegExp(`\\b${N} (\\d{1,2})(?:st|nd|rd|th)?,? ((?:19|20)\\d\\d)\\b`, "g"))) if (+m[2] < 1 || +m[2] > top(+m[3], M.indexOf(m[1]) + 1)) return m[0];
  return null;
}
// Questions about a word, not about a record: "What is an SPF record?", "Difference between APR and APY?". The table is written by hand.
const ASKS = /^\W*(?:please |can you |could you )?(?:(?:tell me )?what(?:['’]s| is| are| does| do)|explain|define|describe|how (?:is|are|does|do)|why (?:is|are|do|does)|(?:the )?difference between|meaning of)\b/i;
const FIELD = "(?:DNS|e-?mail|(?:e-?mail )?security|cyber ?security|DeFi|crypto(?:currency|currencies)?|finance|air quality(?: monitoring| reports?)?|weather(?: alerts?| forecasts?)?|mining|bitcoin(?: mining)?|ethereum|blockchains?|science|research|(?:academic |scientific )?publishing|compliance|sanctions(?: screening)?|networking|domains?|companies|banking|staking|vulnerability management|people)";
export const asksMeaning = (q) => ASKS.test(q) && q.length < 200 && !/\b(now|today|current(?:ly)?|latest|yesterday|tomorrow|right now|this (?:week|month|year)|20\d\d)\b|0x[0-9a-f]{6}|\bCVE-\d/i.test(q);
// nothing to look up and a question about how something works: a model may answer it, but never a question that names a place, a company or a coin
// The model reasons over the facts in the question. With fewer than two figures given there is nothing to work a new figure out from, so one that stands
// neither in the question nor in the service's own rules comes from the model's memory and is not passed on. Names such as ERC-20 or HTTP 200 are no figures.
const numbersIn = (s) => (String(s).replace(/[\u2010-\u2015]/g, "-").replace(/\b(?:HTTP|TCP|UDP|port|article|section|step|RFC)\s*\d+|\b[A-Za-z]{2,}-?\d+\b/gi, " ").match(/\d[\d,]*(?:\.\d+)?/g) || []).map((x) => Number(x.replace(/,/g, "")));
export function fromMemory(a, question, system) {
  if (general(question)) return null; const given = numbersIn(question.replace(/\b(?:19|20)\d\d-\d\d(?:-\d\d)?\b|\b(?:19|20)\d\d\b/g, " ")); if (given.length > 1) return null;
  const known = new Set([...(String(question).match(/\d[\d,]*(?:\.\d+)?/g) || []).map((x) => Number(x.replace(/,/g, ""))), ...numbersIn(system), 0, 1, 2, 3, 100]), odd = numbersIn(a).find((n) => !known.has(n)); return odd === undefined ? null : `${odd} stands neither in the question nor in the rules`;
}
export const general = (q) => asksMeaning(q) && /\b(difference|meaning|means?|explain|define|works?|calculated|computed|measured|harmful|dangerous|why)\b/i.test(q) && !/[\w-]+\.[a-z]{2,}\b/.test(q) && !(q.replace(/^\W*\w+/, "").match(/\b\p{Lu}\p{Ll}{2,}/gu) || []).length;
export function meaning(q, terms) {
  if (!terms) return null; q = q.replace(/^\W*how (?:does|do|is|are) (.{2,40}?) (?:differ(?:ent)?|different) from (.{2,40}?)\W*$/i, "difference between $1 and $2").replace(/\bexplain what (.{2,50}?) (?:is|are|means?)\b/i, "explain $1").replace(/^\W*what (triggers|counts as) /i, "what is ").replace(/,? and (?:why|how|what)\b.*$/i, ""); if (!asksMeaning(q)) return null; const s = q.replace(ASKS, " ").replace(/["“”'’?!.]+(?=\s|$)|["“‘]/g, " ").replace(/\b(?:[Tt]he|an|a|exactly|actually|simply|in simple terms|and why)\b/g, " ").replace(/\b(?:difference between|meaning of|stand for)\b/gi, " ").replace(/\s+/g, " ").trim();
  const figure = /^\W*what(?:['’]s| is) the\b/i.test(q); for (const [re, answer, amount] of terms) if (!(amount && figure) && new RegExp(`^(?:${re})(?: (?:mean|measure|tell you|work|works|calculated|computed|defined|measured|used for|for|do))?(?: (?:in|on|for|when it comes to) (?:${FIELD}))?$`, "i").test(s)) return answer; return null;
}
export function makeWorker(cfg) {
  const json = (b, status = 200, age = 60) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "cache-control": `public, max-age=${age}` } });
  async function answer(route, q, env, f = fetch) {
    const t0 = Date.now(), question = String(q.query || q.q || q.question || "").replace(/\s{2,}/g, (m) => (m.includes("\n") ? "\n" : " ")).trim();
    let r;
    const odd = !ownData(question) && noSuchDate(`${q.date || ""} ${question}`);
    const word = !odd && meaning(question, cfg.terms); try { r = word ? { status: "ok", final: true, source: "standard definitions, written into this service", answer: word } : odd ? { status: "bad_input", final: true, answer: `There is no ${odd.replace(/,$/, "")} on the calendar, so nothing was looked up. Please check the date.` } : await route.read(f, q, question, env); } catch (e) { r = { status: "error", answer: `Not answered: the read failed (${String(e.message || e).slice(0, 120)}). No figure is given rather than a guess.` }; }
    const out = { ...(r.fields || {}), ...(r.fields && cfg.shape ? cfg.shape(r, route) : {}), answer: r.answer, confidence: r.status === "ok" ? 0.95 : r.status === "not_found" ? 0.8 : 0.2, status: r.status, details: { method: "record", ...(r.record ? { record: r.record } : {}), ...(r.source ? { source: r.source } : {}), read_at: new Date().toISOString(), version: cfg.version } };
    const own = r.status === "bad_input" && (r.own || ownData(question) || general(question)); // the question brings its own data and there is nothing to look up
    if (env?.AI && question && !r.final && (r.status === "ok" || own)) {
      const m = await askModel(env.AI, `${route.system}\n${own ? OWN : r.weigh ? WEIGH : RULES}`, `Now: ${new Date().toISOString().slice(0, 16)}Z\n${r.record ? `Record read by this service just now:\n${cut(r.record, r.weigh ? 6000 : 4000)}\n\nDraft answer: ${r.answer}\n\n` : ""}Question:\n${question.slice(0, 2000)}\n\nReply with one JSON object only${own || r.weigh ? ': {"answer": "..."}' : ""}.`, own || r.weigh ? "medium" : "low");
      const j = m && lastJson(m.text), a0 = j && (j.keep === true && !own ? r.answer : String(j.answer || "").replace(/^(verdict|answer)\s*[:–-]\s*/i, "").trim()), a = r.weigh ? a0 : a0 && !own && a0.length < 25 && side(a0) && !side(r.answer) ? `${side(a0) > 0 ? "Yes" : "No"}. ${r.answer}` : a0 && !own && a0.length < 25 && side(a0) === side(r.answer) ? r.answer : a0; // a bare yes or no gets the record's sentence behind it
      const bad = a ? (own ? fromMemory(a, question, route.system) : flaw(a, r, question)) : null;
      if (a && !bad) { out.answer = own && /^\W*(not )?confirmed\b/i.test(a) ? `On the facts given, nothing looked up: ${a}` : a; out.status = "ok"; out.confidence = own ? 0.75 : 0.9; Object.assign(out.details, { method: own ? "reasoning over the question's own data" : a === r.answer ? "record" : r.weigh ? "record weighed with the question's facts by a model" : "record, worded by a model", model: m.model, record_answer: r.answer }); }
      else if (a) { out.details.note = `a model's wording was discarded because ${bad}`; console.log(JSON.stringify({ discarded: a, bad })); }
    }
    if (r.weigh && r.status === "ok" && !out.details.model) out.details.note = "answered from the record alone; the situation described in the question was not weighed";
    out.details.latency_ms = Date.now() - t0;
    return out;
  }
  return {
    answer,
    async fetch(request, env) {
      const url = new URL(request.url), p = url.pathname.replace(/\/+$/, "") || "/";
      if (request.method === "OPTIONS") return new Response(null, { headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST", "access-control-allow-headers": "content-type" } });
      if (cfg.routes[p]) {
        const q = Object.fromEntries(url.searchParams.entries());
        if (request.method === "POST") { const body = await bodyOf(request); if (body === null) return json({ error: "send at most 20 kB" }, 413, 0); try { const b = JSON.parse(body); if (b && typeof b === "object") for (const [k, v] of Object.entries(b)) if (v != null && typeof v !== "object" && Object.keys(q).length < 20) q[k] = String(v); } catch { /* query string only */ } }
        for (const k of Object.keys(q)) q[k] = String(q[k]).slice(0, ["query", "q", "question"].includes(k) ? 4000 : 300);
        const out = await answer(cfg.routes[p], q, metered(env, request));
        console.log(JSON.stringify({ route: p, q, status: out.status, via: out.details.method, a: String(out.answer).slice(0, 300), ms: out.details.latency_ms }));
        return json(out, 200, out.status === "ok" ? 60 : 0);
      }
      if (p === "/health") return json({ ok: true, version: cfg.version, time: new Date().toISOString() }, 200, 0);
      if (p === "/miner.yaml" || cfg.files?.[p]) return new Response(cfg.files?.[p] || cfg.yaml, { headers: { "content-type": "text/yaml; charset=utf-8", "access-control-allow-origin": "*" } });
      if (p === "/") return new Response(page(cfg), { headers: { "content-type": "text/html; charset=utf-8" } });
      return json({ error: "not found", endpoints: [...Object.keys(cfg.routes).map((r) => `${r}?query=`), "/miner.yaml", "/health"] }, 404, 0);
    },
  };
}
export const ownData = (s) => s.length > 60 && ((s.match(/\d[\d,.]*/g) || []).length >= 3 || /\|\s*:?-{3,}|\{\s*"|\b(suppose|assume|scenario|given|returns?|returned|shows?|what should|how should|should (we|i|the|it)|why)\b/i.test(s));
// one read of a JSON source; replies are cached at the edge for the time given in opt.keep (seconds)
const once = async (f, url, opt, ms) => { const r = await f(url, { ...opt, ...(opt.keep ? { cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": opt.keep, "300-599": 0 } } } : {}), signal: AbortSignal.timeout(ms), headers: { accept: "application/json", "user-agent": "record-reader/1.0", ...(opt.headers || {}) } }); if (!r.ok) throw Object.assign(new Error(`${new URL(url).host} answered HTTP ${r.status}`), { http: r.status }); return r.json(); };
const refused = (e) => e?.http && e.http !== 429 && e.http < 500; // an answer in itself, such as 404: asking again would not change it
// a second read after a rate limit, a server error or a dropped connection, and beside the first one when that is still silent after 3 seconds
export const getJson = async (f, url, opt = {}, ms = 9000) => {
  if (opt.again) return once(f, url, opt, ms); const first = once(f, url, opt, ms); let timer;
  if (ms > 9000 || opt.method) return first.catch(async (e) => { if (!e?.http && ms > 9000 || refused(e)) throw e; if (e?.http) await new Promise((k) => setTimeout(k, 900)); return once(f, url, opt, Math.min(ms, e?.http ? ms : 7000)); });
  const early = await Promise.race([first.then((v) => ({ v }), (e) => ({ e })), new Promise((k) => { timer = setTimeout(k, 3000, null); })]); clearTimeout(timer);
  if (early?.e) { if (refused(early.e)) throw early.e; if (early.e.http) await new Promise((k) => setTimeout(k, 900)); return once(f, url, opt, Math.min(ms, early.e.http ? ms : 7000)); }
  if (early) return early.v;
  return new Promise((done, fail) => { let left = 2; for (const p of [first, once(f, url, opt, Math.min(ms, 7000))]) p.then(done, (e) => { if (refused(e) || !--left) fail(e); }); });
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const page = (c) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(c.title)}</title><style>
:root{--bg:#f4f6f8;--ink:#14181d;--mut:#55606b;--line:#d6dde4;--acc:${c.color || "#1f4f8f"}}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:780px;margin:0 auto;padding:28px 18px 60px}h1{font-size:28px;margin:0 0 6px}.lead{color:var(--mut);margin:0 0 22px}form{display:grid;gap:10px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:16px}
label{font-size:13px;color:var(--mut)}textarea,select{width:100%;padding:11px 12px;border:1px solid var(--line);border-radius:8px;font:inherit;background:#fff}button{padding:12px;border:0;border-radius:8px;background:var(--acc);color:#fff;font:600 16px system-ui;cursor:pointer}
.ex{display:grid;gap:6px;margin-top:12px}.ex button{background:#e6eaef;color:var(--ink);font:14px system-ui;padding:8px 10px;text-align:left;overflow-wrap:anywhere}.card{margin-top:16px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:16px}.a{font-size:19px;margin:0 0 8px;overflow-wrap:anywhere}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;background:#eef1f4;padding:10px;border-radius:8px;max-height:320px;overflow:auto}code{background:#e6eaef;padding:1px 5px;border-radius:4px;overflow-wrap:anywhere}a{color:var(--acc)}</style></head><body><main>
<h1>${esc(c.title)}</h1><p class="lead">${esc(c.lead)}</p><form id="f"><div><label for="r">Kind of question</label><select id="r">${Object.entries(c.routes).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join("")}</select></div><div><label for="q">Question</label><textarea id="q" rows="3"></textarea></div><button>Read the record</button></form>
<div class="ex">${c.examples.map(([r, t]) => `<button type="button" data-r="${r}">${esc(t)}</button>`).join("")}</div><div id="out" aria-live="polite"></div>
<p>API: ${Object.keys(c.routes).map((k) => `<code>GET ${k}?query=...</code>`).join(" ")}. Miner file: <a href="${Object.keys(c.files || {}).at(-1) || "/miner.yaml"}">${Object.keys(c.files || {}).at(-1) || "/miner.yaml"}</a>.</p></main><script>
const $=s=>document.querySelector(s),el=(t,x,c)=>{const e=document.createElement(t);e.textContent=x;if(c)e.className=c;return e};
async function go(){const o=$("#out");o.replaceChildren(el("div","Reading...","card"));try{const d=await(await fetch($("#r").value+"?"+new URLSearchParams({query:$("#q").value}))).json();const c=el("div","","card");c.append(el("p",d.answer,"a"),el("pre",JSON.stringify(d,null,1)));o.replaceChildren(c)}catch(e){o.replaceChildren(el("div","The request failed: "+e,"card"))}}
$("#f").addEventListener("submit",e=>{e.preventDefault();go()});document.querySelectorAll(".ex button").forEach(b=>b.addEventListener("click",()=>{$("#r").value=b.dataset.r;$("#q").value=b.textContent;go()}));</script></body></html>`;
