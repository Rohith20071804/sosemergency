import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  where,
} from 'firebase/firestore';
import { isFirebaseConfigured } from '../../constants/config';
import type {
  DepartmentType,
  EmergencyCategory,
  SOSAlert,
  SOSStatus,
  UserProfile,
} from '../../types/models';
import { simulatedDepartmentNotificationService } from '../department/departmentNotificationService';
import { getFirebaseServices } from '../firebase/config';
import {
  assignAlertToIncident,
  refreshIncidentStatusAfterAlertChange,
} from '../incident/incidentService';
import { recordUniqueNotification } from '../notification/notificationService';

const SIM_ALERTS_KEY = '@sosemergency/sim_alerts_v1';

export const OPEN_SOS_STATUSES: SOSStatus[] = ['PENDING', 'ACTIVE', 'ACKNOWLEDGED', 'EN_ROUTE'];

export interface TriggerSOSInput {
  user: UserProfile;
  idempotencyKey: string;
  latitude: number | null;
  longitude: number | null;
  batteryPercentage: number | null;
  batterySimulated: boolean;
  isSimulatedLocation: boolean;
  initialStatus?: 'PENDING' | 'ACTIVE';
  note?: string;
  category?: EmergencyCategory;
  categories?: EmergencyCategory[];
  targetDepartments?: DepartmentType[];
}

