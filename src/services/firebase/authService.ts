import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { isFirebaseConfigured } from '../../constants/config';
import type { UserProfile, UserRole } from '../../types/models';
import { validateEmail, validateName, validatePassword, validateRole } from '../../utils/validation';
import { getFirebaseServices } from './config';

const SIM_USERS_KEY = '@sosemergency/sim_users_v1';
const SIM_SESSION_KEY = '@sosemergency/sim_session_uid_v1';

interface StoredSimUser {
  profile: UserProfile;
  password: string;
}

const DEFAULT_SIM_USERS: StoredSimUser[] = [
  {
    profile: {
      uid: 'sim_user_asha',
      name: 'Asha (Demo User)',
      email: 'asha@sos.sim',
      role: 'USER',
      createdAt: 1700000000000,
      trustedContacts: [],
    },
    password: 'password123',
  },
  {
    profile: {
      uid: 'sim_user_rohan',
      name: 'Rohan (Demo User)',
      email: 'rohan@sos.sim',
      role: 'USER',
      createdAt: 1700000001000,
      trustedContacts: [],
    },
    password: 'password123',
  },
  {
    profile: {
      uid: 'sim_resp_priya',
      name: 'Priya (Primary Responder)',
      email: 'priya@sos.sim',
      role: 'RESPONDER',
      createdAt: 1700000002000,
      trustedContacts: [],
    },
    password: 'password123',
  },
  {
    profile: {
      uid: 'sim_resp_vikram',
      name: 'Vikram (Secondary Responder)',
      email: 'vikram@sos.sim',
      role: 'RESPONDER',
      createdAt: 1700000003000,
      trustedContacts: [],
    },
    password: 'password123',
  },
  {
    profile: {
      uid: 'sim_dept_police',
      name: 'Inspector Arjun (Police Dept)',
      email: 'police@sos.sim',
      role: 'POLICE_RESPONDER',
      createdAt: 1700000004000,
      trustedContacts: [],
    },
    password: 'password123',
  },
  {
    profile: {
      uid: 'sim_dept_fire',
      name: 'Chief Meera (Fire Dept)',
      email: 'fire@sos.sim',
      role: 'FIRE_RESPONDER',
      createdAt: 1700000005000,
      trustedContacts: [],
    },
    password: 'password123',
  },
  {
    profile: {
      uid: 'sim_dept_medical',
      name: 'Dr. Kavya (Medical Dept)',
      email: 'medical@sos.sim',
      role: 'MEDICAL_RESPONDER',
      createdAt: 1700000006000,
      trustedContacts: [],
    },
    password: 'password123',
  },
  {
    profile: {
      uid: 'sim_admin_ops',
      name: 'Admin Ops (Coordinator)',
      email: 'admin@sos.sim',
      role: 'ADMIN',
      createdAt: 1700000007000,
      trustedContacts: [],
    },
    password: 'password123',
  },
];

async function loadSimUsers(): Promise<StoredSimUser[]> {
  const raw = await AsyncStorage.getItem(SIM_USERS_KEY);
  if (!raw) {
    await AsyncStorage.setItem(SIM_USERS_KEY, JSON.stringify(DEFAULT_SIM_USERS));
    return DEFAULT_SIM_USERS;
  }
  try {
    const parsed = JSON.parse(raw) as StoredSimUser[];
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_SIM_USERS;
    const missing = DEFAULT_SIM_USERS.filter(
      (def) => !parsed.some((p) => p.profile.uid === def.profile.uid)
    );
    if (missing.length > 0) {
      const merged = [...parsed, ...missing];
      await AsyncStorage.setItem(SIM_USERS_KEY, JSON.stringify(merged));
      return merged;
    }
    return parsed;
  } catch {
    return DEFAULT_SIM_USERS;
  }
}

async function saveSimUsers(users: StoredSimUser[]): Promise<void> {
  await AsyncStorage.setItem(SIM_USERS_KEY, JSON.stringify(users));
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}

export interface LoginInput {
  email: string;
  password: string;
}

