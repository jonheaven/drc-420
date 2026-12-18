# DRC-420 — BRC-420 on Dogecoin: editions with creator royalties

**Protocol:** DRC-420
**Identifier:** `p: "drc-420"` (exact, lowercase)
**Version:** 0.2
**Status:** Draft. Reference code and vectors in this repository. Mainnet already carries DRC-420 records (Doge Box, [docs/COLLECTIONS.md](docs/COLLECTIONS.md)).
**Authors:** Jon Heaven ([@jonheaven](https://github.com/jonheaven)) and the dogenames.market team ([@JSwizzyt](https://github.com/JSwizzyt))
**Normative language:** RFC 2119
**Indexing (normative):** [docs/INDEXING.md](docs/INDEXING.md). Where this file and INDEXING disagree, INDEXING wins.
**Extensions:** the box profile ([docs/COLLECTIONS.md](docs/COLLECTIONS.md)): pools, items and boxes, outside the core state.
**Companions:** [ÐMaps](https://github.com/jonheaven/dogemaps) (block titles), [ÐLand](https://github.com/jonheaven/dland) (parcel builds). DRC-420 works without either; the optional `gate` and the scene pack connect them.
**License:** MIT ([LICENSE](LICENSE))

DRC-420 is BRC-420 on Dogecoin. A creator takes an inscription they hold (the **source**) and publishes a **deploy** that sets a supply and a price. Anyone can then **mint** numbered editions by inscribing BRC-420's own mint, `/content/<source id>`, and paying the creator. The source can be anything, including a recursive inscription that composes other inscriptions by id. DRC-420 never reads the source's bytes; it only counts who deployed it and who minted.

Everything BRC-420 already says is kept as written. DRC-420 changes only what Dogecoin forces (no witness envelope, koinu, dust), and it closes the gaps BRC-420 left open: who may deploy, how a shared payment is split, and what an indexer does with an underpaid or late mint ([docs/BRC-420.md](docs/BRC-420.md)).

---

## 1. Rules in one page

1. **Holding the source is the right to deploy it.** A deploy counts only if its transaction **spends the source inscription**. That is the test ord uses for parent and child. A copycat can't deploy someone else's art, and nobody can name themselves royalty receiver on art they don't own. One deploy inscribed before this rule was written is accepted by name (§3.1).
2. **First valid deploy wins, forever.** A source has at most one deploy, whoever holds it later. Max supply, price, recipient and any royalty declaration are fixed by it.
3. **The license recipient is fixed.** It is the script of output 0 of the deploy transaction. It never changes and never follows the deploy inscription if that is sold.
4. **A mint is BRC-420's mint.** Its body is exactly `/content/<source id>` and its content type equals the source's.
5. **A mint pays in its commit or its reveal.** Outputs to the recipient in the mint's commit transaction (as BRC-420 does) or in its reveal transaction count. Each transaction's payments are used once, in chain order, so one commit output can pay for a batch and nothing is counted twice.
6. **Editions are numbered.** The Nth valid mint of a source, in chain order, is edition N, up to `max`. Anything after that is ignored.
7. **Numbers as BRC-420 writes them.** `price` is a decimal DOGE string (`"4.20"`), read into koinu exactly. `max` is an integer or a digit string.
8. **A sale royalty is a declaration, never enforcement.** A deploy may declare `royalty: {address, bps}`. Marketplaces may honour it. Dogecoin can't force it, and nobody may say otherwise.
9. **An invalid op is not an error.** It is just another inscription. Nothing refunds a payment that did not buy a valid mint (§9).
10. **No protocol fees, no admin, no switches.** The only protocol cost is the creator's price. There are no parameters anyone can change.

---

## 2. Carrier

Deploys and mints are ordinary Doginals inscriptions: the classic commit and reveal that every Doginals wallet writes. Each MUST be the first inscription (`i0`) of its transaction; Dogecoin carries one inscription per transaction, so in practice every op is.

A **deploy** has a content type that starts with `application/json` or `text/plain` and a body that passes the JSON profile ([INDEXING §2](docs/INDEXING.md#2-carrier-and-body)) in at most **1024 bytes**.

A **mint** has any content type. Its body is the 74 to 84 ASCII bytes `/content/<source id>`.

**Bound reveals are RECOMMENDED.** A classic Doginals reveal does not sign its data pushes, so a miner who rewrites the pushes in flight keeps the transaction valid. The committed lock ([docs/committed-envelope.md](docs/committed-envelope.md)) fixes the content in the commit, the way Taproot does for ord. Wallets SHOULD use it for deploys. Indexers MUST NOT reject an op for lacking it, and SHOULD report `bound` as information.

---

## 3. `deploy`

```json
{
  "p": "drc-420",
  "op": "deploy",
  "id": "<source inscription id>",
  "max": 1000,
  "price": "4.20",
  "name": "Doge Orbit",
  "royalty": { "address": "D…", "bps": 500 },
  "v": 1
}
```

| Field | Rule |
| --- | --- |
| `p` | `"drc-420"`. |
| `op` | `"deploy"`. |
| `id` | REQUIRED. Canonical inscription id of the **source**. |
| `max` | REQUIRED. Integer `1 … 4294967295`, or the same as a digit string with no leading zero (`"2100"`). |
| `price` | REQUIRED. Decimal DOGE string: `^(0\|[1-9][0-9]{0,9})(\.[0-9]{1,8})?$`. `"0"` is a free mint. A paid price is at least `"0.001"` (100,000 koinu, Dogecoin Core's relay floor for an output). Read into koinu by string arithmetic, never floating point. |
| `name` | Optional. String, 1–128 code points, stored verbatim. Display only. |
| `royalty` | Optional. `{"address": <Dogecoin P2PKH or P2SH address for the network>, "bps": <integer 0 … 10000>}`. A **sale royalty declaration** (§6). |
| `gate` | Optional. `"dogemap"` or absent. Any other value makes the deploy invalid. |
| `v` | Optional. If present it MUST be the integer `1`. |

Unknown keys are ignored. Types are strict and `null` is never a value. A malformed known field makes the deploy invalid; it is never guessed at.

A deploy is **valid** only when, in this order:

1. It parses (§2, the table above) and is `i0`.
2. **Possession.** The source inscription is among the inscriptions carried by the reveal transaction's inputs, taken at the start of the transaction (after every earlier transaction in the block). A source created by the same transaction does not count. A signature that does not spend the source is not enough [`no_source_spend`]. The one exception is §3.1.
3. **First deploy.** The source has no deploy yet [`already_deployed`]. A rejected deploy does not use up the source.
4. **Recipient.** Output 0's script is the recipient. If `price` is not `"0"`, it MUST be non-empty and MUST NOT start with `OP_RETURN` (`0x6a`) [`bad_recipient`].

The recipient, `max`, `price`, `gate` and `royalty` are stored and never change.

**Choosing the recipient.** Whoever builds the deploy chooses where output 0 pays: a hot wallet, a cold wallet, a multisig P2SH, or a friend. The deploy inscription itself usually lands there too. The recipient does not need to hold the source.

**Tag the source as parent.** A deploy SHOULD also name the source as its ord parent. It already spends the source, so explorers that show parents and children will show the link for free.

### 3.1 Genesis exception

Mainnet DRC-420 records went live before the spend rule was written down. Exactly one deploy inscribed without spending its source is accepted by inscription id:

| Deploy | Source | Why |
| --- | --- | --- |
| `802fe0fdcdf361c4295396c0a57f393008ab7a4072ce1e8312817476665d1b2di0` | `7163895f1fa12204b63a9878d519ca72083553ef12f4d62f28ebe444548961eci0` | The Doge Box flagship deploy (dogenames.market, block 6,499,765). Its source is the team's own crate model. |

The list is **closed**: nothing is ever added to it. Every other deploy, before or after, needs the spend. An earlier Doge Box deploy, `3cb1aaf7…bb75i0`, is not on the list and is not valid.

*Why one named id and not an activation height:* a height would leave the hijack below open until it was reached. Naming one known, harmless deploy closes it now, for everyone. (Bitcoin Core does the same for its two duplicate-txid blocks.)

*Why the spend and not BRC-420's address match:* BRC-420 accepts a deploy that lands at the address holding the source. Anyone can send an inscription to any address, so anyone can deploy someone else's art. With a `royalty.address` in the deploy, that would let them name themselves receiver of its sale royalty, and first deploy wins forever. A spend can only be signed by the holder.

---

## 4. `mint`

```text
/content/<source inscription id>
```

The body is exactly those bytes: `/content/`, then a canonical inscription id ([INDEXING §2.2](docs/INDEXING.md#22-json-profile-must)), and nothing else (no whitespace, no newline, no query). The content type is the source's, byte for byte. This is BRC-420's mint unchanged; a viewer that follows `/content/` recursion shows the source.

A mint is **valid** only when, in this order:

1. It parses and is `i0`.
2. **Deployed.** The source has a deploy earlier in canonical order, including earlier in the same block [`no_deploy`].
3. **Content type.** The mint's content type is byte-equal to the source's (both absent counts as equal) [`content_type`].
4. **Supply.** Fewer than `max` mints exist for the source [`sold_out`].
5. **Gate.** If the deploy's `gate` is `"dogemap"`, the reveal transaction spends (start of transaction) at least one inscription that is a canonical ÐMaps title [`no_title_spend`].
6. **Payment.** If `price` is not `"0"`: the koinu still unused in the recipient's outputs of the mint's **reveal** transaction, plus those of its **commit** transaction, add up to at least `price` [`underpaid`] (§5).

If all hold, the mint is **edition N** (N−1 valid mints came before it) and its inscription id is recorded.

The minted inscription is held by whoever it lands on; DRC-420 does not track holders.

---

## 5. Payment

The **commit** transaction is the one whose output the reveal's envelope input spends. For a mint, which is one transaction, that is `vin[0]`'s previous transaction.

For every transaction `T` and the recipient script `R`, the **budget** is the sum of `T`'s outputs to `R`, minus what earlier valid mints already took from `T` for `R`. A paid mint takes `price` from its reveal's budget first and the rest from its commit's. A mint that can't cover `price` takes nothing.

- One commit output of `10 × price` pays for ten reveals made from that commit. That is BRC-420's batch, and on Dogecoin it is also the cheap way to pay: every output under 0.01 DOGE adds 0.01 DOGE of fee ([docs/BUILDING.md](docs/BUILDING.md)).
- A payment in the reveal makes a one-transaction build.
- Overpaying is allowed; the change belongs to the creator.
- Payments are never moved across collections: a budget is for one script, and every deploy has its own recipient.

---

## 6. Sale royalty

A deploy's `royalty` declares a share of **resales**: `bps` per 10,000 of a sale price, paid to `address`. It is a promise a marketplace may keep, not a rule of the chain.

- It does not affect whether any mint is valid.
- It is stored in the deploy record and the state root, so every indexer reports the same terms.
- A marketplace that honours it SHOULD include, in the sale transaction, an output to the address of `floor(sale_price × bps / 10000)` koinu, computed before the marketplace's own fee. It SHOULD say so before the seller signs. A royalty below 100,000 koinu can't be paid as an output and is waived.
- A marketplace that does not honour it MUST NOT say that creators are paid.
- Wallet-to-wallet transfers pay no royalty, and nothing on Dogecoin can make them.
- No spec, site or wallet may describe a DRC-420 royalty as enforced.

The license fee (`price`) and the sale royalty are different things. BRC-420 defines only the first.

---

## 7. Holding and transfers

- A **mint** is an ordinary inscription. It moves by spending its UTXO. Whoever holds it holds the edition. Consensus never reads who that is.
- The **deploy** inscription is also ordinary and tradable, but selling it transfers nothing: the recipient, supply, price and royalty were fixed at deploy.
- The **source** can be sold after the deploy. Its buyer cannot deploy again and cannot change anything.

---

## 8. Order

Canonical order is block height, then transaction index, then inscription order ([INDEXING §3](docs/INDEXING.md#3-canonical-inscription-order)). It decides first deploy, edition numbers, who gets the last edition when two mints race, and which mint uses a shared payment first.

---

## 9. What can go wrong (known properties)

These come with a royalty enforced by indexers on a chain with no escrow. They are stated so wallets can protect people.

| Property | What it means | What a wallet does |
| --- | --- | --- |
| **Paid but ignored** | A mint that arrives after the last edition, underpays, or has the wrong content type is just an inscription. The payment is already spent and is **not refunded**. | Read `minted < max`, `price`, `recipient` and the source's content type from an indexer right before signing. Tell the user. |
| **Races** | Two mints for the last edition in one block: chain order picks the winner and the loser still paid. | Prefer collections with margin, or show the risk. |
| **Shared commit** | Reveals from one commit take its payment in chain order. | Pay `n × price` in the commit for `n` reveals. |
| **First deploy wins, for good** | If the creator sells the source after deploying, the buyer inherits fixed terms. | Show the deploy (recipient, price, max, royalty) before a source is bought. |
| **Royalty is a rule of indexers** | A mint with a missing payment is not a DRC-420 mint, but the inscription still exists on chain. | Show "verified by indexer" and compare roots ([INDEXING §6](docs/INDEXING.md#6-state-commitment-must)). |
| **Unbound reveals** | A miner could rewrite a classic reveal's content in flight. | Use bound reveals for deploys (§2). |
| **Reorgs** | Dogecoin blocks are a minute apart and short reorgs happen. A mint or deploy can disappear and editions renumber. | Wait several confirmations before treating an edition as final. |
| **Dust** | Outputs under 0.001 DOGE don't relay; outputs under 0.01 DOGE each add 0.01 DOGE of fee. | See [docs/BUILDING.md](docs/BUILDING.md). |

---

## 10. ÐMaps and ÐLand

DRC-420 reads ÐMaps only through the optional `gate`, and ÐLand not at all.

- **`gate: "dogemap"`.** The deploy limits minting to people who hold a land title. A mint passes if its transaction spends a canonical ÐMaps title (the same spend test as ÐLand's holder authorization). The title can go straight back to its holder. It does not tie the mint to a specific parcel. An indexer that applies a gated deploy MUST also apply ÐMaps.
- **Placing editions on a parcel.** Use a ÐLand `pack` and `build` ([docs/DMAPS.md](docs/DMAPS.md)). This needs no change to ÐLand and is not consensus.

Everything else, including recursive rendering, is a viewer concern ([docs/RECURSION.md](docs/RECURSION.md)).

---

## 11. Threat model (normative where marked)

| Attack | Result |
| --- | --- |
| Deploy someone else's art first (front-run, copy the body, or send a deploy to the holder's address) | Fails: the deploy must spend the source (§3). |
| Name yourself royalty receiver on someone else's art | Fails for the same reason. |
| Relayer or miner swaps a deploy body in flight | Possible with a classic reveal; impossible with a bound one (§2). Outputs are covered by the wallet's `SIGHASH_ALL` signature ([BUILDING §3](docs/BUILDING.md#3-wallet-rules)). |
| Pay once, mint many | Impossible: each transaction's payment is used once (§5). |
| Redirect payments by buying the deploy inscription | Not possible: the recipient is fixed at deploy. |
| Overflow price arithmetic | Prices are at most 999,999,999,999,999,999 koinu; sums use 64-bit-or-larger integers ([INDEXING §5](docs/INDEXING.md#5-mint)). |
| Fake mints: a `/content/` inscription that did not pay | Not a mint; indexers ignore it. UIs MUST show only indexed mints as editions. |

---

## 12. Relationship to BRC-420

[docs/BRC-420.md](docs/BRC-420.md) lists, line by line, what DRC-420 keeps from BRC-420 and where it differs.

## 13. Considered and left out

- **BRC-420's address-match deploy.** Anyone can send an inscription to an address (§3.1).
- **An activation height for the spend rule.** It would leave the hijack open until the height (§3.1).
- **A JSON mint op, or a `drc420://` pointer.** Both were drafted and neither was ever inscribed. BRC-420's `/content/` mint already works with Doginals recursion.
- **Required bound reveals.** No Doginals wallet but ours writes them yet, and every existing DRC-420 record is classic. Recommended instead (§2).
- **Integer or koinu-string prices.** BRC-420 and DRC-20 write amounts as decimal coin strings; `"0"` reads the same either way.
- **Royalties enforced on resale, per-address mint limits, allowlists, time windows, a `transfer` op.** Not enforceable on a UTXO chain without a custodian, or a knob someone controls.
- **Recursion limits in consensus.** What a source contains does not change who minted what ([docs/RECURSION.md](docs/RECURSION.md)).

---

## 14. Examples

| File | What it is |
| --- | --- |
| [examples/deploy-valid.json](examples/deploy-valid.json) | A paid deploy. |
| [examples/deploy-free.json](examples/deploy-free.json) | A free deploy (`price: "0"`). |
| [examples/deploy-gated.json](examples/deploy-gated.json) | A deploy limited to ÐMaps title holders. |
| [examples/deploy-royalty.json](examples/deploy-royalty.json) | A deploy with a sale royalty declaration, `max` as a string and `v`. |
| [examples/mint-valid.txt](examples/mint-valid.txt) | A mint body. |
| [examples/invalid/](examples/invalid/) | Bodies that are not ops, with the reason. |

Every case, with its reason name, is in [vectors/conformance.json](vectors/conformance.json); the worked block log with every delta and root, including the real Doge Box deploys, is in [vectors/indexer-state.json](vectors/indexer-state.json).
