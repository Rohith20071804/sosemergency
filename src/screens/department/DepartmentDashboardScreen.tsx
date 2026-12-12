import { useEffect, useState } from 'react';
import {
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { EmergencyMapView } from '../../components/EmergencyMapView';
import { QuickRoleBar } from '../../components/QuickRoleBar';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SimulationBanner } from '../../components/SimulationBanner';
import { getThemeColors, RADII, SPACING } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import type { DepartmentStackParamList } from '../../navigation/types';
import { OFFICIAL_DEPARTMENT_ADAPTERS } from '../../services/department/adapters';
import {
  DEPARTMENT_RESPONSE_SEQUENCE,
  simulatedDepartmentNotificationService,
} from '../../services/department/departmentNotificationService';
import type {
  DepartmentNotification,
  DepartmentResponseRecord,
  DepartmentResponseStatus,
  DepartmentType,
  SOSAlert,
} from '../../types/models';
import { departmentForRole } from '../../utils/validation';

type Props = NativeStackScreenProps<DepartmentStackParamList, 'DepartmentDashboard'>;

const DEPT_TITLES: Record<DepartmentType, string> = {
  POLICE: 'Police Department Dashboard',
  FIRE: 'Fire Department Dashboard',
  MEDICAL: 'Medical / Ambulance Dashboard',
};

const DEPT_COLORS: Record<DepartmentType, string> = {
  POLICE: '#3B82F6',
  FIRE: '#EF4444',
  MEDICAL: '#10B981',
};

