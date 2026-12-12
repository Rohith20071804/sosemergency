import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  setDoc,
} from 'firebase/firestore';
import { COORDINATION_CONFIG, isFirebaseConfigured } from '../../constants/config';
import type {
  Incident,
  ResponderAction,
  SOSAlert,
  UserProfile,
} from '../../types/models';
import { estimateTravelEtaSeconds, haversineDistanceMeters } from '../../utils/geo';
import { getFirebaseServices } from '../firebase/config';
import { recordUniqueNotification } from '../notification/notificationService';

const SIM_ALERTS_KEY = '@sosemergency/sim_alerts_v1';
const SIM_INCIDENTS_KEY = '@sosemergency/sim_incidents_v1';
const SIM_ACTIONS_KEY = '@sosemergency/sim_responder_actions_v1';

export interface GroupingRules {
  radiusMeters: number;
  windowSeconds: number;
}

export const DEFAULT_GROUPING_RULES: GroupingRules = {
  radiusMeters: COORDINATION_CONFIG.incidentRadiusMeters,
  windowSeconds: COORDINATION_CONFIG.incidentWindowSeconds,
};

async function loadSimAlerts(): Promise<SOSAlert[]> {
  const raw = await AsyncStorage.getItem(SIM_ALERTS_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as SOSAlert[];
  } catch {
    return [];
  }
}

async function saveSimAlerts(alerts: SOSAlert[]): Promise<void> {
  await AsyncStorage.setItem(SIM_ALERTS_KEY, JSON.stringify(alerts));
}

async function loadSimIncidents(): Promise<Incident[]> {
  const raw = await AsyncStorage.getItem(SIM_INCIDENTS_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as Incident[];
  } catch {
    return [];
  }
}

async function saveSimIncidents(incidents: Incident[]): Promise<void> {
  await AsyncStorage.setItem(SIM_INCIDENTS_KEY, JSON.stringify(incidents));
}

async function loadSimActions(): Promise<ResponderAction[]> {
  const raw = await AsyncStorage.getItem(SIM_ACTIONS_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as ResponderAction[];
  } catch {
    return [];
  }
}

async function saveSimActions(actions: ResponderAction[]): Promise<void> {
  await AsyncStorage.setItem(SIM_ACTIONS_KEY, JSON.stringify(actions));
}

let simGroupingMutex: Promise<unknown> = Promise.resolve();

function computeRepresentativePoint(alerts: SOSAlert[]): { latitude: number; longitude: number } | null {
  const withCoords = alerts.filter(
    (a) => a.latitude !== null && a.longitude !== null && a.status !== 'CANCELLED'
  );
  if (withCoords.length === 0) return null;
  const lat = withCoords.reduce((acc, a) => acc + (a.latitude ?? 0), 0) / withCoords.length;
  const lng = withCoords.reduce((acc, a) => acc + (a.longitude ?? 0), 0) / withCoords.length;
  return {
    latitude: Number(lat.toFixed(6)),
    longitude: Number(lng.toFixed(6)),
  };
}

/**
 * Multi-user anchor-based incident grouping:
 * Matches against the incident's anchor alert ONLY (prevents chain drift).
 * Preserves every individual SOSAlert record.
 */
