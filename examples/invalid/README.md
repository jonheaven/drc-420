# Bodies that are not DRC-420 ops

Each file is an inscription body a conformant indexer ignores, with the parse reason (the same reasons as `vectors/conformance.json`):

| File | Reason | Why |
| --- | --- | --- |
| `price-fraction.json` | `number` | JSON numbers are integers only; a price is a decimal DOGE string |
| `price-integer.json` | `price` | `price` is a decimal DOGE string (`"5"`), as BRC-420 writes it, not a JSON number |
| `duplicate-key.json` | `duplicate_key` | An object may not repeat a key |
| `marker-uppercase.json` | `p` | The marker is exactly `drc-420` |
| `gate-unknown.json` | `gate` | An unknown gate fails closed; it is never treated as open |
| `id-uppercase.json` | `id` | Ids are lowercase hex |