export async function registerUser(input: RegisterInput): Promise<UserProfile> {
  const nameErr = validateName(input.name);
  if (nameErr) throw new Error(nameErr);

  const emailErr = validateEmail(input.email);
  if (emailErr) throw new Error(emailErr);

  const passErr = validatePassword(input.password);
  if (passErr) throw new Error(passErr);

  if (!validateRole(input.role)) {
    throw new Error('Select a valid user, responder, department, or admin role.');
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const trimmedName = input.name.trim();

  if (isFirebaseConfigured()) {
    const { auth, db } = getFirebaseServices();
    const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, input.password);
    await updateProfile(cred.user, { displayName: trimmedName });
    const profile: UserProfile = {
      uid: cred.user.uid,
      name: trimmedName,
      email: normalizedEmail,
      role: input.role,
      createdAt: Date.now(),
      trustedContacts: [],
    };
    await setDoc(doc(db, 'users', cred.user.uid), {
      ...profile,
      trustedContactIds: [],
    });
    return profile;
  }

  const users = await loadSimUsers();
  const exists = users.some((u) => u.profile.email.toLowerCase() === normalizedEmail);
  if (exists) {
    throw new Error('An account with this email is already registered.');
  }

  const uid = `sim_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const profile: UserProfile = {
    uid,
    name: trimmedName,
    email: normalizedEmail,
    role: input.role,
    createdAt: Date.now(),
    trustedContacts: [],
  };
  await saveSimUsers([...users, { profile, password: input.password }]);
  await AsyncStorage.setItem(SIM_SESSION_KEY, uid);
  return profile;
}

export async function loginUser(input: LoginInput): Promise<UserProfile> {
  const emailErr = validateEmail(input.email);
  if (emailErr) throw new Error(emailErr);

  const passErr = validatePassword(input.password);
  if (passErr) throw new Error(passErr);

  const normalizedEmail = input.email.trim().toLowerCase();

  if (isFirebaseConfigured()) {
    const { auth, db } = getFirebaseServices();
    const cred = await signInWithEmailAndPassword(auth, normalizedEmail, input.password);
    const snap = await getDoc(doc(db, 'users', cred.user.uid));
    if (!snap.exists()) {
      throw new Error('User profile document is missing in Firestore.');
    }
    return snap.data() as UserProfile;
  }

  const users = await loadSimUsers();
  const match = users.find((u) => u.profile.email.toLowerCase() === normalizedEmail);
  if (!match || match.password !== input.password) {
    throw new Error('Invalid email or password.');
  }
  await AsyncStorage.setItem(SIM_SESSION_KEY, match.profile.uid);
  return match.profile;
}

export async function logoutUser(): Promise<void> {
  if (isFirebaseConfigured()) {
    const { auth } = getFirebaseServices();
    await signOut(auth);
    return;
  }
  await AsyncStorage.removeItem(SIM_SESSION_KEY);
}

export async function getCurrentUserProfile(): Promise<UserProfile | null> {
  if (isFirebaseConfigured()) {
    const { auth, db } = getFirebaseServices();
    const current = auth.currentUser;
    if (!current) return null;
    const snap = await getDoc(doc(db, 'users', current.uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  }

  const uid = await AsyncStorage.getItem(SIM_SESSION_KEY);
  if (!uid) return null;
  const users = await loadSimUsers();
  return users.find((u) => u.profile.uid === uid)?.profile ?? null;
}

export async function listAvailableUsers(): Promise<UserProfile[]> {
  if (isFirebaseConfigured()) {
    const { db } = getFirebaseServices();
    const snaps = await getDocs(collection(db, 'users'));
    return snaps.docs.map((d) => d.data() as UserProfile);
  }
  const users = await loadSimUsers();
  return users.map((u) => u.profile);
}

export async function saveUserProfileUpdate(updated: UserProfile): Promise<void> {
  if (isFirebaseConfigured()) {
    const { db } = getFirebaseServices();
    await setDoc(
      doc(db, 'users', updated.uid),
      {
        ...updated,
        trustedContactIds: updated.trustedContacts.map((c) => c.contactId),
      },
      { merge: true }
    );
    return;
  }

  const users = await loadSimUsers();
  const next = users.map((u) =>
    u.profile.uid === updated.uid ? { ...u, profile: updated } : u
  );
  await saveSimUsers(next);
}

export function subscribeToAuthSession(
  onProfile: (profile: UserProfile | null) => void
): () => void {
  if (isFirebaseConfigured()) {
    const { auth, db } = getFirebaseServices();
    return onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        onProfile(null);
        return;
      }
      const snap = await getDoc(doc(db, 'users', fbUser.uid));
      onProfile(snap.exists() ? (snap.data() as UserProfile) : null);
    });
  }

  let active = true;
  getCurrentUserProfile().then((profile) => {
    if (active) onProfile(profile);
  });
  return () => {
    active = false;
  };
}
