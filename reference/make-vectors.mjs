/**
 * Regenerates the published vectors from the reference implementation:
 *   vectors/indexer-state.json, vectors/conformance.json.
 * `npm test` checks the committed files against the reference, so a rule change that is not
 * reflected in the vectors fails CI. Run `npm run vectors` after an intentional change and review
 * the diff: every changed hash is a consensus change.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { applyLog, GENESIS_EXCEPTIONS } from "./apply.mjs";
import { parseOp, MARKER, MAX_PAYLOAD, MAX_SUPPLY, MAX_PRICE, MIN_PAID_PRICE, MAX_NAME, MAX_BPS } from "./drc420-codec.mjs";
import { addressScript } from "./address.mjs";
import { encodeCheckpoint, checkpointHash, deltaText, genesisRoot, STATE_VERSION, CHECKPOINT_VERSION } from "./state.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const id = (c, n = 0) => c.repeat(64) + "i" + n;
const JSN = "application/json";
const TXT = "text/plain;charset=utf-8";
const PNG = "image/png";
const HTML = "text/html;charset=utf-8";
const GLB = "model/gltf-binary";
const NET = "dogecoin";

// Real mainnet addresses from the Doge Box records (public): the issuer, and the declared royalty receiver.
const ISSUER = "DJ17E8EUwZAzHkBkKhhk32PLPCJWWvjfZf";
const ROYALTY = "DN7BzfhDjHpy9b99ovQCD1ohE6uyTmPPCo";
const ISSUER_SCRIPT = addressScript(ISSUER, NET);

// Scripts (lowercase hex scriptPubKey). A, B, C are P2PKH; OPR is OP_RETURN "hello".
const A = "76a914" + "aa".repeat(20) + "88ac"; // the royalty recipient of the worked deploys
const B = "76a914" + "bb".repeat(20) + "88ac"; // a minter
const C = "76a914" + "cc".repeat(20) + "88ac"; // someone else
const OPR = "6a0568656c6c6f";

const S = (n) => id(String(n)); // source inscription ids: 1…9 -> 111…i0
// Deploy and mint inscription ids: one inscription per transaction, so every op is i0 of its own txid.
const txid = (base, n) => (base + n).toString(16).repeat(32);
const dep = (n) => txid(0xd0, n) + "i0";
const mnt = (n) => txid(0xe0, n) + "i0";
const cmt = (n) => txid(0xc0, n);

const body = (o) => JSON.stringify(o);
const deployBody = (src, extra = {}) => body({ p: MARKER, op: "deploy", id: src, max: 4, price: "2.5", ...extra });
const mintBody = (src) => `/content/${src}`;

// Doge Box records exactly as inscribed (dogenames.market, mainnet).
const FLAGSHIP_SOURCE = "7163895f1fa12204b63a9878d519ca72083553ef12f4d62f28ebe444548961eci0";
const EARLIER_SOURCE = "e72fba3ea10b7c2b0cdc89a03f906597b2c2a5328b8b13ab1ad7e76a182e60e2i0";
const dogeBoxDeploy = (src) =>
  `{"id":"${src}","max":10000,"name":"Doge Box","op":"deploy","p":"drc-420","price":"0","royalty":{"address":"${ROYALTY}","bps":500},"v":1}`;

/** A DRC-420 inscription event with the facts an indexer reads from the chain. */
const ev = (idv, bodyText, f = {}) => ({
  type: "inscription",
  id: idv,
  content_type: f.content_type ?? JSN,
  body: bodyText,
  op_index: f.op_index ?? 0,
  spent: f.spent ?? [],
  spends_title: f.spends_title ?? false,
  outputs: f.outputs ?? [out(B, 1000000)],
  commit: f.commit ?? null,
  ...(f.source_content_type !== undefined ? { source_content_type: f.source_content_type } : {}),
  ...(f.bound !== undefined ? { bound: f.bound } : {}),
  ...(f.comment ? { comment: f.comment } : {}),
});
const out = (script, value) => ({ script, value: String(value) });
/** A mint of source `src` whose source has content type `sct`; the mint uses the same type unless told otherwise. */
const mintEv = (n, src, sct, f = {}) => ev(mnt(n), mintBody(src), { content_type: sct, source_content_type: sct, ...f });

