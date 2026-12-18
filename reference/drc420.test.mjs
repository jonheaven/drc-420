import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { applyLog, applyEvent, emptyState, GENESIS_EXCEPTIONS } from "./apply.mjs";
import { parseOp, priceKoinu, MARKER } from "./drc420-codec.mjs";
import { addressScript } from "./address.mjs";
import { encodeCheckpoint, checkpointHash, deltaText, genesisRoot, nextRoot, recordLines, delta } from "./state.mjs";
import { buildAll } from "./make-vectors.mjs";
import { parseBody } from "./json-profile.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const read = (rel) => JSON.parse(readFileSync(join(root, rel), "utf8"));
const vec = read("vectors/indexer-state.json");
const conf = read("vectors/conformance.json");
const meta = { network: vec.network };

test("published vectors are exactly what the reference generates (run `npm run vectors`)", () => {
  for (const [rel, doc] of Object.entries(buildAll())) {
    // A Windows checkout may use CRLF; compare content, not line endings.
    const onDisk = readFileSync(join(root, rel), "utf8").replace(/\r\n/g, "\n");
    assert.equal(onDisk, JSON.stringify(doc, null, 2) + "\n", rel);
  }
});

test("parse cases match the codec", () => {
  assert.ok(conf.parse.length >= 60);
  for (const c of conf.parse) {
    const r = parseOp(c.body, c.content_type, conf.network);
    if (c.expect === "ok") {
      assert.equal(r.ok, true, `${c.id} ${c.description}`);
      assert.deepEqual(r, { ...c.op }, c.id);
    } else {
      assert.equal(r.ok, false, `${c.id} ${c.description}`);
      assert.equal(r.why, c.why, c.id);
    }
  }
});

test("state roots chain from the genesis root through each published delta", () => {
  let r = genesisRoot(meta);
  assert.equal(r, vec.genesis_root);
  for (const b of vec.blocks) {
    r = nextRoot(r, b.height, b.delta);
    assert.equal(r, b.state_root, `height ${b.height}`);
    if (b.delta.length) assert.equal(checkpointHash(deltaText(b.height, b.delta)), b.delta_text_sha256);
    else assert.equal(b.delta_text_sha256, null);
  }
});

test("replaying the log gives the published results, deltas, and snapshots", () => {
  const out = applyLog(vec.blocks, meta);
  out.blocks.forEach((b, i) => {
    const want = vec.blocks[i];
    assert.deepEqual(b.results.map((x) => (x.ok ? "ok" : x.ignored)), want.results, `results ${b.height}`);
    assert.deepEqual(b.entries, want.delta, `delta ${b.height}`);
    assert.equal(b.root, want.state_root, `root ${b.height}`);
    const text = encodeCheckpoint(b.state, { ...meta, height: b.height, root: b.root });
    assert.equal(checkpointHash(text), want.snapshot_hash, `snapshot ${b.height}`);
  });
  assert.equal(encodeCheckpoint(out.state, { ...meta, height: vec.blocks.at(-1).height, root: out.root }), vec.final_snapshot);
});

test("an empty block leaves the root unchanged", () => {
  const b103 = vec.blocks.find((b) => b.height === 103);
  const b102 = vec.blocks.find((b) => b.height === 102);
  assert.equal(b103.state_root, b102.state_root);
  assert.deepEqual(b103.delta, []);
});

test("reorg: dropping blocks and re-applying the rest returns to the earlier root", () => {
  for (let k = 1; k < vec.blocks.length; k++) {
    const out = applyLog(vec.blocks.slice(0, k), meta);
    assert.equal(out.root, vec.blocks[k - 1].state_root);
  }
  const fork = [...vec.blocks.slice(0, -1), { height: 105, events: [] }];
  assert.equal(applyLog(fork, meta).root, vec.blocks.at(-2).state_root);
  assert.equal(applyLog(vec.blocks, meta).root, vec.blocks.at(-1).state_root);
});

test("a delta applied to the previous records yields the next records", () => {
  const out = applyLog(vec.blocks, meta);
  const keyOf = (line) => {
    const f = line.split(" ");
    return f[0] === "D" ? `D ${f[1]}` : `${f[0]} ${f[1]} ${f[2]}`;
  };
  let prev = new Map();
  for (const b of out.blocks) {
    const next = new Map(prev);
    for (const e of b.entries) {
      if (e.startsWith("+")) next.set(keyOf(e.slice(1)), e.slice(1));
      else next.delete(e.slice(1));
    }
    assert.deepEqual([...next.entries()].sort(), [...recordLines(b.state).entries()].sort(), `height ${b.height}`);
    prev = next;
  }
});

