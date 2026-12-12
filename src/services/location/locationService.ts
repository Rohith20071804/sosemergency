import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { Platform } from 'react-native';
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

// Fallback anchor centered at JCET Hubballi when GPS is denied/unavailable
export const FALLBACK_HUBBALLI_ANCHOR = {
  latitude: 15.3941,
  longitude: 75.1189,
};

export const PRESET_LOCATIONS: Record<string, { label: string; latitude: number; longitude: number }> = {
  hubballi: { label: 'JCE Hubballi Campus', latitude: 15.3941, longitude: 75.1189 },
  userA: { label: 'Cluster A (+0m)', latitude: 15.3941, longitude: 75.1189 },
  userB: { label: 'Cluster B (+155m)', latitude: 15.3952, longitude: 75.1198 },
  userC: { label: 'Cluster C (+215m)', latitude: 15.3929, longitude: 75.1174 },
  userD: { label: 'Distant D (>3.2km)', latitude: 15.4201, longitude: 75.1342 },
};

export function offsetCoordinates(
  lat: number,
  lng: number,
  northMeters: number,
  eastMeters: number
): { latitude: number; longitude: number } {
  const mPerDegLat = 111194.9266;
  const mPerDegLng = 111194.9266 * Math.max(0.15, Math.cos((lat * Math.PI) / 180));
  return {
    latitude: Number((lat + northMeters / mPerDegLat).toFixed(6)),
    longitude: Number((lng + eastMeters / mPerDegLng).toFixed(6)),
  };
}

export async function getLiveCurrentPosition(): Promise<SampleCoordinate> {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 5000,
          maximumAge: 4000,
        });
      });
      return {
        latitude: Number(pos.coords.latitude.toFixed(6)),
        longitude: Number(pos.coords.longitude.toFixed(6)),
        accuracyMeters: pos.coords.accuracy ? Math.round(pos.coords.accuracy) : null,
        isSimulated: false,
      };
    } catch {
      return {
        ...FALLBACK_HUBBALLI_ANCHOR,
        accuracyMeters: 30,
        isSimulated: true,
        notice: 'Browser GPS unavailable or denied; centered on JCE Hubballi fallback.',
      };
    }
  }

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
      ...FALLBACK_HUBBALLI_ANCHOR,
      accuracyMeters: 30,
      isSimulated: true,
      notice: 'Location permission denied; centered on JCE Hubballi fallback.',
    };
  } catch {
    return {
      ...FALLBACK_HUBBALLI_ANCHOR,
      accuracyMeters: 30,
      isSimulated: true,
      notice: 'Device GPS unavailable; centered on JCE Hubballi fallback.',
    };
  }
}

export function watchLivePosition(
  onUpdate: (coord: SampleCoordinate) => void
): () => void {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        onUpdate({
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracyMeters: pos.coords.accuracy ? Math.round(pos.coords.accuracy) : null,
          isSimulated: false,
        });
      },
      () => {
        // Ignore silent watch errors; initial getLiveCurrentPosition sets fallback notice
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 8000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }

  let cancelled = false;
  let subscription: Location.LocationSubscription | null = null;
  Location.requestForegroundPermissionsAsync()
    .then((perm) => {
      if (cancelled || perm.status !== 'granted') return null;
      return Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: 3000, distanceInterval: 5 },
        (pos) => {
          onUpdate({
            latitude: Number(pos.coords.latitude.toFixed(6)),
            longitude: Number(pos.coords.longitude.toFixed(6)),
            accuracyMeters: pos.coords.accuracy ? Math.round(pos.coords.accuracy) : null,
            isSimulated: false,
          });
        }
      );
    })
    .then((sub) => {
      if (cancelled) {
        sub?.remove();
      } else {
        subscription = sub;
      }
    })
    .catch(() => null);

  return () => {
    cancelled = true;
    subscription?.remove();
  };
}

export async function sampleLocationUpdate(
  mode: LocationMode,
  base: { latitude: number; longitude: number },
  stepIndex: number
): Promise<SampleCoordinate> {
  if (mode === 'REAL_GPS') {
    return getLiveCurrentPosition();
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
