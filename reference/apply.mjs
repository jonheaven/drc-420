/**
 * Reference DRC-420 state machine over an abstract block log (vectors/indexer-state.json).
 * Normative text: docs/INDEXING.md §4–§5. An event is one inscription with the chain facts an
 * indexer reads:
 *
 *   id                   inscription id of this inscription (its first 64 characters are the reveal txid)
 *   content_type         string or null
 *   body                 the complete body (string)
 *   op_index             index of the inscription inside its transaction (a real op is 0)
 *   spent                inscription ids carried by the reveal transaction's inputs, at the start of the transaction
 *   spends_title         at least one of those is a canonical ÐMaps title (only read by gated mints)
 *   outputs              the reveal transaction's outputs: [{ script, value }], lowercase hex scriptPubKey,
 *                        value in koinu as a decimal string
 *   commit               the commit transaction (the one whose output the envelope's input spends):
 *                        { txid, outputs } or null. Read by mints only.
 *   source_content_type  for a mint: the content type of the inscription its body names (null if it has none)
 *   bound                informational only (docs/committed-envelope.md); never changes validity
 *
 * Events are in canonical order (block, transaction, inscription). There is no end-of-block step.
 */
import { parseOp } from "./drc420-codec.mjs";
import { addressScript } from "./address.mjs";
import { recordLines, delta, nextRoot, genesisRoot } from "./state.mjs";

/**
 * Deploys made before the spend rule was written down that indexers accept without the spend.
 * The list is closed: nothing is ever added to it (spec.md §3.1).
 */
export const GENESIS_EXCEPTIONS = Object.freeze([
  // Doge Box flagship (dogenames.market), mainnet block 6,499,765. Its source is the crate model
  // 7163895f…61eci0, inscribed by the same team.
  "802fe0fdcdf361c4295396c0a57f393008ab7a4072ce1e8312817476665d1b2di0",
]);

export function emptyState() {
  return { deploys: {}, mints: {}, paid: {} };
}

/** Number of mints so far for a source (the count of `M` records). */
export function mintedCount(state, source) {
  return state.deploys[source] ? state.deploys[source].minted : 0;
}

/**
 * Apply blocks in order. Returns the final state and, per block, the state, the delta
 * entries, and the state root after the block.
 */
export function applyLog(blocks, meta, start = emptyState()) {
  const state = structuredClone(start);
  let root = genesisRoot(meta);
  const out = [];
  for (const block of blocks) {
    const before = recordLines(state);
    const results = [];
    for (const ev of block.events) results.push(applyEvent(state, ev, block.height, meta.network));
    const entries = delta(before, recordLines(state));
    root = nextRoot(root, block.height, entries);
    out.push({ height: block.height, state: structuredClone(state), entries, root, results });
  }
  return { state, blocks: out, root };
}

export function applyEvent(state, ev, height, network = "dogecoin") {
  const op = parseOp(ev.body, ev.content_type ?? null, network);
  if (!op.ok) return { ignored: op.why };
  // Dogecoin carries one inscription per transaction; an op is always its i0.
  if ((ev.op_index ?? 0) !== 0) return { ignored: "not_i0" };
  return op.op === "deploy" ? applyDeploy(state, ev, op, height, network) : applyMint(state, ev, op);
}

/** Output 0's script, or "" if the transaction somehow has none (a real transaction always has one). */
const recipientOf = (ev) => (ev.outputs && ev.outputs[0] ? ev.outputs[0].script : "");

function applyDeploy(state, ev, op, height, network) {
  // Possession: the reveal spends the source, at the start of the transaction. One closed exception.
  const spends = Array.isArray(ev.spent) && ev.spent.includes(op.id);
  if (!spends && !GENESIS_EXCEPTIONS.includes(ev.id)) return { ignored: "no_source_spend" };
  if (state.deploys[op.id]) return { ignored: "already_deployed" };
  const recipient = recipientOf(ev);
  // A paid deploy needs somewhere the money can go: not empty, not provably unspendable (OP_RETURN).
  if (op.price !== "0" && (recipient === "" || recipient.startsWith("6a"))) return { ignored: "bad_recipient" };
  state.deploys[op.id] = {
    source: op.id,
    deploy_id: ev.id,
    max: op.max,
    price: op.price,
    gate: op.gate,
    recipient,
    royalty: op.royalty ? { bps: op.royalty.bps, address: op.royalty.address, script: addressScript(op.royalty.address, network) } : null,
    minted: 0,
    height,
  };
  return { ok: true };
}

/** What is left in one transaction's payments to `script`: its outputs to that script, minus what earlier mints took. */
function left(state, tx, script) {
  if (!tx || !Array.isArray(tx.outputs)) return 0n;
  let sum = 0n;
  for (const o of tx.outputs) if (o.script === script) sum += BigInt(o.value);
  const taken = state.paid[`${tx.txid} ${script}`];
  return sum - (taken ? BigInt(taken.taken) : 0n);
}

function take(state, txid, script, amount) {
  if (amount === 0n) return;
  const k = `${txid} ${script}`;
  const prev = state.paid[k] ? BigInt(state.paid[k].taken) : 0n;
  state.paid[k] = { txid, script, taken: (prev + amount).toString() };
}

function applyMint(state, ev, op) {
  const d = state.deploys[op.id];
  if (!d) return { ignored: "no_deploy" };
  // BRC-420: the mint's content type is the source's, byte for byte.
  if ((ev.content_type ?? null) !== (ev.source_content_type ?? null)) return { ignored: "content_type" };
  if (d.minted >= d.max) return { ignored: "sold_out" };
  if (d.gate === "dogemap" && ev.spends_title !== true) return { ignored: "no_title_spend" };
  const price = BigInt(d.price);
  if (price > 0n) {
    // Two budgets: this reveal's outputs to the recipient, then the commit's. Each transaction's payment
    // is spent once, in canonical order, so one combined commit output can pay for a batch of reveals
    // and no koinu counts twice. Values can exceed 2^53, so BigInt throughout.
    const reveal = { txid: ev.id.slice(0, 64), outputs: ev.outputs ?? [] };
    const commit = ev.commit && ev.commit.txid !== reveal.txid ? ev.commit : null;
    const r = left(state, reveal, d.recipient);
    const c = left(state, commit, d.recipient);
    if (r + c < price) return { ignored: "underpaid" };
    const fromReveal = r < price ? r : price;
    take(state, reveal.txid, d.recipient, fromReveal);
    if (commit) take(state, commit.txid, d.recipient, price - fromReveal);
  }
  d.minted += 1;
  state.mints[`${op.id}|${d.minted}`] = { source: op.id, edition: d.minted, mint_id: ev.id };
  return { ok: true, edition: d.minted };
}