// ---------------------------------------------------------------------------------------------
// Targeted rules, independent of the published log
// ---------------------------------------------------------------------------------------------

const id = (c, n = 0) => c.repeat(64) + "i" + n;
const A = "76a914" + "aa".repeat(20) + "88ac";
const B = "76a914" + "bb".repeat(20) + "88ac";
const PNG = "image/png";
const base = { type: "inscription", content_type: "application/json", op_index: 0, spent: [], spends_title: false, outputs: [{ script: B, value: "1000000" }], commit: null };
const dep = (src, f = {}, o = {}) => ({ ...base, id: id("d", f.n ?? 0), body: JSON.stringify({ p: MARKER, op: "deploy", id: src, max: 3, price: "0.001", ...o }), spent: [src], outputs: [{ script: A, value: "1000000" }], ...f });
// Each mint is i0 of its own reveal transaction: txid e0…, e1…, e2… for n = 0, 1, 2…
const mint = (src, outputs, f = {}) => ({ ...base, id: (0xe0 + (f.n ?? 0)).toString(16).repeat(32) + "i0", body: `/content/${src}`, content_type: PNG, source_content_type: PNG, outputs, ...f });
const why = (r) => (r.ok ? "ok" : r.ignored);
const P = "100000"; // price 0.001 DOGE in koinu

test("price: decimal DOGE strings become exact koinu", () => {
  assert.equal(priceKoinu("0"), 0n);
  assert.equal(priceKoinu("4.20"), 420000000n);
  assert.equal(priceKoinu("0.00000001"), 1n);
  assert.equal(priceKoinu("9999999999.99999999"), 999999999999999999n);
  for (const bad of ["", "01", "1.", ".5", "-1", "1e3", "1.000000001", 5000, null]) assert.equal(priceKoinu(bad), null, String(bad));
});

test("address: Dogecoin mainnet P2PKH decodes to its script; a bad checksum does not", () => {
  const s = addressScript("DN7BzfhDjHpy9b99ovQCD1ohE6uyTmPPCo", "dogecoin");
  assert.match(s, /^76a914[0-9a-f]{40}88ac$/);
  assert.equal(addressScript("DN7BzfhDjHpy9b99ovQCD1ohE6uyTmPPCp", "dogecoin"), null);
  assert.equal(addressScript("DN7BzfhDjHpy9b99ovQCD1ohE6uyTmPPCo", "regtest"), null);
});

test("deploy: the source must be spent, and a spend of something else does not count", () => {
  const s = emptyState();
  assert.equal(why(applyEvent(s, dep(id("1"), { spent: [id("2")] }), 1)), "no_source_spend");
  assert.equal(why(applyEvent(s, dep(id("1"), { spent: [] }), 1)), "no_source_spend");
  assert.equal(why(applyEvent(s, dep(id("1")), 1)), "ok");
});

test("deploy: the genesis exception is valid without the spend, and nothing else is", () => {
  assert.equal(GENESIS_EXCEPTIONS.length, 1);
  const s = emptyState();
  const ok = { ...dep(id("1"), { spent: [] }), id: GENESIS_EXCEPTIONS[0] };
  assert.equal(why(applyEvent(s, ok, 1)), "ok");
  assert.equal(why(applyEvent(s, dep(id("2"), { n: 1, spent: [] }), 1)), "no_source_spend");
});

test("deploy: a rejected deploy does not use up the source; an accepted one does, for every later holder", () => {
  const s = emptyState();
  assert.equal(why(applyEvent(s, dep(id("1"), { op_index: 1 }), 1)), "not_i0");
  assert.equal(why(applyEvent(s, dep(id("1"), { n: 1 }), 1)), "ok");
  assert.equal(why(applyEvent(s, dep(id("1"), { n: 2 }, { max: 9, price: "0" }), 2)), "already_deployed");
  assert.equal(s.deploys[id("1")].max, 3);
  assert.equal(s.deploys[id("1")].deploy_id, id("d", 1));
});

