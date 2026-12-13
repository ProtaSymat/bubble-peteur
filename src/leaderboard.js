import { connect, enabled, signedIn, warm, withTimeout } from "./cloud.js";

export { enabled, warm };

const COLLECTION = "scores";
const NAME_KEY = "bubble-peteur:pseudo";
const MAX_NAME = 16;
const TOP = 20;

export function cleanName(text) {
  const flat = String(text)
    .replace(/\s+/g, " ")
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .trim();
  return Array.from(flat).slice(0, MAX_NAME).join("");
}

export function savedName() {
  try {
    return cleanName(localStorage.getItem(NAME_KEY) || "");
  } catch {
    return "";
  }
}

export function saveName(name) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {}
}

async function rankOf(score) {
  const { db, store } = await connect();
  const above = await store.getCount(store.query(store.collection(db, COLLECTION), store.where("score", ">", score)));
  return above.data().count + 1;
}

export function submitScore(name, score) {
  return withTimeout(
    (async () => {
      const { db, store } = await connect();
      const uid = await signedIn();
      const ref = store.doc(db, COLLECTION, uid);
      const snap = await store.getDoc(ref);
      const previous = snap.exists() ? snap.data() : null;
      const improved = !previous || score > previous.score;
      const best = improved ? score : previous.score;
      if (improved || previous.name !== name) {
        await store.setDoc(ref, { name, score: best, updatedAt: store.serverTimestamp() });
      }
      return { best, improved, rank: await rankOf(best) };
    })(),
  );
}

export function fetchTop() {
  return withTimeout(
    (async () => {
      const { db, store, auth } = await connect();
      const snap = await store.getDocs(
        store.query(store.collection(db, COLLECTION), store.orderBy("score", "desc"), store.limit(TOP)),
      );
      await auth.authStateReady();
      const me = auth.currentUser?.uid ?? null;
      const rows = [];
      snap.docs.forEach((d, i) => {
        const { name, score } = d.data();
        const rank = i > 0 && rows[i - 1].score === score ? rows[i - 1].rank : i + 1;
        rows.push({ name, score, rank, me: d.id === me });
      });
      let mine = null;
      if (me && !rows.some((row) => row.me)) {
        const own = await store.getDoc(store.doc(db, COLLECTION, me));
        if (own.exists()) {
          const { name, score } = own.data();
          mine = { name, score, rank: await rankOf(score), me: true };
        }
      }
      return { rows, mine };
    })(),
  );
}

export function ordinal(rank) {
  return rank === 1 ? "1er" : `${rank}e`;
}
