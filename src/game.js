import { sound } from "./sound.js";

const INK = "#1b1b3a";
const FONT = '"Luckiest Guy", "Arial Black", sans-serif';
const TILE = 40;
const ROW_H = 34;
const R = 20;
const HIT = 34;
const SPEED = 1000;
const SHOTS_PER_ROW = 5;
const BOARD_X = 4;
const BOARD_Y = 6;
const HUD_H = 88;
const MAX_DPR = 2;
const MIN_ANGLE = 8;
const MAX_ANGLE = 172;
const GUIDE_LENGTH = 1100;
const BEST_KEY = "bubble-peteur:record";

const NEIGHBORS = [
  [[1, 0], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1]],
  [[1, 0], [1, 1], [0, 1], [-1, 0], [0, -1], [1, -1]],
];

const COMBOS = [
  [15, "Pétaradant !"],
  [10, "Génial !"],
  [6, "Super !"],
];

const LEFT_KEYS = ["ArrowLeft", "KeyA", "KeyQ"];
const RIGHT_KEYS = ["ArrowRight", "KeyD"];
const SHOOT_KEYS = ["Space", "Enter", "ArrowUp", "KeyW", "KeyZ"];

const LANDSCAPE = { columns: 15, rows: 14 };
const PORTRAIT_COLUMNS = 11;
const PORTRAIT_ROWS = [14, 20];

function layoutSize(columns, rows) {
  return {
    w: BOARD_X * 2 + columns * TILE + TILE / 2,
    h: BOARD_Y + (rows - 1) * ROW_H + TILE / 2 + HUD_H,
  };
}

function pickLayout(availW, availH) {
  const ratio = availW / Math.max(1, availH);
  if (ratio >= 1) return LANDSCAPE;
  const w = layoutSize(PORTRAIT_COLUMNS, 1).w;
  const rows = Math.round((w / ratio - HUD_H - BOARD_Y - TILE / 2) / ROW_H) + 1;
  return { columns: PORTRAIT_COLUMNS, rows: clamp(rows, PORTRAIT_ROWS[0], PORTRAIT_ROWS[1]) };
}

const rad = (d) => (d * Math.PI) / 180;
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (lo, hi) => Math.floor(lo + Math.random() * (hi - lo + 1));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t) => {
  const s = 1.9;
  const u = t - 1;
  return u * u * ((s + 1) * u + s) + 1;
};

function readBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeBest(value) {
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch {}
}

function makeDots(ctx) {
  const c = document.createElement("canvas");
  c.width = 28;
  c.height = 28;
  const g = c.getContext("2d");
  g.fillStyle = "#d3eeff";
  g.fillRect(0, 0, 28, 28);
  g.fillStyle = "#bde3fa";
  for (const [x, y] of [[7, 7], [21, 21]]) {
    g.beginPath();
    g.arc(x, y, 3.2, 0, Math.PI * 2);
    g.fill();
  }
  return ctx.createPattern(c, "repeat");
}

