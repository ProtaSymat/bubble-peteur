import sheetUrl from "./assets/bubble-peteurs.png";

export const COLORS = ["#ef4136", "#43b649", "#3b7ddd", "#f7941d", "#ec6fc4", "#27c4e0", "#c9ced6"];
export const COUNT = COLORS.length;

const KEY = "bubble-peteur:tetes";
const SIZE = 128;
const STORED = 160;

let sheet = null;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image"));
    img.src = src;
  });
}

function makeCanvas(size) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d");
  g.imageSmoothingQuality = "high";
  return [canvas, g];
}

export function readCustom() {
  const empty = Array(COUNT).fill(null);
  try {
    const list = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(list)) return empty.map((_, i) => (typeof list[i] === "string" ? list[i] : null));
  } catch {}
  return empty;
}

function writeCustom(list) {
  try {
    if (list.every((item) => !item)) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function setCustom(index, data) {
  const list = readCustom();
  list[index] = data;
  return writeCustom(list);
}

export function setAllCustom(data) {
  return writeCustom(Array(COUNT).fill(data));
}

export function resetCustom() {
  return writeCustom(Array(COUNT).fill(null));
}

export async function fileToSquare(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const side = Math.min(w, h);
    const sx = (w - side) / 2;
    const sy = h > w ? (h - side) * 0.3 : 0;
    const [canvas, g] = makeCanvas(STORED);
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, STORED, STORED);
    g.drawImage(img, sx, sy, side, side, 0, 0, STORED, STORED);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function defaultBubble(index) {
  const [canvas, g] = makeCanvas(SIZE);
  g.drawImage(sheet, index * 40, 0, 40, 40, 0, 0, SIZE, SIZE);
  return canvas;
}

function customBubble(img, color) {
  const [canvas, g] = makeCanvas(SIZE);
  const r = SIZE / 2;
  g.save();
  g.beginPath();
  g.arc(r, r, r - 8, 0, Math.PI * 2);
  g.clip();
  g.drawImage(img, 0, 0, SIZE, SIZE);
  g.restore();
  g.lineWidth = 13;
  g.strokeStyle = color;
  g.beginPath();
  g.arc(r, r, r - 11, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 5;
  g.strokeStyle = "#ffffff";
  g.beginPath();
  g.arc(r, r, r - 3, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = "rgba(255, 255, 255, 0.5)";
  g.beginPath();
  g.ellipse(r * 0.62, r * 0.48, r * 0.26, r * 0.13, -0.6, 0, Math.PI * 2);
  g.fill();
  return canvas;
}

export async function buildSprites() {
  if (!sheet) sheet = await loadImage(sheetUrl);
  const custom = readCustom();
  return Promise.all(
    custom.map(async (src, i) => {
      if (!src) return defaultBubble(i);
      try {
        return customBubble(await loadImage(src), COLORS[i]);
      } catch {
        return defaultBubble(i);
      }
    }),
  );
}
