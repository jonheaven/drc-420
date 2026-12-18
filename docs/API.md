# HTTP API (read convenience, not authority)

Any DRC-420 indexer MAY serve these read-only JSON routes. They are a convenience over the state the chain and [INDEXING.md](INDEXING.md) define. If an API and the chain disagree, the chain and this spec decide. Machine-readable form: [openapi.yaml](openapi.yaml).

Dogex is the intended reference host (base `https://dogex.command.dog`). **No public indexer serves these routes yet**; this page is the contract an implementation should meet.

Conventions, shared with the ÐMaps and ÐLand API:

- Errors are an HTTP status with a plain-text body.
- Lists are cursor-paged: `limit` (1–200, default 50) and `after`; the response has `next`, `null` on the last page. Nothing is capped.
- Inscription ids are canonical. `price` is koinu as a decimal **string** (it can exceed `2^53`), with `price_doge` the deploy's own decimal DOGE text. `max`, `minted`, `edition` and `bps` are plain JSON integers.
- Fields marked *non-consensus* are read from the Doginals index and are not in the state root.

## Status

`GET /api/drc420/status`

```json
{
  "protocol": "drc-420",
  "drc420_live": true,
  "network": "dogecoin",
  "height": 6500000,
  "state_version": "drc420-state/2",
  "state_root": "…64 hex…",
  "state_root_height": 6500000,
  "gate_available": true
}
```

Read `drc420_live` before treating an empty answer as final. `gate_available` is false if the host does not apply ÐMaps; gated mints it cannot verify must not be reported as valid.

## Collections

`GET /api/drc420/source/{source_id}` and `GET /api/drc420/deploy/{deploy_id}` return one collection:

```json
{
  "source_id": "…i0",
  "deploy_id": "…i0",
  "name": "Doge Orbit",
  "max": 1000,
  "minted": 412,
  "remaining": 588,
  "price": "500000000",
  "price_doge": "5",
  "gate": "open",
  "recipient": "76a914…88ac",
  "recipient_address": "D…",
  "royalty": { "address": "D…", "bps": 500 },
  "source_content_type": "image/png",
  "genesis_exception": false,
  "deploy_height": 6490001
}
```

`name` is `null` when the deploy has none (non-consensus). `recipient_address` is the decoded address of `recipient`, or `null` when the script has none (non-consensus). `royalty` is the deploy's sale royalty declaration or `null`; it is a declaration, never enforced. `source_content_type` is the content type a mint must carry (non-consensus convenience). `genesis_exception` is true only for the one deploy accepted without a source spend. `404` if the source has no deploy.

`GET /api/drc420/deploys?after=&limit=` lists collections in source-id order; `after` is a source id.

## Mints

- `GET /api/drc420/mint/{mint_id}`

```json
{
  "mint_id": "…i0",
  "source_id": "…i0",
  "deploy_id": "…i0",
  "edition": 413,
  "max": 1000,
  "height": 6490777,
  "bound": false,
  "owner": "D…"
}
```

`owner` is the current holder's address, or `null` (non-consensus). `bound` says whether the reveal used the committed lock (information only). `404` if the inscription is not a valid mint.

- `GET /api/drc420/mints/{source_id}?after=&limit=` lists a collection's mints by edition ascending; `after` is an edition number.

## Holders (non-consensus)

`GET /api/drc420/holder/{address}?after=&limit=`

```json
{
  "address": "D…",
  "mints": [ { "mint_id": "…i0", "source_id": "…i0", "edition": 7 } ],
  "deploys": [ { "deploy_id": "…i0", "source_id": "…i0" } ],
  "next": null
}
```

Currently held valid mints and deploy inscriptions, by inscription id; `after` is an inscription id. A deploy inscription's holder has no special rights.

## State root

- `GET /api/drc420/state/root` and `/api/drc420/state/root/{height}` → `{ "version": "drc420-state/2", "height", "root", "last_change_height" }`
- `GET /api/drc420/state/delta/{height}` → `{ "version", "height", "prev_root", "root", "entries", "delta_text" }` (`entries` empty and `delta_text` null when the block changed nothing)
- `GET /api/drc420/checkpoint/latest` → `{ "version": "drc420-checkpoint/2", "state_version", "height", "root", "hash", "checkpoint" }` at the indexed tip

## Checking two indexers agree

```text
GET /api/drc420/state/root/{height}      on both
```

If the roots match at a height, both hold the same deploys, mints and used payments at that height. If they differ, compare `state/delta/{height}` downward until the first height where the delta differs; the chain and this spec settle it.
