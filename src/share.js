const KEY = "t";
const VERSION = 1;
const NONE = 255;
const MAX_BYTES = 300_000;

const SIGNATURES = [
  ["image/webp", (b) => b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50],
  ["image/jpeg", (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ["image/png", (b) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47],
];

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

export function encodeHeads(list) {
  const unique = [...new Set(list.filter(Boolean))];
  if (!unique.length) return "";
  const blobs = unique.map(dataUrlBytes);
  const size = 2 + blobs.reduce((sum, b) => sum + 3 + b.length, 0) + list.length;
  const out = new Uint8Array(size);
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
  return toBase64Url(out);
}

export function decodeHeads(text, count) {
  try {
    const bytes = fromBase64Url(text);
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

export function readHash(count) {
  const code = new URLSearchParams(location.hash.slice(1)).get(KEY);
  return code ? decodeHeads(code, count) : null;
}

export function writeHash(list) {
  const code = encodeHeads(list);
  const url = location.pathname + location.search + (code ? `#${KEY}=${code}` : "");
  if (url !== location.pathname + location.search + location.hash) history.replaceState(null, "", url);
}
