# Proposal: one DRC-420

Informative, **not yet normative**. This is a proposal to merge this draft with the DRC-420 records the
dogenames.market team has live on mainnet (Doge Box). It is written to start that PR from. Nothing in `spec.md`
or `docs/INDEXING.md` changes until both sides agree.

## Starting point

- **Upstream BRC-420.** These are the Recursiverse/Merlin docs, section 2.1 "Deploy License and Mint Copies", plus
  the Blue Box records on Bitcoin.
  - A deploy is `{"p","op","id","name","max","price"}`, with string `max` and a decimal-BTC string `price`.
  - Only the holder of the source may deploy, checked by address. There is one deploy per source, ever. The receiver
    is fixed at deploy.
  - A mint is an inscription whose body is exactly `/content/<source id>` and whose content type is the source's.
  - The license fee is paid in the mint's commit transaction, and a batch may share one output.
  - BRC-420 defines no box, pool, item or sale-royalty records.
- **This draft (0.1)** kept the idea but changed four things that Dogecoin does not force:
  - a JSON mint op;
  - a required content-binding reveal lock;
  - an integer `price` in koinu;
  - no activation height.

  We think those were mistakes. We undo them below.
- **Doge Box** is live: deploy `802fe0fd…1b2di0`, pool `4cdf8915…e6bdi0`, and box and item records.
  - It adds an explicit `royalty` and a declared sale royalty.
  - Its deploy was authorised by address match, as BRC-420's was.

## Proposed rules

1. **Mint = BRC-420's mint.** The body is exactly `/content/<source id>` (a canonical id and nothing else), and its
   content type is byte-equal to the source's. Doginals viewers serve `/content/` recursion just as ord does. This
   replaces both the JSON mint and `drc420://`. Neither has been inscribed.
2. **License fee in the commit or the reveal.**
   - The outputs of each transaction that pay the recipient form a budget.
   - Mints take from the budgets of their own commit and reveal, in chain order.
   - No payment counts twice.

   This keeps BRC-420's commit payment and its combined batch output, and closes the gap where BRC-420 never said
   which mints a shared output pays for. It also allows a one-transaction Dogecoin build. On Dogecoin each output
   under 0.01 DOGE adds 0.01 DOGE of fee, so one combined output is the cheap way to pay for a batch.
3. **Numbers as BRC-420 writes them.**
   - `price` is a decimal **DOGE** string (`"0"`, `"4.20"`, `"10"`) with at most 8 decimals. It is read into koinu
     with string arithmetic. It is `0` or at least `0.001`.
   - `max` is a positive integer, written either as a number or as a digit string.
   - `"0"` reads the same in DOGE and in koinu, so the live deploys are unaffected. **This is the point we most need
     to agree on.** If `price` is a koinu string, `"1000"` means 0.00001 DOGE; under this proposal it means 1,000
     DOGE.
4. **Deploy authority = spending the source, from activation height H.**
   - From H, the deploy's transaction must spend the source inscription. Tagging the source as the deploy's ord
     parent is recommended.
   - Before H, BRC-420's address rule applies, so every deploy already on chain keeps its place.
   - Why the change: an address match combined with an explicit `royalty.address` lets anyone inscribe a deploy for
     someone else's art, send it to the art holder's address, and name themselves as the royalty receiver. First
     deploy wins, so the art's real owner can never fix it. A spend can't be faked or copied from the mempool.
5. **Recipient** = the script of output 0 of the deploy reveal. For single-output deploys this is the deployer.
6. **Sale royalty is a declaration.**
   - The optional deploy field is `royalty: {"address", "bps"}`, where `bps` is `0 … 10000` and `address` is valid
     for the network.
   - It is kept in the deploy record and the state root, so every indexer and marketplace reads the same terms.
   - It never affects whether a mint is valid, and it is never described as enforced.
   - Each marketplace states whether it honours it.
7. **`v`** is optional. If present it MUST be `1`. Unknown keys are ignored.
8. **The content-binding reveal lock** ([committed-envelope.md](committed-envelope.md)) becomes RECOMMENDED, not
   required. Indexers report `bound` as information.
9. **Doge Box becomes the box profile**, a named extension document in this repo.
   - It covers the pool, item, box and update records exactly as inscribed. They are outside the core deploy/mint
     state and root.
   - Suggestions for new boxes, which the box team decides:
     - Name items by inscription id, not number. Numbers are assigned by indexers and can differ, and identical items
       have identical hashes.
     - For boxes delivered before the change, publish one on-chain seal list as an ord child of the source.
     - For new boxes, a provably fair draw seeded by `SHA-256(confirming block hash ‖ order txid)`, with the box
       naming its order. Then "official" is a chain fact anyone can check, not a list on one server.
     - An inscribed recursive viewer, so boxes render in any Doginals explorer.
10. **Kept from this draft:** edition numbers in chain order, the state root, conformance vectors, and the threat
    model. Real Doge Box records and a set of ported Bitcoin BRC-420 cases become vectors.

## Open

- Whether `price` is DOGE or koinu (rule 3).
- The value of H.
- Credits: the spec names both teams as authors.
