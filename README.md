# DRC-420 — BRC-420 on Dogecoin: editions with creator royalties

**This repository is the canonical public specification for DRC-420 (`p: "drc-420"`), BRC-420 ported to Dogecoin.** A creator deploys an inscription they hold and sets a supply and a price in DOGE. Anyone can then mint numbered editions with BRC-420's own `/content/<id>` mint, paying the creator in the mint's commit or reveal. The rules, schemas, worked vectors, state root, and HTTP API are in this tree. Status: **Draft 0.2**. Mainnet already carries DRC-420 records: the Doge Box collection, described by the [box profile](docs/COLLECTIONS.md).

---

## Design principles

DRC-420 is meant to be explained on one page and checked by anyone. Every rule below is a pure function of the Dogecoin chain.

**1. BRC-420 as written, wherever Dogecoin allows.** Same deploy fields, same string numbers, same `/content/` mint, same commit payment. Changes are listed one by one in [docs/BRC-420.md](docs/BRC-420.md), each with its reason.

**2. Holding the source is the right to deploy it.** A deploy counts only if its transaction spends the source inscription, which is ord's own parent test. Nobody can deploy someone else's art or make themselves royalty receiver on it. One deploy made before this was written down is accepted by name ([spec §3.1](spec.md#31-genesis-exception)).

**3. First valid deploy wins, for good.** A source has at most one deploy, whoever holds it later. Supply, price, recipient and royalty are fixed by it.

**4. The recipient never moves.** It is output 0 of the deploy transaction. Selling the deploy inscription changes nothing about who is paid.

**5. Every payment counts once.** A mint may pay in its commit (BRC-420) or its reveal. Each transaction's payment is used once, in chain order, so one output can pay for a batch and nothing is counted twice.

**6. Editions are numbered in chain order.** The Nth valid mint is edition N, up to `max`. Everything after is ignored, and a wallet that pays for it is not refunded ([spec §9](spec.md#9-what-can-go-wrong-known-properties)).

**7. A sale royalty is a promise, not a rule.** A deploy may declare one. Marketplaces may honour it. Nothing on Dogecoin enforces it, and nobody may say it does.

**8. No protocol fees, stakes, burns or knobs.** The only cost is the creator's price and the network fee.

**9. The indexer is just a reader.** State is deploys, mints and used payments (`D/M/P`). Any two indexers reach the same records and the same `drc420-state/2` root. APIs are conveniences, not authorities.

**10. Obviously correct over clever.** If a rule needs a paragraph of edge cases, it is cut. The [spec](spec.md#13-considered-and-left-out) records each cut and why.

---

## Start here

| You are… | Then read |
| --- | --- |
| A creator or wallet builder | [spec.md](spec.md), then [docs/BUILDING.md](docs/BUILDING.md) (transaction shapes, dust, what to check before paying) |
| Building an indexer | [docs/INDEXING.md](docs/INDEXING.md), [CONFORMANCE.md](CONFORMANCE.md), `vectors/` and `reference/` |
| Comparing to BRC-420 | [docs/BRC-420.md](docs/BRC-420.md) |
| Indexing Doge Box (pools, items, boxes) | [docs/COLLECTIONS.md](docs/COLLECTIONS.md) (box profile; outside the core state) |
| Using it with Dogemaps | [docs/DMAPS.md](docs/DMAPS.md) |
| Rendering recursive assets | [docs/RECURSION.md](docs/RECURSION.md) |
| An AI agent | [AGENTS.md](AGENTS.md) and [llms.txt](llms.txt) |

### The two bodies

```json
{ "p": "drc-420", "op": "deploy", "id": "<source id>", "max": 1000, "price": "4.20", "name": "Doge Orbit" }
```

```text
/content/<source id>
```

`price` is decimal DOGE. The deploy's reveal spends the source. The mint's content type is the source's, and its commit or reveal pays the recipient.

### What is stable now vs what is waiting

| Feature | Status | Implement today? |
| --- | --- | --- |
| `deploy` and `/content/` mint rules, strict JSON, state records `D/M/P` and the `drc420-state/2` root | **Draft 0.2.** [spec.md](spec.md), [docs/INDEXING.md](docs/INDEXING.md), vectors in [vectors/](vectors/) | **Yes**, and tell us what is unclear |
| Box profile (Doge Box pools, items, boxes) | **Non-consensus extension**, [docs/COLLECTIONS.md](docs/COLLECTIONS.md). Live on mainnet | Yes, for display |
| ÐMaps gate `"gate": "dogemap"` | In the draft. Needs the ÐMaps title set | Yes, if you also index ÐMaps |
| Scenes on a parcel via a ÐLand pack and build | **Non-consensus convention**, [docs/DMAPS.md](docs/DMAPS.md) | Optional |
| HTTP API | **Contract only.** [docs/API.md](docs/API.md), [docs/openapi.yaml](docs/openapi.yaml) | Build to it |
| Recursion limits, rendering, resource formats | **Non-consensus guidance**, [docs/RECURSION.md](docs/RECURSION.md) | Optional |
| Mainnet | Live records since block 6,499,765. There is no activation height; the rules apply from block 0 | Index from genesis for canonical roots |

Breaking changes, if any, are dated changelog revisions, not silent rewrites.

---

## Run the conformance tests

```bash
git clone https://github.com/jonheaven/drc-420.git
cd drc-420
npm run vectors
npm test
```

Node 18+, no dependencies. `npm run vectors` regenerates every vector file from [reference/make-vectors.mjs](reference/make-vectors.mjs); `npm test` fails if the files on disk differ.

This repo is **spec, docs, schemas, vectors, and reference JavaScript only**. It does not contain indexer source, secrets, or `.env` files.

## Related protocols

| | |
| --- | --- |
| [ÐMaps](https://github.com/jonheaven/dogemaps) | Block titles (`<n>.dogemap`) and the derived H3 overlay |
| [ÐLand](https://github.com/jonheaven/dland) | Parcel builds and real-world pins, holder-gated by spending the title |
| [ÐMP](https://github.com/jonheaven/dmp) | Marketplace for inscriptions, including mints |

DRC-420 is not DRC-20 (the fungible token standard, `p: "drc-20"`). A DRC-420 edition is an inscription; there are no balances.

## Authors

- Jon Heaven — GitHub [@jonheaven](https://github.com/jonheaven) · X [@jontype](https://x.com/jontype)
- The dogenames.market team — GitHub [@JSwizzyt](https://github.com/JSwizzyt) (first mainnet collection, the box profile)

If you ship this in a wallet, marketplace or indexer, emit exactly `"p": "drc-420"` and keep the op shapes identical, so every indexer sees one set of collections. License: [MIT](LICENSE).