export const SCENARIO = {
  spec: STATE_VERSION,
  checkpoint: CHECKPOINT_VERSION,
  network: NET,
  description:
    "Worked indexer log. Each event is one inscription with the chain facts an indexer reads: `op_index`, `spent` " +
    "(inscription ids carried by the reveal's inputs at the start of the transaction), `spends_title` (a canonical ÐMaps " +
    "title is among them), `outputs` (the reveal's outputs: lowercase hex scriptPubKey and koinu value as a decimal string), " +
    "`commit` (the commit transaction's txid and outputs, or null), and for mints `source_content_type`. `bound` is " +
    "informational and never changes a result. Events are in canonical order. A conformant indexer MUST produce the listed " +
    "results, delta and state_root after every height, and the listed snapshot_hash. Blocks with no delta leave the root " +
    "unchanged. Scripts: aa… is the royalty recipient (A), bb… a minter (B), cc… someone else (C). Heights are illustrative; " +
    "the Doge Box records are the real mainnet bodies and ids.",
  blocks: [
    {
      height: 100,
      events: [
        ev(GENESIS_EXCEPTIONS[0], dogeBoxDeploy(FLAGSHIP_SOURCE), {
          content_type: TXT,
          spent: [],
          outputs: [out(ISSUER_SCRIPT, 100000)],
          comment: "Doge Box flagship deploy as inscribed: it did not spend its source, and is valid as the one named genesis exception",
        }),
        ev("3cb1aaf787cce410257b9dd3b9ba965cbf0bb54e627c465bb174e5737212bb75i0", dogeBoxDeploy(EARLIER_SOURCE), {
          spent: [],
          outputs: [out(ISSUER_SCRIPT, 100000)],
          comment: "earlier Doge Box deploy as inscribed: not an exception, and it did not spend its source",
        }),
        ev(dep(1), deployBody(S(1), { name: "Doge Orbit" }), { spent: [S(1)], outputs: [out(A, 1000000)], comment: "valid deploy: spends its source; output 0 is the royalty recipient; price 2.5 DOGE" }),
        ev(dep(2), deployBody(S(1), { max: 500, price: "0" }), { spent: [S(1)], outputs: [out(C, 1000000)], comment: "second deploy of the same source (a later holder): the first deploy wins" }),
        ev(dep(3), deployBody(S(2), { price: "0", max: 1 }), {
          spent: [],
          outputs: [out(B, 1000000)],
          comment: "copycat: lands at the source holder's address (BRC-420's address match) but does not spend the source",
        }),
        ev(dep(4), deployBody(S(3), { max: "4", v: 1 }), { spent: [S(3)], bound: false, outputs: [out(A, 1000000)], comment: "classic (unbound) reveal is a carrier; max as a digit string; v 1" }),
        ev(dep(5), deployBody(S(4)), { spent: [S(4)], op_index: 1, outputs: [out(A, 1000000)], comment: "not i0" }),
        ev(dep(6), deployBody(S(5), { price: "0.01" }), { spent: [S(5)], outputs: [out(OPR, 0)], comment: "paid deploy whose recipient is OP_RETURN: nobody could ever be paid" }),
        ev(dep(7), deployBody(S(5), { price: "0" }), { spent: [S(5)], outputs: [out(OPR, 0)], comment: "the rejected deploy did not use up the source; a free deploy with the same recipient is fine" }),
        ev(dep(8), deployBody(S(6), { price: "1", max: 10, gate: "dogemap" }), { spent: [S(6)], outputs: [out(A, 1000000)], comment: "gated deploy: minters must spend a ÐMaps title" }),
      ],
    },
    {
      height: 101,
      events: [
        mintEv(1, S(1), PNG, { outputs: [out(A, 249999999), out(B, 5000000)], comment: "underpaid by one koinu" }),
        mintEv(2, S(1), PNG, { outputs: [out(C, 250000000), out(B, 5000000)], comment: "paid, but to a different script" }),
        mintEv(3, S(1), PNG, { content_type: TXT, outputs: [out(A, 250000000)], comment: "content type differs from the source's: not a mint, and the payment is not used" }),
        mintEv(4, S(1), PNG, {
          outputs: [out(B, 5000000), out(A, 150000000)],
          commit: { txid: cmt(1), outputs: [out(A, 100000000), out(B, 9000000)] },
          comment: "paid across the reveal (1.5 DOGE) and the commit (1 DOGE), edition 1",
        }),
        mintEv(5, S(1), PNG, { outputs: [out(B, 100000)], commit: { txid: cmt(2), outputs: [out(A, 500000000), out(B, 100000), out(B, 100000)] }, comment: "batch: one commit output of 5 DOGE pays for two reveals; this one is edition 2" }),
        mintEv(6, S(1), PNG, { outputs: [out(B, 100000)], commit: { txid: cmt(2), outputs: [out(A, 500000000), out(B, 100000), out(B, 100000)] }, comment: "second reveal from the same commit takes the rest of it, edition 3" }),
        mintEv(7, S(1), PNG, { outputs: [out(B, 100000)], commit: { txid: cmt(2), outputs: [out(A, 500000000), out(B, 100000), out(B, 100000)] }, comment: "a third reveal from that commit finds it spent: underpaid" }),
        mintEv(8, S(1), PNG, { outputs: [out(A, 300000000)], comment: "overpaying is fine, edition 4 (max reached)" }),
        mintEv(9, S(1), PNG, { outputs: [out(A, 250000000)], comment: "sold out: the payment is spent, the mint is ignored" }),
        mintEv(10, dep(1), JSN, { outputs: [out(A, 250000000)], comment: "mint names the deploy inscription, not the source" }),
        mintEv(11, S(9), PNG, { outputs: [out(A, 250000000)], comment: "never deployed" }),
        ev(mnt(12), body({ p: MARKER, op: "mint", id: S(5) }), { comment: "the old JSON mint op is not a mint" }),
        ev(mnt(13), `drc420://${S(5)}`, { content_type: HTML, comment: "a drc420:// pointer is not a mint" }),
        mintEv(14, S(5), HTML, { outputs: [out(B, 5000000)], comment: "free mint (price 0) needs no payment, edition 1" }),
      ],
    },
    {
      height: 102,
      events: [
        mintEv(15, S(6), GLB, { outputs: [out(A, 100000000)], comment: "gated mint, paid, but no ÐMaps title spent" }),
        mintEv(16, S(6), GLB, { spends_title: true, outputs: [out(A, 99999999)], comment: "gated mint spends a title but underpays" }),
        mintEv(17, S(6), GLB, { spends_title: true, outputs: [out(A, 100000000)], comment: "gated mint: title spent and paid, edition 1" }),
        mintEv(18, FLAGSHIP_SOURCE, GLB, { outputs: [out(B, 100000)], comment: "a copy of the Doge Box crate under the flagship deploy (price 0), edition 1" }),
      ],
    },
    { height: 103, events: [] },
    {
      height: 104,
      events: [
        mintEv(19, S(7), PNG, { outputs: [out(B, 5000000)], comment: "mint ordered before its deploy in the same block" }),
        ev(dep(9), deployBody(S(7), { max: 1, price: "0" }), { spent: [S(7)], outputs: [out(A, 1000000)], comment: "free single-edition deploy" }),
        mintEv(20, S(7), PNG, { outputs: [out(B, 5000000)], comment: "edition 1 of 1" }),
        mintEv(21, S(7), PNG, { outputs: [out(B, 5000000)], comment: "sold out" }),
      ],
    },
    {
      height: 105,
      events: [
        ev(dep(10), deployBody(S(8), { max: 2, price: "9999999999.99999999" }), { spent: [S(8)], outputs: [out(A, 1000000)], comment: "largest price: 999999999999999999 koinu" }),
        mintEv(22, S(8), PNG, { outputs: [out(A, "999999999999999998")], comment: "one koinu short of the largest price" }),
        mintEv(23, S(8), PNG, { outputs: [out(A, "999999999999999998"), out(A, 1)], comment: "outputs sum exactly to the price, edition 1" }),
      ],
    },
  ],
};

