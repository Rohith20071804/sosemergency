import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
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
import { readDeviceBattery } from '../../services/location/batteryService';
import {
  FALLBACK_HUBBALLI_ANCHOR,
  getLiveCurrentPosition,
  offsetCoordinates,
  watchLivePosition,
  type SampleCoordinate,
} from '../../services/location/locationService';
import { activatePendingSOS, triggerSOSAlert } from '../../services/sos/sosService';
import type { Incident, SOSAlert, UserProfile } from '../../types/models';

const SIM_USERS: UserProfile[] = [
  {
    uid: 'live_user_you',
    name: 'Live Device User',
    email: 'liveuser@sos.sim',
    role: 'USER',
    createdAt: 1700000000000,
    trustedContacts: [
      { contactId: 'sim_resp_priya', name: 'Priya', email: 'priya@sos.sim', priority: 'PRIMARY', addedAt: 1700000000000 },
      { contactId: 'sim_resp_vikram', name: 'Vikram', email: 'vikram@sos.sim', priority: 'SECONDARY', addedAt: 1700000000000 },
    ],
  },
  {
    uid: 'nearby_user_b',
    name: 'Nearby Contact B (+155m)',
    email: 'ub@sos.sim',
    role: 'USER',
    createdAt: 1700000000000,
    trustedContacts: [
      { contactId: 'sim_resp_priya', name: 'Priya', email: 'priya@sos.sim', priority: 'PRIMARY', addedAt: 1700000000000 },
    ],
  },
  {
    uid: 'nearby_user_c',
    name: 'Nearby Contact C (+215m)',
    email: 'uc@sos.sim',
    role: 'USER',
    createdAt: 1700000000000,
    trustedContacts: [
      { contactId: 'sim_resp_priya', name: 'Priya', email: 'priya@sos.sim', priority: 'PRIMARY', addedAt: 1700000000000 },
    ],
  },
  {
    uid: 'distant_user_d',
    name: 'Distant Alert D (+3.2km)',
    email: 'ud@sos.sim',
    role: 'USER',
    createdAt: 1700000000000,
    trustedContacts: [
      { contactId: 'sim_resp_priya', name: 'Priya', email: 'priya@sos.sim', priority: 'PRIMARY', addedAt: 1700000000000 },
    ],
  },
  {
    uid: 'late_user_e',
    name: 'Late Alert E (+6 min)',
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
  const [livePos, setLivePos] = useState<SampleCoordinate>({
    ...FALLBACK_HUBBALLI_ANCHOR,
    accuracyMeters: null,
    isSimulated: true,
    notice: 'Requesting live device GPS...',
  });
  const [watchingGps, setWatchingGps] = useState(true);
  const [incidents, setIncidents] = useState<{ incident: Incident; alerts: SOSAlert[] }[]>([]);
  const [statusLog, setStatusLog] = useState<string>(
    'Acquiring your live GPS location for real-time coordination.'
  );
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    setIncidents(await listIncidentsWithAlerts(true));
  };

  useEffect(() => {
    let active = true;
    getLiveCurrentPosition().then((pos) => {
      if (!active) return;
      setLivePos(pos);
      setStatusLog(
        pos.isSimulated
          ? pos.notice ?? 'Using Hubballi fallback coordinates.'
          : `Live GPS locked (${pos.latitude.toFixed(5)}, ${pos.longitude.toFixed(5)}, ±${pos.accuracyMeters ?? '?'}m).`
      );
    });
    listIncidentsWithAlerts(true).then((list) => {
      if (active) setIncidents(list);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!watchingGps) return;
    return watchLivePosition((pos) => {
      setLivePos(pos);
    });
  }, [watchingGps]);

  const handleRefreshGps = async () => {
    const pos = await getLiveCurrentPosition();
    setLivePos(pos);
    setStatusLog(
      pos.isSimulated
        ? pos.notice ?? 'GPS unavailable; fallback active.'
        : `Updated live GPS: ${pos.latitude.toFixed(5)}, ${pos.longitude.toFixed(5)} (±${pos.accuracyMeters ?? '?'}m).`
    );
  };

  const handleResetDemo = async () => {
    setBusy(true);
    try {
      await AsyncStorage.removeItem('@sosemergency/sim_alerts_v1');
      await AsyncStorage.removeItem('@sosemergency/sim_incidents_v1');
      await AsyncStorage.removeItem('@sosemergency/sim_location_updates_v1');
      await AsyncStorage.removeItem('@sosemergency/sim_responder_actions_v1');
      await AsyncStorage.removeItem('@sosemergency/sim_notifications_v1');
      setStatusLog('Cleared active alerts, incidents, pings, and notifications.');
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleTriggerLiveHere = async () => {
    setBusy(true);
    try {
      const freshPos = await getLiveCurrentPosition();
      setLivePos(freshPos);
      const bat = await readDeviceBattery();
      const pending = await triggerSOSAlert({
        user: SIM_USERS[0],
        idempotencyKey: `live_here_${Date.now()}`,
        latitude: freshPos.latitude,
        longitude: freshPos.longitude,
        batteryPercentage: bat.batteryPercentage,
        batterySimulated: bat.batterySimulated,
        isSimulatedLocation: freshPos.isSimulated,
      });
      await activatePendingSOS(pending.alertId, SIM_USERS[0].uid, SIM_USERS[0]);
      setStatusLog(
        `SOS dispatched at your ${freshPos.isSimulated ? 'fallback' : 'live'} location (${freshPos.latitude.toFixed(5)}, ${freshPos.longitude.toFixed(5)}).`
      );
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleTriggerNearbyGroup = async () => {
    setBusy(true);
    try {
      const ts = Date.now();
      const p1 = { latitude: livePos.latitude, longitude: livePos.longitude };
      const p2 = offsetCoordinates(livePos.latitude, livePos.longitude, 120, 95); // ~153m
      const p3 = offsetCoordinates(livePos.latitude, livePos.longitude, -140, -160); // ~212m
      const coords = [
        { user: SIM_USERS[0], ...p1 },
        { user: SIM_USERS[1], ...p2 },
        { user: SIM_USERS[2], ...p3 },
      ];
      for (const item of coords) {
        const pending = await triggerSOSAlert({
          user: item.user,
          idempotencyKey: `live_cluster_${item.user.uid}_${ts}`,
          latitude: item.latitude,
          longitude: item.longitude,
          batteryPercentage: 76,
          batterySimulated: true,
          isSimulatedLocation: livePos.isSimulated,
        });
        await activatePendingSOS(pending.alertId, item.user.uid, item.user);
      }
      setStatusLog(
        `Grouped 3 nearby alerts within 500m of (${livePos.latitude.toFixed(4)}, ${livePos.longitude.toFixed(4)}) into 1 shared incident.`
      );
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleTriggerDistantUser = async () => {
    setBusy(true);
    try {
      const distant = offsetCoordinates(livePos.latitude, livePos.longitude, 2600, 1900); // ~3.2km
      const pending = await triggerSOSAlert({
        user: SIM_USERS[3],
        idempotencyKey: `live_dist_${Date.now()}`,
        latitude: distant.latitude,
        longitude: distant.longitude,
        batteryPercentage: 62,
        batterySimulated: true,
        isSimulatedLocation: true,
      });
      await activatePendingSOS(pending.alertId, SIM_USERS[3].uid, SIM_USERS[3]);
      setStatusLog(
        `Triggered distant alert (+3.2 km at ${distant.latitude.toFixed(4)}, ${distant.longitude.toFixed(4)}) -> Separate incident.`
      );
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleTriggerLateUser = async () => {
    setBusy(true);
    try {
      const nearby = offsetCoordinates(livePos.latitude, livePos.longitude, 60, 40);
      const futureTimestamp = Date.now() + 6 * 60 * 1000;
      const lateAlert: SOSAlert = {
        alertId: `sos_late_${Date.now()}`,
        userId: SIM_USERS[4].uid,
        incidentId: null,
        idempotencyKey: `live_late_${Date.now()}`,
        latitude: nearby.latitude,
        longitude: nearby.longitude,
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
      setStatusLog('Triggered delayed alert (+6 min outside 5m window) -> Separate incident.');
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
        `Escalation timeout check -> ${escalated.length} unanswered alert(s) escalated to secondary contacts.`
      );
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleResolveOneUser = async () => {
    const firstOpen = incidents.flatMap((x) => x.alerts).find((a) => a.status === 'ACTIVE');
    if (!firstOpen) {
      setStatusLog('Trigger an active alert first to test independent resolution.');
      return;
    }
    setBusy(true);
    try {
      const users = await listAvailableUsers();
      const responderPos = offsetCoordinates(livePos.latitude, livePos.longitude, 550, 420);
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
        responderLatitude: responderPos.latitude,
        responderLongitude: responderPos.longitude,
      });
      setStatusLog(`Resolved ONLY ${firstOpen.userId}; other alerts in the incident remain ACTIVE.`);
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const allAlerts = incidents.flatMap((x) => x.alerts);
  const responderPreviewPin = offsetCoordinates(livePos.latitude, livePos.longitude, 550, 420);

  return (
    <ScreenContainer>
      <SimulationBanner label="LIVE GPS & COORDINATION SIMULATION — No Real Emergency Services Contacted" />

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={styles.gpsHeader}>
          <View style={styles.gpsInfo}>
            <Text style={[styles.title, { color: palette.textPrimary }]}>Your Live Location</Text>
            <Text style={[styles.coordText, { color: palette.responderBlue }]}>
              {livePos.latitude.toFixed(5)}, {livePos.longitude.toFixed(5)}{' '}
              {livePos.isSimulated
                ? '(Fallback)'
                : `• Live GPS (±${livePos.accuracyMeters ?? '?'}m)`}
            </Text>
          </View>
          <Pressable
            onPress={handleRefreshGps}
            style={[styles.gpsBtn, { backgroundColor: palette.responderBlueSoft, borderColor: palette.responderBlue }]}
          >
            <Ionicons name="locate" size={16} color={palette.responderBlue} />
            <Text style={[styles.gpsBtnText, { color: palette.textPrimary }]}>Locate Me</Text>
          </Pressable>
        </View>

        <Pressable
          onPress={() => setWatchingGps((w) => !w)}
          style={[
            styles.watchPill,
            {
              backgroundColor: watchingGps ? palette.emeraldSoft : palette.background,
              borderColor: watchingGps ? palette.emerald : palette.border,
            },
          ]}
        >
          <Ionicons
            name={watchingGps ? 'radio' : 'pause-circle-outline'}
            size={15}
            color={watchingGps ? palette.emerald : palette.textSecondary}
          />
          <Text style={[styles.watchText, { color: palette.textPrimary }]}>
            Live GPS Stream: {watchingGps ? 'ACTIVE (Auto-updating)' : 'PAUSED'}
          </Text>
        </Pressable>
      </View>

      <EmergencyMapView
        alerts={allAlerts}
        userLocation={livePos}
        incidentClusters={incidents.map(({ incident }) => ({
          incidentId: incident.incidentId,
          latitude: incident.representativeLatitude,
          longitude: incident.representativeLongitude,
          totalUsers: incident.totalUsers,
        }))}
        responderCoordinate={responderPreviewPin}
        height={260}
      />

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>
          Live Multi-User Coordination Controls
        </Text>
        <Text style={[styles.logText, { color: palette.responderBlue }]}>{statusLog}</Text>

        <View style={styles.btnStack}>
          <Pressable
            disabled={busy}
            onPress={handleTriggerLiveHere}
            style={[styles.btn, { backgroundColor: palette.emergencyRed }]}
          >
            <Text style={styles.whiteBtnText}>1. Trigger SOS at My Live Location</Text>
          </Pressable>
          <Pressable
            disabled={busy}
            onPress={handleTriggerNearbyGroup}
            style={[styles.btn, { backgroundColor: palette.responderBlue }]}
          >
            <Text style={styles.darkBtnText}>
              2. Group 3 Nearby Alerts Around Me (&lt;250m)
            </Text>
          </Pressable>
          <Pressable
            disabled={busy}
            onPress={handleTriggerDistantUser}
            style={[styles.btn, { backgroundColor: palette.amber }]}
          >
            <Text style={styles.darkBtnText}>3. Trigger Distant Alert (+3.2 km Separate)</Text>
          </Pressable>
          <Pressable
            disabled={busy}
            onPress={handleTriggerLateUser}
            style={[styles.btn, { backgroundColor: palette.surfaceElevated, borderWidth: 1, borderColor: palette.amber }]}
          >
            <Text style={[styles.darkBtnText, { color: palette.textPrimary }]}>
              4. Trigger Delayed Alert (+6 min Outside Window)
            </Text>
          </Pressable>
          <Pressable
            disabled={busy}
            onPress={handleSimulateEscalation}
            style={[styles.btn, { backgroundColor: palette.surfaceElevated, borderWidth: 1, borderColor: palette.emergencyRed }]}
          >
            <Text style={[styles.darkBtnText, { color: palette.textPrimary }]}>
              5. Escalate Unanswered Alerts
            </Text>
          </Pressable>
          <Pressable
            disabled={busy}
            onPress={handleResolveOneUser}
            style={[styles.btn, { backgroundColor: palette.emerald }]}
          >
            <Text style={styles.whiteBtnText}>6. Resolve 1 Alert (Keep Incident Open)</Text>
          </Pressable>
          <Pressable
            disabled={busy}
            onPress={handleResetDemo}
            style={[styles.btn, { backgroundColor: palette.background, borderWidth: 1, borderColor: palette.border }]}
          >
            <Text style={[styles.darkBtnText, { color: palette.textSecondary }]}>Reset All Alerts</Text>
          </Pressable>
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>
          Active &amp; Historical Incidents ({incidents.length})
        </Text>
        {incidents.length === 0 ? (
          <Text style={[styles.meta, { color: palette.textSecondary }]}>
            No incidents yet. Tap &ldquo;1. Trigger SOS at My Live Location&rdquo; above.
          </Text>
        ) : (
          incidents.map(({ incident, alerts }) => (
            <View
              key={incident.incidentId}
              style={[styles.incRow, { backgroundColor: palette.background, borderColor: palette.border }]}
            >
              <Text style={[styles.incTitle, { color: palette.textPrimary }]}>
                {incident.incidentId} &bull; {incident.incidentStatus} ({incident.totalUsers} users)
              </Text>
              <Text style={[styles.meta, { color: palette.textSecondary }]}>
                Members:{' '}
                {alerts
                  .map((a) => `${a.userId}[${a.status}${a.escalated ? '/ESC' : ''}]`)
                  .join(', ')}
              </Text>
            </View>
          ))
        )}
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
  gpsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  gpsInfo: {
    flex: 1,
    gap: 2,
  },
  coordText: {
    fontSize: 12,
    fontWeight: '700',
  },
  gpsBtn: {
    minHeight: 40,
    borderWidth: 1,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.sm,
  },
  gpsBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  watchPill: {
    minHeight: 38,
    borderWidth: 1,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.sm,
  },
  watchText: {
    fontSize: 12,
    fontWeight: '700',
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
