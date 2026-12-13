import { connect, enabled, signedIn, withTimeout } from "./cloud.js";

const LONG_KEY = "t";
const PACK_KEY = "p";
const COLLECTION = "packs";
const VERSION = 1;
const NONE = 255;
const MAX_BYTES = 200_000;
const ID_LENGTH = 10;
const ID_PATTERN = /^[A-Za-z0-9_-]{10}$/;

const SIGNATURES = [
  ["image/webp", (b) => b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50],
  ["image/jpeg", (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ["image/png", (b) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47],
];

const stored = new Set();

export const canShorten = enabled && Boolean(globalThis.crypto?.subtle);

function toBinary(bytes) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return text;
}

function fromBinary(text) {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes;
}

function toBase64Url(bytes) {
  return btoa(toBinary(bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text) {
  const base = text.replace(/-/g, "+").replace(/_/g, "/");
  return fromBinary(atob(base + "=".repeat((4 - (base.length % 4)) % 4)));
}

function dataUrlBytes(url) {
  return fromBinary(atob(url.slice(url.indexOf(",") + 1)));
}

function bytesDataUrl(bytes) {
  const match = SIGNATURES.find(([, test]) => test(bytes));
  return match ? `data:${match[0]};base64,${btoa(toBinary(bytes))}` : null;
}

function pack(list) {
  const unique = [...new Set(list.filter(Boolean))];
  if (!unique.length) return null;
  const blobs = unique.map(dataUrlBytes);
  const out = new Uint8Array(2 + blobs.reduce((sum, b) => sum + 3 + b.length, 0) + list.length);
  let at = 0;
  out[at++] = VERSION;
  out[at++] = blobs.length;
  for (const b of blobs) {
    out[at++] = (b.length >> 16) & 255;
    out[at++] = (b.length >> 8) & 255;
    out[at++] = b.length & 255;
    out.set(b, at);
    at += b.length;
  }
  for (const item of list) out[at++] = item ? unique.indexOf(item) : NONE;
  return out;
}

function unpack(bytes, count) {
  try {
    if (bytes.length > MAX_BYTES || bytes[0] !== VERSION) return null;
    const total = bytes[1];
    let at = 2;
    const images = [];
    for (let i = 0; i < total; i++) {
      const length = (bytes[at] << 16) | (bytes[at + 1] << 8) | bytes[at + 2];
      at += 3;
      if (at + length > bytes.length) return null;
      const url = bytesDataUrl(bytes.subarray(at, at + length));
      if (!url) return null;
      images.push(url);
      at += length;
    }
    if (bytes.length - at !== count) return null;
    return Array.from(bytes.subarray(at), (index) => (index === NONE ? null : (images[index] ?? null)));
  } catch {
    return null;
  }
}

async function fingerprint(bytes) {
  return toBase64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))).slice(0, ID_LENGTH);
}

export function readLink(count) {
  const params = new URLSearchParams(location.hash.slice(1));
  const id = params.get(PACK_KEY);
  if (id && ID_PATTERN.test(id)) return { id };
  const code = params.get(LONG_KEY);
  if (!code) return null;
  try {
    const list = unpack(fromBase64Url(code), count);
    return list ? { list } : null;
  } catch {
    return null;
  }
}

function setHash(hash) {
  const url = location.pathname + location.search + hash;
  if (url !== location.pathname + location.search + location.hash) history.replaceState(null, "", url);
}

export function linkPack(id) {
  setHash(`#${PACK_KEY}=${id}`);
}

export function linkLong(list) {
  const bytes = pack(list);
  setHash(bytes ? `#${LONG_KEY}=${toBase64Url(bytes)}` : "");
}

export async function idFor(list) {
  const bytes = pack(list);
  return bytes && canShorten ? fingerprint(bytes) : null;
}

export function uploadHeads(list) {
  return withTimeout(
    (async () => {
      const bytes = pack(list);
      if (!bytes) return null;
      const id = await fingerprint(bytes);
      const { db, store } = await connect();
      if (stored.has(id)) return id;
      const ref = store.doc(db, COLLECTION, id);
      if (!(await store.getDoc(ref)).exists()) {
        await signedIn();
        await store.setDoc(ref, { data: store.Bytes.fromUint8Array(bytes), createdAt: store.serverTimestamp() });
      }
      stored.add(id);
      return id;
    })(),
  );
}

export function downloadHeads(id, count) {
  return withTimeout(
    (async () => {
      const { db, store } = await connect();
      const snap = await store.getDoc(store.doc(db, COLLECTION, id));
      if (!snap.exists()) return null;
      const bytes = snap.data().data.toUint8Array();
      if (globalThis.crypto?.subtle && (await fingerprint(bytes)) !== id) return null;
      return unpack(bytes, count);
    })(),
  );
}
