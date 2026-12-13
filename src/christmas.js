import "./christmas.css";
import { COLORS, classicBall } from "./skins.js";

const INK = "#1b1b3a";
const PASS_EVERY = 5 * 60 * 1000;
const FIRST_PASS = 20 * 1000;
const MAX_DPR = 2;

const SANTA = `<svg viewBox="0 0 300 96" xmlns="http://www.w3.org/2000/svg">
<g stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
<path d="M112 36 Q150 52 182 36 M188 38 Q225 52 258 36" fill="none" stroke-width="2"/>
<g transform="translate(168 0)">
<path d="M-14 52 l-12 8 l-6 -3 M-6 55 l-8 12 M10 55 l12 7 l7 -3 M17 51 l12 8" fill="none" stroke-width="4"/>
<ellipse cx="0" cy="46" rx="22" ry="11" fill="#a8692f"/>
<circle cx="-21" cy="41" r="4" fill="#f5efe3"/>
<path d="M14 42 Q20 28 26 26" fill="none" stroke-width="7"/>
<path d="M14 42 Q20 28 26 26" fill="none" stroke="#a8692f" stroke-width="3"/>
<path d="M25 18 l-4 -11 m2 5 l-7 -3 M32 18 l3 -11 m-1 5 l7 -3" fill="none" stroke-width="5"/>
<path d="M25 18 l-4 -11 m2 5 l-7 -3 M32 18 l3 -11 m-1 5 l7 -3" fill="none" stroke="#e0b36a" stroke-width="2"/>
<ellipse cx="30" cy="24" rx="10" ry="7" fill="#a8692f"/>
<ellipse cx="38" cy="26" rx="5" ry="4" fill="#d9a36b"/>
<circle cx="42" cy="25" r="2" fill="${INK}" stroke="none"/>
<circle cx="29" cy="21" r="1.6" fill="${INK}" stroke="none"/>
</g>
<g transform="translate(244 0)">
<path d="M-14 52 l-10 10 l-6 -2 M-6 55 l-6 12 M10 55 l13 6 l6 -4 M17 51 l10 10" fill="none" stroke-width="4"/>
<ellipse cx="0" cy="46" rx="22" ry="11" fill="#b5763a"/>
<circle cx="-21" cy="41" r="4" fill="#f5efe3"/>
<path d="M14 42 Q20 28 26 26" fill="none" stroke-width="7"/>
<path d="M14 42 Q20 28 26 26" fill="none" stroke="#b5763a" stroke-width="3"/>
<path d="M25 18 l-4 -11 m2 5 l-7 -3 M32 18 l3 -11 m-1 5 l7 -3" fill="none" stroke-width="5"/>
<path d="M25 18 l-4 -11 m2 5 l-7 -3 M32 18 l3 -11 m-1 5 l7 -3" fill="none" stroke="#e0b36a" stroke-width="2"/>
<ellipse cx="30" cy="24" rx="10" ry="7" fill="#b5763a"/>
<ellipse cx="38" cy="26" rx="5" ry="4" fill="#d9a36b"/>
<circle cx="42" cy="25" r="2" fill="${INK}" stroke="none"/>
<circle cx="29" cy="21" r="1.6" fill="${INK}" stroke="none"/>
</g>
<circle cx="30" cy="38" r="15" fill="#8b5a2b"/>
<path d="M24 25 l6 4 l6 -4" fill="none" stroke-width="2.5"/>
<circle cx="62" cy="40" r="16" fill="#e53935"/>
<path d="M48 44 H76" stroke="${INK}" stroke-width="5"/>
<path d="M48 44 H76" stroke="#ffd23f" stroke-width="2"/>
<circle cx="66" cy="20" r="9" fill="#ffd2ad"/>
<path d="M56 22 Q66 40 76 22 Q66 27 56 22 Z" fill="#ffffff"/>
<path d="M56 17 Q63 2 79 9 L74 16 Z" fill="#e53935"/>
<path d="M55 17 H76" stroke-width="5"/>
<path d="M55 17 H76" stroke="#ffffff" stroke-width="2.5"/>
<circle cx="80" cy="9" r="3.5" fill="#ffffff"/>
<path d="M14 46 H98 Q106 46 108 36 L112 28 H120 L115 52 Q111 70 90 70 H26 Q14 70 12 58 Z" fill="#d32f2f"/>
<path d="M20 52 H100" stroke="#ffd23f" stroke-width="3"/>
<path d="M30 70 V82 M86 70 V82" fill="none" stroke-width="4"/>
<path d="M6 82 H100 Q118 82 122 70" fill="none" stroke-width="6"/>
<path d="M6 82 H100 Q118 82 122 70" fill="none" stroke="#ffd23f" stroke-width="2.5"/>
</g>
</svg>`;

