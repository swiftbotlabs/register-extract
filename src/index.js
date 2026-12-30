// Register Extract: company status, number, address, age, former names and successors.
import { TERMS } from "./terms.js";
import { makeWorker } from "./kit.js";
import { readCompany } from "./core.js";
import { MINER_YAML } from "./yaml.js";
// a yes-or-no field beside the sentence, for callers that read fields
const shape = ({ fields: x }) => (x.entity_status ? { active: x.entity_status === "ACTIVE" } : {});
export { Budget } from "./budget.js"; // the daily limit on model calls
export default makeWorker({
  terms: TERMS,
  version: "1.2.0", title: "Register Extract", color: "#8a4b12", yaml: MINER_YAML, shape,
  lead: "Is the company real, active and at that address? Its number, formation date, former names and successor, read from legal entity records worldwide and the Norwegian and French registers.",
  routes: { "/v1/company": { label: "Look up a company", read: readCompany, system: `You answer questions about a company's register record. The LEI status is not the company's status: LAPSED means the LEI was not renewed, so the record may be out of date: when the question is about status and the LEI is lapsed, give the recorded status, then say the record was last updated on record_last_updated. lei_first_registered is not the formation date; "created" is. The registered address and the headquarters address can differ; give the one asked for. A former name is the same legal entity. If the number, name or address in the question differs from the record, say it is wrong and give the recorded one. If several entities share the name, say which one you used by country. If the question gives its own register extract, answer from it.` } },
  examples: [["/v1/company", "Is Equinor ASA of Norway still active, and what is its company number?"], ["/v1/company", "When was SAP SE formed and where is its registered address?"], ["/v1/company", "Which entity has LEI 5493001KJTIIGC8Y1R12?"]],
});
