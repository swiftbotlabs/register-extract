# Register Extract

Looks up a company by name or LEI in the GLEIF legal entity records, with the open national registers of Norway and
France for companies that have no LEI. Returns the legal name, register number, jurisdiction, status, formation date,
registered and headquarters address, former names, successor and LEI status, and checks a number a counterparty has
given. Companies sharing a name are told apart by country and city.

A Telegraph miner for `CORPORATE_REGISTRY_LOOKUP_GENERAL`, running as a Cloudflare Worker.

Live: https://telegraph-m8-register.swiftbotlab.workers.dev (try-it page) · YAML: [/miner.yaml](https://telegraph-m8-register.swiftbotlab.workers.dev/miner.yaml)

## Endpoints

| Route | Answers |
| --- | --- |
| `GET /v1/company?query=...` | Register facts for a company named in the question, or for an LEI: is it active, what is its number, when was it formed, where is it registered, what was it called, who succeeded it. Two companies can be compared by age. |

`query` is the full question in plain words. For example:

```
curl -G https://telegraph-m8-register.swiftbotlab.workers.dev/v1/company --data-urlencode 'query=Is Equinor ASA of Norway still active, and what is its company number?'
```

Every reply has `answer`, `confidence` and `status` (`ok`, `not_found`, `bad_input` or `error`), and `details.record` holds everything that was read.
When a source does not answer, the reply names the part that could not be read just now. An unread source is never reported as "no record".

A question about a word of the subject, such as "What is an LEI?", is answered from a handwritten table (`src/terms.js`) without a lookup.

## Sources

- GLEIF API (legal entity identifier records, worldwide).
- Brønnøysund register of Norway and the French Sirene register, both open, when GLEIF has no match.

## Limits

- Outside Norway and France a company without an LEI is not found. The reply then says which records were searched, not that the company does not exist.
- About 130 large companies are known by their everyday name (BMW, HSBC) and lead to one checked record each. Any other short name is searched as written.
- Chief executives, staff numbers and revenue are not in these records, and the reply says so.
- GLEIF copies register data when an LEI is issued or renewed. A lapsed LEI can hold an old address.
- Directors, shareholders and accounts are not covered. A parent company is given only where the GLEIF records name one.

## When a language model is used

The records are always read by code. The model never supplies a record.

- **When:** after a successful read, a model compares the plain sentence with the question. If the sentence already answers it, the sentence is
  returned as it is. If something asked for is missing, the model writes a fuller `answer` from the record. It also answers questions that bring their
  own data and name nothing to look up. When the usual patterns find no company name, it picks the name out of the question.
- **Which one:** a small one, `gemma-4-26b-a4b-it`, compares (`glm-4.7-flash` when it does not reply). `gpt-oss-120b` answers questions that
  describe a situation or bring their own data. Each kind stands in for the other when it does not reply. All run on Cloudflare Workers AI. If none
  replies, you get the plain sentence.
- **Daily limit:** each miner spends a fixed amount on models per UTC day, and one caller at most half of it. After that every reply is the plain
  sentence, until midnight UTC. A question a model would have to answer from its own data then gets no answer.
- **What it sees:** the first 2,000 characters of the question and the first part of a long record.
- **The guard:** a model's wording is thrown away, and the plain sentence returned with a note in `details.note`,
  if it holds a figure that is in neither the record nor the question, if it calls a complete record incomplete, or if it does not open with the same
  yes or no as a plain sentence that gives one. The guard checks figures and the opening verdict, not every word. It lets through whole numbers up to 12, and it does not run on
  questions answered from their own data. When such an answer opens with "Confirmed", the words "On the facts given, nothing looked up:" stand before it.
- **How to tell:** `details.method` is `record` when no model worded the answer, `record, worded by a model` when one did, and
  `reasoning over the question's own data` when nothing was read. `details.model` names the model and `details.record_answer` keeps the plain sentence.

Questions and answers are written to the Worker's log, without the caller's address. Do not send secrets.

## Run and test

```
npm test                      # offline: recorded source replies, plus tests that change a record and expect a changed answer
npx wrangler@4 dev            # local Worker on :8903
```

## License

MIT