export function createGame(canvas, { sprites, colors, onEnd }) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const dots = makeDots(ctx);
  let skin = sprites;
  let cache = [];
  let scale = 1;
  let dirty = true;

  let COLUMNS = 0;
  let ROWS = 0;
  let VIEW_W = 0;
  let VIEW_H = 0;
  let BOARD_W = 0;
  let FIELD_BOTTOM = 0;
  let DEADLINE = 0;
  let SHOOTER_X = 0;
  let SHOOTER_Y = 0;
  let NEXT_X = 0;
  let NEXT_Y = 0;
  let FILL_ROWS = 0;
  let portrait = false;
  let tiles = [];

  function configure({ columns, rows }) {
    if (columns === COLUMNS && rows === ROWS) return false;
    COLUMNS = columns;
    ROWS = rows;
    const size = layoutSize(columns, rows);
    VIEW_W = size.w;
    VIEW_H = size.h;
    portrait = VIEW_W < VIEW_H;
    BOARD_W = COLUMNS * TILE + TILE / 2;
    FIELD_BOTTOM = BOARD_Y + (ROWS - 1) * ROW_H + TILE / 2;
    DEADLINE = BOARD_Y + (ROWS - 2) * ROW_H + TILE + 3;
    SHOOTER_X = BOARD_X + BOARD_W / 2;
    SHOOTER_Y = FIELD_BOTTOM + 44;
    NEXT_X = SHOOTER_X - (portrait ? 84 : 96);
    NEXT_Y = FIELD_BOTTOM + 54;
    FILL_ROWS = clamp(ROWS - 8, 7, 11);
    tiles = [];
    for (let c = 0; c < COLUMNS; c++) {
      tiles[c] = [];
      for (let r = 0; r < ROWS; r++) {
        tiles[c][r] = { c, r, type: -1, processed: false, removed: false, kx: 0, ky: 0, kick: 0, squash: 0 };
      }
    }
    resize();
    dirty = true;
    return true;
  }

  function buildCache() {
    const px = Math.max(1, Math.round(R * 2 * scale));
    cache = skin.map((img) => {
      const c = document.createElement("canvas");
      c.width = px;
      c.height = px;
      const g = c.getContext("2d");
      g.imageSmoothingQuality = "high";
      g.drawImage(img, 0, 0, px, px);
      return c;
    });
    dirty = true;
  }

  const player = { angle: 90, current: 0, next: 0, reload: 1, recoil: 0 };
  const shot = { x: 0, y: 0, angle: 90, type: 0, trail: [] };
  const keys = { left: false, right: false };
  const touch = { id: null, cancel: false };

  let state = "idle";
  let score = 0;
  let shownScore = 0;
  let best = readBest();
  let turncounter = 0;
  let rowoffset = 0;
  let effects = [];
  let shake = 0;
  let slide = 0;
  let clock = 0;
  let endTimer = 0;
  let loseSweep = -1;
  let danger = false;
  let won = false;
  let queued = false;
  let last = 0;

  function eachTile(fn) {
    for (let c = 0; c < COLUMNS; c++) for (let r = 0; r < ROWS; r++) fn(tiles[c][r]);
  }

  function center(c, r) {
    return {
      x: BOARD_X + c * TILE + TILE / 2 + ((r + rowoffset) % 2 ? TILE / 2 : 0),
      y: BOARD_Y + r * ROW_H + TILE / 2,
    };
  }

  function gridAt(x, y) {
    const r = clamp(Math.floor((y - BOARD_Y) / ROW_H), 0, ROWS - 1);
    const off = (r + rowoffset) % 2 ? TILE / 2 : 0;
    return { c: Math.floor((x - off - BOARD_X) / TILE), r };
  }

  function neighbors(tile) {
    const list = [];
    for (const [dx, dy] of NEIGHBORS[(tile.r + rowoffset) % 2]) {
      const c = tile.c + dx;
      const r = tile.r + dy;
      if (c >= 0 && c < COLUMNS && r >= 0 && r < ROWS) list.push(tiles[c][r]);
    }
    return list;
  }

  function findCluster(start, matchType, reset, skipRemoved) {
    if (reset) eachTile((t) => (t.processed = false));
    const todo = [start];
    start.processed = true;
    const found = [];
    while (todo.length) {
      const tile = todo.pop();
      if (tile.type === -1) continue;
      if (skipRemoved && tile.removed) continue;
      if (matchType && tile.type !== start.type) continue;
      found.push(tile);
      for (const n of neighbors(tile)) {
        if (!n.processed) {
          n.processed = true;
          todo.push(n);
        }
      }
    }
    return found;
  }

  function findFloating() {
    eachTile((t) => (t.processed = false));
    const floating = [];
    eachTile((tile) => {
      if (tile.processed) return;
      const group = findCluster(tile, false, false, true);
      if (group.length && !group.some((t) => t.r === 0)) floating.push(...group);
    });
    return floating;
  }

  function colorsLeft() {
    const seen = new Set();
    eachTile((t) => t.type >= 0 && seen.add(t.type));
    return [...seen];
  }
  
  function randomColor() {
    const left = colorsLeft();
    return left.length ? left[randInt(0, left.length - 1)] : randInt(0, skin.length - 1);
  }

  function hitsTile(x, y) {
    const g = gridAt(x, y);
    for (let c = Math.max(0, g.c - 2); c <= Math.min(COLUMNS - 1, g.c + 2); c++) {
      for (let r = Math.max(0, g.r - 1); r <= Math.min(ROWS - 1, g.r + 1); r++) {
        if (tiles[c][r].type < 0) continue;
        const p = center(c, r);
        const dx = p.x - x;
        const dy = p.y - y;
        if (dx * dx + dy * dy < HIT * HIT) return true;
      }
    }
    return false;
  }

  function canHold(tile) {
    return tile.type === -1 && (tile.r === 0 || neighbors(tile).some((n) => n.type !== -1));
  }

  function findSnapCell(x, y) {
    const g = gridAt(x, y);
    let found = null;
    let bestDist = Infinity;
    const consider = (tile) => {
      if (!canHold(tile)) return;
      const p = center(tile.c, tile.r);
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bestDist) {
        bestDist = d;
        found = tile;
      }
    };
    for (let r = g.r - 1; r <= g.r + 1; r++) {
      for (let c = g.c - 2; c <= g.c + 2; c++) {
        if (r >= 0 && r < ROWS && c >= 0 && c < COLUMNS) consider(tiles[c][r]);
      }
    }
    if (!found) eachTile(consider);
    return found;
  }

  function trace(angle) {
    const points = [];
    let x = SHOOTER_X;
    let y = SHOOTER_Y;
    let dx = Math.cos(rad(angle));
    let dy = -Math.sin(rad(angle));
    let travelled = 0;
    let bounces = 0;
    const gap = 22;
    const phase = (clock * 50) % gap;
    let mark = Math.floor((travelled + gap - phase) / gap);
    while (travelled < GUIDE_LENGTH) {
      x += dx * 4;
      y += dy * 4;
      travelled += 4;
      if (x < BOARD_X + R || x > BOARD_X + BOARD_W - R) {
        x = clamp(x, BOARD_X + R, BOARD_X + BOARD_W - R);
        dx = -dx;
        if (++bounces > 2) break;
      }
      if (y <= BOARD_Y + R || hitsTile(x, y)) break;
      const m = Math.floor((travelled + gap - phase) / gap);
      if (m !== mark) {
        mark = m;
        if (travelled > 58) points.push({ x, y, d: travelled });
      }
    }
    return { points, end: { x, y: Math.max(y, BOARD_Y + R) } };
  }

  function createLevel() {
    for (let r = 0; r < ROWS; r++) {
      let color = randInt(0, skin.length - 1);
      let count = 0;
      for (let c = 0; c < COLUMNS; c++) {
        if (count >= 2) {
          let other = randInt(0, skin.length - 1);
          if (other === color) other = (other + 1) % skin.length;
          color = other;
          count = 0;
        }
        count++;
        const tile = tiles[c][r];
        tile.type = r < FILL_ROWS ? color : -1;
        tile.kick = 0;
        tile.squash = 0;
      }
    }
  }

  function nextBubble() {
    const left = colorsLeft();
    player.current = player.next;
    if (left.length && !left.includes(player.current)) player.current = randomColor();
    player.next = randomColor();
    player.reload = 0;
  }

  function reset() {
    score = 0;
    shownScore = 0;
    turncounter = 0;
    rowoffset = 0;
    effects = [];
    slide = 0;
    shake = 0;
    loseSweep = -1;
    danger = false;
    won = false;
    queued = false;
    createLevel();
    player.next = randomColor();
    nextBubble();
  }

  function start() {
    reset();
    dirty = true;
    state = "ready";
    sound.startMusic();
  }

  function requestShot() {
    if (state === "ready" || state === "shooting") queued = true;
  }

  function shoot() {
    queued = false;
    if (state !== "ready" || player.reload < 0.85) return;
    shot.x = SHOOTER_X;
    shot.y = SHOOTER_Y;
    shot.angle = player.angle;
    shot.type = player.current;
    shot.trail = [];
    player.recoil = 1;
    state = "shooting";
    sound.shoot();
  }

  function bounceFx(x, y) {
    sound.bounce();
    sparks(x, y, "#ffffff", 5, 160);
  }

  function stepShot(dt) {
    const steps = Math.max(1, Math.ceil((dt * SPEED) / 6));
    const h = dt / steps;
    for (let s = 0; s < steps; s++) {
      shot.x += h * SPEED * Math.cos(rad(shot.angle));
      shot.y -= h * SPEED * Math.sin(rad(shot.angle));
      if (shot.x <= BOARD_X + R) {
        shot.x = BOARD_X + R;
        shot.angle = 180 - shot.angle;
        bounceFx(BOARD_X + 2, shot.y);
      } else if (shot.x >= BOARD_X + BOARD_W - R) {
        shot.x = BOARD_X + BOARD_W - R;
        shot.angle = 180 - shot.angle;
        bounceFx(BOARD_X + BOARD_W - 2, shot.y);
      }
      if (shot.y <= BOARD_Y + R || hitsTile(shot.x, shot.y)) {
        shot.y = Math.max(shot.y, BOARD_Y + R);
        land();
        return;
      }
    }
    shot.trail.push({ x: shot.x, y: shot.y });
    if (shot.trail.length > 7) shot.trail.shift();
  }

  function land() {
    const tile = findSnapCell(shot.x, shot.y);
    state = "ready";
    if (!tile) {
      nextBubble();
      return;
    }
    tile.type = shot.type;
    tile.squash = 1;
    const p = center(tile.c, tile.r);
    sound.snap();
    kick(p.x, p.y, tile);

    const cluster = findCluster(tile, true, true, false);
    if (cluster.length >= 3) {
      burst(cluster, p);
    } else if (++turncounter >= SHOTS_PER_ROW) {
      addRow();
    }

    if (colorsLeft().length === 0) {
      win();
      return;
    }
    if (checkLose()) return;
    checkDanger();
    nextBubble();
  }

  function kick(x, y, except) {
    eachTile((t) => {
      if (t.type < 0 || t === except) return;
      const p = center(t.c, t.r);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d > 0 && d < 95) {
        const amp = 7 * (1 - d / 95);
        t.kx = ((p.x - x) / d) * amp;
        t.ky = ((p.y - y) / d) * amp;
        t.kick = 1;
      }
    });
  }

  function burst(cluster, origin) {
    eachTile((t) => (t.removed = false));
    cluster.forEach((t) => (t.removed = true));
    const floating = findFloating();
    eachTile((t) => (t.removed = false));

    const dist = (t) => {
      const p = center(t.c, t.r);
      return Math.hypot(p.x - origin.x, p.y - origin.y);
    };
    cluster.sort((a, b) => dist(a) - dist(b));
    cluster.forEach((t, i) => {
      const p = center(t.c, t.r);
      effects.push({ kind: "pop", x: p.x, y: p.y, type: t.type, delay: i * 0.045, index: i, t: 0 });
      t.type = -1;
    });
    floating.forEach((t) => {
      const p = center(t.c, t.r);
      effects.push({ kind: "fall", x: p.x, y: p.y, vx: rand(-110, 110), vy: rand(-300, -80), rot: 0, vr: rand(-9, 9), type: t.type, t: 0 });
      t.type = -1;
    });

    const total = cluster.length + floating.length;
    const gained = cluster.length * 100 + floating.length * 200;
    score += gained;
    popup("+" + gained, clamp(origin.x, 70, VIEW_W - 70), origin.y - 6, 24 + Math.min(16, total));
    sound.fart(Math.min(1, total / 12));
    buzz(Math.min(45, 12 + total * 3));
    if (floating.length) sound.fall();
    shake = Math.min(12, 3 + total * 0.5);

    const combo = COMBOS.findIndex(([n]) => total >= n);
    if (combo >= 0) {
      banner(COMBOS[combo][1]);
      sound.combo(COMBOS.length - combo);
    }
  }

  function addRow() {
    for (let c = 0; c < COLUMNS; c++) {
      for (let r = ROWS - 1; r > 0; r--) tiles[c][r].type = tiles[c][r - 1].type;
    }
    for (let c = 0; c < COLUMNS; c++) tiles[c][0].type = randomColor();
    eachTile((t) => {
      t.kick = 0;
      t.squash = 0;
    });
    turncounter = 0;
    rowoffset = (rowoffset + 1) % 2;
    slide = ROW_H;
    shake = Math.max(shake, 6);
    sound.rumble();
    buzz(30);
  }

  function checkDanger() {
    let lowest = -1;
    eachTile((t) => t.type >= 0 && t.r > lowest && (lowest = t.r));
    const now = lowest >= ROWS - 4;
    if (now && !danger) sound.warn();
    danger = now;
  }

  function checkLose() {
    for (let c = 0; c < COLUMNS; c++) {
      if (tiles[c][ROWS - 1].type !== -1) {
        won = false;
        state = "ending";
        endTimer = 1.9;
        loseSweep = 0;
        shake = 8;
        sound.stopMusic();
        sound.lose();
        buzz([70, 50, 120]);
        return true;
      }
    }
    return false;
  }

  function win() {
    won = true;
    state = "ending";
    endTimer = 2.2;
    score += 1000;
    sound.stopMusic();
    sound.win();
    banner("Bravo !");
    popup("+1000 bonus", VIEW_W / 2, FIELD_BOTTOM * 0.6, 30);
    buzz([30, 40, 30, 40, 60]);
    for (let i = 0; i < 70; i++) {
      effects.push({
        kind: "spark",
        x: rand(20, VIEW_W - 20),
        y: rand(-40, 40),
        vx: rand(-60, 60),
        vy: rand(0, 180),
        life: rand(1.2, 2),
        t: 0,
        color: colors[randInt(0, colors.length - 1)],
        size: rand(4, 7),
      });
    }
  }

  function finish() {
    state = "over";
    const record = score > best;
    if (record) {
      best = score;
      writeBest(best);
    }
    onEnd({ won, score, best, record });
  }

  function buzz(pattern) {
    if (sound.sfx && navigator.vibrate) navigator.vibrate(pattern);
  }

  function sparks(x, y, color, n, speed = 260) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const s = rand(speed * 0.4, speed);
      effects.push({ kind: "spark", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, life: rand(0.35, 0.6), t: 0, color, size: rand(3, 6) });
    }
  }

  function puff(x, y, size = 1) {
    effects.push({ kind: "puff", x, y, t: 0, dur: 0.7, size, spin: rand(0, Math.PI * 2) });
  }

  function popup(text, x, y, size = 26) {
    effects.push({ kind: "text", text, x, y, t: 0, dur: 1, size });
  }

  function banner(text) {
    effects = effects.filter((e) => e.kind !== "banner");
    effects.push({ kind: "banner", text, t: 0, dur: 1.4 });
  }

  function updateEffects(dt) {
    for (const e of effects) {
      e.t += dt;
      if (e.kind === "pop") {
        if (!e.fired && e.t >= e.delay) {
          e.fired = true;
          sound.pop(e.index);
          sparks(e.x, e.y, colors[e.type], 7);
          if (e.index % 3 === 0) puff(e.x, e.y, 0.8);
        }
        if (e.t > e.delay + 0.2) e.done = true;
      } else if (e.kind === "fall") {
        e.vy += 2200 * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.rot += e.vr * dt;
        if (e.x < BOARD_X + R || e.x > BOARD_X + BOARD_W - R) {
          e.vx = -e.vx;
          e.x = clamp(e.x, BOARD_X + R, BOARD_X + BOARD_W - R);
        }
        if (e.y > FIELD_BOTTOM - R * 0.4) {
          e.done = true;
          sound.land();
          sparks(e.x, FIELD_BOTTOM - 6, colors[e.type], 5, 200);
          puff(e.x, FIELD_BOTTOM - 12, 0.7);
        }
      } else if (e.kind === "spark") {
        e.vy += 900 * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.t > e.life) e.done = true;
      } else if (e.t > e.dur) {
        e.done = true;
      }
    }
    effects = effects.filter((e) => !e.done);
  }

  function update(dt) {
    clock += dt;
    if (keys.left !== keys.right && (state === "ready" || state === "shooting")) {
      player.angle = clamp(player.angle + (keys.left ? 1 : -1) * 110 * dt, MIN_ANGLE, MAX_ANGLE);
    }
    player.reload = Math.min(1, player.reload + dt / 0.22);
    player.recoil = Math.max(0, player.recoil - dt * 5);
    shake = shake > 0.3 ? shake * Math.exp(-dt * 12) : 0;
    slide = slide > 0.3 ? slide * Math.exp(-dt * 13) : 0;
    shownScore += (score - shownScore) * Math.min(1, dt * 8);
    if (Math.abs(score - shownScore) < 1) shownScore = score;
    eachTile((t) => {
      if (t.kick > 0) t.kick = Math.max(0, t.kick - dt / 0.4);
      if (t.squash > 0) t.squash = Math.max(0, t.squash - dt / 0.35);
    });
    if (state === "shooting") stepShot(dt);
    if (queued && state === "ready" && player.reload >= 0.85) shoot();
    if (state !== "ready" && state !== "shooting") queued = false;
    if (loseSweep >= 0) loseSweep += dt;
    if (state === "ending") {
      endTimer -= dt;
      if (endTimer <= 0) finish();
    }
    updateEffects(dt);
  }

  function drawBubble(type, x, y, sx = 1, sy = sx, rot = 0, alpha = 1) {
    const img = cache[type];
    if (!img || sx <= 0 || sy <= 0) return;
    if (sx === 1 && sy === 1 && !rot && alpha === 1) {
      ctx.drawImage(img, x - R, y - R, R * 2, R * 2);
      return;
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.scale(sx, sy);
    ctx.drawImage(img, -R, -R, R * 2, R * 2);
    ctx.restore();
  }

  function fitSize(text, size, maxWidth) {
    ctx.font = `${size}px ${FONT}`;
    const w = ctx.measureText(text).width * 1.1;
    return w > maxWidth ? size * (maxWidth / w) : size;
  }

  function outlinedText(text, x, y, size, fill, stroke = INK, shadow = 0) {
    ctx.font = `${size}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    if (shadow) {
      ctx.fillStyle = stroke;
      ctx.lineWidth = size * 0.24;
      ctx.strokeStyle = stroke;
      ctx.strokeText(text, x + shadow, y + shadow);
      ctx.fillText(text, x + shadow, y + shadow);
    }
    ctx.lineWidth = size * 0.24;
    ctx.strokeStyle = stroke;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
  }

  function circle(x, y, r, fill, stroke, width = 3) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.lineWidth = width;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }

  function drawField() {
    ctx.fillStyle = dots;
    ctx.fillRect(0, 0, VIEW_W, FIELD_BOTTOM);
    ctx.save();
    ctx.setLineDash([12, 9]);
    ctx.lineDashOffset = -clock * 18;
    ctx.lineWidth = 3;
    const blink = Math.sin(clock * 10) > 0;
    ctx.strokeStyle = danger ? (blink ? "#ff3b3b" : "rgba(255, 59, 59, 0.35)") : "rgba(27, 27, 58, 0.16)";
    ctx.beginPath();
    ctx.moveTo(BOARD_X, DEADLINE);
    ctx.lineTo(BOARD_X + BOARD_W, DEADLINE);
    ctx.stroke();
    ctx.restore();
  }

  function drawTiles() {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLUMNS; c++) {
        const t = tiles[c][r];
        if (t.type < 0) continue;
        const p = center(c, r);
        let x = p.x;
        let y = p.y - slide;
        let sx = 1;
        let sy = 1;
        if (t.kick > 0) {
          const ph = 1 - t.kick;
          const k = Math.sin(ph * Math.PI * 2) * (1 - ph);
          x += t.kx * k;
          y += t.ky * k;
        }
        if (t.squash > 0) {
          const ph = 1 - t.squash;
          const k = Math.sin(ph * Math.PI * 2) * (1 - ph) * 0.22;
          sx = 1 + k;
          sy = 1 - k;
        }
        drawBubble(t.type, x, y, sx, sy);
        if (loseSweep >= 0 && (ROWS - 1 - r) * 0.07 < loseSweep) {
          circle(x, y, R - 1, "rgba(27, 27, 58, 0.6)");
        }
      }
    }
  }

  function drawGuide() {
    const { points, end } = trace(player.angle);
    for (const p of points) {
      ctx.globalAlpha = 1 - (p.d / GUIDE_LENGTH) * 0.75;
      circle(p.x, p.y, 4, "#ffffff", INK, 2);
    }
    ctx.globalAlpha = 1;
    const target = findSnapCell(end.x, end.y);
    if (target) {
      const p = center(target.c, target.r);
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.lineDashOffset = clock * 12;
      circle(p.x, p.y, R - 3, "rgba(255, 255, 255, 0.35)", "rgba(27, 27, 58, 0.55)", 2.5);
      ctx.restore();
    }
  }

  function drawShot() {
    if (state !== "shooting") return;
    const n = shot.trail.length;
    shot.trail.forEach((p, i) => {
      ctx.globalAlpha = ((i + 1) / n) * 0.35;
      circle(p.x, p.y, R * (0.35 + 0.5 * (i / n)), colors[shot.type]);
    });
    ctx.globalAlpha = 1;
    drawBubble(shot.type, shot.x, shot.y);
  }

  function drawPuff(e) {
    const k = e.t / e.dur;
    const grow = e.size * (0.6 + k * 1.1);
    const y = e.y - k * 30;
    const blobs = [[-9, 2, 10], [8, -3, 12], [1, 8, 9], [-2, -9, 8]];
    ctx.globalAlpha = 1 - k;
    for (const pass of [0, 1]) {
      for (const [bx, by, br] of blobs) {
        const a = e.spin;
        const px = e.x + (bx * Math.cos(a) - by * Math.sin(a)) * grow;
        const py = y + (bx * Math.sin(a) + by * Math.cos(a)) * grow;
        ctx.beginPath();
        ctx.arc(px, py, br * grow, 0, Math.PI * 2);
        if (pass === 0) {
          ctx.lineWidth = 5;
          ctx.strokeStyle = INK;
          ctx.stroke();
        } else {
          ctx.fillStyle = "#c6dc78";
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawEffects(front) {
    for (const e of effects) {
      const isText = e.kind === "text" || e.kind === "banner";
      if (isText !== front) continue;
      if (e.kind === "pop") {
        if (!e.fired) {
          drawBubble(e.type, e.x, e.y);
        } else {
          const k = (e.t - e.delay) / 0.2;
          drawBubble(e.type, e.x, e.y, 1 + k * 0.5, 1 + k * 0.5, 0, 1 - k);
          ctx.globalAlpha = Math.max(0, 1 - k);
          circle(e.x, e.y, R * (1 + k * 1.2), null, "#ffffff", 3);
          ctx.globalAlpha = 1;
        }
      } else if (e.kind === "fall") {
        drawBubble(e.type, e.x, e.y, 1, 1, e.rot);
      } else if (e.kind === "spark") {
        const k = 1 - e.t / e.life;
        circle(e.x, e.y, e.size * k + 0.5, e.color, INK, 1.5);
      } else if (e.kind === "puff") {
        drawPuff(e);
      } else if (e.kind === "text") {
        const k = e.t / e.dur;
        const s = e.t < 0.18 ? easeOutBack(e.t / 0.18) : 1;
        ctx.save();
        ctx.globalAlpha = k > 0.65 ? 1 - (k - 0.65) / 0.35 : 1;
        ctx.translate(e.x, e.y - e.t * 40);
        ctx.scale(s, s);
        outlinedText(e.text, 0, 0, e.size, "#ffd23f");
        ctx.restore();
      } else if (e.kind === "banner") {
        const k = e.t / e.dur;
        const s = e.t < 0.3 ? easeOutBack(e.t / 0.3) : 1;
        ctx.save();
        ctx.globalAlpha = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
        ctx.translate(VIEW_W / 2, FIELD_BOTTOM * 0.42);
        ctx.rotate(-0.06 + Math.sin(e.t * 9) * 0.03);
        ctx.scale(s, s);
        outlinedText(e.text, 0, 0, fitSize(e.text, 58, VIEW_W - 50), "#ff8a1f", INK, 5);
        ctx.restore();
      }
    }
  }

  function drawHud() {
    const top = FIELD_BOTTOM;
    ctx.fillStyle = "#ffd23f";
    ctx.fillRect(0, top, VIEW_W, VIEW_H - top);
    ctx.fillStyle = "#ffe68a";
    ctx.fillRect(0, top + 4, VIEW_W, 5);
    ctx.fillStyle = "#f0b928";
    ctx.fillRect(0, VIEW_H - 6, VIEW_W, 6);
    ctx.fillStyle = INK;
    ctx.fillRect(0, top, VIEW_W, 4);

    const rowX = portrait ? 62 : 88;
    const scoreX = VIEW_W - (portrait ? 62 : 80);
    const side = portrait ? 108 : 140;
    outlinedText("Nouvelle ligne", rowX, top + 30, fitSize("Nouvelle ligne", 15, side), "#ffffff");
    const left = SHOTS_PER_ROW - turncounter;
    for (let i = 0; i < SHOTS_PER_ROW; i++) {
      const full = i < left;
      const alarm = left === 1 && full && Math.sin(clock * 12) > 0;
      circle(rowX - 36 + i * 18, top + 58, 6.5, full ? (alarm ? "#ff3b3b" : "#ff8a1f") : "#fff3c4", INK, 2.5);
    }

    const shown = String(Math.round(shownScore));
    outlinedText("Score", scoreX, top + 28, 17, "#ffffff");
    outlinedText(shown, scoreX, top + 60, fitSize(shown, 30, side), "#ff8a1f");

    circle(NEXT_X, NEXT_Y, 25, "#fff3c4", INK, 3);
  }

  function drawShooter() {
    const bob = state === "ready" ? Math.sin(clock * 5) * 2 : 0;
    ctx.save();
    ctx.translate(SHOOTER_X, SHOOTER_Y);
    ctx.rotate(-rad(player.angle));
    const a = 37 - player.recoil * 10 + bob;
    ctx.beginPath();
    ctx.moveTo(a, -7);
    ctx.lineTo(a + 28, -7);
    ctx.lineTo(a + 28, -17);
    ctx.lineTo(a + 56, 0);
    ctx.lineTo(a + 28, 17);
    ctx.lineTo(a + 28, 7);
    ctx.lineTo(a, 7);
    ctx.closePath();
    ctx.lineJoin = "round";
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    ctx.fillStyle = "#ff8a1f";
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(a + 4, -3);
    ctx.lineTo(a + 27, -3);
    ctx.moveTo(a + 32, -9);
    ctx.lineTo(a + 47, -2);
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#ffc27a";
    ctx.stroke();
    ctx.restore();

    circle(SHOOTER_X, SHOOTER_Y, 33, "#3b7ddd", INK, 4);
    for (let i = 0; i < 6; i++) {
      const b = (i / 6) * Math.PI * 2 + 0.3;
      circle(SHOOTER_X + Math.cos(b) * 29, SHOOTER_Y + Math.sin(b) * 29, 2, "#a9cfff");
    }
    circle(SHOOTER_X, SHOOTER_Y, 24, "#fff3c4", INK, 3);

    if (state !== "shooting" && state !== "over" && !(state === "ending" && !won)) {
      const k = easeOut(player.reload);
      const x = NEXT_X + (SHOOTER_X - NEXT_X) * k;
      const y = NEXT_Y + (SHOOTER_Y - NEXT_Y) * k - Math.sin(k * Math.PI) * 28;
      drawBubble(player.current, x, y);
    }
    drawBubble(player.next, NEXT_X, NEXT_Y, 0.85 * Math.max(0, easeOutBack(player.reload)));
  }

  function render() {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    if (shake > 0) ctx.translate(rand(-shake, shake), rand(-shake, shake));
    drawField();
    drawTiles();
    if (state === "ready" && !touch.cancel) drawGuide();
    drawShot();
    drawEffects(false);
    drawHud();
    drawShooter();
    drawEffects(true);
    ctx.restore();
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const resting = (state === "idle" || state === "over") && !effects.length && !dirty;
    if (!resting) {
      dirty = false;
      update(dt);
      render();
    }
    requestAnimationFrame(frame);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !VIEW_W) return;
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round((rect.width * ratio * VIEW_H) / VIEW_W);
    scale = canvas.width / VIEW_W;
    buildCache();
  }

  function toView(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * VIEW_W,
      y: ((clientY - rect.top) / rect.height) * VIEW_H,
    };
  }

  function aim(clientX, clientY) {
    const { x, y } = toView(clientX, clientY);
    const a = (Math.atan2(SHOOTER_Y - y, x - SHOOTER_X) * 180) / Math.PI;
    player.angle = a < 0 ? (a < -90 ? MAX_ANGLE : MIN_ANGLE) : clamp(a, MIN_ANGLE, MAX_ANGLE);
  }

  function aimTouch(clientX, clientY) {
    touch.cancel = toView(clientX, clientY).y > SHOOTER_Y - 6;
    if (!touch.cancel && canAim()) aim(clientX, clientY);
  }

  const canAim = () => state === "ready" || state === "shooting";

  window.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") {
      if (e.pointerId === touch.id) aimTouch(e.clientX, e.clientY);
      return;
    }
    if (touch.id === null && canAim()) aim(e.clientX, e.clientY);
  });
  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (e.pointerType === "mouse") {
      if (e.button !== 0 || !canAim()) return;
      aim(e.clientX, e.clientY);
      requestShot();
      return;
    }
    if (touch.id !== null) return;
    touch.id = e.pointerId;
    canvas.setPointerCapture?.(e.pointerId);
    aimTouch(e.clientX, e.clientY);
  });
  const release = (e, fire) => {
    if (e.pointerId !== touch.id) return;
    touch.id = null;
    const cancelled = touch.cancel;
    touch.cancel = false;
    if (fire && !cancelled) requestShot();
  };
  canvas.addEventListener("pointerup", (e) => release(e, true));
  canvas.addEventListener("pointercancel", (e) => release(e, false));
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  window.addEventListener("blur", () => {
    keys.left = false;
    keys.right = false;
    touch.id = null;
    touch.cancel = false;
  });
  new ResizeObserver(resize).observe(canvas);
  configure(LANDSCAPE);

  reset();
  player.reload = 1;
  requestAnimationFrame((t) => {
    last = t;
    frame(t);
  });

  return {
    start,
    get state() {
      return state;
    },
    get ratio() {
      return VIEW_W / VIEW_H;
    },
    layout(availW, availH) {
      if (state !== "idle" && state !== "over") return false;
      if (!configure(pickLayout(availW, availH))) return false;
      reset();
      player.reload = 1;
      return true;
    },
    setSprites(next) {
      skin = next;
      buildCache();
    },
    keyDown(code, repeat) {
      if (LEFT_KEYS.includes(code)) keys.left = true;
      else if (RIGHT_KEYS.includes(code)) keys.right = true;
      else if (SHOOT_KEYS.includes(code)) {
        if (!repeat) requestShot();
      } else return false;
      return true;
    },
    keyUp(code) {
      if (LEFT_KEYS.includes(code)) keys.left = false;
      else if (RIGHT_KEYS.includes(code)) keys.right = false;
    },
  };
}