export async function assignAlertToIncident(
  alert: SOSAlert,
  rules: GroupingRules = DEFAULT_GROUPING_RULES
): Promise<Incident> {
  const run = async (): Promise<Incident> => {
    const now = Date.now();
    if (alert.latitude === null || alert.longitude === null) {
      throw new Error('Alert coordinates are required before incident grouping.');
    }

    if (isFirebaseConfigured()) {
      const { db } = getFirebaseServices();
      const incSnap = await getDocs(collection(db, 'incidents'));
      const openIncidents = incSnap.docs
        .map((d) => d.data() as Incident)
        .filter((i) => i.incidentStatus === 'ACTIVE')
        .sort((a, b) => a.createdAt - b.createdAt || a.incidentId.localeCompare(b.incidentId));

      let matched: Incident | undefined;
      for (const inc of openIncidents) {
        const dtSeconds = Math.abs(alert.timestamp - inc.anchorTimestamp) / 1000;
        if (dtSeconds > rules.windowSeconds) continue;
        const distMeters = haversineDistanceMeters(
          inc.anchorLatitude,
          inc.anchorLongitude,
          alert.latitude,
          alert.longitude
        );
        if (distMeters <= rules.radiusMeters) {
          matched = inc;
          break;
        }
      }

      if (!matched) {
        const incId = `inc_${now}_${Math.random().toString(36).slice(2, 7)}`;
        const created: Incident = {
          incidentId: incId,
          anchorAlertId: alert.alertId,
          anchorLatitude: alert.latitude,
          anchorLongitude: alert.longitude,
          anchorTimestamp: alert.timestamp,
          representativeLatitude: alert.latitude,
          representativeLongitude: alert.longitude,
          memberAlertIds: [alert.alertId],
          totalUsers: 1,
          createdAt: now,
          updatedAt: now,
          incidentStatus: 'ACTIVE',
        };
        await runTransaction(db, async (tx) => {
          tx.set(doc(db, 'incidents', incId), created);
          tx.set(doc(db, 'sosAlerts', alert.alertId), { ...alert, incidentId: incId });
        });
        return created;
      }

      const targetRef = doc(db, 'incidents', matched.incidentId);
      const updatedInc = await runTransaction(db, async (tx) => {
        const latestIncSnap = await tx.get(targetRef);
        const currentInc = (latestIncSnap.data() as Incident) ?? matched;
        const memberSet = Array.from(new Set([...currentInc.memberAlertIds, alert.alertId]));
        const memberAlertsSnap = await Promise.all(
          memberSet.map((id) => tx.get(doc(db, 'sosAlerts', id)))
        );
        const memberAlerts = memberAlertsSnap
          .filter((s) => s.exists())
          .map((s) => s.data() as SOSAlert);
        if (!memberAlerts.some((m) => m.alertId === alert.alertId)) {
          memberAlerts.push(alert);
        }
        const rep = computeRepresentativePoint(memberAlerts);
        const nextInc: Incident = {
          ...currentInc,
          memberAlertIds: memberSet,
          totalUsers: memberSet.length,
          representativeLatitude: rep?.latitude ?? currentInc.representativeLatitude,
          representativeLongitude: rep?.longitude ?? currentInc.representativeLongitude,
          updatedAt: now,
        };
        tx.set(targetRef, nextInc);
        tx.set(doc(db, 'sosAlerts', alert.alertId), {
          ...alert,
          incidentId: nextInc.incidentId,
        });
        return nextInc;
      });
      return updatedInc;
    }

    const alerts = await loadSimAlerts();
    const incidents = await loadSimIncidents();

    const storedAlert = alerts.find((a) => a.alertId === alert.alertId) ?? alert;
    if (storedAlert.incidentId) {
      const existingInc = incidents.find((i) => i.incidentId === storedAlert.incidentId);
      if (existingInc) return existingInc;
    }

    const openIncidents = incidents
      .filter((i) => i.incidentStatus === 'ACTIVE')
      .sort((a, b) => a.createdAt - b.createdAt || a.incidentId.localeCompare(b.incidentId));

    let matchedIdx = -1;
    for (let i = 0; i < openIncidents.length; i += 1) {
      const inc = openIncidents[i];
      const dtSeconds = Math.abs(storedAlert.timestamp - inc.anchorTimestamp) / 1000;
      if (dtSeconds > rules.windowSeconds) continue;
      const distMeters = haversineDistanceMeters(
        inc.anchorLatitude,
        inc.anchorLongitude,
        alert.latitude,
        alert.longitude
      );
      if (distMeters <= rules.radiusMeters) {
        matchedIdx = incidents.findIndex((x) => x.incidentId === inc.incidentId);
        break;
      }
    }

    let resultIncident: Incident;
    if (matchedIdx === -1) {
      const incId = `inc_${now}_${Math.random().toString(36).slice(2, 7)}`;
      resultIncident = {
        incidentId: incId,
        anchorAlertId: storedAlert.alertId,
        anchorLatitude: alert.latitude,
        anchorLongitude: alert.longitude,
        anchorTimestamp: storedAlert.timestamp,
        representativeLatitude: alert.latitude,
        representativeLongitude: alert.longitude,
        memberAlertIds: [storedAlert.alertId],
        totalUsers: 1,
        createdAt: now,
        updatedAt: now,
        incidentStatus: 'ACTIVE',
      };
      incidents.unshift(resultIncident);
    } else {
      const target = incidents[matchedIdx];
      const memberIds = Array.from(new Set([...target.memberAlertIds, storedAlert.alertId]));
      const memberAlerts = alerts.filter((a) => memberIds.includes(a.alertId));
      if (!memberAlerts.some((a) => a.alertId === storedAlert.alertId)) {
        memberAlerts.push(storedAlert);
      }
      const rep = computeRepresentativePoint(memberAlerts);
      resultIncident = {
        ...target,
        memberAlertIds: memberIds,
        totalUsers: memberIds.length,
        representativeLatitude: rep?.latitude ?? target.representativeLatitude,
        representativeLongitude: rep?.longitude ?? target.representativeLongitude,
        updatedAt: now,
      };
      incidents[matchedIdx] = resultIncident;
    }

    const updatedAlerts = alerts.some((a) => a.alertId === storedAlert.alertId)
      ? alerts.map((a) =>
          a.alertId === storedAlert.alertId
            ? { ...a, incidentId: resultIncident.incidentId }
            : a
        )
      : [{ ...storedAlert, incidentId: resultIncident.incidentId }, ...alerts];

    await saveSimAlerts(updatedAlerts);
    await saveSimIncidents(incidents);
    return resultIncident;
  };

  const nextTask = simGroupingMutex.then(run, run);
  simGroupingMutex = nextTask;
  return nextTask;
}

