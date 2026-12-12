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
  DepartmentAlertMemberSummary,
  DepartmentEmergencyCategory,
  DepartmentNotification,
  DepartmentRecord,
  DepartmentResponseRecord,
  DepartmentResponseStatus,
  DepartmentType,
  EmergencyCategory,
  SOSAlert,
  UserProfile,
} from '../../types/models';
import { departmentForRole } from '../../utils/validation';
import { getFirebaseServices } from '../firebase/config';
import { recordUniqueNotification } from '../notification/notificationService';
import { OFFICIAL_DEPARTMENT_ADAPTERS } from './adapters';

const SIM_DEPARTMENTS_KEY = '@sosemergency/sim_departments_v1';
const SIM_DEPT_NOTIFICATIONS_KEY = '@sosemergency/sim_dept_notifications_v1';
const SIM_DEPT_RESPONSES_KEY = '@sosemergency/sim_dept_responses_v1';

export const DEPARTMENT_RESPONSE_SEQUENCE: DepartmentResponseStatus[] = [
  'Alert Received',
  'Acknowledged',
  'Response Team Assigned',
  'Team En Route',
  'Assistance Provided',
  'Resolved',
];

export const DEPARTMENT_EMERGENCY_CATEGORIES: {
  category: DepartmentEmergencyCategory;
  departments: DepartmentType[];
  shortLabel: string;
}[] = [
  { category: 'Personal Safety / Assault', departments: ['POLICE'], shortLabel: 'Safety / Assault' },
  { category: 'Fire Accident', departments: ['FIRE'], shortLabel: 'Fire Accident' },
  { category: 'Road Accident', departments: ['POLICE', 'FIRE'], shortLabel: 'Road Accident' },
  { category: 'Medical Emergency', departments: ['MEDICAL'], shortLabel: 'Medical' },
  { category: 'Harassment', departments: ['POLICE'], shortLabel: 'Harassment' },
  {
    category: 'Multiple Emergencies',
    departments: ['POLICE', 'FIRE', 'MEDICAL'],
    shortLabel: 'Multiple',
  },
  { category: 'Other Emergency', departments: [], shortLabel: 'Other' },
];

export const DEFAULT_SIMULATED_DEPARTMENTS: DepartmentRecord[] = [
  {
    departmentId: 'dept_police',
    departmentName: 'Police Department (Simulated)',
    departmentType: 'POLICE',
    testAccountIds: ['sim_dept_police'],
    activeStatus: true,
  },
  {
    departmentId: 'dept_fire',
    departmentName: 'Fire Department (Simulated)',
    departmentType: 'FIRE',
    testAccountIds: ['sim_dept_fire'],
    activeStatus: true,
  },
  {
    departmentId: 'dept_medical',
    departmentName: 'Medical / Ambulance Department (Simulated)',
    departmentType: 'MEDICAL',
    testAccountIds: ['sim_dept_medical'],
    activeStatus: true,
  },
];

export function resolveDepartmentsForCategories(input: {
  categories?: EmergencyCategory[];
  primaryCategory?: EmergencyCategory;
  explicitDepartments?: DepartmentType[];
}): DepartmentType[] {
  const depts = new Set<DepartmentType>();
  const cats =
    input.categories && input.categories.length > 0
      ? input.categories
      : input.primaryCategory
        ? [input.primaryCategory]
        : (['Personal Safety / Assault'] as EmergencyCategory[]);

  for (const cat of cats) {
    switch (cat) {
      case 'Personal Safety / Assault':
      case 'Harassment':
        depts.add('POLICE');
        break;
      case 'Fire Accident':
      case 'Fire':
        depts.add('FIRE');
        break;
      case 'Road Accident':
      case 'Accident':
        depts.add('POLICE');
        depts.add('FIRE');
        break;
      case 'Medical Emergency':
      case 'Medical':
        depts.add('MEDICAL');
        break;
      case 'Multiple Emergencies':
        if (input.explicitDepartments && input.explicitDepartments.length > 0) {
          input.explicitDepartments.forEach((d) => depts.add(d));
        } else {
          depts.add('POLICE');
          depts.add('FIRE');
          depts.add('MEDICAL');
        }
        break;
      case 'Other Emergency':
      case 'General':
      default:
        if (input.explicitDepartments && input.explicitDepartments.length > 0) {
          input.explicitDepartments.forEach((d) => depts.add(d));
        } else {
          depts.add('POLICE');
        }
        break;
    }
  }

  if (input.explicitDepartments && input.explicitDepartments.length > 0) {
    input.explicitDepartments.forEach((d) => depts.add(d));
  }

  return Array.from(depts);
}

