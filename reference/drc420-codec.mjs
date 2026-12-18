/**
 * DRC-420 payloads (spec.md §3–§4, docs/INDEXING.md §2).
 *
 * - A **deploy** is an inscription whose body passes the strict JSON profile and has
 *   `p: "drc-420"`, `op: "deploy"`. Its content type starts with `application/json` or `text/plain`.
 * - A **mint** is BRC-420's mint: an inscription whose body is exactly `/content/<source id>`.
 *   Its content type must equal the source's, which only the indexer knows (apply.mjs).
 *
 * This file only decides whether one body is a well-formed op and what it says. Whether the op is
 * *valid* (it must spend the source, it must pay, the content type must match) is the indexer's job
 * (apply.mjs), because that needs facts from the chain.
 */
import { parseBody, isInscriptionId, has, codePoints } from "./json-profile.mjs";
import { addressScript } from "./address.mjs";

export const MARKER = "drc-420";
/** Largest accepted deploy body. A real deploy is ~150–250 bytes. */
export const MAX_PAYLOAD = 1024;
/** `max` is 1 … 2^32 − 1, so an edition number is always a u32. */
export const MAX_SUPPLY = 4294967295;
/** Largest price: "9999999999.99999999" DOGE, in koinu (fits a signed 64-bit integer). */
export const MAX_PRICE = 999999999999999999n;
/** A paid price is at least 0.001 DOGE, Dogecoin Core's relay floor for an output. */
export const MIN_PAID_PRICE = 100000n;
export const MAX_NAME = 128;
export const MAX_BPS = 10000;
/** The only gate. Any other `gate` value makes a deploy invalid (fail closed, never open). */
export const GATES = ["dogemap"];
/** The mint body: `/content/` then a canonical inscription id, nothing else. */
export const MINT_PREFIX = "/content/";
const MINT_MAX = MINT_PREFIX.length + 64 + 1 + 10;

/** `price` is a decimal DOGE string, like BRC-420's decimal BTC string: at most 10 integer digits and 8 decimals. */
const PRICE_RE = /^(0|[1-9][0-9]{0,9})(\.[0-9]{1,8})?$/;
/** `max` may be written as a digit string, as BRC-420 does. */
const MAX_RE = /^[1-9][0-9]{0,9}$/;

/** Deploy media types: `application/json…` or `text/plain…`. */
export function mediaTypeOk(contentType) {
  return typeof contentType === "string" && (contentType.startsWith("application/json") || contentType.startsWith("text/plain"));
}

/** Decimal DOGE string → koinu (BigInt), by string arithmetic. Null if the text is not a price. */
export function priceKoinu(text) {
  if (typeof text !== "string" || !PRICE_RE.test(text)) return null;
  const [whole, frac = ""] = text.split(".");
  return BigInt(whole) * 100000000n + BigInt(frac.padEnd(8, "0"));
}

/** The body as text if it is short enough to be a mint, else null. Bytes must be printable ASCII. */
function shortText(body) {
  if (typeof body === "string") return body.length <= MINT_MAX && /^[\x20-\x7e]*$/.test(body) ? body : null;
  if (body instanceof Uint8Array) {
    if (body.length > MINT_MAX) return null;
    for (const b of body) if (b > 0x7e || b < 0x20) return null;
    return Buffer.from(body).toString("latin1");
  }
  return null;
}

/**
 * @param body bytes or string: the complete inscription body
 * @param contentType the inscription's content type string (or null)
 * @param network "dogecoin" | "testnet" | "regtest": decides which royalty addresses are valid
 * @returns
 *   { ok:true, op:"deploy", id, max, price, gate, name, royalty }   price is koinu as a decimal string;
 *                                                                    gate is "open" or "dogemap"; name and royalty may be null
 *   { ok:true, op:"mint", id }
 *   { ok:false, why }
 */
export function parseOp(body, contentType, network = "dogecoin") {
  const t = shortText(body);
  if (t !== null && t.startsWith(MINT_PREFIX)) {
    const src = t.slice(MINT_PREFIX.length);
    return isInscriptionId(src) ? { ok: true, op: "mint", id: src } : { ok: false, why: "mint_body" };
  }
  if (!mediaTypeOk(contentType)) return { ok: false, why: "media_type" };
  const r = parseBody(body, MAX_PAYLOAD);
  if (!r.ok) return r;
  const v = r.value;
  if (v.p !== MARKER) return { ok: false, why: "p" };
  if (v.op !== "deploy") return { ok: false, why: "op" };
  if (has(v, "v") && v.v !== 1) return { ok: false, why: "v" };
  if (!isInscriptionId(v.id)) return { ok: false, why: "id" };

  let max = null;
  if (Number.isInteger(v.max)) max = v.max;
  else if (typeof v.max === "string" && MAX_RE.test(v.max)) max = Number(v.max);
  if (max === null || max < 1 || max > MAX_SUPPLY) return { ok: false, why: "max" };

  const price = priceKoinu(v.price);
  if (price === null || price > MAX_PRICE || (price > 0n && price < MIN_PAID_PRICE)) return { ok: false, why: "price" };

  let name = null;
  if (has(v, "name")) {
    if (typeof v.name !== "string" || v.name.length === 0 || codePoints(v.name) > MAX_NAME) return { ok: false, why: "name" };
    name = v.name;
  }
  let gate = "open";
  if (has(v, "gate")) {
    if (typeof v.gate !== "string" || !GATES.includes(v.gate)) return { ok: false, why: "gate" };
    gate = v.gate;
  }
  let royalty = null;
  if (has(v, "royalty")) {
    const x = v.royalty;
    if (x === null || typeof x !== "object" || Array.isArray(x)) return { ok: false, why: "royalty" };
    if (!Number.isInteger(x.bps) || x.bps < 0 || x.bps > MAX_BPS) return { ok: false, why: "royalty" };
    if (addressScript(x.address, network) === null) return { ok: false, why: "royalty" };
    royalty = { address: x.address, bps: x.bps };
  }
  return { ok: true, op: "deploy", id: v.id, max, price: price.toString(), gate, name, royalty };
}
