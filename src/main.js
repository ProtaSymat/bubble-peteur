import "@fontsource/luckiest-guy";
import "./style.css";
import { createGame } from "./game.js";
import { sound } from "./sound.js";
import { createCropper } from "./crop.js";
import * as ranking from "./leaderboard.js";
import { canShorten, downloadHeads, idFor, linkLong, linkPack, readLink, uploadHeads } from "./share.js";
import {
  COLORS,
  COUNT,
  buildSprites,
  fileToImage,
  getCustom,
  hasCustom,
  loadImage,
  replaceCustom,
  resetCustom,
  setAllCustom,
  setCustom,
} from "./skins.js";

const $ = (selector) => document.querySelector(selector);

const arena = $("#arena");
const stage = $("#stage");
const titleScreen = $("#screen-title");
const endScreen = $("#screen-end");
const dialog = $("#skins");
const slots = $("#slots");
const fileInput = $("#skins-file");
const message = $("#skins-msg");
const shareButton = $("#skins-share");
const boardDialog = $("#board");
const boardList = $("#board-list");
const boardStatus = $("#board-status");
const online = $("#online");
const onlineName = $("#online-name");
const onlineSend = $("#online-send");
const onlineStatus = $("#online-status");

let game;
let sprites;
let cropper;
let pickResolve = null;
let spriteToken = 0;
let lastScore = 0;
let endToken = 0;
let boardToken = 0;
let linkVersion = 0;
let syncTimer = 0;
let toastTimer = 0;

function buildLogo() {
  let index = 0;
  document.querySelectorAll(".logo-word").forEach((word) => {
    [...word.dataset.text].forEach((letter) => {
      const span = document.createElement("span");
      span.textContent = letter;
      span.style.setProperty("--i", index);
      span.style.setProperty("--tilt", `${index % 2 ? 4 : -4}deg`);
      word.append(span);
      index++;
    });
  });
}

function fit() {
  if (!game) return;
  const box = arena.getBoundingClientRect();
  const pad = getComputedStyle(arena);
  const frame = 2 * parseFloat(getComputedStyle(stage).borderLeftWidth);
  const width = box.width - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
  const height = box.height - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom);
  if (width <= frame || height <= frame) return;
  game.layout(width - frame, height - frame);
  const ratio = game.ratio;
  stage.style.setProperty("--ratio", ratio);
  stage.style.width = `${Math.floor(Math.min(width, (height - frame) * ratio + frame))}px`;
}

function isChristmas(date = new Date()) {
  const forced = new URLSearchParams(location.search).get("noel");
  if (forced === "1") return true;
  if (forced === "0") return false;
  const month = date.getMonth();
  const day = date.getDate();
  return (month === 10 && day >= 30) || month === 11 || (month === 0 && day <= 2);
}

function visibleScreen() {
  return [titleScreen, endScreen].find((screen) => !screen.hidden);
}

function play() {
  sound.unlock();
  sound.click();
  titleScreen.hidden = true;
  endScreen.hidden = true;
  fit();
  game.start();
  ranking.warm();
}

function showEnd({ won, score, best, record }) {
  $("#end-title").textContent = won ? "Gagné !" : "Perdu !";
  $("#end-score").textContent = score;
  const bestLine = $("#end-best");
  bestLine.textContent = record ? "Nouveau record !" : `Record ${best}`;
  bestLine.classList.toggle("is-record", record);
  endScreen.hidden = false;
  if (ranking.enabled) prepareOnline(score);
}

function setOnline(text, tone = "") {
  onlineStatus.textContent = text;
  onlineStatus.dataset.tone = tone;
}

function prepareOnline(score) {
  endToken++;
  lastScore = score;
  onlineSend.disabled = false;
  online.hidden = score <= 0;
  setOnline("");
  if (score <= 0) return;
  onlineName.value = ranking.savedName();
  if (onlineName.value) sendScore();
}

async function sendScore() {
  const name = ranking.cleanName(onlineName.value);
  if (!name) {
    setOnline("Choisis un pseudo pour entrer au classement.", "error");
    return;
  }
  const token = endToken;
  onlineName.value = name;
  ranking.saveName(name);
  onlineSend.disabled = true;
  setOnline("Envoi du score…");
  try {
    const { best, improved, rank } = await ranking.submitScore(name, lastScore);
    if (token !== endToken) return;
    setOnline(
      improved
        ? `${ranking.ordinal(rank)} au classement mondial !`
        : `Ton record en ligne : ${best} (${ranking.ordinal(rank)} mondial)`,
      "ok",
    );
  } catch {
    if (token === endToken) setOnline("Classement indisponible pour le moment, réessaie.", "error");
  } finally {
    if (token === endToken) onlineSend.disabled = false;
  }
}

