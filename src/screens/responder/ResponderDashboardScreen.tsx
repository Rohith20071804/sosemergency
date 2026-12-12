import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { EmergencyMapView } from '../../components/EmergencyMapView';
import { QuickRoleBar } from '../../components/QuickRoleBar';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SimulationBanner } from '../../components/SimulationBanner';
import { COORDINATION_CONFIG } from '../../constants/config';
import { getThemeColors, RADII, SPACING } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import type { ResponderStackParamList } from '../../navigation/types';
import { listAvailableUsers } from '../../services/firebase/authService';
import {
  listIncidentsWithAlerts,
  recordResponderAction,
  runEscalationSweep,
} from '../../services/incident/incidentService';
import {
  listAllNotifications,
  type SimNotificationItem,
} from '../../services/notification/notificationService';
import type { Incident, SOSAlert } from '../../types/models';
import {
  estimateTravelEtaSeconds,
  formatDistance,
  formatEtaEstimate,
  haversineDistanceMeters,
} from '../../utils/geo';

type Props = NativeStackScreenProps<ResponderStackParamList, 'ResponderDashboard'>;

export function ResponderDashboardScreen({ navigation }: Props) {
  const palette = getThemeColors(useColorScheme());
  const { user, logout } = useAuth();
  const [responderPos, setResponderPos] = useState({ latitude: 15.3982, longitude: 75.1225 });
  const [incidents, setIncidents] = useState<{ incident: Incident; alerts: SOSAlert[] }[]>([]);
  const [notifications, setNotifications] = useState<SimNotificationItem[]>([]);
  const [escalationNotice, setEscalationNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadDashboard = async () => {
    const [incList, notifs] = await Promise.all([
      listIncidentsWithAlerts(false),
      listAllNotifications(),
    ]);
    setIncidents(incList);
    setNotifications(notifs.slice(0, 8));
  };

  useEffect(() => {
    let active = true;
    const sync = () => {
      Promise.all([listIncidentsWithAlerts(false), listAllNotifications()]).then(
        ([incList, notifs]) => {
          if (!active) return;
          setIncidents(incList);
          setNotifications(notifs.slice(0, 8));
        }
      );
    };
    sync();
    const unsub = navigation.addListener('focus', sync);
    const poll = setInterval(async () => {
      const users = await listAvailableUsers();
      await runEscalationSweep(COORDINATION_CONFIG.escalationTimeoutSeconds, Date.now(), users);
      if (active) sync();
    }, 2500);

    return () => {
      active = false;
      unsub();
      clearInterval(poll);
    };
  }, [navigation]);

  const handleRunEscalationCheck = async () => {
    const users = await listAvailableUsers();
    const escalated = await runEscalationSweep(
      COORDINATION_CONFIG.escalationTimeoutSeconds,
      Date.now(),
      users
    );
    setEscalationNotice(
      escalated.length > 0
        ? `Escalated ${escalated.length} unanswered alert(s) to secondary contacts.`
        : 'No alerts exceeded escalation timeout yet.'
    );
    await loadDashboard();
  };

  const handleQuickAction = async (
    alertId: string,
    status: 'ACKNOWLEDGED' | 'EN_ROUTE' | 'RESOLVED'
  ) => {
    if (!user || busyId) return;
    setBusyId(alertId);
    try {
      await recordResponderAction({
        alertId,
        responder: user,
        status,
        responderLatitude: responderPos.latitude,
        responderLongitude: responderPos.longitude,
      });
      await loadDashboard();
    } finally {
      setBusyId(null);
    }
  };

  const allAlerts = incidents.flatMap((x) => x.alerts);
  const openAlerts = allAlerts.filter((a) => a.status !== 'RESOLVED' && a.status !== 'CANCELLED');
  const escalatedCount = openAlerts.filter((a) => a.escalated).length;

  return (
    <ScreenContainer>
      <SimulationBanner />
      <QuickRoleBar />

      <View style={styles.statsGrid}>
        {[
          ['Active Incidents', incidents.length, palette.amber],
          ['Open Alerts', openAlerts.length, palette.emergencyRed],
          ['Users Involved', allAlerts.length, palette.responderBlue],
          ['Escalated', escalatedCount, palette.emergencyRed],
        ].map(([label, val, color]) => (
          <View
            key={String(label)}
            style={[styles.statCard, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <Text style={[styles.statValue, { color: String(color) }]}>{String(val)}</Text>
            <Text style={[styles.statLabel, { color: palette.textSecondary }]}>{String(label)}</Text>
          </View>
        ))}
      </View>

      <EmergencyMapView
        alerts={openAlerts}
        incidentClusters={incidents.map(({ incident }) => ({
          incidentId: incident.incidentId,
          latitude: incident.representativeLatitude,
          longitude: incident.representativeLongitude,
          totalUsers: incident.totalUsers,
        }))}
        responderCoordinate={responderPos}
        height={240}
        interactiveHint="Tap anywhere on map to move Responder Position & recalculate ETA"
        onMapSelectCoordinate={(lat, lng) => setResponderPos({ latitude: lat, longitude: lng })}
      />

      {escalationNotice && (
        <View style={[styles.noticeBox, { borderColor: palette.amber, backgroundColor: palette.amberSoft }]}>
          <Text style={[styles.noticeText, { color: palette.textPrimary }]}>{escalationNotice}</Text>
        </View>
      )}

      {openAlerts.length > 0 && (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
            Active Alerts Quick Controls ({openAlerts.length})
          </Text>
          {openAlerts.map((a) => {
            const dist =
              !a.sharingStopped && a.latitude !== null && a.longitude !== null
                ? haversineDistanceMeters(
                    responderPos.latitude,
                    responderPos.longitude,
                    a.latitude,
                    a.longitude
                  )
                : null;
            const eta =
              dist !== null
                ? estimateTravelEtaSeconds(dist, COORDINATION_CONFIG.assumedResponderSpeedMps)
                : null;
            return (
              <View
                key={a.alertId}
                style={[styles.alertCard, { backgroundColor: palette.background, borderColor: palette.border }]}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.alertTitle, { color: palette.textPrimary }]}>
                    {a.userId} ({a.category ?? 'General'})
                  </Text>
                  <Text style={[styles.alertBadge, { color: palette.emergencyRed }]}>
                    {a.status}
                    {a.escalated ? ' • ESCALATED' : ''}
                  </Text>
                </View>
                <Text style={[styles.meta, { color: palette.responderBlue }]}>
                  {a.sharingStopped
                    ? 'Location sharing stopped'
                    : `${formatDistance(dist)} • ${formatEtaEstimate(eta)} • Bat ${a.batteryPercentage ?? '--'}%`}
                </Text>
                <View style={styles.actionsRow}>
                  {a.status === 'ACTIVE' && (
                    <Pressable
                      disabled={busyId === a.alertId}
                      onPress={() => handleQuickAction(a.alertId, 'ACKNOWLEDGED')}
                      style={[styles.miniBtn, { backgroundColor: palette.responderBlue }]}
                    >
                      <Text style={styles.darkBtnText}>Acknowledge</Text>
                    </Pressable>
                  )}
                  {a.status === 'ACKNOWLEDGED' && (
                    <Pressable
                      disabled={busyId === a.alertId}
                      onPress={() => handleQuickAction(a.alertId, 'EN_ROUTE')}
                      style={[styles.miniBtn, { backgroundColor: palette.amber }]}
                    >
                      <Text style={styles.darkBtnText}>En Route</Text>
                    </Pressable>
                  )}
                  <Pressable
                    disabled={busyId === a.alertId}
                    onPress={() => handleQuickAction(a.alertId, 'RESOLVED')}
                    style={[styles.miniBtn, { backgroundColor: palette.emerald }]}
                  >
                    <Text style={styles.whiteBtnText}>Resolve</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      )}

      <View style={styles.btnGrid}>
        <Pressable
          onPress={() => navigation.navigate('IncidentList')}
          style={[styles.primaryBtn, { backgroundColor: palette.responderBlue }]}
        >
          <Ionicons name="layers-outline" size={18} color="#070B14" />
          <Text style={styles.primaryBtnText}>Incident List ({incidents.length})</Text>
        </Pressable>

        <Pressable
          onPress={() => navigation.navigate('JudgeDemo')}
          style={[styles.secondaryBtn, { backgroundColor: palette.amberSoft, borderColor: palette.amber }]}
        >
          <Ionicons name="locate-outline" size={18} color={palette.amber} />
          <Text style={[styles.secondaryBtnText, { color: palette.textPrimary }]}>
            Live Location &amp; Multi-User Coordination
          </Text>
        </Pressable>

        <Pressable
          onPress={handleRunEscalationCheck}
          style={[styles.secondaryBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Ionicons name="timer-outline" size={18} color={palette.emergencyRed} />
          <Text style={[styles.secondaryBtnText, { color: palette.textPrimary }]}>
            Run Server Escalation Check ({COORDINATION_CONFIG.escalationTimeoutSeconds}s)
          </Text>
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          Simulated Responder Notifications ({notifications.length})
        </Text>
        {notifications.length === 0 ? (
          <Text style={[styles.meta, { color: palette.textSecondary }]}>
            No notifications dispatched yet.
          </Text>
        ) : (
          notifications.map((n) => (
            <View key={n.id} style={[styles.notifItem, { borderColor: palette.border }]}>
              <Text style={[styles.notifKind, { color: palette.amber }]}>
                {n.kind} &bull; SIMULATION
              </Text>
              <Text style={[styles.meta, { color: palette.textPrimary }]}>{n.message}</Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.footerRow}>
        <Pressable
          onPress={() => navigation.navigate('ProfileSettings')}
          style={[styles.footerBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Text style={[styles.footerText, { color: palette.textPrimary }]}>
            {user?.name ?? 'Settings'}
          </Text>
        </Pressable>
        <Pressable
          onPress={logout}
          style={[styles.footerBtn, { backgroundColor: palette.emergencyRedSoft, borderColor: palette.emergencyRed }]}
        >
          <Text style={[styles.footerText, { color: palette.textPrimary }]}>Sign Out</Text>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  statCard: {
    width: '48%',
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '900',
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  noticeBox: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm,
  },
  noticeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  alertCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm,
    gap: 6,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  alertTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  alertBadge: {
    fontSize: 11,
    fontWeight: '800',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
  },
  miniBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  darkBtnText: {
    color: '#070B14',
    fontSize: 12,
    fontWeight: '800',
  },
  whiteBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  btnGrid: {
    gap: SPACING.sm,
  },
  primaryBtn: {
    minHeight: 48,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  primaryBtnText: {
    color: '#070B14',
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryBtn: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  notifItem: {
    borderTopWidth: 1,
    paddingTop: SPACING.xs,
    gap: 2,
  },
  notifKind: {
    fontSize: 10,
    fontWeight: '800',
  },
  meta: {
    fontSize: 12,
  },
  footerRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  footerBtn: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
