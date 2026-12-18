# Building DRC-420 transactions on Dogecoin

Informative. The rules are in [../spec.md](../spec.md) and [INDEXING.md](INDEXING.md); this page is what a wallet or tool needs to produce transactions that indexers accept, with the Dogecoin facts that bite. Dogecoin Core numbers below were read from the Core source (v1.14.7 branch, `policy/policy.h`, `script/script.h`); node operators can override the dust limits.

## 1. Dogecoin facts that shape the design

| Fact | Consequence for DRC-420 |
| --- | --- |
| No SegWit or Taproot. The envelope lives in `vin[0].scriptSig`, pushed under a P2SH redeem. | Every op is a commit (pay to P2SH) then a reveal (spend it), as every Doginals wallet already does. |
| One inscription per transaction (Doginals reads input 0). | A batch of mints is several reveals; one commit can fund them all and carry one combined payment. |
| Legacy signatures never cover the scriptSig pushes. | A miner could rewrite a classic reveal's content. Use the committed lock ([committed-envelope.md](committed-envelope.md)) for deploys if your wallet can. It is recommended, not required. |
| Dust: outputs under 1,000,000 koinu (0.01 DOGE) each add a 0.01 DOGE fee; outputs under 100,000 koinu (0.001 DOGE) are non-standard and not relayed. | A paid price is at least 0.001 DOGE. Pay batches with one combined output. See §4. |
| Blocks come about once a minute and short reorgs happen. | Wait several confirmations before treating an edition as final. |
| Amounts are 64-bit koinu (1 DOGE = 100,000,000 koinu). | Read `price` into koinu with string arithmetic and sum payments as 64-bit or larger integers. Never use floating point DOGE. |

## 2. Transaction shapes

### Deploy

```text
vin[0]   spends the commit output           <ord> <parts> <mime> (<countdown> <chunk>)+ <sig> <redeem>
vin[1]   spends the UTXO that holds the SOURCE inscription
vin[2+]  funding, if needed
vout[0]  the LICENSE RECIPIENT script       (paid by every mint, forever; the deploy inscription lands here)
vout[1]  the source goes back to its holder
vout[2+] change
```

- The deploy body is `{"p":"drc-420","op":"deploy","id":"<source>","max":…,"price":"<DOGE>"}`, plus optional `name`, `royalty`, `gate`, `v`.
- **The deploy MUST spend the source.** Without `vin[1]`, the deploy is not valid, whoever receives it.
- **Name the source as parent** if your tool writes ord parent tags. The spend is already there.
- **Do not send the source to the recipient by accident.** With ord-style sat flow (Dogex) an inscription lands in the output that contains its first sat. The source's first sat comes after `vin[0]`'s value, so keep `vout[0].value` no larger than `vin[0].value`, then `vout[1]` receives the source. Preview the result in an indexer before broadcasting.
- Choose `vout[0]` deliberately. It is the license recipient for the life of the collection and can't be changed. A multisig P2SH or a cold wallet is a good choice. Do not use an exchange address.
- `royalty.address` may be a different wallet. It only receives what marketplaces choose to pay on resale.

### Mint

```text
commit:
vin[*]   funding
vout[0]  P2SH lock for the reveal
vout[1]  the LICENSE PAYMENT: the recipient script, value ≥ price   (BRC-420 style; optional if the reveal pays)
vout[2+] change

reveal:
vin[0]   spends the commit's P2SH output     body: /content/<source id>, content type: the source's
vin[1]   (gated deploys only) spends the UTXO that holds a ÐMaps title
vout[0]  the minter: the mint inscription lands here
vout[1]  the LICENSE PAYMENT, if not paid in the commit
vout[2]  the title goes back to its holder (gated deploys)
vout[3+] change
```

- The body is exactly `/content/<source id>`: no newline, no spaces. The content type is copied byte for byte from the source (read it from an indexer).
- Pay in the commit, in the reveal, or split between them. Both are counted; nothing else is.
- **Batches:** one commit with `n` P2SH outputs and **one** payment output of `n × price` funds `n` reveals. Reveals take from that payment in chain order. Broadcast them together.
- A free collection (`price "0"`) needs no payment output.

## 3. Wallet rules

1. **Sign with `SIGHASH_ALL`.** Indexers do not check the signature type (the block was valid, so the signature was); with `SIGHASH_NONE` or `SINGLE` a relayer could remove or redirect the payment output without breaking the signature.
2. **Use a fresh reveal key per op.** If you use the committed lock, short bodies are pushed as literals, so a reused key would let an observer test guesses against the P2SH hash.
3. **Pre-flight against an indexer, right before signing.** Read the collection: `price`, `recipient`, `gate`, `max`, `minted`, `source_content_type`. Refuse (or warn loudly) if `minted ≥ max`. Check the recipient script you are about to pay equals the one the index returned, byte for byte.
4. **Say it plainly.** A paid mint that loses a race, underpays or has the wrong content type is not refunded. Show the remaining supply and the exact payment before the user signs.
5. **Check mempool pressure on the last editions.** Two mints for the last edition: chain order decides. The loser paid.
6. **A mint is not "minted" until an indexer lists it** with its edition. Before that it is just an inscription.
7. **Wait for confirmations** before showing an edition as final.
8. **Dust and gas.** Pay the license in an output of at least 1,000,000 koinu when you can (combine a batch into one output). Price every commit and reveal with the Gas Rule: `ceil(bytes × 0.01 DOGE/kB)` plus 0.01 DOGE for each output under 0.01 DOGE.
9. **Never use floating point for DOGE.** Parse `price` into koinu with string arithmetic (`"1.5"` → `150000000`) once at the edge, and keep every amount as an integer after that.
10. **Don't call a sale royalty enforced.** If your marketplace honours `royalty`, pay it as its own output and show it before the seller signs. If it doesn't, say so.

## 4. Choosing a price

`price` is a decimal DOGE string: `"4.20"` is 420,000,000 koinu. It is `"0"` (free) or between `"0.001"` and `"9999999999.99999999"`, with at most 8 decimals. A price of at least `"0.01"` keeps a single mint's payment output out of the 0.01 DOGE dust fee.

## 5. A deploy for an existing collection

Any inscription you hold can be a source, including one you bought. If it was already deployed, yours is `already_deployed` and nothing changes; check first with `GET /api/drc420/source/{id}`. Buying a source also buys its existing deploy: its price, supply, recipient and royalty are fixed ([spec §9](../spec.md#9-what-can-go-wrong-known-properties)).
