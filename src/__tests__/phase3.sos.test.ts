import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  activatePendingSOS,
  getActiveSOSForUser,
  getUserAlertHistory,
  resolveSOSAlert,
  stopSharingForSOS,
  triggerSOSAlert,
} from '../services/sos/sosService';
import type { UserProfile } from '../types/models';

const DEMO_USER: UserProfile = {
  uid: 'u_test_1',
  name: 'Asha Test',
  email: 'asha@test.local',
  role: 'USER',
  createdAt: 1700000000000,
  trustedContacts: [],
};

const DEMO_RESPONDER: UserProfile = {
  uid: 'r_test_1',
  name: 'Priya Responder',
  email: 'priya@test.local',
  role: 'RESPONDER',
  createdAt: 1700000000000,
  trustedContacts: [],
};

describe('Phase 3: User dashboard & SOS functionality', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('prevents duplicate SOS records from double-taps and enforces one open alert per user', async () => {
    const a1 = await triggerSOSAlert({
      user: DEMO_USER,
      idempotencyKey: 'key-1',
      latitude: 15.3941,
      longitude: 75.1189,
      batteryPercentage: 84,
      batterySimulated: true,
      isSimulatedLocation: true,
    });
    const a1Repeat = await triggerSOSAlert({
      user: DEMO_USER,
      idempotencyKey: 'key-1',
      latitude: 15.3941,
      longitude: 75.1189,
      batteryPercentage: 84,
      batterySimulated: true,
      isSimulatedLocation: true,
    });
    const a2DifferentKeyWhileOpen = await triggerSOSAlert({
      user: DEMO_USER,
      idempotencyKey: 'key-2',
      latitude: 15.3942,
      longitude: 75.119,
      batteryPercentage: 84,
      batterySimulated: true,
      isSimulatedLocation: true,
    });

    expect(a1Repeat.alertId).toBe(a1.alertId);
    expect(a2DifferentKeyWhileOpen.alertId).toBe(a1.alertId);
    expect((await getUserAlertHistory(DEMO_USER.uid)).length).toBe(1);
  });

  it('forbids responders from triggering SOS alerts and supports stop-sharing and resolution', async () => {
    await expect(
      triggerSOSAlert({
        user: DEMO_RESPONDER,
        idempotencyKey: 'resp-cannot',
        latitude: 15.3941,
        longitude: 75.1189,
        batteryPercentage: 90,
        batterySimulated: false,
        isSimulatedLocation: true,
      })
    ).rejects.toThrow(/Only Normal User/i);

    const pending = await triggerSOSAlert({
      user: DEMO_USER,
      idempotencyKey: 'key-active-1',
      latitude: 15.3941,
      longitude: 75.1189,
      batteryPercentage: 75,
      batterySimulated: false,
      isSimulatedLocation: true,
    });
    const active = await activatePendingSOS(pending.alertId, DEMO_USER.uid);
    expect(active.status).toBe('ACTIVE');

    const stopped = await stopSharingForSOS(active.alertId, DEMO_USER.uid);
    expect(stopped.sharingStopped).toBe(true);

    const resolved = await resolveSOSAlert(active.alertId, DEMO_USER.uid);
    expect(resolved.status).toBe('RESOLVED');
    expect(resolved.resolvedAt).not.toBeNull();
    expect(await getActiveSOSForUser(DEMO_USER.uid)).toBeNull();
  });
});