function boardRow({ rank, name, score, me }) {
  const row = document.createElement("li");
  row.className = "board-row";
  row.classList.toggle("is-me", me);
  row.dataset.rank = rank;
  const place = document.createElement("span");
  place.className = "board-rank";
  place.textContent = rank;
  const who = document.createElement("span");
  who.className = "board-name";
  who.textContent = name;
  const points = document.createElement("span");
  points.className = "board-score";
  points.textContent = score.toLocaleString("fr-FR");
  row.append(place, who, points);
  return row;
}

async function loadBoard() {
  const token = ++boardToken;
  boardStatus.textContent = "Chargement…";
  boardList.replaceChildren();
  try {
    const { rows, mine } = await ranking.fetchTop();
    if (token !== boardToken) return;
    const items = rows.map(boardRow);
    if (mine) {
      const gap = document.createElement("li");
      gap.className = "board-gap";
      gap.setAttribute("aria-hidden", "true");
      gap.textContent = "…";
      items.push(gap, boardRow(mine));
    }
    boardList.replaceChildren(...items);
    boardStatus.textContent = rows.length ? "" : "Personne pour l'instant : à toi de jouer !";
  } catch {
    if (token === boardToken) boardStatus.textContent = "Classement indisponible pour le moment.";
  }
}

function setupBoard() {
  if (!ranking.enabled) return;
  document.querySelectorAll("[data-board]").forEach((button) => {
    button.hidden = false;
    button.addEventListener("click", () => {
      sound.unlock();
      sound.click();
      boardDialog.showModal();
      loadBoard();
    });
  });
  $("#board-close").addEventListener("click", () => boardDialog.close());
  $("#board-refresh").addEventListener("click", () => {
    sound.click();
    loadBoard();
  });
  boardDialog.addEventListener("click", (e) => {
    if (e.target === boardDialog) boardDialog.close();
  });
  $("#online-form").addEventListener("submit", (e) => {
    e.preventDefault();
    onlineName.blur();
    sendScore();
  });
}

function setupToggle(button, get, set) {
  const refresh = () => button.setAttribute("aria-pressed", String(get()));
  refresh();
  button.addEventListener("click", () => {
    sound.unlock();
    set(!get());
    refresh();
    sound.click();
    button.blur();
  });
}

function say(text, ok = false) {
  message.textContent = text;
  message.classList.toggle("is-ok", ok);
}

async function refreshSprites() {
  const token = ++spriteToken;
  const next = await buildSprites();
  if (token !== spriteToken) return;
  sprites = next;
  game.setSprites(sprites);
  renderSlots();
}

function toast(text) {
  const node = $("#toast");
  node.textContent = text;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    node.hidden = true;
  }, 3200);
}

function syncLink() {
  clearTimeout(syncTimer);
  syncTimer = 0;
  const version = linkVersion;
  const list = getCustom();
  return (async () => {
    if (!list.some(Boolean) || !canShorten) return;
    try {
      const id = await uploadHeads(list);
      if (id && version === linkVersion) linkPack(id);
    } catch {}
  })();
}

async function headsChanged() {
  linkVersion++;
  linkLong(getCustom());
  clearTimeout(syncTimer);
  if (canShorten && hasCustom()) syncTimer = setTimeout(syncLink, 1200);
  await refreshSprites();
}

async function openPack(id) {
  if ((await idFor(getCustom())) === id) return;
  try {
    const list = await downloadHeads(id, COUNT);
    if (!list) throw new Error("pack");
    replaceCustom(list);
    linkVersion++;
    await refreshSprites();
    toast("Têtes partagées chargées !");
  } catch {
    toast("Impossible de charger les têtes de ce lien.");
  }
}

function renderSlots() {
  const custom = getCustom();
  slots.replaceChildren();
  for (let i = 0; i < COUNT; i++) {
    const slot = document.createElement("div");
    slot.className = "slot";

    const pick = document.createElement("button");
    pick.className = "slot-pick";
    pick.type = "button";
    pick.title = custom[i] ? "Recadrer ou changer cette tête" : "Mettre une photo sur cette boule";
    pick.setAttribute("aria-label", `${pick.title}, boule numéro ${i + 1}`);
    const preview = document.createElement("canvas");
    preview.width = sprites[i].width;
    preview.height = sprites[i].height;
    preview.getContext("2d").drawImage(sprites[i], 0, 0);
    pick.append(preview);
    pick.addEventListener("click", () => editSlot(i));
    slot.append(pick);

    if (custom[i]) {
      const reset = document.createElement("button");
      reset.className = "slot-reset";
      reset.type = "button";
      reset.textContent = "×";
      reset.title = "Remettre la boule classique";
      reset.setAttribute("aria-label", `Remettre la boule classique numéro ${i + 1}`);
      reset.addEventListener("click", async () => {
        setCustom(i, null);
        say("");
        await headsChanged();
      });
      slot.append(reset);
    }

    slot.addEventListener("dragover", (e) => {
      e.preventDefault();
      slot.classList.add("is-drop");
    });
    slot.addEventListener("dragleave", () => slot.classList.remove("is-drop"));
    slot.addEventListener("drop", async (e) => {
      e.preventDefault();
      slot.classList.remove("is-drop");
      const file = e.dataTransfer.files[0];
      if (!file) return;
      const img = await readFile(file);
      if (img) placePhoto(i, img);
    });

    slots.append(slot);
  }
  shareButton.hidden = !hasCustom();
}

