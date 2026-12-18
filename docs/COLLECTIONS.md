# DRC-420 box profile (Doge Box)

**Status: extension, non-consensus.** Contributed by the dogenames.market team.
The core rules ([../spec.md](../spec.md), [INDEXING.md](INDEXING.md)) decide
deploys and editions. This profile describes the `pool`, `item` and `box`
records already inscribed on mainnet so indexers can recognise and display
them. Nothing here enters the `drc420-state/2` records or root.

Only public inscription content and a public delivered-box list are described
here. No website or indexer implementation is included.

## 1. Why this exists

The core defines editions of one source inscription (`deploy` and the
`/content/` mint). Dogecoin mainnet also carries
production `drc-420` collection records: a deploy, a fixed design pool, a 3D
model and preview, and numbered boxes made of ten item inscriptions plus one
box record. Public references are in
[`../vectors/mainnet-collections.json`](../vectors/mainnet-collections.json).

Two incompatible readings of one identifier help nobody. DRC-420 is one
protocol:

- **Core:** deploys and BRC-420 editions, as in [../spec.md](../spec.md).
- **Box profile:** the `pool`, `item`, and collection `box` records below,
  exactly as inscribed. Inscribed bytes cannot be retrofitted to a later
  carrier or payload rule. The Doge Box flagship deploy is the core's one
  named genesis exception ([spec §3.1](../spec.md#31-genesis-exception)).

## 2. Shared ground

Core and profile share exact `"p":"drc-420"`, a deploy naming a source
inscription, `max`, `name`, and a decimal-DOGE `price`; one deploy per source; fixed terms;
ownership by holding an inscription's coin; and no royalty enforced by
Dogecoin consensus.

The differences that an indexer must not paper over are:

| Point | Core | Box profile |
| --- | --- | --- |
| Operations | `deploy`, `/content/` mint | `pool`, `item`, `box` under a core deploy |
| Deploy `price` | decimal DOGE string | the same (`"0"` for the flagship) |
| Extra deploy fields | optional `v: 1`, optional `royalty: {address, bps}` | the same |
| Deploy authorisation | reveal spends the source | the flagship is the one named exception |
| Carrier | standard Doginals commit/reveal; bound recommended | standard Doginals commit/reveal; pool and box records can exceed 1024 bytes |
| Royalty | license fee to deploy output 0; sale royalty declared | declared resale royalty, honoured only by marketplaces that implement it |
| Official membership | pure function of chain | contents are chain-verifiable; official boxes come from the issuer's delivered list (§6) |

## 3. The deploy

Box collections use the core deploy ([spec §3](../spec.md#3-deploy)):
decimal-DOGE `price`, optional `v` and `royalty: {"address", "bps"}`
(`bps` 0–10000). An explicit `royalty.address` governs the declared resale
royalty; deploy output 0 remains the license recipient.

Spend-the-source governs every deploy. The flagship deploy,
`802fe0fdcdf361c4295396c0a57f393008ab7a4072ce1e8312817476665d1b2di0`,
is recognised by inscription ID as the one named genesis exception, not
a general loophole. Its JSON body was inscribed as `text/plain`; collection
item and box records are `application/json`.

The earlier deploy `3cb1aaf787cce410257b9dd3b9ba965cbf0bb54e627c465bb174e5737212bb75i0`
(same terms, source `e72fba3e…60e2i0`) did not spend its source and is not
valid. It is not named as an exception, because naming it would authorise a
second deploy with its own supply of 10,000.

One box was delivered before launch against that earlier deploy: box #1,
`c63d49d9c505c62f9fbb643f27aca1f717d54dd8434420b6cfa1c52deb6c5cf5i0`
(block 6,500,351). It is named here, by its own inscription ID, as the one
pre-launch box of the flagship collection. Every later box names the flagship
deploy. This is a box-profile note only: it adds no supply, changes no core
rule, and no other box that names the earlier deploy is a Doge Box.

### 3.1 Two counts

A box is not a core mint. The deploy's `max` of 10,000 counts core editions:
`/content/7163895f…61eci0` mints with the crate's content type
([spec §4](../spec.md#4-mint)). The deploy's price is `"0"`, so anyone may make
those. Box serials (`box`, up to `collection.supply`) are a separate count kept
by the issuer's records. Documents and marketplaces SHOULD say which of the two
they mean.

## 4. Collection records

Unknown top-level fields are ignored. Known fields that are malformed make the
record invalid rather than something to guess at. Hashes are SHA-256 of the
referenced inscription content bytes, lowercase hex.

### 4.1 Pool

One inscription naming the fixed design pool:

```json
{"collection":"doge-box-flagship","designs":[{"colors":["Classic Red"],"name":"Santa's First Hat","rareColorway":"Aurora Red Shimmer","slug":"santas-first-hat","tier":"Legendary"}],"op":"pool","p":"drc-420","v":1}
```

The example is shortened to one design and one colour. Each design has
`slug`, `name`, `tier`, `colors`, and `rareColorway` (a string or `null`).
The inscribed pool, not a server copy, is the source for designs and
colourways.

### 4.2 Item

```json
{"colorway":"Classic Red","design":"santas-first-hat","finish":"normal","op":"item","p":"drc-420","v":1}
```

`design` must be a pool slug. `finish` is `normal` or `rare`. `colorway` must
be one of that design's `colors`, or its `rareColorway` at the rare finish.
An item names no box and declares no royalty by itself.

### 4.3 Box

Current (v1.2-shaped) records carry:

- `p: "drc-420"`, `op: "box"`, `v: 1`
- `box`: integer serial, at least 1
- `collection: {"id", "supply"}`
- `deploy`: governing deploy inscription ID
- `items`: exactly ten `{"n", "s"}` entries, where `n` is an item inscription
  number and `s` is the SHA-256 of that item's content bytes
- `preview: {"image":{"id","sha256"}, "model":{"id","sha256"}}`
- `royalty: {"address", "bps"}`

Earlier inscribed shapes stay readable: v1 has `box` and `items`; v1.1 adds
`collection` and `royalty`; v1.2 adds `deploy` and `preview`. Reject a box
with other than ten items, a non-integer or negative item number, a hash that
is not 64 lowercase hex characters, or malformed known fields.

A box and its ten items are eleven separate inscription coins. Transferring
the box coin does not transfer the items; a viewer or marketplace must show
which coins are actually held or included in a sale.

## 5. Viewing and verifying contents

1. Fetch the inscribed pool and cache it; it never changes.
2. For each box item, resolve inscription number `n`, fetch the content
   bytes, and require SHA-256 to equal `s`. Inscription numbers are
   assigned by each indexer and can differ, and identical items have
   identical hashes, so `s` cannot tell two copies apart. Prefer the item
   inscription ids the issuer publishes for each delivered box; use `n` only
   to find them. The hash is the authority on contents.
3. Parse each item against the pool.
4. Where `preview` is present, fetch the model and image by inscription ID
   and verify each `sha256` before rendering. Doginals viewers that serve
   `/content/<id>` (as ord does) can also compose these by recursion; as on
   Bitcoin, recursion is a viewer feature, never something the chain loads.

## 6. Official status, stated plainly

Shape is not provenance. Anyone can inscribe pool-shaped items and a
box-shaped record pointing at the public deploy. No box field is
issuer-signed, so an indexer must not label a box official from shape, deploy
pointer, or provenance alone.

Official Doge Boxes are the delivered boxes listed by the issuer at
`GET https://dogenames.market/api/doge-box` (box number and box inscription
ID). Indexers and marketplaces SHOULD label that status "listed by issuer",
not "verified", because it is not a fact of the chain.

Boxes whose order was created before the public opening are flagged
`preLaunch` in that list. They are real, delivered boxes and count toward the
collection's supply. Boxes minted to team or QA wallets carry a static flag
saying so. It records where the box was first delivered, not who holds it
now; the chain already shows the current holder.

A copy of the crate made with the core mint (§3.1) has no box number and no
items, and is not a Doge Box. Chain data then verifies exactly what each listed box contains.
The selection of items was recorded by the issuer before payment and was not
committed on chain, so chain data cannot verify the draw itself. This is a
real limitation and the main reason collection membership should not be
silently folded into the pure-chain editions state root.

## 7. Royalty

Every Doge Box carries a 5% creator royalty declaration (`bps: 500`) in its
on-chain record. On a marketplace that honours it, the sale transaction
should pay the declared address `floor(price * bps / 10000)` koinu as its own
output. Wallet-to-wallet transfers pay none, and Dogecoin consensus enforces
none.

## 8. Next for box collections

Settled: box records stay a non-consensus profile with no state root until
issuer authentication is defined; bound reveals are recommended, never
required; the flagship is the one named genesis exception and box #1 the one
named pre-launch box; credit is shared (both teams are spec authors).

Agreed for Doge Box, after launch (none on launch day):

1. **Seal snapshots.** Official status becomes checkable on chain by
   periodic snapshots rather than one list, because the list grows with every
   box. A snapshot is an inscription carrying:
   - `count`: the number of delivered boxes it covers;
   - `hash`: the SHA-256 of the list, one `<box number>:<box inscription ID>`
     line per delivered box in box-number order, each line ending in LF.
     Numbers can have gaps; the number in each line fixes which box is which;
   - proof that the issuer made it: either a Dogecoin signed message from the
     issuer address `DJ17E8EUwZAzHkBkKhhk32PLPCJWWvjfZf` over the count and
     hash (the snapshot states the exact signed text, so anyone can verify it
     with standard Dogecoin message verification), or being a true ord child
     of the crate, once parent/child is proven on a test crate. An inscription
     merely sent to the issuer's address proves nothing, because anyone can
     send one there.

   Each snapshot covers every box before it, so the newest valid one counts.
   The same list stays published at `/api/doge-box`, so anyone can rebuild
   the text and compare hashes. Cadence: monthly, plus a final snapshot at
   sellout.
2. **Item inscription IDs** published per delivered box in `/api/doge-box`.
   The hash stays the authority on contents (§5).
3. **`preLaunch` and team/QA flags** in `/api/doge-box` (§6).
4. **A plain line in the issuer's docs** that core crate editions and
   numbered boxes are two different counts (§3.1).

None of these changes the live mint.

Open, for future collections:

1. **A draw committed to the chain**, for example seeded by the hash of the
   block that confirms the paid order, so anyone can check the contents were
   not picked.
2. **Item references by inscription ID** in the box record itself, instead
   of number.

Public user and integration documents: <https://dogenames.market/protocols/>
and <https://dogenames.market/dogebox/>.