function buildLocationLink(lat: number | null, lon: number | null): string | null {
  if (lat === null || lon === null) return null;
  return `https://maps.google.com/?q=${lat.toFixed(6)},${lon.toFixed(6)}`;
}

async function loadSimDepartments(): Promise<DepartmentRecord[]> {
  const raw = await AsyncStorage.getItem(SIM_DEPARTMENTS_KEY);
  if (!raw) {
    await AsyncStorage.setItem(SIM_DEPARTMENTS_KEY, JSON.stringify(DEFAULT_SIMULATED_DEPARTMENTS));
    return DEFAULT_SIMULATED_DEPARTMENTS;
  }
  try {
    const parsed = JSON.parse(raw) as DepartmentRecord[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_SIMULATED_DEPARTMENTS;
  } catch {
    return DEFAULT_SIMULATED_DEPARTMENTS;
  }
}

async function loadSimDeptNotifications(): Promise<DepartmentNotification[]> {
  const raw = await AsyncStorage.getItem(SIM_DEPT_NOTIFICATIONS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as DepartmentNotification[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveSimDeptNotifications(items: DepartmentNotification[]): Promise<void> {
  await AsyncStorage.setItem(SIM_DEPT_NOTIFICATIONS_KEY, JSON.stringify(items));
}

async function loadSimDeptResponses(): Promise<DepartmentResponseRecord[]> {
  const raw = await AsyncStorage.getItem(SIM_DEPT_RESPONSES_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as DepartmentResponseRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveSimDeptResponses(items: DepartmentResponseRecord[]): Promise<void> {
  await AsyncStorage.setItem(SIM_DEPT_RESPONSES_KEY, JSON.stringify(items));
}

function redactForClosedOrStopped(n: DepartmentNotification, actor: UserProfile): DepartmentNotification {
  if (actor.role === 'USER' && (n.userId === actor.uid || n.memberAlerts.some((m) => m.userId === actor.uid))) {
    return n;
  }
  const hasVisibleLiveLocation =
    n.responseStatus !== 'Resolved' &&
    n.memberAlerts.some((m) => !m.sharingStopped && m.status !== 'RESOLVED' && m.status !== 'CANCELLED');

  const maskedMembers: DepartmentAlertMemberSummary[] = n.memberAlerts.map((m) => {
    const canSeeMemberLoc = !m.sharingStopped && m.status !== 'RESOLVED' && m.status !== 'CANCELLED' && n.responseStatus !== 'Resolved';
    return {
      ...m,
      latitude: canSeeMemberLoc ? m.latitude : null,
      longitude: canSeeMemberLoc ? m.longitude : null,
      contactEmail: canSeeMemberLoc ? m.contactEmail : undefined,
    };
  });

  if (hasVisibleLiveLocation) {
    const activeMember = maskedMembers.find((m) => m.latitude !== null && m.longitude !== null);
    return {
      ...n,
      memberAlerts: maskedMembers,
      latitude: activeMember?.latitude ?? n.latitude,
      longitude: activeMember?.longitude ?? n.longitude,
      locationLink: activeMember
        ? buildLocationLink(activeMember.latitude, activeMember.longitude)
        : null,
    };
  }

  return {
    ...n,
    memberAlerts: maskedMembers,
    latitude: null,
    longitude: null,
    locationLink: null,
    contactDetails: null,
  };
}

function canActorViewNotification(actor: UserProfile, n: DepartmentNotification): boolean {
  if (actor.role === 'ADMIN') return true;
  const dept = departmentForRole(actor.role);
  if (dept !== null) return n.departmentType === dept;
  if (actor.role === 'USER') {
    return n.userId === actor.uid || n.memberAlerts.some((m) => m.userId === actor.uid);
  }
  return false;
}

/**
 * Simulated Department Notification Service for HackIgnite PS04.
 * Routes category alerts ONLY to simulated test department collections/accounts.
 * Keeps official Police/Fire/Medical adapters disabled & unconfigured.
 */
export class SimulatedDepartmentNotificationService {
  async ensureSimulatedDepartments(): Promise<DepartmentRecord[]> {
    if (isFirebaseConfigured()) {
      const { db } = getFirebaseServices();
      await Promise.all(
        DEFAULT_SIMULATED_DEPARTMENTS.map((dept) =>
          setDoc(doc(db, 'departments', dept.departmentId), dept, { merge: true })
        )
      );
      return DEFAULT_SIMULATED_DEPARTMENTS;
    }
    return loadSimDepartments();
  }

  async dispatchDepartmentNotifications(input: {
    alert: SOSAlert;
    ownerProfile?: UserProfile;
    incidentId: string;
  }): Promise<DepartmentNotification[]> {
    const { alert, ownerProfile, incidentId } = input;
    const departments = await this.ensureSimulatedDepartments();
    const targetTypes = resolveDepartmentsForCategories({
      categories: alert.categories,
      primaryCategory: alert.category,
      explicitDepartments: alert.targetDepartments,
    });

    const categoriesLabel =
      alert.categories && alert.categories.length > 0
        ? alert.categories.join(', ')
        : alert.category ?? 'Personal Safety / Assault';
    const categoriesList =
      alert.categories && alert.categories.length > 0
        ? alert.categories.map(String)
        : [String(alert.category ?? 'Personal Safety / Assault')];

    const ownerName = ownerProfile?.name ?? alert.userId;
    const contactAllowed = !alert.sharingStopped && alert.status !== 'RESOLVED';
    const memberSummary: DepartmentAlertMemberSummary = {
      alertId: alert.alertId,
      userId: alert.userId,
      userName: ownerName,
      status: alert.status,
      latitude: contactAllowed ? alert.latitude : null,
      longitude: contactAllowed ? alert.longitude : null,
      batteryPercentage: alert.batteryPercentage,
      sharingStopped: alert.sharingStopped,
      contactEmail: contactAllowed ? ownerProfile?.email : undefined,
    };

    const results: DepartmentNotification[] = [];
    const now = Date.now();

    for (const deptType of targetTypes) {
      const dept = departments.find((d) => d.departmentType === deptType && d.activeStatus);
      if (!dept) continue;

      // Verify official external adapter remains strictly disabled & unconfigured during simulation
      const adapter = OFFICIAL_DEPARTMENT_ADAPTERS[deptType];
      if (adapter.enabled || adapter.configured) {
        throw new Error(`${adapter.adapterName} must remain disabled in prototype mode.`);
      }

      const notificationId = `deptnotif_${incidentId}_${dept.departmentId}`;

      if (isFirebaseConfigured()) {
        const { db } = getFirebaseServices();
        const ref = doc(db, 'departmentNotifications', notificationId);
        const saved = await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (snap.exists()) {
            const existing = snap.data() as DepartmentNotification;
            const mergedMembers = existing.memberAlerts.some((m) => m.alertId === alert.alertId)
              ? existing.memberAlerts.map((m) => (m.alertId === alert.alertId ? memberSummary : m))
              : [...existing.memberAlerts, memberSummary];
            const mergedCats = Array.from(new Set([...existing.emergencyCategories, ...categoriesList]));
            const updated: DepartmentNotification = {
              ...existing,
              memberAlerts: mergedMembers,
              emergencyCategories: mergedCats,
              emergencyCategory: mergedCats.join(', '),
              updatedAt: now,
            };
            tx.set(ref, updated);
            return updated;
          }
          const created: DepartmentNotification = {
            notificationId,
            incidentId,
            alertId: alert.alertId,
            departmentId: dept.departmentId,
            departmentType: dept.departmentType,
            emergencyCategory: categoriesLabel,
            emergencyCategories: categoriesList,
            emergencyDescription: alert.note?.trim() || `${categoriesLabel} emergency alert`,
            userId: alert.userId,
            userName: ownerName,
            memberAlerts: [memberSummary],
            latitude: contactAllowed ? alert.latitude : null,
            longitude: contactAllowed ? alert.longitude : null,
            locationLink: contactAllowed ? buildLocationLink(alert.latitude, alert.longitude) : null,
            batteryPercentage: alert.batteryPercentage,
            contactDetails: contactAllowed ? ownerProfile?.email ?? null : null,
            notificationStatus: 'DELIVERED',
            acknowledgedAt: null,
            responderId: null,
            responderName: null,
            responseStatus: 'Alert Received',
            createdAt: now,
            updatedAt: now,
            isSimulated: true,
          };
          tx.set(ref, created);
          return created;
        });
        results.push(saved);
      } else {
        const all = await loadSimDeptNotifications();
        const idx = all.findIndex((n) => n.notificationId === notificationId);
        if (idx >= 0) {
          const existing = all[idx];
          const mergedMembers = existing.memberAlerts.some((m) => m.alertId === alert.alertId)
            ? existing.memberAlerts.map((m) => (m.alertId === alert.alertId ? memberSummary : m))
            : [...existing.memberAlerts, memberSummary];
          const mergedCats = Array.from(new Set([...existing.emergencyCategories, ...categoriesList]));
          const updated: DepartmentNotification = {
            ...existing,
            memberAlerts: mergedMembers,
            emergencyCategories: mergedCats,
            emergencyCategory: mergedCats.join(', '),
            updatedAt: now,
          };
          all[idx] = updated;
          await saveSimDeptNotifications(all);
          results.push(updated);
        } else {
          const created: DepartmentNotification = {
            notificationId,
            incidentId,
            alertId: alert.alertId,
            departmentId: dept.departmentId,
            departmentType: dept.departmentType,
            emergencyCategory: categoriesLabel,
            emergencyCategories: categoriesList,
            emergencyDescription: alert.note?.trim() || `${categoriesLabel} emergency alert`,
            userId: alert.userId,
            userName: ownerName,
            memberAlerts: [memberSummary],
            latitude: contactAllowed ? alert.latitude : null,
            longitude: contactAllowed ? alert.longitude : null,
            locationLink: contactAllowed ? buildLocationLink(alert.latitude, alert.longitude) : null,
            batteryPercentage: alert.batteryPercentage,
            contactDetails: contactAllowed ? ownerProfile?.email ?? null : null,
            notificationStatus: 'DELIVERED',
            acknowledgedAt: null,
            responderId: null,
            responderName: null,
            responseStatus: 'Alert Received',
            createdAt: now,
            updatedAt: now,
            isSimulated: true,
          };
          await saveSimDeptNotifications([created, ...all]);
          results.push(created);
        }
      }

      // Notify each simulated test account assigned to this department (deduped per incident + account)
      for (const accountId of dept.testAccountIds) {
        await recordUniqueNotification({
          recipientUid: accountId,
          dedupeKey: `dept_${incidentId}_${dept.departmentId}_${accountId}`,
          kind: 'SOS_ALERT',
          updateInPlace: true,
          message: `[SIMULATION] ${dept.departmentName} alert for ${categoriesLabel} (Incident ${incidentId}).`,
        });
      }
    }

    return results;
  }

  async listNotificationsForActor(actor: UserProfile): Promise<DepartmentNotification[]> {
    let items: DepartmentNotification[];
    if (isFirebaseConfigured()) {
      const { db } = getFirebaseServices();
      const dept = departmentForRole(actor.role);
      const col = collection(db, 'departmentNotifications');
      const snap = dept
        ? await getDocs(query(col, where('departmentType', '==', dept)))
        : await getDocs(col);
      items = snap.docs.map((d) => d.data() as DepartmentNotification);
    } else {
      items = await loadSimDeptNotifications();
    }

    return items
      .filter((n) => canActorViewNotification(actor, n))
      .map((n) => redactForClosedOrStopped(n, actor))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async getNotificationById(notificationId: string, actor: UserProfile): Promise<DepartmentNotification> {
    let found: DepartmentNotification | null = null;
    if (isFirebaseConfigured()) {
      const { db } = getFirebaseServices();
      const snap = await getDoc(doc(db, 'departmentNotifications', notificationId));
      found = snap.exists() ? (snap.data() as DepartmentNotification) : null;
    } else {
      const all = await loadSimDeptNotifications();
      found = all.find((n) => n.notificationId === notificationId) ?? null;
    }

    if (!found || !canActorViewNotification(actor, found)) {
      throw new Error('Unauthorized: access to this department notification is denied.');
    }
    return redactForClosedOrStopped(found, actor);
  }

  async updateResponseStatus(input: {
    notificationId: string;
    responder: UserProfile;
    responseStatus: DepartmentResponseStatus;
    notes?: string;
  }): Promise<DepartmentNotification> {
    const { notificationId, responder, responseStatus, notes = '' } = input;
    const now = Date.now();
    const actorDept = departmentForRole(responder.role);

    if (responder.role !== 'ADMIN' && actorDept === null) {
      throw new Error('Unauthorized: only authorized department accounts can update department response status.');
    }

    let updatedNotification: DepartmentNotification;

    if (isFirebaseConfigured()) {
      const { db } = getFirebaseServices();
      const ref = doc(db, 'departmentNotifications', notificationId);
      updatedNotification = await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('Department notification not found.');
        const current = snap.data() as DepartmentNotification;
        if (responder.role !== 'ADMIN' && current.departmentType !== actorDept) {
          throw new Error(
            `Unauthorized: ${responder.role} cannot modify ${current.departmentType} notification status.`
          );
        }
        const ackAt =
          current.acknowledgedAt ??
          (responseStatus !== 'Alert Received' ? now : null);
        const next: DepartmentNotification = {
          ...current,
          responseStatus,
          acknowledgedAt: ackAt,
          responderId: responder.uid,
          responderName: responder.name,
          responseNotes: notes.trim() || current.responseNotes,
          updatedAt: now,
        };
        tx.set(ref, next);
        return next;
      });

      const responseRecord: DepartmentResponseRecord = {
        responseId: `deptresp_${now}_${Math.random().toString(36).slice(2, 7)}`,
        notificationId,
        incidentId: updatedNotification.incidentId,
        departmentId: updatedNotification.departmentId,
        departmentType: updatedNotification.departmentType,
        responderId: responder.uid,
        responderName: responder.name,
        responseStatus,
        timestamp: now,
        notes: notes.trim(),
        isSimulated: true,
      };
      await setDoc(doc(db, 'departmentResponses', responseRecord.responseId), responseRecord);
    } else {
      const all = await loadSimDeptNotifications();
      const idx = all.findIndex((n) => n.notificationId === notificationId);
      if (idx === -1) throw new Error('Department notification not found.');
      const current = all[idx];
      if (responder.role !== 'ADMIN' && current.departmentType !== actorDept) {
        throw new Error(
          `Unauthorized: ${responder.role} cannot modify ${current.departmentType} notification status.`
        );
      }
      const ackAt =
        current.acknowledgedAt ??
        (responseStatus !== 'Alert Received' ? now : null);
      updatedNotification = {
        ...current,
        responseStatus,
        acknowledgedAt: ackAt,
        responderId: responder.uid,
        responderName: responder.name,
        responseNotes: notes.trim() || current.responseNotes,
        updatedAt: now,
      };
      all[idx] = updatedNotification;
      await saveSimDeptNotifications(all);

      const responses = await loadSimDeptResponses();
      const responseRecord: DepartmentResponseRecord = {
        responseId: `deptresp_${now}_${Math.random().toString(36).slice(2, 7)}`,
        notificationId,
        incidentId: updatedNotification.incidentId,
        departmentId: updatedNotification.departmentId,
        departmentType: updatedNotification.departmentType,
        responderId: responder.uid,
        responderName: responder.name,
        responseStatus,
        timestamp: now,
        notes: notes.trim(),
        isSimulated: true,
      };
      await saveSimDeptResponses([responseRecord, ...responses]);
    }

    return redactForClosedOrStopped(updatedNotification, responder);
  }

  async syncAlertUpdate(alert: SOSAlert): Promise<void> {
    if (!alert.incidentId) return;
    const now = Date.now();
    const maskedLoc = alert.sharingStopped || alert.status === 'RESOLVED' || alert.status === 'CANCELLED';

    if (isFirebaseConfigured()) {
      const { db } = getFirebaseServices();
      const q = query(collection(db, 'departmentNotifications'), where('incidentId', '==', alert.incidentId));
      const snap = await getDocs(q);
      for (const d of snap.docs) {
        const current = d.data() as DepartmentNotification;
        const memberAlerts = current.memberAlerts.map((m) =>
          m.alertId === alert.alertId
            ? {
                ...m,
                status: alert.status,
                sharingStopped: alert.sharingStopped,
                latitude: maskedLoc ? null : alert.latitude,
                longitude: maskedLoc ? null : alert.longitude,
                batteryPercentage: alert.batteryPercentage,
              }
            : m
        );
        await setDoc(doc(db, 'departmentNotifications', current.notificationId), {
          ...current,
          memberAlerts,
          updatedAt: now,
        });
      }
      return;
    }

    const all = await loadSimDeptNotifications();
    let changed = false;
    const updated = all.map((n) => {
      if (n.incidentId !== alert.incidentId) return n;
      changed = true;
      const memberAlerts = n.memberAlerts.map((m) =>
        m.alertId === alert.alertId
          ? {
              ...m,
              status: alert.status,
              sharingStopped: alert.sharingStopped,
              latitude: maskedLoc ? null : alert.latitude,
              longitude: maskedLoc ? null : alert.longitude,
              batteryPercentage: alert.batteryPercentage,
            }
          : m
      );
      return { ...n, memberAlerts, updatedAt: now };
    });
    if (changed) {
      await saveSimDeptNotifications(updated);
    }
  }

  async listResponsesForNotification(
    notificationId: string,
    actor: UserProfile
  ): Promise<DepartmentResponseRecord[]> {
    // Authorization check first
    await this.getNotificationById(notificationId, actor);

    let items: DepartmentResponseRecord[];
    if (isFirebaseConfigured()) {
      const { db } = getFirebaseServices();
      const q = query(collection(db, 'departmentResponses'), where('notificationId', '==', notificationId));
      const snap = await getDocs(q);
      items = snap.docs.map((d) => d.data() as DepartmentResponseRecord);
    } else {
      const all = await loadSimDeptResponses();
      items = all.filter((r) => r.notificationId === notificationId);
    }
    return items.sort((a, b) => b.timestamp - a.timestamp);
  }
}

export const simulatedDepartmentNotificationService = new SimulatedDepartmentNotificationService();
