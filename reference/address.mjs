/**
 * Dogecoin base58check addresses, for the optional `royalty.address` of a deploy (spec.md §3).
 * Only P2PKH and P2SH exist on Dogecoin (no SegWit), so an address is one version byte and a
 * 20-byte hash.
 */
import { createHash } from "node:crypto";

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const sha256 = (b) => createHash("sha256").update(b).digest();

/** Version bytes per network: P2PKH and P2SH, as in Dogecoin Core's chainparams. */
export const VERSIONS = {
  dogecoin: { p2pkh: 0x1e, p2sh: 0x16 },
  testnet: { p2pkh: 0x71, p2sh: 0xc4 },
  regtest: { p2pkh: 0x6f, p2sh: 0xc4 },
};

/** Base58check decode, or null if the text is not base58 or the checksum is wrong. */
export function base58check(text) {
  if (typeof text !== "string" || text.length === 0 || text.length > 64) return null;
  let n = 0n;
  for (const ch of text) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) return null;
    n = n * 58n + BigInt(v);
  }
  const bytes = [];
  while (n > 0n) {
    bytes.unshift(Number(n & 0xffn));
    n >>= 8n;
  }
  for (const ch of text) {
    if (ch !== "1") break;
    bytes.unshift(0);
  }
  if (bytes.length < 5) return null;
  const buf = Buffer.from(bytes);
  const payload = buf.subarray(0, buf.length - 4);
  const check = sha256(sha256(payload)).subarray(0, 4);
  return check.equals(buf.subarray(buf.length - 4)) ? payload : null;
}

/**
 * The lowercase hex scriptPubKey of a Dogecoin address on `network`, or null if the text is not
 * a valid P2PKH or P2SH address for that network.
 */
export function addressScript(text, network) {
  const ver = VERSIONS[network];
  const p = base58check(text);
  if (!ver || !p || p.length !== 21) return null;
  const h = p.subarray(1).toString("hex");
  if (p[0] === ver.p2pkh) return "76a914" + h + "88ac";
  if (p[0] === ver.p2sh) return "a914" + h + "87";
  return null;
}