async function loadSimAlerts(): Promise<SOSAlert[]> {
  const raw = await AsyncStorage.getItem(SIM_ALERTS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as SOSAlert[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveSimAlerts(alerts: SOSAlert[]): Promise<void> {
  await AsyncStorage.setItem(SIM_ALERTS_KEY, JSON.stringify(alerts));
}

const activeTapLocks = new Set<string>();

export async function triggerSOSAlert(input: TriggerSOSInput): Promise<SOSAlert> {
  if (input.user.role !== 'USER') {
    throw new Error('Only Normal User accounts can trigger an SOS alert.');
  }
  if (!input.idempotencyKey.trim()) {
    throw new Error('Idempotency key is required.');
  }
  if (activeTapLocks.has(input.user.uid)) {
    const existing = await getActiveSOSForUser(input.user.uid);
    if (existing) return existing;
    throw new Error('An SOS trigger is already in progress.');
  }

  activeTapLocks.add(input.user.uid);
  try {
    const now = Date.now();

    if (isFirebaseConfigured()) {
      const { db } = getFirebaseServices();
      const q = query(
        collection(db, 'sosAlerts'),
        where('userId', '==', input.user.uid)
      );
      const snap = await getDocs(q);
      const userAlerts = snap.docs.map((d) => d.data() as SOSAlert);

      const byKey = userAlerts.find((a) => a.idempotencyKey === input.idempotencyKey);
      if (byKey) return byKey;

      const openExisting = userAlerts.find((a) => OPEN_SOS_STATUSES.includes(a.status));
      if (openExisting) return openExisting;

      const alertId = `sos_${now}_${Math.random().toString(36).slice(2, 7)}`;
      const alert: SOSAlert = {
        alertId,
        userId: input.user.uid,
        incidentId: null,
        idempotencyKey: input.idempotencyKey,
        latitude: input.latitude,
        longitude: input.longitude,
        batteryPercentage: input.batteryPercentage,
        batterySimulated: input.batterySimulated,
        isSimulatedLocation: input.isSimulatedLocation,
        sharingStopped: false,
        note: input.note,
        category: input.category ?? input.categories?.[0] ?? 'Personal Safety / Assault',
        categories: input.categories && input.categories.length > 0 ? input.categories : undefined,
        targetDepartments:
          input.targetDepartments && input.targetDepartments.length > 0
            ? input.targetDepartments
            : undefined,
        timestamp: now,
        status: input.initialStatus ?? 'PENDING',
        acknowledgedBy: null,
        escalated: false,
        escalatedAt: null,
        createdAt: now,
        resolvedAt: null,
        cancelledAt: null,
      };
      await setDoc(doc(db, 'sosAlerts', alertId), alert);
      return alert;
    }

    const alerts = await loadSimAlerts();
    const byKey = alerts.find(
      (a) => a.userId === input.user.uid && a.idempotencyKey === input.idempotencyKey
    );
    if (byKey) return byKey;

    const openExisting = alerts.find(
      (a) => a.userId === input.user.uid && OPEN_SOS_STATUSES.includes(a.status)
    );
    if (openExisting) return openExisting;

    const alertId = `sos_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const alert: SOSAlert = {
      alertId,
      userId: input.user.uid,
      incidentId: null,
      idempotencyKey: input.idempotencyKey,
      latitude: input.latitude,
      longitude: input.longitude,
      batteryPercentage: input.batteryPercentage,
      batterySimulated: input.batterySimulated,
      isSimulatedLocation: input.isSimulatedLocation,
      sharingStopped: false,
      note: input.note,
      category: input.category ?? input.categories?.[0] ?? 'Personal Safety / Assault',
      categories: input.categories && input.categories.length > 0 ? input.categories : undefined,
      targetDepartments:
        input.targetDepartments && input.targetDepartments.length > 0
          ? input.targetDepartments
          : undefined,
      timestamp: now,
      status: input.initialStatus ?? 'PENDING',
      acknowledgedBy: null,
      escalated: false,
      escalatedAt: null,
      createdAt: now,
      resolvedAt: null,
      cancelledAt: null,
    };
    await saveSimAlerts([alert, ...alerts]);
    return alert;
  } finally {
    activeTapLocks.delete(input.user.uid);
  }
}

export async function activatePendingSOS(
  alertId: string,
  ownerUid: string,
  ownerProfile?: UserProfile
): Promise<SOSAlert> {
  const now = Date.now();
  let activated: SOSAlert;

  if (isFirebaseConfigured()) {
    const { db } = getFirebaseServices();
    const ref = doc(db, 'sosAlerts', alertId);
    activated = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('SOS alert not found.');
      const alert = snap.data() as SOSAlert;
      if (alert.userId !== ownerUid) throw new Error('Not authorized to activate this alert.');
      if (alert.status === 'CANCELLED') {
        throw new Error('Alert was cancelled before activation.');
      }
      if (alert.status !== 'PENDING') return alert;
      const updated: SOSAlert = { ...alert, status: 'ACTIVE', timestamp: now };
      tx.set(ref, updated);
      return updated;
    });
  } else {
    const alerts = await loadSimAlerts();
    const idx = alerts.findIndex((a) => a.alertId === alertId);
    if (idx === -1) throw new Error('SOS alert not found.');
    const alert = alerts[idx];
    if (alert.userId !== ownerUid) throw new Error('Not authorized to activate this alert.');
    if (alert.status === 'CANCELLED') {
      throw new Error('Alert was cancelled before activation.');
    }
    if (alert.status !== 'PENDING') return alert;
    activated = { ...alert, status: 'ACTIVE', timestamp: now };
    alerts[idx] = activated;
    await saveSimAlerts(alerts);
  }

  let incidentIdForDept = `inc_nogps_${activated.alertId}`;
  if (activated.latitude !== null && activated.longitude !== null) {
    const incident = await assignAlertToIncident(activated);
    activated = { ...activated, incidentId: incident.incidentId };
    incidentIdForDept = incident.incidentId;

    const primaryContacts =
      ownerProfile?.trustedContacts.filter((c) => c.priority === 'PRIMARY') ?? [];
    for (const c of primaryContacts) {
      await recordUniqueNotification({
        recipientUid: c.contactId,
        dedupeKey: `inc_${incident.incidentId}_${c.contactId}`,
        kind: incident.totalUsers > 1 ? 'INCIDENT_UPDATE' : 'SOS_ALERT',
        updateInPlace: true,
        message: `Incident ${incident.incidentId}: ${incident.totalUsers} user alert(s) active (SIMULATION).`,
      });
    }
  }

  await simulatedDepartmentNotificationService.dispatchDepartmentNotifications({
    alert: activated,
    ownerProfile,
    incidentId: incidentIdForDept,
  });

  return activated;
}

export async function cancelPendingSOS(alertId: string, ownerUid: string): Promise<SOSAlert> {
  const now = Date.now();
  if (isFirebaseConfigured()) {
    const { db } = getFirebaseServices();
    const ref = doc(db, 'sosAlerts', alertId);
    return runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('SOS alert not found.');
      const alert = snap.data() as SOSAlert;
      if (alert.userId !== ownerUid) throw new Error('Only the SOS owner can cancel.');
      if (alert.status !== 'PENDING') {
        throw new Error('SOS can only be cancelled during the countdown window.');
      }
      const updated: SOSAlert = {
        ...alert,
        status: 'CANCELLED',
        cancelledAt: now,
        sharingStopped: true,
      };
      tx.set(ref, updated);
      return updated;
    });
  }

  const alerts = await loadSimAlerts();
  const idx = alerts.findIndex((a) => a.alertId === alertId);
  if (idx === -1) throw new Error('SOS alert not found.');
  const alert = alerts[idx];
  if (alert.userId !== ownerUid) throw new Error('Only the SOS owner can cancel.');
  if (alert.status !== 'PENDING') {
    throw new Error('SOS can only be cancelled during the countdown window.');
  }
  const updated: SOSAlert = {
    ...alert,
    status: 'CANCELLED',
    cancelledAt: now,
    sharingStopped: true,
  };
  alerts[idx] = updated;
  await saveSimAlerts(alerts);
  return updated;
}

export async function resolveSOSAlert(alertId: string, ownerUid: string): Promise<SOSAlert> {
  const now = Date.now();
  if (isFirebaseConfigured()) {
    const { db } = getFirebaseServices();
    const ref = doc(db, 'sosAlerts', alertId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('SOS alert not found.');
    const alert = snap.data() as SOSAlert;
    if (alert.userId !== ownerUid) throw new Error('Not authorized to resolve this SOS.');
    if (alert.status === 'CANCELLED') throw new Error('Cancelled SOS cannot be resolved.');
    const updated: SOSAlert = {
      ...alert,
      status: 'RESOLVED',
      resolvedAt: now,
      sharingStopped: true,
    };
    await setDoc(ref, updated);
    await refreshIncidentStatusAfterAlertChange(updated.incidentId);
    await simulatedDepartmentNotificationService.syncAlertUpdate(updated);
    return updated;
  }

  const alerts = await loadSimAlerts();
  const idx = alerts.findIndex((a) => a.alertId === alertId);
  if (idx === -1) throw new Error('SOS alert not found.');
  const alert = alerts[idx];
  if (alert.userId !== ownerUid) throw new Error('Not authorized to resolve this SOS.');
  if (alert.status === 'CANCELLED') throw new Error('Cancelled SOS cannot be resolved.');
  const updated: SOSAlert = {
    ...alert,
    status: 'RESOLVED',
    resolvedAt: now,
    sharingStopped: true,
  };
  alerts[idx] = updated;
  await saveSimAlerts(alerts);
  await refreshIncidentStatusAfterAlertChange(updated.incidentId);
  await simulatedDepartmentNotificationService.syncAlertUpdate(updated);
  return updated;
}

export async function stopSharingForSOS(alertId: string, ownerUid: string): Promise<SOSAlert> {
  if (isFirebaseConfigured()) {
    const { db } = getFirebaseServices();
    const ref = doc(db, 'sosAlerts', alertId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('SOS alert not found.');
    const alert = snap.data() as SOSAlert;
    if (alert.userId !== ownerUid) throw new Error('Only the SOS owner can stop sharing.');
    const updated: SOSAlert = { ...alert, sharingStopped: true };
    await setDoc(ref, updated);
    await simulatedDepartmentNotificationService.syncAlertUpdate(updated);
    return updated;
  }

  const alerts = await loadSimAlerts();
  const idx = alerts.findIndex((a) => a.alertId === alertId);
  if (idx === -1) throw new Error('SOS alert not found.');
  const alert = alerts[idx];
  if (alert.userId !== ownerUid) throw new Error('Only the SOS owner can stop sharing.');
  const updated: SOSAlert = { ...alert, sharingStopped: true };
  alerts[idx] = updated;
  await saveSimAlerts(alerts);
  await simulatedDepartmentNotificationService.syncAlertUpdate(updated);
  return updated;
}

export async function getActiveSOSForUser(userId: string): Promise<SOSAlert | null> {
  if (isFirebaseConfigured()) {
    const { db } = getFirebaseServices();
    const q = query(collection(db, 'sosAlerts'), where('userId', '==', userId));
    const snap = await getDocs(q);
    const alerts = snap.docs.map((d) => d.data() as SOSAlert);
    return alerts.find((a) => OPEN_SOS_STATUSES.includes(a.status)) ?? null;
  }

  const alerts = await loadSimAlerts();
  return (
    alerts.find((a) => a.userId === userId && OPEN_SOS_STATUSES.includes(a.status)) ?? null
  );
}

export async function getUserAlertHistory(userId: string): Promise<SOSAlert[]> {
  if (isFirebaseConfigured()) {
    const { db } = getFirebaseServices();
    const q = query(collection(db, 'sosAlerts'), where('userId', '==', userId));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SOSAlert)
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  const alerts = await loadSimAlerts();
  return alerts
    .filter((a) => a.userId === userId)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function getSOSAlertById(alertId: string): Promise<SOSAlert | null> {
  if (isFirebaseConfigured()) {
    const { db } = getFirebaseServices();
    const snap = await getDoc(doc(db, 'sosAlerts', alertId));
    return snap.exists() ? (snap.data() as SOSAlert) : null;
  }
  const alerts = await loadSimAlerts();
  return alerts.find((a) => a.alertId === alertId) ?? null;
}
