const env = import.meta.env;

const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

const EMULATOR = env.VITE_FIREBASE_EMULATOR;
const TIMEOUT = 12000;

export const enabled = Boolean(config.apiKey && config.projectId);

let services = null;

export function connect() {
  if (!services) {
    services = (async () => {
      const [{ initializeApp }, store, authApi] = await Promise.all([
        import("firebase/app"),
        import("firebase/firestore/lite"),
        import("firebase/auth"),
      ]);
      const app = initializeApp(config);
      const db = store.getFirestore(app);
      const auth = authApi.initializeAuth(app, {
        persistence: [authApi.indexedDBLocalPersistence, authApi.browserLocalPersistence],
      });
      if (EMULATOR) {
        store.connectFirestoreEmulator(db, EMULATOR, 8080);
        authApi.connectAuthEmulator(auth, `http://${EMULATOR}:9099`, { disableWarnings: true });
      }
      return { db, store, auth, authApi };
    })();
    services.catch(() => {
      services = null;
    });
  }
  return services;
}

export function withTimeout(task) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), TIMEOUT);
  });
  return Promise.race([task, timeout]).finally(() => clearTimeout(timer));
}

export function warm() {
  if (enabled) connect().catch(() => {});
}

export async function signedIn() {
  const { auth, authApi } = await connect();
  await auth.authStateReady();
  if (!auth.currentUser) await authApi.signInAnonymously(auth);
  return auth.currentUser.uid;
}
