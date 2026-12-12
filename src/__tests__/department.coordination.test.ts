import AsyncStorage from '@react-native-async-storage/async-storage';
import { OFFICIAL_DEPARTMENT_ADAPTERS } from '../services/department/adapters';
import {
  resolveDepartmentsForCategories,
  simulatedDepartmentNotificationService,
} from '../services/department/departmentNotificationService';
import { listNotificationsForUser } from '../services/notification/notificationService';
import {
  activatePendingSOS,
  cancelPendingSOS,
  resolveSOSAlert,
  stopSharingForSOS,
  triggerSOSAlert,
} from '../services/sos/sosService';
import type { UserProfile } from '../types/models';

const USER_ASHA: UserProfile = {
  uid: 'sim_user_asha',
  name: 'Asha',
  email: 'asha@sos.sim',
  role: 'USER',
  createdAt: 1700000000000,
  trustedContacts: [],
};

const USER_ROHAN: UserProfile = {
  uid: 'sim_user_rohan',
  name: 'Rohan',
  email: 'rohan@sos.sim',
  role: 'USER',
  createdAt: 1700000001000,
  trustedContacts: [],
};

const POLICE: UserProfile = {
  uid: 'sim_dept_police',
  name: 'Inspector Arjun',
  email: 'police@sos.sim',
  role: 'POLICE_RESPONDER',
  createdAt: 1700000004000,
  trustedContacts: [],
};

const FIRE: UserProfile = {
  uid: 'sim_dept_fire',
  name: 'Chief Meera',
  email: 'fire@sos.sim',
  role: 'FIRE_RESPONDER',
  createdAt: 1700000005000,
  trustedContacts: [],
};

const MEDICAL: UserProfile = {
  uid: 'sim_dept_medical',
  name: 'Dr. Kavya',
  email: 'medical@sos.sim',
  role: 'MEDICAL_RESPONDER',
  createdAt: 1700000006000,
  trustedContacts: [],
};

