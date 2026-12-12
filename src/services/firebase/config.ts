import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import * as firebaseAuth from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { FIREBASE_CONFIG, isFirebaseConfigured } from '../../constants/config';

type FirebaseAuthModule = typeof firebaseAuth & {
  getReactNativePersistence?: (storage: typeof AsyncStorage) => firebaseAuth.Persistence;
};

export interface FirebaseServices {
  app: FirebaseApp;
  auth: firebaseAuth.Auth;
  db: Firestore;
}

let cachedServices: FirebaseServices | null = null;

function createFirebaseAuth(app: FirebaseApp): firebaseAuth.Auth {
  if (Platform.OS === 'web') {
    return firebaseAuth.getAuth(app);
  }
  const authModule = firebaseAuth as FirebaseAuthModule;
  if (typeof authModule.getReactNativePersistence === 'function') {
    try {
      return firebaseAuth.initializeAuth(app, {
        persistence: authModule.getReactNativePersistence(AsyncStorage),
      });
    } catch {
      return firebaseAuth.getAuth(app);
    }
  }
  return firebaseAuth.getAuth(app);
}

export function getFirebaseServices(): FirebaseServices {
  if (cachedServices) {
    return cachedServices;
  }
  if (!isFirebaseConfigured()) {
    throw new Error(
      'Firebase is not configured. Copy .env.example to .env and set EXPO_PUBLIC_FIREBASE_* values.'
    );
  }
  const app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
  const auth = createFirebaseAuth(app);
  const db = getFirestore(app);
  cachedServices = { app, auth, db };
  return cachedServices;
}

export function resetFirebaseServiceCacheForTests(): void {
  cachedServices = null;
}
