import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  activatePendingSOS,
  cancelPendingSOS,
  getActiveSOSForUser,
  getSOSAlertById,
  triggerSOSAlert,
} from '../services/sos/sosService';
import type { UserProfile } from '../types/models';

const USER_A: UserProfile = {
  uid: 'u_countdown_a',
  name: 'Asha',
  email: 'asha@countdown.sim',
  role: 'USER',
  createdAt: 1700000000000,
  trustedContacts: [],
};

const USER_B: UserProfile = {
  uid: 'u_countdown_b',
  name: 'Rohan',
  email: 'rohan@countdown.sim',
  role: 'USER',
  createdAt: 1700000000000,
  trustedContacts: [],
};

describe('Phase 4: SOS countdown and cancellation', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('cancels a PENDING alert during countdown without activating or notifying responders', async () => {
    const pending = await triggerSOSAlert({
      user: USER_A,
      idempotencyKey: 'cancel-test-1',
      latitude: 15.3941,
      longitude: 75.1189,
      batteryPercentage: 88,
      batterySimulated: false,
      isSimulatedLocation: true,
      initialStatus: 'PENDING',
    });
    expect(pending.status).toBe('PENDING');

    const cancelled = await cancelPendingSOS(pending.alertId, USER_A.uid);
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.cancelledAt).not.toBeNull();
    expect(cancelled.sharingStopped).toBe(true);
    expect(await getActiveSOSForUser(USER_A.uid)).toBeNull();

    // Cancelled alert must never transition back to ACTIVE
    await expect(activatePendingSOS(pending.alertId, USER_A.uid)).rejects.toThrow(
      /cancelled before activation/i
    );
  });

  it('activates PENDING SOS after countdown and rejects late cancellation or foreign cancel', async () => {
    const pending = await triggerSOSAlert({
      user: USER_A,
      idempotencyKey: 'activate-test-1',
      latitude: 15.3941,
      longitude: 75.1189,
      batteryPercentage: 81,
      batterySimulated: true,
      isSimulatedLocation: true,
      initialStatus: 'PENDING',
    });

    // Unauthorized user cannot cancel someone else's pending SOS
    await expect(cancelPendingSOS(pending.alertId, USER_B.uid)).rejects.toThrow(
      /Only the SOS owner/i
    );

    const active = await activatePendingSOS(pending.alertId, USER_A.uid);
    expect(active.status).toBe('ACTIVE');

    // Cannot cancel once countdown expired and alert became ACTIVE
    await expect(cancelPendingSOS(active.alertId, USER_A.uid)).rejects.toThrow(
      /only be cancelled during the countdown window/i
    );

    const stored = await getSOSAlertById(active.alertId);
    expect(stored?.status).toBe('ACTIVE');
  });
});