test("deploy: an unbound (classic) reveal is a carrier; bound is information only", () => {
  const s = emptyState();
  assert.equal(why(applyEvent(s, dep(id("1"), { bound: false }), 1)), "ok");
});

test("deploy: the recipient is output 0, and a royalty declaration never changes it", () => {
  const s = emptyState();
  applyEvent(s, dep(id("1"), {}, { royalty: { address: "DN7BzfhDjHpy9b99ovQCD1ohE6uyTmPPCo", bps: 500 } }), 1, "dogecoin");
  assert.equal(s.deploys[id("1")].recipient, A);
  assert.equal(s.deploys[id("1")].royalty.bps, 500);
  assert.match(recordLines(s).get(`D ${id("1")}`), / 500:DN7BzfhDjHpy9b99ovQCD1ohE6uyTmPPCo$/);
});

test("deploy: paid deploys need a spendable-looking recipient", () => {
  for (const script of ["", "6a", "6a0568656c6c6f"]) {
    const s = emptyState();
    assert.equal(why(applyEvent(s, dep(id("1"), { outputs: [{ script, value: "0" }] }), 1)), "bad_recipient", script);
    assert.equal(why(applyEvent(s, dep(id("1"), { outputs: [{ script, value: "0" }] }, { price: "0" }), 1)), "ok", `free ${script}`);
  }
});

test("mint: the content type must equal the source's", () => {
  const s = emptyState();
  applyEvent(s, dep(id("1"), {}, { price: "0" }), 1);
  assert.equal(why(applyEvent(s, mint(id("1"), [], { n: 1, content_type: "text/plain" }), 2)), "content_type");
  assert.equal(why(applyEvent(s, mint(id("1"), [], { n: 2, content_type: "image/png; x=1" }), 2)), "content_type");
  assert.equal(why(applyEvent(s, mint(id("1"), [], { n: 3 }), 2)), "ok");
});

test("mint: payment counts only outputs to the recipient script, summed, in the reveal and the commit", () => {
  const s = emptyState();
  applyEvent(s, dep(id("1")), 1); // price 100000, max 3
  assert.equal(why(applyEvent(s, mint(id("1"), [{ script: A, value: "99999" }], { n: 1 }), 2)), "underpaid");
  assert.equal(why(applyEvent(s, mint(id("1"), [{ script: B, value: P }], { n: 2 }), 2)), "underpaid");
  assert.equal(why(applyEvent(s, mint(id("1"), [{ script: A, value: "60000" }, { script: B, value: "50" }, { script: A, value: "40000" }], { n: 3 }), 2)), "ok");
  const commit = { txid: "c".repeat(64), outputs: [{ script: A, value: "50000" }] };
  assert.equal(why(applyEvent(s, mint(id("1"), [{ script: A, value: "50000" }], { n: 4, commit }), 2)), "ok");
});

test("mint: one commit output pays for a batch, and never twice", () => {
  const s = emptyState();
  applyEvent(s, dep(id("1")), 1);
  const commit = { txid: "c".repeat(64), outputs: [{ script: A, value: "200000" }] };
  const r = [1, 2, 3].map((n) => why(applyEvent(s, mint(id("1"), [], { n, commit }), 2)));
  assert.deepEqual(r, ["ok", "ok", "underpaid"]);
  assert.equal(recordLines(s).get(`P ${"c".repeat(64)} ${A}`), `P ${"c".repeat(64)} ${A} 200000`);
});

test("mint: editions are 1…max in canonical order and a sold-out collection ignores paid mints", () => {
  const s = emptyState();
  applyEvent(s, dep(id("1")), 1);
  const pay = [{ script: A, value: P }];
  const ed = [1, 2, 3, 4].map((n) => applyEvent(s, mint(id("1"), pay, { n }), 2));
  assert.deepEqual(ed.map(why), ["ok", "ok", "ok", "sold_out"]);
  assert.deepEqual(ed.slice(0, 3).map((r) => r.edition), [1, 2, 3]);
});

test("mint: a failed mint changes no state", () => {
  const s = emptyState();
  applyEvent(s, dep(id("1")), 1);
  const before = recordLines(s);
  for (const f of [{ n: 1, op_index: 1 }, { n: 2, content_type: "text/plain" }, { n: 3, body: JSON.stringify({ p: MARKER, op: "mint", id: id("1") }) }]) {
    applyEvent(s, mint(id("1"), [{ script: A, value: P }], f), 2);
  }
  applyEvent(s, mint(id("1"), [{ script: A, value: "1" }], { n: 4 }), 2);
  assert.deepEqual(delta(before, recordLines(s)), []);
});

