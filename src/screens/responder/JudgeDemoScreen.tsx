import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { EmergencyMapView } from '../../components/EmergencyMapView';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SimulationBanner } from '../../components/SimulationBanner';
import { getThemeColors, RADII, SPACING } from '../../constants/theme';
import { listAvailableUsers } from '../../services/firebase/authService';
import {
  assignAlertToIncident,
  listIncidentsWithAlerts,
  recordResponderAction,
  runEscalationSweep,
} from '../../services/incident/incidentService';
import { activatePendingSOS, triggerSOSAlert } from '../../services/sos/sosService';
import type { Incident, SOSAlert, UserProfile } from '../../types/models';

const SIM_USERS: UserProfile[] = [
  {
    uid: 'demo_user_a',
    name: 'User A (Nearby 1)',
    email: 'ua@sos.sim',
    role: 'USER',
    createdAt: 1700000000000,
    trustedContacts: [
      { contactId: 'sim_resp_priya', name: 'Priya', email: 'priya@sos.sim', priority: 'PRIMARY', addedAt: 1700000000000 },
      { contactId: 'sim_resp_vikram', name: 'Vikram', email: 'vikram@sos.sim', priority: 'SECONDARY', addedAt: 1700000000000 },
    ],
  },
  {
    uid: 'demo_user_b',
    name: 'User B (Nearby 2)',
    email: 'ub@sos.sim',
    role: 'USER',
    createdAt: 1700000000000,
    trustedContacts: [
      { contactId: 'sim_resp_priya', name: 'Priya', email: 'priya@sos.sim', priority: 'PRIMARY', addedAt: 1700000000000 },
    ],
  },
  {
    uid: 'demo_user_c',
    name: 'User C (Nearby 3)',
    email: 'uc@sos.sim',
    role: 'USER',
    createdAt: 1700000000000,
    trustedContacts: [
      { contactId: 'sim_resp_priya', name: 'Priya', email: 'priya@sos.sim', priority: 'PRIMARY', addedAt: 1700000000000 },
    ],
  },
  {
    uid: 'demo_user_d',
    name: 'User D (Distant >3km)',
    email: 'ud@sos.sim',
    role: 'USER',
    createdAt: 1700000000000,
    trustedContacts: [
      { contactId: 'sim_resp_priya', name: 'Priya', email: 'priya@sos.sim', priority: 'PRIMARY', addedAt: 1700000000000 },
    ],
  },
  {
    uid: 'demo_user_e',
    name: 'User E (Late >5m)',
    email: 'ue@sos.sim',
    role: 'USER',
    createdAt: 1700000000000,
    trustedContacts: [
      { contactId: 'sim_resp_priya', name: 'Priya', email: 'priya@sos.sim', priority: 'PRIMARY', addedAt: 1700000000000 },
    ],
  },
];

