import AsyncStorage from '@react-native-async-storage/async-storage';

const SIM_NOTIFICATIONS_KEY = '@sosemergency/sim_notifications_v1';

export interface SimNotificationItem {
  id: string;
  recipientUid: string;
  dedupeKey: string;
  kind: 'SOS_ALERT' | 'INCIDENT_UPDATE' | 'ESCALATION' | 'RESPONDER_STATUS';
  message: string;
  createdAt: number;
  isSimulated: true;
}

async function loadAll(): Promise<SimNotificationItem[]> {
  const raw = await AsyncStorage.getItem(SIM_NOTIFICATIONS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as SimNotificationItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function recordUniqueNotification(input: {
  recipientUid: string;
  dedupeKey: string;
  kind: SimNotificationItem['kind'];
  message: string;
  updateInPlace?: boolean;
}): Promise<SimNotificationItem> {
  const items = await loadAll();
  const idx = items.findIndex((i) => i.dedupeKey === input.dedupeKey);
  if (idx >= 0) {
    if (!input.updateInPlace) {
      return items[idx];
    }
    const updated: SimNotificationItem = {
      ...items[idx],
      kind: input.kind,
      message: input.message,
      createdAt: Date.now(),
    };
    items[idx] = updated;
    await AsyncStorage.setItem(SIM_NOTIFICATIONS_KEY, JSON.stringify(items));
    return updated;
  }

  const created: SimNotificationItem = {
    id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    recipientUid: input.recipientUid,
    dedupeKey: input.dedupeKey,
    kind: input.kind,
    message: input.message,
    createdAt: Date.now(),
    isSimulated: true,
  };
  await AsyncStorage.setItem(SIM_NOTIFICATIONS_KEY, JSON.stringify([created, ...items]));
  return created;
}

export async function listNotificationsForUser(recipientUid: string): Promise<SimNotificationItem[]> {
  const items = await loadAll();
  return items
    .filter((i) => i.recipientUid === recipientUid)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function listAllNotifications(): Promise<SimNotificationItem[]> {
  const items = await loadAll();
  return items.sort((a, b) => b.createdAt - a.createdAt);
}