export async function refreshIncidentStatusAfterAlertChange(incidentId: string | null): Promise<void> {
  if (!incidentId) return;
  const now = Date.now();

  if (isFirebaseConfigured()) {
    const { db } = getFirebaseServices();
    const incRef = doc(db, 'incidents', incidentId);
    const incSnap = await getDoc(incRef);
    if (!incSnap.exists()) return;
    const inc = incSnap.data() as Incident;
    const memberSnaps = await Promise.all(
      inc.memberAlertIds.map((id) => getDoc(doc(db, 'sosAlerts', id)))
    );
    const members = memberSnaps.filter((s) => s.exists()).map((s) => s.data() as SOSAlert);
    const allClosed = members.every((m) => m.status === 'RESOLVED' || m.status === 'CANCELLED');
    const rep = computeRepresentativePoint(members);
    await setDoc(incRef, {
      ...inc,
      incidentStatus: allClosed ? 'RESOLVED' : 'ACTIVE',
      representativeLatitude: rep?.latitude ?? inc.representativeLatitude,
      representativeLongitude: rep?.longitude ?? inc.representativeLongitude,
      updatedAt: now,
    });
    return;
  }

  const [alerts, incidents] = await Promise.all([loadSimAlerts(), loadSimIncidents()]);
  const idx = incidents.findIndex((i) => i.incidentId === incidentId);
  if (idx === -1) return;
  const inc = incidents[idx];
  const members = alerts.filter((a) => inc.memberAlertIds.includes(a.alertId));
  const allClosed = members.every((m) => m.status === 'RESOLVED' || m.status === 'CANCELLED');
  const rep = computeRepresentativePoint(members);
  incidents[idx] = {
    ...inc,
    incidentStatus: allClosed ? 'RESOLVED' : 'ACTIVE',
    representativeLatitude: rep?.latitude ?? inc.representativeLatitude,
    representativeLongitude: rep?.longitude ?? inc.representativeLongitude,
    updatedAt: now,
  };
  await saveSimIncidents(incidents);
}