test("gate: a gated mint needs a spent ÐMaps title; an ungated one ignores spends_title", () => {
  const s = emptyState();
  applyEvent(s, dep(id("1"), {}, { gate: "dogemap", price: "0" }), 1);
  applyEvent(s, dep(id("2"), { n: 1 }, { price: "0" }), 1);
  assert.equal(why(applyEvent(s, mint(id("1"), [], { n: 1 }), 2)), "no_title_spend");
  assert.equal(why(applyEvent(s, mint(id("1"), [], { n: 2, spends_title: true }), 2)), "ok");
  assert.equal(why(applyEvent(s, mint(id("2"), [], { n: 3 }), 2)), "ok");
});

test("amounts: sums above 2^53 are exact", () => {
  const s = emptyState();
  applyEvent(s, dep(id("1"), {}, { price: "9999999999.99999999" }), 1);
  assert.equal(why(applyEvent(s, mint(id("1"), [{ script: A, value: "999999999999999998" }], { n: 1 }), 2)), "underpaid");
  assert.equal(why(applyEvent(s, mint(id("1"), [{ script: A, value: "999999999999999998" }, { script: A, value: "1" }], { n: 2 }), 2)), "ok");
});

test("the state root does not depend on anything but the records", () => {
  const a = applyLog([{ height: 1, events: [dep(id("1"))] }], meta);
  const b = applyLog([{ height: 1, events: [] }, { height: 2, events: [dep(id("1"))] }], meta);
  assert.notEqual(a.root, b.root);
  assert.equal(encodeCheckpoint(a.state, { ...meta, height: 2, root: "x" }), encodeCheckpoint(b.state, { ...meta, height: 2, root: "x" }));
});

// ---------------------------------------------------------------------------------------------
// Published examples
// ---------------------------------------------------------------------------------------------
const text = (rel) => readFileSync(join(root, rel), "utf8").replace(/\r\n/g, "\n");

test("examples are valid ops; examples/invalid/* fail with the listed reason", () => {
  for (const f of ["deploy-valid", "deploy-free", "deploy-gated", "deploy-royalty"]) {
    assert.equal(parseOp(text(`examples/${f}.json`), "application/json").ok, true, f);
  }
  assert.equal(parseOp(text("examples/mint-valid.txt").trimEnd(), "image/png").op, "mint");
  const reasons = {
    "price-fraction": "number",
    "price-integer": "price",
    "duplicate-key": "duplicate_key",
    "marker-uppercase": "p",
    "gate-unknown": "gate",
    "id-uppercase": "id",
  };
  const files = readdirSync(join(root, "examples/invalid")).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, ""));
  assert.deepEqual(files.sort(), Object.keys(reasons).sort());
  const readme = text("examples/invalid/README.md");
  for (const [f, why] of Object.entries(reasons)) {
    const r = parseOp(text(`examples/invalid/${f}.json`), "application/json");
    assert.equal(r.ok, false, f);
    assert.equal(r.why, why, f);
    assert.ok(readme.includes(`\`${f}.json\` | \`${why}\``), `README lists ${f}`);
  }
});

test("ÐLand scene examples pass the ÐLand JSON profile (16 KiB) and the doc shows the same pack", () => {
  for (const f of ["dland-pack-scene", "dland-build-scene"]) {
    const r = parseBody(text(`examples/${f}.json`), 16 * 1024);
    assert.equal(r.ok, true, f);
    assert.equal(r.value.p, "dland");
  }
  const pack = JSON.parse(text("examples/dland-pack-scene.json"));
  const doc = text("docs/DMAPS.md");
  const block = doc.match(/```json\n(\{\n  "p": "dland",\n  "op": "pack"[\s\S]*?\n\})\n```/);
  assert.ok(block, "docs/DMAPS.md shows the scene pack");
  assert.deepEqual(JSON.parse(block[1]), pack);
});

test("the schema matches the codec's constants", () => {
  const schema = JSON.parse(text("schemas/operation.schema.json"));
  const d = schema.properties;
  assert.equal(d.max.oneOf[0].maximum, 4294967295);
  assert.equal(d.name.maxLength, 128);
  assert.equal(d.royalty.properties.bps.maximum, 10000);
});
