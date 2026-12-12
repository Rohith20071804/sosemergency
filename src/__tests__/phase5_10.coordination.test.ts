import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  assignAlertToIncident,
  listAuthorizedResponderAlerts,
  listIncidentsWithAlerts,
  recordResponderAction,
  runEscalationSweep,
} from '../services/incident/incidentService';
import {
  listLocationTrajectory,
  recordLocationUpdate,
} from '../services/location/locationService';
import { listNotificationsForUser } from '../services/notification/notificationService';
import {
  activatePendingSOS,
  resolveSOSAlert,
  stopSharingForSOS,
  triggerSOSAlert,
} from '../services/sos/sosService';
import {
  addOrUpdateTrustedContact,
  removeTrustedContact,
} from '../services/sos/trustedContactsService';
import type { SOSAlert, UserProfile } from '../types/models';
import { estimateTravelEtaSeconds, haversineDistanceMeters } from '../utils/geo';

const PRIYA: UserProfile = {
  uid: 'resp_priya',
  name: 'Priya',
  email: 'priya@sos.sim',
  role: 'RESPONDER',
  createdAt: 1700000000000,
  trustedContacts: [],
};

const VIKRAM: UserProfile = {
  uid: 'resp_vikram',
  name: 'Vikram',
  email: 'vikram@sos.sim',
  role: 'RESPONDER',
  createdAt: 1700000000000,
  trustedContacts: [],
};

const KABIR: UserProfile = {
  uid: 'resp_kabir',
  name: 'Kabir (Unrelated)',
  email: 'kabir@sos.sim',
  role: 'RESPONDER',
  createdAt: 1700000000000,
  trustedContacts: [],
};

function makeUser(uid: string, name: string, email: string): UserProfile {
  return {
    uid,
    name,
    email,
    role: 'USER',
    createdAt: 1700000000000,
    trustedContacts: [
      { contactId: PRIYA.uid, name: PRIYA.name, email: PRIYA.email, priority: 'PRIMARY', addedAt: 1700000000000 },
      { contactId: VIKRAM.uid, name: VIKRAM.name, email: VIKRAM.email, priority: 'SECONDARY', addedAt: 1700000000000 },
    ],
  };
}

