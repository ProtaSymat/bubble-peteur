import "@fontsource/luckiest-guy";
import "./style.css";
import { createGame } from "./game.js";
import { sound } from "./sound.js";
import { COLORS, COUNT, buildSprites, fileToSquare, readCustom, resetCustom, setAllCustom, setCustom } from "./skins.js";

const $ = (selector) => document.querySelector(selector);

const arena = $("#arena");
const stage = $("#stage");
const titleScreen = $("#screen-title");
const endScreen = $("#screen-end");
const dialog = $("#skins");
const slots = $("#slots");
const fileInput = $("#skins-file");
const message = $("#skins-msg");

let game;
let sprites;
let pickTarget = null;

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

// Le plateau prend toute la place disponible : grille en portrait sur téléphone,
// grille d'origine en paysage. Le cadre garde exactement les proportions du jeu.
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
}

function showEnd({ won, score, best, record }) {
  $("#end-title").textContent = won ? "Gagné !" : "Perdu !";
  $("#end-score").textContent = score;
  const bestLine = $("#end-best");
  bestLine.textContent = record ? "Nouveau record !" : `Record ${best}`;
  bestLine.classList.toggle("is-record", record);
  endScreen.hidden = false;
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

function say(text) {
  message.textContent = text;
}

async function refreshSprites() {
  sprites = await buildSprites();
  game.setSprites(sprites);
  renderSlots();
}

function renderSlots() {
  const custom = readCustom();
  slots.replaceChildren();
  for (let i = 0; i < COUNT; i++) {
    const slot = document.createElement("div");
    slot.className = "slot";

    const pick = document.createElement("button");
    pick.className = "slot-pick";
    pick.type = "button";
    pick.title = "Changer cette tête";
    pick.setAttribute("aria-label", `Changer la tête numéro ${i + 1}`);
    const preview = document.createElement("canvas");
    preview.width = 128;
    preview.height = 128;
    preview.getContext("2d").drawImage(sprites[i], 0, 0, 128, 128);
    pick.append(preview);
    pick.addEventListener("click", () => choose(i));
    slot.append(pick);

    if (custom[i]) {
      const reset = document.createElement("button");
      reset.className = "slot-reset";
      reset.type = "button";
      reset.textContent = "×";
      reset.title = "Remettre la tête d'origine";
      reset.setAttribute("aria-label", `Remettre la tête d'origine numéro ${i + 1}`);
      reset.addEventListener("click", async () => {
        setCustom(i, null);
        say("");
        await refreshSprites();
      });
      slot.append(reset);
    }

    slot.addEventListener("dragover", (e) => {
      e.preventDefault();
      slot.classList.add("is-drop");
    });
    slot.addEventListener("dragleave", () => slot.classList.remove("is-drop"));
    slot.addEventListener("drop", (e) => {
      e.preventDefault();
      slot.classList.remove("is-drop");
      const file = e.dataTransfer.files[0];
      if (file) applyFile(file, i);
    });

    slots.append(slot);
  }
}

function choose(target) {
  pickTarget = target;
  fileInput.value = "";
  fileInput.click();
}

async function applyFile(file, target) {
  if (!file.type.startsWith("image/")) {
    say("Ce fichier n'est pas une image.");
    return;
  }
  let data;
  try {
    data = await fileToSquare(file);
  } catch {
    say("Impossible de lire cette image, essaie une photo JPG ou PNG.");
    return;
  }
  const saved = target === "all" ? setAllCustom(data) : setCustom(target, data);
  say(saved ? "" : "Plus de place pour garder cette photo.");
  sound.click();
  await refreshSprites();
}

function setupSkins() {
  $("#open-skins").addEventListener("click", (e) => {
    sound.unlock();
    sound.click();
    say("");
    renderSlots();
    dialog.showModal();
    e.currentTarget.blur();
  });
  $("#skins-close").addEventListener("click", () => dialog.close());
  $("#skins-all").addEventListener("click", () => choose("all"));
  $("#skins-reset").addEventListener("click", async () => {
    resetCustom();
    say("");
    sound.click();
    await refreshSprites();
  });
  fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    if (file && pickTarget !== null) applyFile(file, pickTarget);
  });
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
}

function setupKeys() {
  window.addEventListener("keydown", (e) => {
    if (dialog.open) return;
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
  sprites = await buildSprites();
  game = createGame($("#viewport"), { sprites, colors: COLORS, onEnd: showEnd });
  fit();
  new ResizeObserver(fit).observe(arena);
  document.querySelectorAll("[data-play]").forEach((button) => button.addEventListener("click", play));
  setupToggle($("#toggle-sfx"), () => sound.sfx, sound.setSfx);
  setupToggle($("#toggle-music"), () => sound.music, sound.setMusic);
  setupSkins();
  setupKeys();
}

boot();