const ORNAMENTS = [
  [40, 28], [27, 36], [53, 37], [33, 47], [49, 49], [20, 57], [60, 58],
  [40, 63], [27, 72], [52, 74], [14, 80], [66, 80], [39, 82],
];

function element(tag, className, parent) {
  const node = document.createElement(tag);
  node.className = className;
  parent?.append(node);
  return node;
}

function ratio() {
  return Math.min(window.devicePixelRatio || 1, MAX_DPR);
}

function star(g, x, y, outer, inner) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
}

function drawTree(canvas, height, balls, line) {
  const k = ratio();
  const width = Math.round(height * 0.8);
  canvas.width = Math.round(width * k);
  canvas.height = Math.round(height * k);
  const g = canvas.getContext("2d");
  const u = (height * k) / 100;
  g.scale(u, u);
  g.lineJoin = "round";
  g.lineWidth = line * 100;
  g.strokeStyle = INK;
  g.fillStyle = "#8d5a2b";
  g.beginPath();
  g.rect(34, 84, 12, 13);
  g.fill();
  g.stroke();
  const tiers = [
    [40, 38, 5, 90],
    [40, 22, 11, 66],
    [40, 5, 17, 44],
  ];
  for (const [x, peak, left, bottom] of tiers) {
    const shade = g.createLinearGradient(0, peak, 0, bottom);
    shade.addColorStop(0, "#43b649");
    shade.addColorStop(1, "#23803a");
    g.fillStyle = shade;
    g.beginPath();
    g.moveTo(x, peak);
    g.lineTo(80 - left, bottom);
    g.quadraticCurveTo(40, bottom + 5, left, bottom);
    g.closePath();
    g.fill();
    g.stroke();
  }
  ORNAMENTS.forEach(([x, y], i) => g.drawImage(balls[i % balls.length], x - 4.6, y - 4.6, 9.2, 9.2));
  g.fillStyle = "#ffd23f";
  star(g, 40, 6, 7, 3.2);
  g.fill();
  g.stroke();
}

function drawGarland(canvas, balls) {
  const k = ratio();
  const width = window.innerWidth;
  const height = 34;
  canvas.width = Math.round(width * k);
  canvas.height = Math.round(height * k);
  const g = canvas.getContext("2d");
  g.scale(k, k);
  const spans = Math.max(2, Math.round(width / 170));
  const step = width / spans;
  const sag = 13;
  const curve = (x0, t) => {
    const x = x0 + step * t;
    return { x, y: 3 + sag * 4 * t * (1 - t) };
  };
  g.lineCap = "round";
  for (const [color, size] of [[INK, 4], ["#2e7d32", 2]]) {
    g.strokeStyle = color;
    g.lineWidth = size;
    g.beginPath();
    for (let s = 0; s < spans; s++) {
      const x0 = s * step;
      g.moveTo(x0, 3);
      g.quadraticCurveTo(x0 + step / 2, 3 + sag * 2, x0 + step, 3);
    }
    g.stroke();
  }
  const perSpan = Math.max(3, Math.round(step / 34));
  let n = 0;
  for (let s = 0; s < spans; s++) {
    for (let i = 1; i < perSpan; i++) {
      const p = curve(s * step, i / perSpan);
      const r = 6.5;
      g.fillStyle = INK;
      g.fillRect(p.x - 2, p.y, 4, 4);
      g.drawImage(balls[n++ % balls.length], p.x - r, p.y + 3, r * 2, r * 2);
    }
  }
}

