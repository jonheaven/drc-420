# Conformance

An implementation may claim compatibility with this repository only if it passes all of the following.

1. **Payloads.** Every case in `vectors/conformance.json` (`DRC-001…`) parses or fails as marked, with the marked reason, on the listed network. Parsed ops equal the listed `op`.
2. **Index state.** Replay `vectors/indexer-state.json` and produce the listed results, `delta` and `state_root` after every block, and the listed `snapshot_hash` ([docs/INDEXING.md](docs/INDEXING.md) §6). The reference driver is `reference/apply.mjs` + `reference/state.mjs`.
3. **Authorization and payment.** The cases in the vector match the spec and never change state when rejected. They cover:
   - deploys: the named genesis exception, the unlisted earlier Doge Box deploy, a copycat that does not spend the source, an unbound reveal (valid), not `i0`;
   - mints: content type mismatch, underpaid, wrong script, payment split across reveal and commit, one commit output shared by a batch and then exhausted, sold out, gated without a title, prices near the maximum.
4. **Reorg.** Undoing the last block of the worked vector restores the previous root.
5. **API (if you expose HTTP).** Routes and shapes in [docs/API.md](docs/API.md) and [docs/openapi.yaml](docs/openapi.yaml). Snapshot `hash` is SHA-256 of the exact `checkpoint` text.

An indexer that applies gated deploys MUST also apply ÐMaps ([dogemaps](https://github.com/jonheaven/dogemaps)).

The box profile ([docs/COLLECTIONS.md](docs/COLLECTIONS.md)) is not part of conformance.

```bash
npm run vectors
npm test
```
