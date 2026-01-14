import { type User } from "firebase/auth";
import {
  collection,
  doc,
  getDocs,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase";

export type UserProfile = {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  usernameLower?: string | null;
};

function deriveUsernameLower(user: User): string | null {
  const display = user.displayName?.trim();
  if (display) return display.toLowerCase();
  const email = user.email?.trim();
  if (!email) return null;
  return email.split("@")[0]?.toLowerCase() ?? null;
}

export async function ensureUserProfile(user: User) {
  const payload: UserProfile = {
    uid: user.uid,
    email: user.email ?? null,
    displayName: user.displayName ?? null,
    usernameLower: deriveUsernameLower(user),
  };
  await setDoc(doc(db, "users", user.uid), payload, { merge: true });
}

export async function searchUsers(term: string): Promise<UserProfile[]> {
  const normalized = term.trim().toLowerCase();
  if (!normalized) return [];

  const emailTerm = normalized.includes("@")
    ? normalized
    : `${normalized}@tetrachess.local`;

  const usersRef = collection(db, "users");
  const [byEmail, byUsername] = await Promise.all([
    getDocs(query(usersRef, where("email", "==", emailTerm))),
    getDocs(query(usersRef, where("usernameLower", "==", normalized))),
  ]);

  const out = new Map<string, UserProfile>();
  for (const docSnap of byEmail.docs) {
    const data = docSnap.data() as UserProfile;
    out.set(docSnap.id, { uid: docSnap.id, ...data });
  }
  for (const docSnap of byUsername.docs) {
    const data = docSnap.data() as UserProfile;
    out.set(docSnap.id, { uid: docSnap.id, ...data });
  }

  return Array.from(out.values());
}