/** Parse-only cases: body + content type -> op or reason (network dogecoin). */
const P = (idv, description, bodyText, content_type, f = {}) => ({ id: idv, description, body: bodyText, content_type, ...f });
const valid = { p: MARKER, op: "deploy", id: S(1), max: 10, price: "4.20" };
const jd = (o) => JSON.stringify({ ...valid, ...o });
const raw = (fields) => `{"p":"drc-420","op":"deploy","id":"${S(1)}",${fields}}`;
export const PARSE_CASES = [
  P("DRC-001", "minimal deploy", jd({}), JSN),
  P("DRC-002", "deploy with name and gate", jd({ name: "Doge Orbit", gate: "dogemap" }), JSN),
  P("DRC-003", "free deploy (price \"0\")", jd({ price: "0" }), JSN),
  P("DRC-004", "mint: /content/ and a canonical id", mintBody(S(1)), PNG),
  P("DRC-005", "mint with no content type parses (the type is checked against the source)", mintBody(S(1)), null),
  P("DRC-006", "unknown keys are ignored", jd({ note: "x", extra: { a: 1 } }), JSN),
  P("DRC-007", "marker is exact: uppercase", jd({ p: "DRC-420" }), JSN),
  P("DRC-008", "marker is exact: brc-420", jd({ p: "brc-420" }), JSN),
  P("DRC-009", "marker is exact: drc-20", jd({ p: "drc-20" }), JSN),
  P("DRC-010", "unknown op", jd({ op: "transfer" }), JSN),
  P("DRC-011", "the old JSON mint op is not an op", JSON.stringify({ p: MARKER, op: "mint", id: S(1) }), JSN),
  P("DRC-012", "deploy media type", jd({}), "image/png"),
  P("DRC-013", "deploy with no media type", jd({}), null),
  P("DRC-014", "deploy as text/plain with charset", jd({}), TXT),
  P("DRC-015", "id with uppercase hex", jd({ id: "A".repeat(64) + "i0" }), JSN),
  P("DRC-016", "id with leading zero in the index", jd({ id: "a".repeat(64) + "i01" }), JSN),
  P("DRC-017", "id missing", JSON.stringify({ p: MARKER, op: "deploy", max: 1, price: "0" }), JSN),
  P("DRC-018", "max 0", jd({ max: 0 }), JSN),
  P("DRC-019", "max above 2^32 - 1", jd({ max: MAX_SUPPLY + 1 }), JSN),
  P("DRC-020", "max 2^32 - 1 is fine", jd({ max: MAX_SUPPLY }), JSN),
  P("DRC-021", "max as a digit string, as BRC-420 writes it", jd({ max: "2100" }), JSN),
  P("DRC-022", "max string with a leading zero", jd({ max: "0100" }), JSN),
  P("DRC-023", "max string with a fraction", jd({ max: "10.0" }), JSN),
  P("DRC-024", "max missing", JSON.stringify({ p: MARKER, op: "deploy", id: S(1), price: "1" }), JSN),
  P("DRC-025", "price with 8 decimals", jd({ price: "0.00100000" }), JSN),
  P("DRC-026", "price with 9 decimals", jd({ price: "1.000000001" }), JSN),
  P("DRC-027", "price as a JSON integer", raw(`"max":10,"price":5000`), JSN),
  P("DRC-028", "price with a leading zero", jd({ price: "01" }), JSN),
  P("DRC-029", "price with a trailing dot", jd({ price: "1." }), JSN),
  P("DRC-030", "price with a sign", jd({ price: "+1" }), JSN),
  P("DRC-031", "price in exponent form", jd({ price: "1e3" }), JSN),
  P("DRC-032", "price below the relay floor (0.00099999)", jd({ price: "0.00099999" }), JSN),
  P("DRC-033", "price at the relay floor (0.001)", jd({ price: "0.001" }), JSN),
  P("DRC-034", "largest price", jd({ price: "9999999999.99999999" }), JSN),
  P("DRC-035", "price with 11 integer digits", jd({ price: "10000000000" }), JSN),
  P("DRC-036", "price missing", JSON.stringify({ p: MARKER, op: "deploy", id: S(1), max: 1 }), JSN),
  P("DRC-037", "v 1 is fine", jd({ v: 1 }), JSN),
  P("DRC-038", "v 2 is not this version", jd({ v: 2 }), JSN),
  P("DRC-039", "v as a string", jd({ v: "1" }), JSN),
  P("DRC-040", "royalty declaration", jd({ royalty: { address: ROYALTY, bps: 500 } }), JSN),
  P("DRC-041", "royalty bps above 10000", jd({ royalty: { address: ROYALTY, bps: 10001 } }), JSN),
  P("DRC-042", "royalty address with a bad checksum", jd({ royalty: { address: ROYALTY.slice(0, -1) + "p", bps: 500 } }), JSN),
  P("DRC-043", "royalty address missing", jd({ royalty: { bps: 500 } }), JSN),
  P("DRC-044", "royalty null", jd({ royalty: null }), JSN),
  P("DRC-045", "duplicate key", raw(`"max":1,"max":500,"price":"0"`), JSN),
  P("DRC-046", "byte-order mark", "\ufeff" + jd({}), JSN),
  P("DRC-047", "trailing garbage", jd({}) + " x", JSN),
  P("DRC-048", "array, not object", "[" + jd({}) + "]", JSN),
  P("DRC-049", "JSON whitespace around the object is fine", " \n" + jd({}) + "\n", JSN),
  P("DRC-050", "name empty", jd({ name: "" }), JSN),
  P("DRC-051", "name 128 code points is fine", jd({ name: "x".repeat(MAX_NAME) }), JSN),
  P("DRC-052", "name 129 code points", jd({ name: "x".repeat(MAX_NAME + 1) }), JSN),
  P("DRC-053", "name counts code points, not UTF-16 units: 128 emoji", jd({ name: "😀".repeat(MAX_NAME) }), JSN),
  P("DRC-054", "name null is a bad name, not a missing one", jd({ name: null }), JSN),
  P("DRC-055", "gate unknown (fails closed, never open)", jd({ gate: "holders" }), JSN),
  P("DRC-056", "gate null", jd({ gate: null }), JSN),
  P("DRC-057", "body over the size limit", jd({ name: "x".repeat(MAX_PAYLOAD) }), JSN),
  P("DRC-058", "lone surrogate escape", jd({ name: "\\ud800" }).replace('"\\\\ud800"', '"\\ud800"'), JSN),
  P("DRC-059", "mint with a trailing newline", mintBody(S(1)) + "\n", PNG),
  P("DRC-060", "mint with uppercase hex", "/content/" + "A".repeat(64) + "i0", PNG),
  P("DRC-061", "mint with a query string", mintBody(S(1)) + "?x=1", PNG),
  P("DRC-062", "mint path with no id", "/content/", PNG),
  P("DRC-063", "a drc420:// pointer is not a mint", `drc420://${S(1)}`, TXT),
  P("DRC-064", "Doge Box flagship deploy as inscribed", dogeBoxDeploy(FLAGSHIP_SOURCE), TXT),
];