export async function listIncidentsWithAlerts(
  includeResolved = false
): Promise<{ incident: Incident; alerts: SOSAlert[] }[]> {
  let incidents: Incident[];
  let alerts: SOSAlert[];

  if (isFirebaseConfigured()) {
    const { db } = getFirebaseServices();
    const [incSnap, alertSnap] = await Promise.all([
      getDocs(collection(db, 'incidents')),
      getDocs(collection(db, 'sosAlerts')),
    ]);
    incidents = incSnap.docs.map((d) => d.data() as Incident);
    alerts = alertSnap.docs.map((d) => d.data() as SOSAlert);
  } else {
    [incidents, alerts] = await Promise.all([loadSimIncidents(), loadSimAlerts()]);
  }

  return incidents
    .filter((inc) => includeResolved || inc.incidentStatus === 'ACTIVE')
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((incident) => ({
      incident,
      alerts: alerts.filter((a) => incident.memberAlertIds.includes(a.alertId)),
    }));
}

export async function listAuthorizedResponderAlerts(
  responder: UserProfile,
  allUsers: UserProfile[],
  includeResolved = false
): Promise<SOSAlert[]> {
  if (responder.role !== 'RESPONDER') {
    throw new Error('Only Responder accounts can inspect responder alerts.');
  }

  let alerts: SOSAlert[];
  if (isFirebaseConfigured()) {
    const { db } = getFirebaseServices();
    const snap = await getDocs(collection(db, 'sosAlerts'));
    alerts = snap.docs.map((d) => d.data() as SOSAlert);
  } else {
    alerts = await loadSimAlerts();
  }

  const userMap = new Map(allUsers.map((u) => [u.uid, u]));
  return alerts.filter((alert) => {
    if (alert.status === 'PENDING' || alert.status === 'CANCELLED') return false;
    if (!includeResolved && alert.status === 'RESOLVED') return false;
    const owner = userMap.get(alert.userId);
    if (!owner) return false;
    const link = owner.trustedContacts.find(
      (c) => c.contactId === responder.uid || c.email.toLowerCase() === responder.email.toLowerCase()
    );
    if (!link) return false;
    if (link.priority === 'PRIMARY') return true;
    return link.priority === 'SECONDARY' && alert.escalated;
  });
}

export async function recordResponderAction(input: {
  alertId: string;
  responder: UserProfile;
  status: 'ACKNOWLEDGED' | 'EN_ROUTE' | 'RESOLVED';
  responderLatitude?: number;
  responderLongitude?: number;
}): Promise<{ alert: SOSAlert; action: ResponderAction }> {
  if (input.responder.role !== 'RESPONDER') {
    throw new Error('Only Responders can update emergency response status.');
  }
  const now = Date.now();

  let targetAlert: SOSAlert | null = null;
  if (isFirebaseConfigured()) {
    const { db } = getFirebaseServices();
    const snap = await getDoc(doc(db, 'sosAlerts', input.alertId));
    targetAlert = snap.exists() ? (snap.data() as SOSAlert) : null;
  } else {
    const alerts = await loadSimAlerts();
    targetAlert = alerts.find((a) => a.alertId === input.alertId) ?? null;
  }

  if (!targetAlert) throw new Error('SOS alert not found.');
  if (targetAlert.status === 'CANCELLED' || targetAlert.status === 'PENDING') {
    throw new Error('Cannot update a PENDING or CANCELLED alert.');
  }

  let distanceMeters: number | null = null;
  let etaSeconds: number | null = null;
  if (
    targetAlert.latitude !== null &&
    targetAlert.longitude !== null &&
    input.responderLatitude !== undefined &&
    input.responderLongitude !== undefined
  ) {
    distanceMeters = Number(
      haversineDistanceMeters(
        input.responderLatitude,
        input.responderLongitude,
        targetAlert.latitude,
        targetAlert.longitude
      ).toFixed(1)
    );
    etaSeconds = estimateTravelEtaSeconds(
      distanceMeters,
      COORDINATION_CONFIG.assumedResponderSpeedMps
    );
  }

  const updatedAlert: SOSAlert = {
    ...targetAlert,
    status: input.status,
    acknowledgedBy: targetAlert.acknowledgedBy ?? input.responder.uid,
    resolvedAt: input.status === 'RESOLVED' ? now : targetAlert.resolvedAt,
    sharingStopped: input.status === 'RESOLVED' ? true : targetAlert.sharingStopped,
  };

  const action: ResponderAction = {
    actionId: `act_${now}_${Math.random().toString(36).slice(2, 6)}`,
    alertId: targetAlert.alertId,
    responderId: input.responder.uid,
    status: input.status,
    timestamp: now,
    distanceMeters,
    etaSeconds,
    etaIsEstimate: true,
  };

  if (isFirebaseConfigured()) {
    const { db } = getFirebaseServices();
    await setDoc(doc(db, 'sosAlerts', updatedAlert.alertId), updatedAlert);
    await setDoc(doc(db, 'responderActions', action.actionId), action);
  } else {
    const alerts = await loadSimAlerts();
    await saveSimAlerts(
      alerts.map((a) => (a.alertId === updatedAlert.alertId ? updatedAlert : a))
    );
    const actions = await loadSimActions();
    await saveSimActions([action, ...actions]);
  }

  await refreshIncidentStatusAfterAlertChange(updatedAlert.incidentId);
  await recordUniqueNotification({
    recipientUid: updatedAlert.userId,
    dedupeKey: `status_${updatedAlert.alertId}_${input.status}`,
    kind: 'RESPONDER_STATUS',
    message: `${input.responder.name} marked your SOS as ${input.status} (SIMULATION).`,
  });

  return { alert: updatedAlert, action };
}

