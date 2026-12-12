import type { CoordinationConfig } from '../types/models';

export interface FirebaseEnvConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

const PLACEHOLDER_TOKENS = new Set([
  '',
  'your_firebase_api_key_here',
  'your-project-id',
  'your-project-id.firebaseapp.com',
  'your-project-id.appspot.com',
  '123456789012',
  '1:123456789012:web:abcdef1234567890',
]);

function readEnvNumber(value: string | undefined, fallback: number, min: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= min ? parsed : fallback;
}

export const FIREBASE_CONFIG: FirebaseEnvConfig = {
  apiKey: (process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '').trim(),
  authDomain: (process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '').trim(),
  projectId: (process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? '').trim(),
  storageBucket: (process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ?? '').trim(),
  messagingSenderId: (process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '').trim(),
  appId: (process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? '').trim(),
};

export function isFirebaseConfigured(config: FirebaseEnvConfig = FIREBASE_CONFIG): boolean {
  const required = [
    config.apiKey,
    config.authDomain,
    config.projectId,
    config.appId,
  ];
  return required.every((val) => val.length > 0 && !PLACEHOLDER_TOKENS.has(val));
}

export const COORDINATION_CONFIG: CoordinationConfig = {
  sosCountdownSeconds: readEnvNumber(process.env.EXPO_PUBLIC_SOS_COUNTDOWN_SECONDS, 5, 1),
  incidentRadiusMeters: readEnvNumber(process.env.EXPO_PUBLIC_INCIDENT_RADIUS_METERS, 500, 10),
  incidentWindowSeconds: readEnvNumber(process.env.EXPO_PUBLIC_INCIDENT_WINDOW_SECONDS, 300, 10),
  escalationTimeoutSeconds: readEnvNumber(
    process.env.EXPO_PUBLIC_ESCALATION_TIMEOUT_SECONDS,
    30,
    3
  ),
  assumedResponderSpeedMps: readEnvNumber(
    process.env.EXPO_PUBLIC_ASSUMED_RESPONDER_SPEED_MPS,
    8.33,
    0.5
  ),
  simulationMode: process.env.EXPO_PUBLIC_SIMULATION_MODE !== 'false',
};