export function JudgeDemoScreen() {
  const palette = getThemeColors(useColorScheme());
  const [incidents, setIncidents] = useState<{ incident: Incident; alerts: SOSAlert[] }[]>([]);
  const [statusLog, setStatusLog] = useState<string>('Ready to demonstrate 5-user SOS coordination.');
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    setIncidents(await listIncidentsWithAlerts(true));
  };

  useEffect(() => {
    let active = true;
    listIncidentsWithAlerts(true).then((list) => {
      if (active) setIncidents(list);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleResetDemo = async () => {
    setBusy(true);
    try {
      await AsyncStorage.removeItem('@sosemergency/sim_alerts_v1');
      await AsyncStorage.removeItem('@sosemergency/sim_incidents_v1');
      await AsyncStorage.removeItem('@sosemergency/sim_location_updates_v1');
      await AsyncStorage.removeItem('@sosemergency/sim_responder_actions_v1');
      await AsyncStorage.removeItem('@sosemergency/sim_notifications_v1');
      setStatusLog('Cleared simulation alerts, incidents, pings, and notifications.');
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleTriggerNearbyGroup = async () => {
    setBusy(true);
    try {
      const ts = Date.now();
      const coords = [
        { user: SIM_USERS[0], lat: 12.9716, lng: 77.5946 },
        { user: SIM_USERS[1], lat: 12.973, lng: 77.595 },
        { user: SIM_USERS[2], lat: 12.9705, lng: 77.593 },
      ];
      for (const item of coords) {
        const pending = await triggerSOSAlert({
          user: item.user,
          idempotencyKey: `demo_${item.user.uid}_${ts}`,
          latitude: item.lat,
          longitude: item.lng,
          batteryPercentage: 76,
          batterySimulated: true,
          isSimulatedLocation: true,
        });
        await activatePendingSOS(pending.alertId, item.user.uid, item.user);
      }
      setStatusLog('Triggered Users A, B, C within 500m & 5m -> Grouped into 1 shared Incident.');
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleTriggerDistantUser = async () => {
    setBusy(true);
    try {
      const pending = await triggerSOSAlert({
        user: SIM_USERS[3],
        idempotencyKey: `demo_d_${Date.now()}`,
        latitude: 13.0,
        longitude: 77.6,
        batteryPercentage: 62,
        batterySimulated: true,
        isSimulatedLocation: true,
      });
      await activatePendingSOS(pending.alertId, SIM_USERS[3].uid, SIM_USERS[3]);
      setStatusLog('Triggered Distant User D (13.0000, 77.6000) -> Created separate Incident.');
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleTriggerLateUser = async () => {
    setBusy(true);
    try {
      const futureTimestamp = Date.now() + 6 * 60 * 1000;
      const lateAlert: SOSAlert = {
        alertId: `sos_late_${Date.now()}`,
        userId: SIM_USERS[4].uid,
        incidentId: null,
        idempotencyKey: `demo_e_${Date.now()}`,
        latitude: 12.9717,
        longitude: 77.5947,
        batteryPercentage: 55,
        batterySimulated: true,
        isSimulatedLocation: true,
        sharingStopped: false,
        timestamp: futureTimestamp,
        status: 'ACTIVE',
        acknowledgedBy: null,
        escalated: false,
        escalatedAt: null,
        createdAt: futureTimestamp,
        resolvedAt: null,
        cancelledAt: null,
      };
      await assignAlertToIncident(lateAlert);
      setStatusLog('Triggered Late User E (+6 min outside 5m window) -> Created separate Incident.');
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleSimulateEscalation = async () => {
    setBusy(true);
    try {
      const allUsers = await listAvailableUsers();
      const escalated = await runEscalationSweep(0, Date.now() + 35000, [
        ...allUsers,
        ...SIM_USERS,
      ]);
      setStatusLog(
        `Simulated escalation timeout -> ${escalated.length} unanswered alert(s) escalated to secondary.`
      );
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleAckFirstAndResolveSecond = async () => {
    const firstOpen = incidents.flatMap((x) => x.alerts).find((a) => a.status === 'ACTIVE');
    if (!firstOpen) {
      setStatusLog('Trigger nearby users first to test independent responder actions.');
      return;
    }
    setBusy(true);
    try {
      const users = await listAvailableUsers();
      const priya = users.find((u) => u.email === 'priya@sos.sim') ?? {
        uid: 'sim_resp_priya',
        name: 'Priya (Primary Responder)',
        email: 'priya@sos.sim',
        role: 'RESPONDER' as const,
        createdAt: 1700000000000,
        trustedContacts: [],
      };
      await recordResponderAction({
        alertId: firstOpen.alertId,
        responder: priya,
        status: 'RESOLVED',
        responderLatitude: 12.9765,
        responderLongitude: 77.5992,
      });
      setStatusLog(`Resolved ONLY ${firstOpen.userId}; sibling alerts remain ACTIVE in incident.`);
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const allAlerts = incidents.flatMap((x) => x.alerts);

  return (
    <ScreenContainer>
      <SimulationBanner label="JUDGE DEMONSTRATION MODE — 5+ Simulated Users (No Real Dispatch)" />

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>
          Hackathon Judge Demo Controls
        </Text>
        <Text style={[styles.logText, { color: palette.responderBlue }]}>{statusLog}</Text>

        <View style={styles.btnStack}>
          <Pressable
            disabled={busy}
            onPress={handleTriggerNearbyGroup}
            style={[styles.btn, { backgroundColor: palette.emergencyRed }]}
          >
            <Text style={styles.whiteBtnText}>1. Trigger Nearby Cluster (Users A, B, C)</Text>
          </Pressable>
          <Pressable
            disabled={busy}
            onPress={handleTriggerDistantUser}
            style={[styles.btn, { backgroundColor: palette.responderBlue }]}
          >
            <Text style={styles.darkBtnText}>2. Trigger Distant User D (13.0000, 77.6000)</Text>
          </Pressable>
          <Pressable
            disabled={busy}
            onPress={handleTriggerLateUser}
            style={[styles.btn, { backgroundColor: palette.amber }]}
          >
            <Text style={styles.darkBtnText}>3. Trigger Late User E (Outside 5m Window)</Text>
          </Pressable>
          <Pressable
            disabled={busy}
            onPress={handleSimulateEscalation}
            style={[styles.btn, { backgroundColor: palette.surfaceElevated, borderWidth: 1, borderColor: palette.emergencyRed }]}
          >
            <Text style={[styles.darkBtnText, { color: palette.textPrimary }]}>
              4. Simulate Escalation Timeout
            </Text>
          </Pressable>
          <Pressable
            disabled={busy}
            onPress={handleAckFirstAndResolveSecond}
            style={[styles.btn, { backgroundColor: palette.emerald }]}
          >
            <Text style={styles.whiteBtnText}>5. Resolve 1 User (Keep Others Active)</Text>
          </Pressable>
          <Pressable
            disabled={busy}
            onPress={handleResetDemo}
            style={[styles.btn, { backgroundColor: palette.background, borderWidth: 1, borderColor: palette.border }]}
          >
            <Text style={[styles.darkBtnText, { color: palette.textSecondary }]}>Reset Simulation</Text>
          </Pressable>
        </View>
      </View>

      <EmergencyMapView
        alerts={allAlerts}
        incidentClusters={incidents.map(({ incident }) => ({
          incidentId: incident.incidentId,
          latitude: incident.representativeLatitude,
          longitude: incident.representativeLongitude,
          totalUsers: incident.totalUsers,
        }))}
        responderCoordinate={{ latitude: 12.9765, longitude: 77.5992 }}
        height={220}
      />

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>
          Live Grouped Incidents ({incidents.length})
        </Text>
        {incidents.map(({ incident, alerts }) => (
          <View
            key={incident.incidentId}
            style={[styles.incRow, { backgroundColor: palette.background, borderColor: palette.border }]}
          >
            <Text style={[styles.incTitle, { color: palette.textPrimary }]}>
              {incident.incidentId} &bull; {incident.incidentStatus} ({incident.totalUsers} users)
            </Text>
            <Text style={[styles.meta, { color: palette.textSecondary }]}>
              Members: {alerts.map((a) => `${a.userId}[${a.status}${a.escalated ? '/ESC' : ''}]`).join(', ')}
            </Text>
          </View>
        ))}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
  },
  logText: {
    fontSize: 12,
    fontWeight: '700',
  },
  btnStack: {
    gap: SPACING.xs + 2,
  },
  btn: {
    minHeight: 46,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  whiteBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  darkBtnText: {
    color: '#070B14',
    fontSize: 13,
    fontWeight: '800',
  },
  incRow: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm,
    gap: 4,
  },
  incTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  meta: {
    fontSize: 11,
  },
});