export function DepartmentDashboardScreen({ navigation }: Props) {
  const palette = getThemeColors(useColorScheme());
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<DepartmentNotification[]>([]);
  const [tab, setTab] = useState<'ACTIVE' | 'HISTORY'>('ACTIVE');
  const [adminFilter, setAdminFilter] = useState<'ALL' | DepartmentType>('ALL');
  const [noteByNotif, setNoteByNotif] = useState<Record<string, string>>({});
  const [responsesByNotif, setResponsesByNotif] = useState<Record<string, DepartmentResponseRecord[]>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const actorDept = user ? departmentForRole(user.role) : null;

  useEffect(() => {
    if (!user) return;
    let active = true;
    const poll = () => {
      simulatedDepartmentNotificationService
        .listNotificationsForActor(user)
        .then((list) => {
          if (active) {
            setNotifications(list);
            setError(null);
          }
        })
        .catch((err) => {
          if (active) {
            setError(err instanceof Error ? err.message : 'Unable to load department alerts.');
          }
        });
    };
    poll();
    const timer = setInterval(poll, 2500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [user]);

  const handleStatusUpdate = async (
    notif: DepartmentNotification,
    nextStatus: DepartmentResponseStatus
  ) => {
    if (!user || busyId) return;
    setBusyId(notif.notificationId);
    setError(null);
    try {
      const updated = await simulatedDepartmentNotificationService.updateResponseStatus({
        notificationId: notif.notificationId,
        responder: user,
        responseStatus: nextStatus,
        notes: noteByNotif[notif.notificationId] ?? '',
      });
      setNotifications((prev) =>
        prev.map((item) => (item.notificationId === updated.notificationId ? updated : item))
      );
      const history = await simulatedDepartmentNotificationService.listResponsesForNotification(
        notif.notificationId,
        user
      );
      setResponsesByNotif((prev) => ({ ...prev, [notif.notificationId]: history }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update department status.');
    } finally {
      setBusyId(null);
    }
  };

  const toggleHistoryTrail = async (notificationId: string) => {
    if (!user) return;
    if (responsesByNotif[notificationId]) {
      setResponsesByNotif((prev) => {
        const next = { ...prev };
        delete next[notificationId];
        return next;
      });
      return;
    }
    try {
      const history = await simulatedDepartmentNotificationService.listResponsesForNotification(
        notificationId,
        user
      );
      setResponsesByNotif((prev) => ({ ...prev, [notificationId]: history }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load response audit log.');
    }
  };

  const roleFiltered =
    user?.role === 'ADMIN' && adminFilter !== 'ALL'
      ? notifications.filter((n) => n.departmentType === adminFilter)
      : notifications;

  const activeList = roleFiltered.filter((n) => n.responseStatus !== 'Resolved');
  const historyList = roleFiltered.filter((n) => n.responseStatus === 'Resolved');
  const shown = tab === 'ACTIVE' ? activeList : historyList;
  const incomingCount = activeList.filter((n) => n.responseStatus === 'Alert Received').length;

  const mapAlerts: SOSAlert[] = activeList.flatMap((n) =>
    n.memberAlerts
      .filter((m) => m.latitude !== null && m.longitude !== null && !m.sharingStopped)
      .map((m) => ({
        alertId: m.alertId,
        userId: m.userId,
        incidentId: n.incidentId,
        idempotencyKey: m.alertId,
        latitude: m.latitude,
        longitude: m.longitude,
        batteryPercentage: m.batteryPercentage,
        batterySimulated: true,
        isSimulatedLocation: true,
        sharingStopped: m.sharingStopped,
        category: n.emergencyCategory as SOSAlert['category'],
        timestamp: n.updatedAt,
        status: m.status,
        acknowledgedBy: n.responderName,
        escalated: false,
        escalatedAt: null,
        createdAt: n.createdAt,
        resolvedAt: null,
        cancelledAt: null,
      }))
  );

  const badgeColor = actorDept ? DEPT_COLORS[actorDept] : palette.responderBlue;

  return (
    <ScreenContainer>
      <SimulationBanner />
      <QuickRoleBar />

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: badgeColor }]}>
        <View style={styles.headerRow}>
          <Ionicons name="shield-checkmark" size={24} color={badgeColor} />
          <View style={styles.headerText}>
            <Text style={[styles.title, { color: palette.textPrimary }]}>
              {actorDept ? DEPT_TITLES[actorDept] : 'Department Operations Coordinator'}
            </Text>
            <Text style={[styles.subText, { color: palette.textSecondary }]}>
              Signed in: {user?.name} ({user?.role}) &bull; Simulated test account only
            </Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={[styles.statBox, { backgroundColor: palette.background, borderColor: palette.border }]}>
            <Text style={[styles.statNum, { color: palette.emergencyRed }]}>{incomingCount}</Text>
            <Text style={[styles.statLbl, { color: palette.textSecondary }]}>Incoming</Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: palette.background, borderColor: palette.border }]}>
            <Text style={[styles.statNum, { color: palette.amber }]}>{activeList.length}</Text>
            <Text style={[styles.statLbl, { color: palette.textSecondary }]}>Active Alerts</Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: palette.background, borderColor: palette.border }]}>
            <Text style={[styles.statNum, { color: palette.emerald }]}>{historyList.length}</Text>
            <Text style={[styles.statLbl, { color: palette.textSecondary }]}>Resolved</Text>
          </View>
        </View>

        {user?.role === 'ADMIN' && (
          <View style={styles.chipRow}>
            {(['ALL', 'POLICE', 'FIRE', 'MEDICAL'] as const).map((f) => (
              <Pressable
                key={f}
                onPress={() => setAdminFilter(f)}
                style={[
                  styles.filterChip,
                  {
                    borderColor: adminFilter === f ? palette.responderBlue : palette.border,
                    backgroundColor:
                      adminFilter === f ? palette.responderBlueSoft : palette.background,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: palette.textPrimary }]}>{f}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>

      {incomingCount > 0 && (
        <View
          style={[
            styles.alertBanner,
            { backgroundColor: palette.emergencyRedSoft, borderColor: palette.emergencyRed },
          ]}
        >
          <Ionicons name="notifications" size={22} color={palette.emergencyRed} />
          <Text style={[styles.bannerText, { color: palette.textPrimary }]}>
            INCOMING EMERGENCY ALERT: {incomingCount} unacknowledged{' '}
            {actorDept ?? 'department'} notification(s)
          </Text>
        </View>
      )}

      {error && (
        <View
          style={[
            styles.alertBanner,
            { backgroundColor: palette.amberSoft, borderColor: palette.amber },
          ]}
        >
          <Text style={[styles.bannerText, { color: palette.textPrimary }]}>{error}</Text>
        </View>
      )}

      {mapAlerts.length > 0 && (
        <EmergencyMapView
          alerts={mapAlerts}
          height={200}
          interactiveHint={`Active ${actorDept ?? 'Department'} incident map (${mapAlerts.length} live pin)`}
        />
      )}

      <View style={styles.tabRow}>
        <Pressable
          onPress={() => setTab('ACTIVE')}
          style={[
            styles.tabBtn,
            {
              backgroundColor: tab === 'ACTIVE' ? palette.responderBlueSoft : palette.surface,
              borderColor: tab === 'ACTIVE' ? palette.responderBlue : palette.border,
            },
          ]}
        >
          <Text style={[styles.tabText, { color: palette.textPrimary }]}>
            Active ({activeList.length})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setTab('HISTORY')}
          style={[
            styles.tabBtn,
            {
              backgroundColor: tab === 'HISTORY' ? palette.emeraldSoft : palette.surface,
              borderColor: tab === 'HISTORY' ? palette.emerald : palette.border,
            },
          ]}
        >
          <Text style={[styles.tabText, { color: palette.textPrimary }]}>
            History ({historyList.length})
          </Text>
        </Pressable>
      </View>

      {shown.length === 0 ? (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.subText, { color: palette.textSecondary }]}>
            {tab === 'ACTIVE'
              ? `No active notifications assigned to ${actorDept ?? 'this view'} yet.`
              : 'No resolved department alerts in history yet.'}
          </Text>
        </View>
      ) : (
        shown.map((notif) => {
          const isResolved = notif.responseStatus === 'Resolved';
          const statusColor =
            notif.responseStatus === 'Resolved'
              ? palette.emerald
              : notif.responseStatus === 'Alert Received'
                ? palette.emergencyRed
                : palette.amber;
          const canModify =
            user?.role === 'ADMIN' || (actorDept !== null && actorDept === notif.departmentType);
          const history = responsesByNotif[notif.notificationId];

          return (
            <View
              key={notif.notificationId}
              style={[styles.card, { backgroundColor: palette.surface, borderColor: statusColor }]}
            >
              <View style={styles.headerRow}>
                <View style={[styles.statusBadge, { backgroundColor: statusColor }]}>
                  <Text style={styles.statusBadgeText}>
                    {notif.departmentType} &bull; {notif.responseStatus}
                  </Text>
                </View>
                <Text style={[styles.smallMeta, { color: palette.textSecondary }]}>
                  {new Date(notif.createdAt).toLocaleTimeString()}
                </Text>
              </View>

              <Text style={[styles.alertTitle, { color: palette.textPrimary }]}>
                {notif.emergencyCategory}
              </Text>
              <Text style={[styles.subText, { color: palette.textPrimary }]}>
                {notif.emergencyDescription}
              </Text>
              <Text style={[styles.smallMeta, { color: palette.textSecondary }]}>
                Emergency ID: {notif.alertId} &bull; Incident: {notif.incidentId}
              </Text>
              <Text style={[styles.smallMeta, { color: palette.textSecondary }]}>
                User: {notif.userName} ({notif.memberAlerts.length} user(s) grouped) &bull; Battery:{' '}
                {notif.batteryPercentage !== null ? `${notif.batteryPercentage}%` : '--'}
              </Text>
              <Text style={[styles.smallMeta, { color: palette.textSecondary }]}>
                Contact:{' '}
                {notif.contactDetails
                  ? notif.contactDetails
                  : 'Protected (masked after stop-sharing / resolve)'}
              </Text>

              {notif.latitude !== null && notif.longitude !== null && !isResolved ? (
                <View style={styles.locRow}>
                  <Text style={[styles.smallMeta, { color: palette.responderBlue }]}>
                    GPS: {notif.latitude.toFixed(5)}, {notif.longitude.toFixed(5)}
                  </Text>
                  {notif.locationLink && (
                    <Pressable onPress={() => void Linking.openURL(notif.locationLink!)}>
                      <Text style={[styles.linkText, { color: palette.responderBlue }]}>
                        Open Google Maps
                      </Text>
                    </Pressable>
                  )}
                </View>
              ) : (
                <Text style={[styles.smallMeta, { color: palette.amber }]}>
                  Location hidden (stopped or resolved)
                </Text>
              )}

              {notif.memberAlerts.length > 1 && (
                <View
                  style={[
                    styles.groupBox,
                    { backgroundColor: palette.background, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.groupTitle, { color: palette.textPrimary }]}>
                    Grouped Users ({notif.memberAlerts.length}) — Tracked Independently
                  </Text>
                  {notif.memberAlerts.map((m) => (
                    <Text key={m.alertId} style={[styles.smallMeta, { color: palette.textSecondary }]}>
                      &bull; {m.userName} [{m.status}] —{' '}
                      {m.latitude !== null && m.longitude !== null && !m.sharingStopped
                        ? `${m.latitude.toFixed(4)}, ${m.longitude.toFixed(4)}`
                        : 'location protected'}
                    </Text>
                  ))}
                </View>
              )}

              {notif.responderName && (
                <Text style={[styles.smallMeta, { color: palette.emerald }]}>
                  Assigned Responder: {notif.responderName}
                </Text>
              )}

              {canModify && (
                <>
                  <TextInput
                    value={noteByNotif[notif.notificationId] ?? ''}
                    onChangeText={(txt) =>
                      setNoteByNotif((prev) => ({ ...prev, [notif.notificationId]: txt }))
                    }
                    placeholder="Optional dispatch note (e.g. Unit 4 dispatched)..."
                    placeholderTextColor={palette.textSecondary}
                    style={[
                      styles.noteInput,
                      {
                        backgroundColor: palette.background,
                        borderColor: palette.border,
                        color: palette.textPrimary,
                      },
                    ]}
                  />
                  <View style={styles.chipRow}>
                    {DEPARTMENT_RESPONSE_SEQUENCE.map((statusOption) => {
                      const active = notif.responseStatus === statusOption;
                      return (
                        <Pressable
                          key={statusOption}
                          disabled={busyId === notif.notificationId}
                          onPress={() => void handleStatusUpdate(notif, statusOption)}
                          style={[
                            styles.statusStepBtn,
                            {
                              borderColor: active ? statusColor : palette.border,
                              backgroundColor: active ? palette.surfaceElevated : palette.background,
                            },
                          ]}
                        >
                          <Text style={[styles.chipText, { color: palette.textPrimary }]}>
                            {statusOption}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              )}

              <Pressable onPress={() => void toggleHistoryTrail(notif.notificationId)}>
                <Text style={[styles.linkText, { color: palette.responderBlue }]}>
                  {history ? 'Hide Response Log' : 'View Response Log'}
                </Text>
              </Pressable>

              {history && (
                <View style={[styles.groupBox, { backgroundColor: palette.background, borderColor: palette.border }]}>
                  {history.length === 0 ? (
                    <Text style={[styles.smallMeta, { color: palette.textSecondary }]}>
                      No status updates logged yet.
                    </Text>
                  ) : (
                    history.map((h) => (
                      <Text key={h.responseId} style={[styles.smallMeta, { color: palette.textSecondary }]}>
                        {new Date(h.timestamp).toLocaleTimeString()} — {h.responseStatus} by {h.responderName}
                        {h.notes ? ` (${h.notes})` : ''}
                      </Text>
                    ))
                  )}
                </View>
              )}
            </View>
          );
        })
      )}

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.alertTitle, { color: palette.textPrimary }]}>
          Future Official Integration Architecture
        </Text>
        <Text style={[styles.smallMeta, { color: palette.emerald }]}>
          Active: SimulatedDepartmentNotificationService (Test Accounts Only)
        </Text>
        {Object.values(OFFICIAL_DEPARTMENT_ADAPTERS).map((ad) => (
          <Text key={ad.adapterName} style={[styles.smallMeta, { color: palette.textSecondary }]}>
            &bull; {ad.adapterName}: Disabled ({ad.readinessNote})
          </Text>
        ))}
      </View>

      <Pressable
        onPress={() => navigation.navigate('ProfileSettings')}
        style={[styles.tabBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
      >
        <Text style={[styles.tabText, { color: palette.textPrimary }]}>Profile &amp; Sign Out</Text>
      </Pressable>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  headerText: { flex: 1, gap: 2 },
  title: { fontSize: 17, fontWeight: '800' },
  alertTitle: { fontSize: 15, fontWeight: '800' },
  subText: { fontSize: 13 },
  smallMeta: { fontSize: 12 },
  statsRow: { flexDirection: 'row', gap: SPACING.xs, marginTop: 4 },
  statBox: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm,
    alignItems: 'center',
  },
  statNum: { fontSize: 20, fontWeight: '900' },
  statLbl: { fontSize: 11, fontWeight: '700' },
  alertBanner: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  bannerText: { flex: 1, fontSize: 13, fontWeight: '700' },
  tabRow: { flexDirection: 'row', gap: SPACING.sm },
  tabBtn: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  tabText: { fontSize: 13, fontWeight: '700' },
  statusBadge: {
    borderRadius: RADII.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  locRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  linkText: { fontSize: 12, fontWeight: '800', textDecorationLine: 'underline' },
  groupBox: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm,
    gap: 4,
  },
  groupTitle: { fontSize: 12, fontWeight: '800' },
  noteInput: {
    minHeight: 40,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.sm,
    fontSize: 12,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filterChip: {
    minHeight: 34,
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  statusStepBtn: {
    minHeight: 34,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  chipText: { fontSize: 11, fontWeight: '700' },
});
