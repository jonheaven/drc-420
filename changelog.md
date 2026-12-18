# Changelog

## 0.2.0 — 2026-12-18

One DRC-420 with the dogenames.market team, whose Doge Box records were already on mainnet. BRC-420's own shapes come back; the spend rule stays and closes a hijack; the box records join as an extension. State format `drc420-state/2`.

| Item | Decision | Why |
| --- | --- | --- |
| Mint payload | Exactly `/content/<source id>`, content type equal to the source's (BRC-420's mint) | Nothing on Dogecoin forces a different mint; Doginals viewers serve `/content/` recursion. The 0.1 JSON mint and the `drc420://` pointer were never inscribed |
| Price | Decimal DOGE string, `"0"` or `"0.001"`…`"9999999999.99999999"` | BRC-420 and DRC-20 write amounts as decimal coin strings; the live `"0"` reads the same in any unit; 0.001 DOGE is the relay floor |
| Max | Integer or digit string | BRC-420 writes it as a string |
| Payment | Commit or reveal outputs to the recipient; each transaction's payment used once, in chain order (`P` records) | Keeps BRC-420's commit payment and batches, allows one-transaction mints, and settles which mint a shared output pays for |
| Deploy authorization | Spend the source, from block 0; one named exception (`802fe0fd…1b2di0`, the Doge Box flagship), closed list | Address match plus a royalty address would let anyone become royalty receiver on art they don't own. A height would leave that open until reached |
| Sale royalty | Optional `royalty: {address, bps}` in the deploy, stored in the `D` record, never enforced | Creators asked for it; Dogecoin can't enforce it, so it is a declaration marketplaces may honour |
| `v` | Optional; if present it must be `1` | The live records carry it; anything else is a future version |
| Carrier | Classic and committed reveals both count; committed recommended for deploys | Every existing Doginals wallet and every live record uses the classic reveal |
| State | `drc420-state/2`: `D` gains the royalty, new `P` section; `drc420-checkpoint/2` | Royalty terms and used payments are things indexers must agree on |
| Box profile | `docs/COLLECTIONS.md` (contributed in PR #1): pool, item and box records, non-consensus | Live records stay readable exactly as inscribed |
| Authors | Both teams | One standard, credited to everyone who built it |

## 0.1.0 — 2026-12-09

First public draft of DRC-420 (`drc420-state/1`).

| Item | Decision | Why |
| --- | --- | --- |
| Marker | `p: "drc-420"`, exact | Matches the `brc-420` and `drc-20` convention; no case folding |
| Deploy authorization | The deploy transaction **spends the source** | A spend cannot be copied from the mempool and needs no address matching. Same test as ÐLand |
| Royalty recipient | `scriptPubKey` of output 0 of the deploy transaction, fixed | BRC-420's "original deployer" without address decoding; no holder tracking, no snapshots |
| Mint payload | `{"p":"drc-420","op":"mint","id":<source>}` | A one-line JSON op can be checked exactly; BRC-420's prefix-and-MIME rule can be read two ways |
| Payment | Outputs of the mint's own (reveal) transaction, summed | The reveal is the mint; one inscription per Dogecoin transaction means no reuse |
| Carrier | Committed single-transaction `i0` for both ops | A relayer cannot rewrite a deploy or mint in flight |
| Price | Integer koinu, `0 … 2^53 − 1` | The JSON profile admits nothing larger; no floating point |
| Supply | `max` is `1 … 2^32 − 1` | Edition numbers stay u32 |
| Payload cap | 1024 bytes | A committed single-transaction reveal carries about 1,270 payload bytes |
| Gate | Optional `"dogemap"`: the transaction spends a canonical ÐMaps title | One well-defined connection to land; anything else is a ÐLand scene |
| Scenes | ÐLand `pack` + `build`, non-consensus | No change to ÐLand |
| State | Records `D/M`, root `drc420-state/1`, snapshot `drc420-checkpoint/1` | Same construction as `dmaps-state/3` |
| Recursion limits | Non-consensus guidance | The source's bytes never change who minted what |

Considered and left out: see [spec §11](spec.md#11-considered-and-left-out).
