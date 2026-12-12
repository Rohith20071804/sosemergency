import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { EmergencyMapView } from '../../components/EmergencyMapView';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SimulationBanner } from '../../components/SimulationBanner';
import { COORDINATION_CONFIG } from '../../constants/config';
import { getThemeColors, RADII, SPACING } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import type { ResponderStackParamList } from '../../navigation/types';
import { listAvailableUsers } from '../../services/firebase/authService';
import {
  listIncidentsWithAlerts,
  runEscalationSweep,
} from '../../services/incident/incidentService';
import {
  listAllNotifications,
  type SimNotificationItem,
} from '../../services/notification/notificationService';
import type { Incident, SOSAlert } from '../../types/models';

type Props = NativeStackScreenProps<ResponderStackParamList, 'ResponderDashboard'>;

const DEMO_RESPONDER_POS = { latitude: 12.9765, longitude: 77.5992 };

export function ResponderDashboardScreen({ navigation }: Props) {
  const palette = getThemeColors(useColorScheme());
  const { user, logout } = useAuth();
  const [incidents, setIncidents] = useState<{ incident: Incident; alerts: SOSAlert[] }[]>([]);
  const [notifications, setNotifications] = useState<SimNotificationItem[]>([]);
  const [escalationNotice, setEscalationNotice] = useState<string | null>(null);

  const loadDashboard = async () => {
    const [incList, notifs] = await Promise.all([
      listIncidentsWithAlerts(false),
      listAllNotifications(),
    ]);
    setIncidents(incList);
    setNotifications(notifs.slice(0, 6));
  };

  useEffect(() => {
    let active = true;
    const sync = () => {
      Promise.all([listIncidentsWithAlerts(false), listAllNotifications()]).then(
        ([incList, notifs]) => {
          if (!active) return;
          setIncidents(incList);
          setNotifications(notifs.slice(0, 6));
        }
      );
    };
    sync();
    const unsub = navigation.addListener('focus', sync);
    return () => {
      active = false;
      unsub();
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

  const allAlerts = incidents.flatMap((x) => x.alerts);
  const openAlerts = allAlerts.filter((a) => a.status !== 'RESOLVED' && a.status !== 'CANCELLED');
  const escalatedCount = openAlerts.filter((a) => a.escalated).length;

  return (
    <ScreenContainer>
      <SimulationBanner />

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
        responderCoordinate={DEMO_RESPONDER_POS}
        height={220}
      />

      {escalationNotice && (
        <View style={[styles.noticeBox, { borderColor: palette.amber, backgroundColor: palette.amberSoft }]}>
          <Text style={[styles.noticeText, { color: palette.textPrimary }]}>{escalationNotice}</Text>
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
