# Notes for agents reading DRC-420

Canonical public specification: https://github.com/jonheaven/drc-420

This file is a map of the tree and a statement of current status. For the same facts written for people, see `README.md`.

## Status

| Item | State |
| --- | --- |
| Rules (`deploy`, `/content/` mint), JSON profile | Draft 0.2 in `spec.md` and `docs/INDEXING.md` |
| State records `D/M/P`, root `drc420-state/2` | Normative in `docs/INDEXING.md` §6; worked vector in `vectors/indexer-state.json` |
| Reference code | `reference/` (zero dependencies). `npm run vectors` then `npm test` |
| Box profile (pool, item, box) | Non-consensus extension, `docs/COLLECTIONS.md` |
| Production indexer | Dogex is the intended reference host |
| HTTP API | Contract only (`docs/API.md`, `docs/openapi.yaml`) |
| Mainnet inscriptions | Yes: Doge Box (dogenames.market), from block 6,499,765. No activation height; rules apply from block 0 |

## Protocol

- Marker: `"p": "drc-420"`, exactly. Not DRC-20, not BRC-420.
- `deploy` (JSON): `{p, op:"deploy", id: <source inscription id>, max: 1…2^32−1 (integer or digit string), price: decimal DOGE string ("0" or "0.001"…"9999999999.99999999"), name?, royalty?: {address, bps 0…10000}, gate?: "dogemap", v?: 1}`.
- `mint` (not JSON): the body is exactly `/content/<source inscription id>` and the content type equals the source's. The id is the source id, not the deploy inscription id.

## Consensus rules (from the specs)

1. An op is `i0` of its reveal. Classic and committed (bound) reveals are both carriers; `bound` is information only.
2. A deploy has content type `application/json*` or `text/plain*`, a body ≤ 1024 bytes, and passes the strict JSON profile.
3. A deploy is valid only if its reveal spends the source inscription (start-of-transaction spent set) and the source has no deploy yet. The single exception is deploy `802fe0fdcdf361c4295396c0a57f393008ab7a4072ce1e8312817476665d1b2di0`. The list is closed.
4. The license recipient is the `scriptPubKey` of output 0 of the deploy transaction. It never changes. If the price is not 0 it must be non-empty and not `OP_RETURN`.
5. A mint is valid only if:
   - the source has a deploy;
   - the content type matches the source's;
   - fewer than `max` mints exist;
   - the gate passes, if the deploy has one;
   - the unused recipient payments in the mint's reveal plus its commit transaction are ≥ `price`.

   Each transaction's payment is used once, in canonical order (`P` records).
6. Edition N is the Nth valid mint in canonical order (block, transaction, inscription).
7. An invalid op is just an inscription. A payment that did not buy a valid mint is not refunded.
8. `royalty` is a sale royalty declaration. It never changes validity and is never enforced.
9. Output sums use integers wide enough for the sum. No floating point anywhere.

## Rules for agents that build transactions

- Emit exactly `"p": "drc-420"`. Never emit duplicate keys, a BOM, or a JSON number for `price`.
- A deploy's reveal MUST spend the source. Prefer the committed lock for deploys.
- Pay the license in the commit or the reveal. For a batch, use one combined output of `n × price`.
- Obey the Gas Rule: outputs under 0.01 DOGE each add 0.01 DOGE of fee; outputs under 0.001 DOGE never relay.
- Sign every input with `SIGHASH_ALL`.
- Before paying, read the collection from an indexer. Refuse if `minted >= max` or the recipient script differs from what you are about to pay. Copy the source's content type exactly.
- Never describe an inscription as a DRC-420 mint unless an indexer lists it. Never call a sale royalty enforced.

## The following are not in the specs and should not be invented

Address-match deploys, more genesis exceptions, a JSON mint op, `drc420://` pointers, royalty rights that follow the deploy inscription, enforced resale royalties, allowlists, time windows, per-address limits, a `transfer` op.

## How to ingest

Read, in order: this file, `README.md`, `spec.md`, `docs/INDEXING.md`, `docs/BUILDING.md`, `docs/BRC-420.md`, `docs/COLLECTIONS.md`, `docs/DMAPS.md`, `docs/RECURSION.md`, `docs/API.md`, `CONFORMANCE.md`. For payloads use `schemas/` and `examples/`. For expected index state use `vectors/indexer-state.json`, `reference/apply.mjs` and `reference/state.mjs`. `llms.txt` is a shorter map of the same tree.
