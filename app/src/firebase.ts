import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously, connectAuthEmulator } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export async function ensureAnonAuth(): Promise<string> {
  if (auth.currentUser?.uid) return auth.currentUser.uid;
  const cred = await signInAnonymously(auth);
  return cred.user.uid;
}

export function maybeConnectEmulators() {
  const useEmu = import.meta.env.VITE_USE_EMULATORS === "true";
  if (!useEmu) return;

  // Evita doppie connessioni con HMR
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = window as any;
  if (w.__TETRACHESS_EMU_CONNECTED__) return;
  w.__TETRACHESS_EMU_CONNECTED__ = true;

  // Se hai cambiato porta auth, aggiorna qui:
  connectAuthEmulator(auth, "http://127.0.0.1:19099");
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}