export async function runEscalationSweep(
  timeoutSeconds = COORDINATION_CONFIG.escalationTimeoutSeconds,
  nowMs = Date.now(),
  allUsers: UserProfile[] = []
): Promise<SOSAlert[]> {
  let alerts: SOSAlert[];
  if (isFirebaseConfigured()) {
    const { db } = getFirebaseServices();
    const snap = await getDocs(collection(db, 'sosAlerts'));
    alerts = snap.docs.map((d) => d.data() as SOSAlert);
  } else {
    alerts = await loadSimAlerts();
  }

  const escalatedAlerts: SOSAlert[] = [];
  const nextAlerts = [...alerts];

  for (let i = 0; i < nextAlerts.length; i += 1) {
    const a = nextAlerts[i];
    if (a.status !== 'ACTIVE' || a.escalated) continue;
    const elapsedSeconds = (nowMs - a.timestamp) / 1000;
    if (elapsedSeconds < timeoutSeconds) continue;

    const updated: SOSAlert = { ...a, escalated: true, escalatedAt: nowMs };
    nextAlerts[i] = updated;
    escalatedAlerts.push(updated);

    if (isFirebaseConfigured()) {
      const { db } = getFirebaseServices();
      await setDoc(doc(db, 'sosAlerts', updated.alertId), updated);
    }

    const owner = allUsers.find((u) => u.uid === updated.userId);
    const secondaries = owner?.trustedContacts.filter((c) => c.priority === 'SECONDARY') ?? [];
    for (const sec of secondaries) {
      await recordUniqueNotification({
        recipientUid: sec.contactId,
        dedupeKey: `esc_${updated.alertId}_${sec.contactId}`,
        kind: 'ESCALATION',
        message: `ESCALATED SOS for ${owner?.name ?? updated.userId}: primary responders timed out (SIMULATION).`,
      });
    }
  }

  if (!isFirebaseConfigured() && escalatedAlerts.length > 0) {
    await saveSimAlerts(nextAlerts);
  }

  return escalatedAlerts;
}

export async function listResponderActionsForAlert(alertId: string): Promise<ResponderAction[]> {
  if (isFirebaseConfigured()) {
    const { db } = getFirebaseServices();
    const snap = await getDocs(collection(db, 'responderActions'));
    return snap.docs
      .map((d) => d.data() as ResponderAction)
      .filter((a) => a.alertId === alertId)
      .sort((a, b) => b.timestamp - a.timestamp);
  }
  const actions = await loadSimActions();
  return actions.filter((a) => a.alertId === alertId).sort((a, b) => b.timestamp - a.timestamp);
}