describe('Department SOS Notification & Coordination System', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  test('Scenario 1: Personal Safety emergency routes only to Police; cancel during countdown sends nothing', async () => {
    const cancelledPending = await triggerSOSAlert({
      user: USER_ASHA,
      idempotencyKey: 'dept_cancel_1',
      latitude: 15.3647,
      longitude: 75.124,
      batteryPercentage: 80,
      batterySimulated: true,
      isSimulatedLocation: true,
      initialStatus: 'PENDING',
      category: 'Personal Safety / Assault',
    });
    await cancelPendingSOS(cancelledPending.alertId, USER_ASHA.uid);
    expect(await simulatedDepartmentNotificationService.listNotificationsForActor(POLICE)).toHaveLength(0);

    const pending = await triggerSOSAlert({
      user: USER_ASHA,
      idempotencyKey: 'dept_police_1',
      latitude: 15.3647,
      longitude: 75.124,
      batteryPercentage: 78,
      batterySimulated: true,
      isSimulatedLocation: true,
      initialStatus: 'PENDING',
      category: 'Personal Safety / Assault',
      note: 'Followed near main gate',
    });
    await activatePendingSOS(pending.alertId, USER_ASHA.uid, USER_ASHA);

    const policeInbox = await simulatedDepartmentNotificationService.listNotificationsForActor(POLICE);
    const fireInbox = await simulatedDepartmentNotificationService.listNotificationsForActor(FIRE);
    const medicalInbox = await simulatedDepartmentNotificationService.listNotificationsForActor(MEDICAL);

    expect(policeInbox).toHaveLength(1);
    expect(policeInbox[0].departmentType).toBe('POLICE');
    expect(policeInbox[0].responseStatus).toBe('Alert Received');
    expect(fireInbox).toHaveLength(0);
    expect(medicalInbox).toHaveLength(0);
  });

  test('Category mapping covers Fire, Road Accident (Police + Fire), Medical, Multi-category, and Other', () => {
    expect(resolveDepartmentsForCategories({ primaryCategory: 'Fire Accident' })).toEqual(['FIRE']);
    expect(resolveDepartmentsForCategories({ primaryCategory: 'Road Accident' })).toEqual(['POLICE', 'FIRE']);
    expect(resolveDepartmentsForCategories({ primaryCategory: 'Medical Emergency' })).toEqual(['MEDICAL']);
    expect(resolveDepartmentsForCategories({ primaryCategory: 'Harassment' })).toEqual(['POLICE']);
    expect(resolveDepartmentsForCategories({ primaryCategory: 'Multiple Emergencies' })).toEqual([
      'POLICE',
      'FIRE',
      'MEDICAL',
    ]);
    expect(
      resolveDepartmentsForCategories({
        primaryCategory: 'Other Emergency',
        explicitDepartments: ['FIRE', 'MEDICAL'],
      })
    ).toEqual(['FIRE', 'MEDICAL']);
  });

  test('Road Accident maintains independent Police vs Fire response statuses and audit log', async () => {
    const pending = await triggerSOSAlert({
      user: USER_ASHA,
      idempotencyKey: 'road_acc_1',
      latitude: 15.3647,
      longitude: 75.124,
      batteryPercentage: 65,
      batterySimulated: true,
      isSimulatedLocation: true,
      initialStatus: 'PENDING',
      category: 'Road Accident',
      note: 'Highway collision with smoke',
    });
    await activatePendingSOS(pending.alertId, USER_ASHA.uid, USER_ASHA);

    const policeNotifs = await simulatedDepartmentNotificationService.listNotificationsForActor(POLICE);
    const fireNotifs = await simulatedDepartmentNotificationService.listNotificationsForActor(FIRE);
    expect(policeNotifs).toHaveLength(1);
    expect(fireNotifs).toHaveLength(1);

    await simulatedDepartmentNotificationService.updateResponseStatus({
      notificationId: policeNotifs[0].notificationId,
      responder: POLICE,
      responseStatus: 'Acknowledged',
      notes: 'Patrol unit notified',
    });
    await simulatedDepartmentNotificationService.updateResponseStatus({
      notificationId: fireNotifs[0].notificationId,
      responder: FIRE,
      responseStatus: 'Team En Route',
      notes: 'Rescue tender dispatched',
    });

    const userView = await simulatedDepartmentNotificationService.listNotificationsForActor(USER_ASHA);
    const policeView = userView.find((n) => n.departmentType === 'POLICE');
    const fireView = userView.find((n) => n.departmentType === 'FIRE');
    expect(policeView?.responseStatus).toBe('Acknowledged');
    expect(fireView?.responseStatus).toBe('Team En Route');
  });

  test('Multi-user incident grouping updates one department notification without duplicates and preserves individual alerts', async () => {
    const p1 = await triggerSOSAlert({
      user: USER_ASHA,
      idempotencyKey: 'grp_1',
      latitude: 15.3647,
      longitude: 75.124,
      batteryPercentage: 70,
      batterySimulated: true,
      isSimulatedLocation: true,
      initialStatus: 'PENDING',
      category: 'Fire Accident',
    });
    await activatePendingSOS(p1.alertId, USER_ASHA.uid, USER_ASHA);

    const p2 = await triggerSOSAlert({
      user: USER_ROHAN,
      idempotencyKey: 'grp_2',
      latitude: 15.3652,
      longitude: 75.1242,
      batteryPercentage: 60,
      batterySimulated: true,
      isSimulatedLocation: true,
      initialStatus: 'PENDING',
      category: 'Fire Accident',
    });
    await activatePendingSOS(p2.alertId, USER_ROHAN.uid, USER_ROHAN);

    const fireNotifs = await simulatedDepartmentNotificationService.listNotificationsForActor(FIRE);
    expect(fireNotifs).toHaveLength(1);
    expect(fireNotifs[0].memberAlerts).toHaveLength(2);
    expect(await listNotificationsForUser(FIRE.uid)).toHaveLength(1);

    await resolveSOSAlert(p1.alertId, USER_ASHA.uid);
    const afterPartialResolve = await simulatedDepartmentNotificationService.listNotificationsForActor(FIRE);
    expect(afterPartialResolve[0].memberAlerts.find((m) => m.alertId === p1.alertId)?.status).toBe('RESOLVED');
    expect(afterPartialResolve[0].memberAlerts.find((m) => m.alertId === p2.alertId)?.status).toBe('ACTIVE');
    expect(afterPartialResolve[0].latitude).not.toBeNull();
  });

  test('RBAC blocks cross-department updates, masks location after stop-sharing, and keeps official adapters disabled', async () => {
    const pending = await triggerSOSAlert({
      user: USER_ASHA,
      idempotencyKey: 'rbac_1',
      latitude: 15.3647,
      longitude: 75.124,
      batteryPercentage: 50,
      batterySimulated: true,
      isSimulatedLocation: true,
      initialStatus: 'PENDING',
      category: 'Personal Safety / Assault',
    });
    await activatePendingSOS(pending.alertId, USER_ASHA.uid, USER_ASHA);

    const policeNotifs = await simulatedDepartmentNotificationService.listNotificationsForActor(POLICE);
    await expect(
      simulatedDepartmentNotificationService.updateResponseStatus({
        notificationId: policeNotifs[0].notificationId,
        responder: FIRE,
        responseStatus: 'Acknowledged',
      })
    ).rejects.toThrow(/Unauthorized/i);

    await expect(
      simulatedDepartmentNotificationService.updateResponseStatus({
        notificationId: policeNotifs[0].notificationId,
        responder: USER_ASHA,
        responseStatus: 'Resolved',
      })
    ).rejects.toThrow(/Unauthorized/i);

    await stopSharingForSOS(pending.alertId, USER_ASHA.uid);
    const afterStop = await simulatedDepartmentNotificationService.listNotificationsForActor(POLICE);
    expect(afterStop[0].latitude).toBeNull();
    expect(afterStop[0].locationLink).toBeNull();
    expect(afterStop[0].contactDetails).toBeNull();

    for (const adapter of Object.values(OFFICIAL_DEPARTMENT_ADAPTERS)) {
      expect(adapter.enabled).toBe(false);
      expect(adapter.configured).toBe(false);
      await expect(
        adapter.dispatchOfficialAlert({
          notificationId: 'n1',
          incidentId: 'i1',
          departmentType: adapter.departmentType,
          emergencyCategory: 'Fire Accident',
          emergencyDescription: 'Sim test',
          timestamp: Date.now(),
        })
      ).rejects.toThrow(/disabled and unconfigured/i);
    }
  });
});