function parseVectors() {
  return PARSE_CASES.map((c) => {
    const r = parseOp(c.body, c.content_type, NET);
    return { ...c, expect: r.ok ? "ok" : "fail", ...(r.ok ? { op: r } : { why: r.why }) };
  });
}

function stateVectors() {
  const meta = { network: SCENARIO.network };
  const result = applyLog(SCENARIO.blocks, meta);
  const blocks = SCENARIO.blocks.map((b, i) => {
    const r = result.blocks[i];
    const snapshot = encodeCheckpoint(r.state, { ...meta, height: b.height, root: r.root });
    return {
      height: b.height,
      events: b.events,
      results: r.results.map((x) => (x.ok ? "ok" : x.ignored)),
      delta: r.entries,
      delta_text_sha256: r.entries.length ? checkpointHash(deltaText(b.height, r.entries)) : null,
      state_root: r.root,
      snapshot_hash: checkpointHash(snapshot),
    };
  });
  const last = SCENARIO.blocks.at(-1);
  return {
    spec: SCENARIO.spec,
    checkpoint: SCENARIO.checkpoint,
    network: SCENARIO.network,
    description: SCENARIO.description,
    genesis_exceptions: GENESIS_EXCEPTIONS,
    genesis_root: genesisRoot(meta),
    blocks,
    final_snapshot: encodeCheckpoint(result.state, { ...meta, height: last.height, root: result.root }),
  };
}

export function buildAll() {
  return {
    "vectors/conformance.json": {
      spec: "drc-420",
      version: "0.2",
      network: NET,
      constants: {
        marker: MARKER,
        max_payload: MAX_PAYLOAD,
        max_supply: MAX_SUPPLY,
        max_price_koinu: MAX_PRICE.toString(),
        min_paid_price_koinu: MIN_PAID_PRICE.toString(),
        max_name: MAX_NAME,
        max_bps: MAX_BPS,
        gates: ["dogemap"],
        mint_prefix: "/content/",
        genesis_exceptions: GENESIS_EXCEPTIONS,
      },
      $comment:
        "Parse cases on network dogecoin: a body and content type either parse to the listed op or fail with the listed reason. " +
        "Whether a parsed op is VALID (spends the source, pays, matches the source's content type) is decided by vectors/indexer-state.json.",
      parse: parseVectors(),
    },
    "vectors/indexer-state.json": stateVectors(),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [rel, doc] of Object.entries(buildAll())) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), JSON.stringify(doc, null, 2) + "\n", "utf8");
    console.log("wrote", rel);
  }
}
