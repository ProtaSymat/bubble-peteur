import { HEAD_SIZE, drawFrame } from "./skins.js";

const VIEW = 320;
const INNER = 118;
const MAX_ZOOM = 6;
const MAX_SOURCE = 1280;
const STEP = 0.05;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function shrink(img) {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const k = Math.min(1, MAX_SOURCE / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * k));
  canvas.height = Math.max(1, Math.round(h * k));
  const g = canvas.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function encode(canvas) {
  const webp = canvas.toDataURL("image/webp", 0.72);
  return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", 0.75);
}

export function createCropper({ dialog, canvas, zoom, onPick }) {
  const g = canvas.getContext("2d");
  const pointers = new Map();
  let source = null;
  let color = "#ffffff";
  let base = 1;
  let s = 1;
  let cx = VIEW / 2;
  let cy = VIEW / 2;
  let pinch = null;
  let resolve = null;
  let queued = false;

  function draw() {
    queued = false;
    if (!source) return;
    const k = canvas.width / VIEW;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.fillStyle = "#1b1b3a";
    g.fillRect(0, 0, VIEW, VIEW);
    g.imageSmoothingQuality = "high";
    g.drawImage(source, cx - (source.width * s) / 2, cy - (source.height * s) / 2, source.width * s, source.height * s);
    g.fillStyle = "rgba(27, 27, 58, 0.62)";
    g.beginPath();
    g.rect(0, 0, VIEW, VIEW);
    g.arc(VIEW / 2, VIEW / 2, INNER, 0, Math.PI * 2, true);
    g.fill();
    drawFrame(g, VIEW / 2, VIEW / 2, INNER, color);
  }

  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  }

  function clampPosition() {
    const hw = (source.width * s) / 2;
    const hh = (source.height * s) / 2;
    cx = clamp(cx, VIEW / 2 + INNER - hw, VIEW / 2 - INNER + hw);
    cy = clamp(cy, VIEW / 2 + INNER - hh, VIEW / 2 - INNER + hh);
  }

  function zoomTo(next, px = VIEW / 2, py = VIEW / 2) {
    next = clamp(next, base, base * MAX_ZOOM);
    cx = px + ((cx - px) * next) / s;
    cy = py + ((cy - py) * next) / s;
    s = next;
    clampPosition();
    zoom.value = String(Math.log(s / base) / Math.log(MAX_ZOOM));
    schedule();
  }

  function setImage(img) {
    source = shrink(img);
    base = (INNER * 2) / Math.min(source.width, source.height);
    s = base;
    cx = VIEW / 2;
    cy = VIEW / 2;
    zoom.value = "0";
    schedule();
  }

  function fitCanvas() {
    const px = Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 2)) || VIEW;
    if (canvas.width !== px) {
      canvas.width = px;
      canvas.height = px;
    }
  }

  function toView(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * VIEW, y: ((e.clientY - rect.top) / rect.height) * VIEW };
  }

  function pinchState() {
    const [a, b] = [...pointers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (!source) return;
    e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, toView(e));
    pinch = pointers.size === 2 ? pinchState() : null;
  });

  canvas.addEventListener("pointermove", (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const point = toView(e);
    pointers.set(e.pointerId, point);
    if (pointers.size === 1) {
      cx += point.x - last.x;
      cy += point.y - last.y;
      clampPosition();
      schedule();
    } else if (pinch) {
      const now = pinchState();
      cx += now.x - pinch.x;
      cy += now.y - pinch.y;
      zoomTo((s * now.d) / pinch.d, now.x, now.y);
      pinch = now;
    }
  });

  const release = (e) => {
    pointers.delete(e.pointerId);
    pinch = pointers.size === 2 ? pinchState() : null;
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);

  canvas.addEventListener(
    "wheel",
    (e) => {
      if (!source) return;
      e.preventDefault();
      const p = toView(e);
      zoomTo(s * Math.exp(-e.deltaY * 0.0015), p.x, p.y);
    },
    { passive: false },
  );

  canvas.addEventListener("keydown", (e) => {
    if (!source) return;
    const moves = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] };
    if (moves[e.key]) {
      cx += moves[e.key][0];
      cy += moves[e.key][1];
      clampPosition();
      schedule();
    } else if (e.key === "+" || e.key === "=") zoomTo(s * (1 + STEP * 2));
    else if (e.key === "-") zoomTo(s / (1 + STEP * 2));
    else return;
    e.preventDefault();
  });

  zoom.addEventListener("input", () => zoomTo(base * MAX_ZOOM ** Number(zoom.value)));

  function bake() {
    const out = document.createElement("canvas");
    out.width = HEAD_SIZE;
    out.height = HEAD_SIZE;
    const o = out.getContext("2d");
    const k = HEAD_SIZE / (INNER * 2);
    o.fillStyle = "#ffffff";
    o.fillRect(0, 0, HEAD_SIZE, HEAD_SIZE);
    o.beginPath();
    o.arc(HEAD_SIZE / 2, HEAD_SIZE / 2, HEAD_SIZE / 2, 0, Math.PI * 2);
    o.clip();
    o.imageSmoothingQuality = "high";
    const w = source.width * s;
    const h = source.height * s;
    o.drawImage(source, (cx - w / 2 - (VIEW / 2 - INNER)) * k, (cy - h / 2 - (VIEW / 2 - INNER)) * k, w * k, h * k);
    return encode(out);
  }

  function finish(result) {
    const done = resolve;
    resolve = null;
    pointers.clear();
    pinch = null;
    if (dialog.open) dialog.close();
    if (done) done(result);
  }

  dialog.querySelector("[data-crop-ok]").addEventListener("click", () => finish(source ? bake() : null));
  dialog.querySelector("[data-crop-cancel]").addEventListener("click", () => finish(null));
  dialog.querySelector("[data-crop-pick]").addEventListener("click", async () => {
    const img = await onPick();
    if (img) setImage(img);
  });
  dialog.addEventListener("close", () => finish(null));

  return {
    open(img, ringColor) {
      color = ringColor;
      if (!dialog.open) dialog.showModal();
      fitCanvas();
      setImage(img);
      canvas.focus({ preventScroll: true });
      resolve?.(null);
      return new Promise((done) => {
        resolve = done;
      });
    },
  };
}