function drawDrift(canvas) {
  const k = ratio();
  const width = window.innerWidth;
  const height = canvas.clientHeight || 48;
  canvas.width = Math.round(width * k);
  canvas.height = Math.round(height * k);
  const g = canvas.getContext("2d");
  g.scale(k, k);
  const bumps = Math.max(4, Math.round(width / 90));
  const step = width / bumps;
  const base = height * 0.42;
  const crest = (i) => base - (height * 0.18) * (0.6 + ((i * 37) % 10) / 25);
  const outline = () => {
    g.beginPath();
    g.moveTo(-10, height + 4);
    g.lineTo(-10, base);
    for (let i = 0; i <= bumps; i++) {
      const x = i * step;
      g.quadraticCurveTo(x - step / 2, crest(i), x, base);
    }
    g.lineTo(width + 10, height + 4);
    g.closePath();
  };
  outline();
  const shade = g.createLinearGradient(0, base * 0.4, 0, height);
  shade.addColorStop(0, "#ffffff");
  shade.addColorStop(1, "#d6ecfb");
  g.fillStyle = shade;
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = INK;
  g.lineJoin = "round";
  g.stroke();
}

function makeFlakes(parent) {
  const count = window.innerWidth < 600 ? 18 : 32;
  for (let i = 0; i < count; i++) {
    const flake = element("span", "xmas-flake", parent);
    const duration = 9 + Math.random() * 9;
    flake.style.setProperty("--x", `${Math.random() * 100}%`);
    flake.style.setProperty("--s", `${3 + Math.random() * 5}px`);
    flake.style.setProperty("--d", `${duration}s`);
    flake.style.setProperty("--delay", `${-Math.random() * duration}s`);
    flake.style.setProperty("--drift", `${(Math.random() - 0.5) * 80}px`);
  }
}

export function startChristmas({ logo, stage }) {
  document.documentElement.classList.add("is-xmas");
  const balls = COLORS.map(classicBall);
  const layer = element("div", "xmas");
  layer.setAttribute("aria-hidden", "true");
  const snow = element("div", "xmas-snow", layer);
  makeFlakes(snow);
  const garland = element("canvas", "xmas-garland", layer);
  const drift = element("canvas", "xmas-drift", layer);
  const trees = ["left", "right"].map((side) => element("canvas", `xmas-tree xmas-tree--${side}`, layer));
  const santa = element("div", "xmas-santa", layer);
  santa.innerHTML = SANTA;
  document.body.prepend(layer);

  const logoTrees = [0, 1].map(() => {
    const tree = element("canvas", "logo-tree");
    tree.setAttribute("aria-hidden", "true");
    drawTree(tree, 96, balls, 0.04);
    return tree;
  });
  logo.prepend(logoTrees[0]);
  logo.append(logoTrees[1]);

  const place = () => {
    const box = stage.getBoundingClientRect();
    const side = Math.min(box.left, window.innerWidth - box.right) - 24;
    const width = Math.min(280, side, window.innerHeight * 0.36);
    trees.forEach((tree) => {
      tree.hidden = width < 110;
      if (tree.hidden) return;
      if (!tree.dataset.drawn) {
        drawTree(tree, 360, balls, 0.016);
        tree.dataset.drawn = "1";
      }
      tree.style.width = `${Math.round(width)}px`;
    });
  };

  let queued = false;
  const redraw = () => {
    queued = false;
    drawGarland(garland, balls);
    drawDrift(drift);
    place();
  };
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(redraw);
  };
  redraw();
  window.addEventListener("resize", schedule);
  new ResizeObserver(schedule).observe(stage);

  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const fly = () => {
    if (document.hidden || calm.matches) return;
    santa.style.setProperty("--top", `${4 + Math.random() * 6}vh`);
    santa.style.setProperty("--fly", `${Math.min(14, Math.max(8, window.innerWidth / 110))}s`);
    santa.classList.remove("is-flying");
    void santa.offsetWidth;
    santa.classList.add("is-flying");
  };
  santa.addEventListener("animationend", (e) => {
    if (e.target === santa) santa.classList.remove("is-flying");
  });
  setTimeout(fly, FIRST_PASS);
  setInterval(fly, PASS_EVERY);
}
