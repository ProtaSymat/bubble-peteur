export const COLORS = ["#ef4136", "#43b649", "#3b7ddd", "#f7941d", "#ec6fc4", "#27c4e0", "#c9ced6"];
export const COUNT = COLORS.length;
export const HEAD_SIZE = 96;

const INK = "#1b1b3a";
const KEY = "bubble-peteur:tetes";
const SIZE = 128;
const RING = 0.2;
const LINE = 0.08;

let custom = load();

function load() {
  const empty = Array(COUNT).fill(null);
  try {
    const list = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(list)) return empty.map((_, i) => (typeof list[i] === "string" ? list[i] : null));
  } catch {}
  return empty;
}

function persist() {
  try {
    if (custom.every((item) => !item)) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(custom));
    return true;
  } catch {
    return false;
  }
}

export function getCustom() {
  return custom.slice();
}

export function hasCustom() {
  return custom.some(Boolean);
}

export function setCustom(index, data) {
  custom[index] = data;
  return persist();
}

export function setAllCustom(data) {
  custom = Array(COUNT).fill(data);
  return persist();
}

export function replaceCustom(list) {
  custom = Array.from({ length: COUNT }, (_, i) => list[i] || null);
  return persist();
}

export function resetCustom() {
  return replaceCustom([]);
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image"));
    img.src = src;
  });
}

export async function fileToImage(file) {
  const url = URL.createObjectURL(file);
  try {
    return await loadImage(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function makeCanvas(size) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d");
  g.imageSmoothingQuality = "high";
  return [canvas, g];
}

function mix(hex, target, amount) {
  const a = parseInt(hex.slice(1), 16);
  const b = parseInt(target.slice(1), 16);
  const channel = (shift) => {
    const x = (a >> shift) & 255;
    const y = (b >> shift) & 255;
    return Math.round(x + (y - x) * amount);
  };
  return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
}

function gloss(g, x, y, radius, alpha) {
  g.fillStyle = `rgba(255, 255, 255, ${alpha})`;
  g.beginPath();
  g.ellipse(x - radius * 0.36, y - radius * 0.42, radius * 0.3, radius * 0.15, -0.6, 0, Math.PI * 2);
  g.fill();
}

export function frameRadius(inner) {
  return inner * (1 + RING + LINE);
}

export function drawFrame(g, x, y, inner, color) {
  const ring = inner * RING;
  const line = inner * LINE;
  g.lineWidth = ring;
  g.strokeStyle = color;
  g.beginPath();
  g.arc(x, y, inner + ring / 2, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = line;
  g.strokeStyle = INK;
  g.beginPath();
  g.arc(x, y, inner + ring + line / 2, 0, Math.PI * 2);
  g.stroke();
  gloss(g, x, y, inner, 0.45);
}

export function classicBall(color) {
  const [canvas, g] = makeCanvas(SIZE);
  const r = SIZE / 2;
  const line = r * 0.07;
  const body = r - line;
  const shade = g.createRadialGradient(r * 0.72, r * 0.62, r * 0.08, r, r, body);
  shade.addColorStop(0, mix(color, "#ffffff", 0.6));
  shade.addColorStop(0.5, color);
  shade.addColorStop(1, mix(color, "#000000", 0.32));
  g.fillStyle = shade;
  g.beginPath();
  g.arc(r, r, body, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = line;
  g.strokeStyle = INK;
  g.stroke();
  gloss(g, r, r, body, 0.8);
  g.fillStyle = "rgba(255, 255, 255, 0.9)";
  g.beginPath();
  g.arc(r * 0.5, r * 0.78, r * 0.06, 0, Math.PI * 2);
  g.fill();
  return canvas;
}

function photoBall(img, color) {
  const [canvas, g] = makeCanvas(SIZE);
  const r = SIZE / 2;
  const inner = r / (1 + RING + LINE);
  g.save();
  g.beginPath();
  g.arc(r, r, inner + 1, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, SIZE, SIZE);
  g.drawImage(img, r - inner, r - inner, inner * 2, inner * 2);
  g.restore();
  drawFrame(g, r, r, inner, color);
  return canvas;
}

export async function buildSprites() {
  return Promise.all(
    custom.map(async (src, i) => {
      if (!src) return classicBall(COLORS[i]);
      try {
        return photoBall(await loadImage(src), COLORS[i]);
      } catch {
        return classicBall(COLORS[i]);
      }
    }),
  );
}