describe('Phases 5-11: Contacts, Location Tracking, Multi-User Grouping, ETA & Escalation', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('manages primary/secondary trusted contacts and removes them cleanly', async () => {
    let user: UserProfile = {
      uid: 'u_tc',
      name: 'Asha',
      email: 'asha@tc.sim',
      role: 'USER',
      createdAt: 1700000000000,
      trustedContacts: [],
    };
    user = await addOrUpdateTrustedContact(user, {
      contactId: PRIYA.uid,
      name: PRIYA.name,
      email: PRIYA.email,
      priority: 'PRIMARY',
    });
    expect(user.trustedContacts.length).toBe(1);
    expect(user.trustedContacts[0].priority).toBe('PRIMARY');

    user = await addOrUpdateTrustedContact(user, {
      contactId: PRIYA.uid,
      name: PRIYA.name,
      email: PRIYA.email,
      priority: 'SECONDARY',
    });
    expect(user.trustedContacts.length).toBe(1);
    expect(user.trustedContacts[0].priority).toBe('SECONDARY');

    user = await removeTrustedContact(user, PRIYA.uid);
    expect(user.trustedContacts.length).toBe(0);
  });

  it('tracks GPS trajectory updates and blocks trajectory reads after stop-sharing', async () => {
    const u = makeUser('u_gps', 'Asha', 'asha@gps.sim');
    const pending = await triggerSOSAlert({
      user: u,
      idempotencyKey: 'gps-1',
      latitude: 12.9716,
      longitude: 77.5946,
      batteryPercentage: 80,
      batterySimulated: false,
      isSimulatedLocation: true,
    });
    const active = await activatePendingSOS(pending.alertId, u.uid, u);

    await recordLocationUpdate({
      alert: active,
      latitude: 12.9718,
      longitude: 77.5948,
      accuracyMeters: 10,
      batteryPercentage: 79,
      isSimulated: false,
    });
    const pts = await listLocationTrajectory(active.alertId, false);
    expect(pts.length).toBe(1);

    const stopped = await stopSharingForSOS(active.alertId, u.uid);
    expect(await listLocationTrajectory(stopped.alertId, stopped.sharingStopped)).toEqual([]);
  });

  it('groups nearby simultaneous SOS alerts (A,B,C), separates distant (D) and late (E), prevents chain drift & keeps independent resolution', async () => {
    const uA = makeUser('uA', 'User A', 'ua@test.sim');
    const uB = makeUser('uB', 'User B', 'ub@test.sim');
    const uC = makeUser('uC', 'User C', 'uc@test.sim');
    const uD = makeUser('uD', 'User D', 'ud@test.sim');
    const uE = makeUser('uE', 'User E', 'ue@test.sim');

    const baseTime = 1700000000000;
    const mkAlert = (alertId: string, userId: string, lat: number, lng: number, ts: number): SOSAlert => ({
      alertId,
      userId,
      incidentId: null,
      idempotencyKey: alertId,
      latitude: lat,
      longitude: lng,
      batteryPercentage: 80,
      batterySimulated: true,
      isSimulatedLocation: true,
      sharingStopped: false,
      timestamp: ts,
      status: 'ACTIVE',
      acknowledgedBy: null,
      escalated: false,
      escalatedAt: null,
      createdAt: ts,
      resolvedAt: null,
      cancelledAt: null,
    });

    // A, B, C within 500m & 5m -> 1 shared incident
    const incA = await assignAlertToIncident(mkAlert('a1', uA.uid, 12.9716, 77.5946, baseTime));
    const incB = await assignAlertToIncident(mkAlert('a2', uB.uid, 12.973, 77.595, baseTime + 60_000));
    const incC = await assignAlertToIncident(mkAlert('a3', uC.uid, 12.9705, 77.593, baseTime + 120_000));
    expect(incA.incidentId).toBe(incB.incidentId);
    expect(incA.incidentId).toBe(incC.incidentId);
    expect(incC.totalUsers).toBe(3);

    // D is > 3km away -> separate incident
    const incD = await assignAlertToIncident(mkAlert('a4', uD.uid, 13.0, 77.6, baseTime + 180_000));
    expect(incD.incidentId).not.toBe(incA.incidentId);

    // E is 6 minutes after anchor (> 300s window) -> separate incident
    const incE = await assignAlertToIncident(mkAlert('a5', uE.uid, 12.9717, 77.5947, baseTime + 360_000));
    expect(incE.incidentId).not.toBe(incA.incidentId);

    // Resolving User A keeps incident ACTIVE and User B/C active
    await resolveSOSAlert('a1', uA.uid);
    const activeIncidents = await listIncidentsWithAlerts(false);
    const cluster = activeIncidents.find((x) => x.incident.incidentId === incA.incidentId);
    expect(cluster?.incident.incidentStatus).toBe('ACTIVE');
    expect(cluster?.alerts.find((a) => a.alertId === 'a2')?.status).toBe('ACTIVE');

    // Responder action computes Haversine ETA & prevents unauthorized Kabir access
    const act = await recordResponderAction({
      alertId: 'a2',
      responder: PRIYA,
      status: 'ACKNOWLEDGED',
      responderLatitude: 12.9765,
      responderLongitude: 77.5992,
    });
    expect(act.action.etaIsEstimate).toBe(true);
    expect(act.action.distanceMeters).toBeCloseTo(
      haversineDistanceMeters(12.9765, 77.5992, 12.973, 77.595),
      0
    );
    expect(act.action.etaSeconds).toBe(estimateTravelEtaSeconds(act.action.distanceMeters ?? 0, 8.33));

    const kabirVisible = await listAuthorizedResponderAlerts(KABIR, [uA, uB, uC, uD, uE]);
    expect(kabirVisible).toEqual([]);

    // Secondary Vikram sees nothing before escalation, then sees unacknowledged 'a3' after escalation without duplicates
    expect(await listAuthorizedResponderAlerts(VIKRAM, [uA, uB, uC])).toEqual([]);
    await runEscalationSweep(30, baseTime + 160_000, [uA, uB, uC]);
    await runEscalationSweep(30, baseTime + 170_000, [uA, uB, uC]);

    const vikramVisible = await listAuthorizedResponderAlerts(VIKRAM, [uA, uB, uC]);
    expect(vikramVisible.map((a) => a.alertId)).toEqual(['a3']);
    const escNotifs = (await listNotificationsForUser(VIKRAM.uid)).filter(
      (n) => n.dedupeKey === `esc_a3_${VIKRAM.uid}`
    );
    expect(escNotifs.length).toBe(1);
  });
});