function pickImage() {
  pickResolve?.(null);
  return new Promise((resolve) => {
    pickResolve = resolve;
    fileInput.value = "";
    fileInput.click();
  });
}

async function readFile(file) {
  if (file.type && !file.type.startsWith("image/")) {
    say("Ce fichier n'est pas une image.");
    return null;
  }
  try {
    return await fileToImage(file);
  } catch {
    say("Impossible de lire cette image, essaie une photo JPG ou PNG.");
    return null;
  }
}

async function placePhoto(target, img) {
  say("");
  const data = await cropper.open(img, COLORS[target === "all" ? 0 : target]);
  if (!data) return;
  const saved = target === "all" ? setAllCustom(data) : setCustom(target, data);
  say(saved ? "" : "Plus de place sur cet appareil : la photo reste seulement dans le lien.");
  sound.click();
  await headsChanged();
}

async function editSlot(target) {
  const current = target === "all" ? null : getCustom()[target];
  let img = null;
  if (current) img = await loadImage(current).catch(() => null);
  if (!img) img = await pickImage();
  if (img) placePhoto(target, img);
}

async function shareHeads() {
  sound.click();
  if (canShorten && hasCustom()) {
    say("Préparation du lien…", true);
    await syncLink();
    say("");
  }
  const url = location.href;
  if (navigator.share) {
    try {
      await navigator.share({ title: "Bubble Péteur", text: "Viens péter mes têtes !", url });
      return;
    } catch (e) {
      if (e.name === "AbortError") return;
      if (e.name === "NotAllowedError") {
        say("Lien prêt ! Appuie encore sur « Partager le lien ».", true);
        return;
      }
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    say("Lien copié ! Envoie-le pour partager tes têtes.", true);
  } catch {
    say("Copie le lien dans la barre d'adresse pour partager tes têtes.", true);
  }
}

function setupSkins() {
  cropper = createCropper({
    dialog: $("#crop"),
    canvas: $("#crop-view"),
    zoom: $("#crop-zoom"),
    onPick: pickImage,
  });
  $("#open-skins").addEventListener("click", (e) => {
    sound.unlock();
    sound.click();
    say("");
    renderSlots();
    dialog.showModal();
    e.currentTarget.blur();
  });
  $("#skins-close").addEventListener("click", () => dialog.close());
  $("#skins-all").addEventListener("click", async () => {
    const img = await pickImage();
    if (img) placePhoto("all", img);
  });
  $("#skins-reset").addEventListener("click", async () => {
    resetCustom();
    say("");
    sound.click();
    await headsChanged();
  });
  shareButton.addEventListener("click", shareHeads);
  fileInput.addEventListener("change", async () => {
    const resolve = pickResolve;
    pickResolve = null;
    const file = fileInput.files[0];
    resolve?.(file ? await readFile(file) : null);
  });
  fileInput.addEventListener("cancel", () => {
    pickResolve?.(null);
    pickResolve = null;
  });
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
  window.addEventListener("hashchange", async () => {
    const link = readLink(COUNT);
    if (link?.id) openPack(link.id);
    else if (link?.list) {
      replaceCustom(link.list);
      await headsChanged();
    }
  });
}

function setupKeys() {
  window.addEventListener("keydown", (e) => {
    if (document.querySelector("dialog[open]") || e.target.closest?.("input, textarea, select")) return;
    const screen = visibleScreen();
    if (screen) {
      if ((e.code === "Space" || e.code === "Enter") && !e.repeat) {
        e.preventDefault();
        screen.querySelector("[data-play]").click();
      }
      return;
    }
    if (game.keyDown(e.code, e.repeat)) e.preventDefault();
  });
  window.addEventListener("keyup", (e) => game.keyUp(e.code));
}

async function boot() {
  buildLogo();
  await document.fonts.load('40px "Luckiest Guy"').catch(() => {});
  const link = readLink(COUNT);
  if (link?.list) replaceCustom(link.list);
  sprites = await buildSprites();
  game = createGame($("#viewport"), { sprites, colors: COLORS, onEnd: showEnd });
  fit();
  new ResizeObserver(fit).observe(arena);
  document.querySelectorAll("[data-play]").forEach((button) => button.addEventListener("click", play));
  setupToggle($("#toggle-sfx"), () => sound.sfx, sound.setSfx);
  setupToggle($("#toggle-music"), () => sound.music, sound.setMusic);
  setupSkins();
  setupBoard();
  setupKeys();
  if (link?.id) openPack(link.id);
  else {
    linkLong(getCustom());
    if (canShorten && hasCustom()) syncTimer = setTimeout(syncLink, 1500);
  }
  if (isChristmas()) {
    import("./christmas.js").then(({ startChristmas }) => startChristmas({ logo: $(".logo"), stage }));
  }
}

boot();
