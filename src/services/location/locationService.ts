import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { collection, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { isFirebaseConfigured } from '../../constants/config';
import type { LocationUpdate, SOSAlert } from '../../types/models';
import { getFirebaseServices } from '../firebase/config';

const SIM_LOCATION_UPDATES_KEY = '@sosemergency/sim_location_updates_v1';
const SIM_ALERTS_KEY = '@sosemergency/sim_alerts_v1';

export type LocationMode = 'SIM_WALKING' | 'SIM_VEHICLE' | 'SIM_STATIONARY' | 'REAL_GPS';

export interface SampleCoordinate {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  isSimulated: boolean;
  notice?: string;
}

export const PRESET_LOCATIONS: Record<string, { label: string; latitude: number; longitude: number }> = {
  userA: { label: 'Cluster A (12.9716, 77.5946)', latitude: 12.9716, longitude: 77.5946 },
  userB: { label: 'Cluster B (+160m)', latitude: 12.973, longitude: 77.595 },
  userC: { label: 'Cluster C (+210m)', latitude: 12.9705, longitude: 77.593 },
  userD: { label: 'Distant D (>3.2km)', latitude: 13.0, longitude: 77.6 },
  hubballi: { label: 'JCET Hubballi Campus', latitude: 15.3941, longitude: 75.1189 },
};

export async function sampleLocationUpdate(
  mode: LocationMode,
  base: { latitude: number; longitude: number },
  stepIndex: number
): Promise<SampleCoordinate> {
  if (mode === 'REAL_GPS') {
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status === 'granted') {
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        return {
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracyMeters: pos.coords.accuracy ? Math.round(pos.coords.accuracy) : null,
          isSimulated: false,
        };
      }
      return {
        ...base,
        accuracyMeters: 25,
        isSimulated: true,
        notice: 'Location permission denied; falling back to simulated coordinates.',
      };
    } catch {
      return {
        ...base,
        accuracyMeters: 25,
        isSimulated: true,
        notice: 'GPS unavailable in current environment; using simulated coordinates.',
      };
    }
  }

  const deltaPerStep = mode === 'SIM_VEHICLE' ? 0.00035 : mode === 'SIM_WALKING' ? 0.00008 : 0;
  return {
    latitude: Number((base.latitude + stepIndex * deltaPerStep).toFixed(6)),
    longitude: Number((base.longitude + stepIndex * (deltaPerStep * 0.7)).toFixed(6)),
    accuracyMeters: 12,
    isSimulated: true,
  };
}

export async function recordLocationUpdate(input: {
  alert: SOSAlert;
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  batteryPercentage: number | null;
  isSimulated: boolean;
}): Promise<LocationUpdate> {
  if (input.alert.sharingStopped || input.alert.status === 'RESOLVED' || input.alert.status === 'CANCELLED') {
    throw new Error('Location sharing is stopped or session is closed.');
  }

  const now = Date.now();
  const update: LocationUpdate = {
    updateId: `loc_${now}_${Math.random().toString(36).slice(2, 6)}`,
    alertId: input.alert.alertId,
    userId: input.alert.userId,
    latitude: input.latitude,
    longitude: input.longitude,
    accuracyMeters: input.accuracyMeters,
    timestamp: now,
    batteryPercentage: input.batteryPercentage,
    isSimulated: input.isSimulated,
  };

  if (isFirebaseConfigured()) {
    const { db } = getFirebaseServices();
    await setDoc(doc(db, 'locationUpdates', update.updateId), update);
    await setDoc(
      doc(db, 'sosAlerts', input.alert.alertId),
      {
        latitude: input.latitude,
        longitude: input.longitude,
        batteryPercentage: input.batteryPercentage,
        isSimulatedLocation: input.isSimulated,
        timestamp: now,
      },
      { merge: true }
    );
    return update;
  }

  const rawUpdates = await AsyncStorage.getItem(SIM_LOCATION_UPDATES_KEY);
  const existing: LocationUpdate[] = rawUpdates ? (JSON.parse(rawUpdates) as LocationUpdate[]) : [];
  await AsyncStorage.setItem(SIM_LOCATION_UPDATES_KEY, JSON.stringify([...existing, update]));

  const rawAlerts = await AsyncStorage.getItem(SIM_ALERTS_KEY);
  if (rawAlerts) {
    const alerts = JSON.parse(rawAlerts) as SOSAlert[];
    const nextAlerts = alerts.map((a) =>
      a.alertId === input.alert.alertId
        ? {
            ...a,
            latitude: input.latitude,
            longitude: input.longitude,
            batteryPercentage: input.batteryPercentage,
            isSimulatedLocation: input.isSimulated,
            timestamp: now,
          }
        : a
    );
    await AsyncStorage.setItem(SIM_ALERTS_KEY, JSON.stringify(nextAlerts));
  }

  return update;
}

export async function listLocationTrajectory(
  alertId: string,
  sharingStopped?: boolean
): Promise<LocationUpdate[]> {
  if (sharingStopped) return [];

  if (isFirebaseConfigured()) {
    const { db } = getFirebaseServices();
    const q = query(collection(db, 'locationUpdates'), where('alertId', '==', alertId));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as LocationUpdate)
      .sort((a, b) => a.timestamp - b.timestamp);
  }

  const rawUpdates = await AsyncStorage.getItem(SIM_LOCATION_UPDATES_KEY);
  if (!rawUpdates) return [];
  const existing = JSON.parse(rawUpdates) as LocationUpdate[];
  return existing
    .filter((u) => u.alertId === alertId)
    .sort((a, b) => a.timestamp - b.timestamp);
}
