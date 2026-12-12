import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { EmergencyMapView } from '../../components/EmergencyMapView';
import { QuickRoleBar } from '../../components/QuickRoleBar';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SimulationBanner } from '../../components/SimulationBanner';
import { COORDINATION_CONFIG } from '../../constants/config';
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
import {
  estimateTravelEtaSeconds,
  formatDistance,
  formatEtaEstimate,
  haversineDistanceMeters,
} from '../../utils/geo';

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

type MapTapMode = 'DROP_SOS' | 'MOVE_RESPONDER';

export function JudgeDemoScreen() {
  const palette = getThemeColors(useColorScheme());
  const [livePos, setLivePos] = useState<SampleCoordinate>({
    ...FALLBACK_HUBBALLI_ANCHOR,
    accuracyMeters: null,
    isSimulated: true,
    notice: 'Requesting live device GPS...',
  });
  const [responderPos, setResponderPos] = useState(() =>
    offsetCoordinates(FALLBACK_HUBBALLI_ANCHOR.latitude, FALLBACK_HUBBALLI_ANCHOR.longitude, 550, 420)
  );
  const [mapTapMode, setMapTapMode] = useState<MapTapMode>('DROP_SOS');
  const [watchingGps, setWatchingGps] = useState(true);
  const [incidents, setIncidents] = useState<{ incident: Incident; alerts: SOSAlert[] }[]>([]);
  const [statusLog, setStatusLog] = useState<string>(
    'Acquiring live GPS. Tap anywhere on the map to drop an SOS or move responder!'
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
      setResponderPos(offsetCoordinates(pos.latitude, pos.longitude, 550, 420));
      setStatusLog(
        pos.isSimulated
          ? pos.notice ?? 'Using Hubballi fallback coordinates. Tap map to drop alerts!'
          : `Live GPS locked (${pos.latitude.toFixed(5)}, ${pos.longitude.toFixed(5)}, ±${pos.accuracyMeters ?? '?'}m). Tap map to interact!`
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

  const handleMapTap = async (lat: number, lng: number) => {
    if (mapTapMode === 'MOVE_RESPONDER') {
      setResponderPos({ latitude: lat, longitude: lng });
      setStatusLog(`Moved Responder to (${lat.toFixed(5)}, ${lng.toFixed(5)}) — ETAs updated live.`);
      return;
    }

    if (busy) return;
    setBusy(true);
    try {
      const bat = await readDeviceBattery();
      const mapUser: UserProfile = {
        ...SIM_USERS[0],
        uid: `pin_${Date.now().toString(36)}`,
        name: 'Map Pin User',
      };
      const pending = await triggerSOSAlert({
        user: mapUser,
        idempotencyKey: `map_tap_${Date.now()}`,
        latitude: lat,
        longitude: lng,
        batteryPercentage: bat.batteryPercentage,
        batterySimulated: bat.batterySimulated,
        isSimulatedLocation: true,
        category: 'General',
        note: 'Dropped interactively on map',
      });
      const active = await activatePendingSOS(pending.alertId, mapUser.uid, mapUser);
      setStatusLog(
        `Dropped interactive SOS (${active.alertId.slice(0, 10)}) at ${lat.toFixed(5)}, ${lng.toFixed(5)} -> Incident ${active.incidentId ?? 'assigned'}.`
      );
      await refresh();
    } finally {
      setBusy(false);
    }
  };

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
      setStatusLog('Cleared all alerts, incidents, trajectories, and notifications.');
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
      const p2 = offsetCoordinates(livePos.latitude, livePos.longitude, 120, 95);
      const p3 = offsetCoordinates(livePos.latitude, livePos.longitude, -140, -160);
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
      const distant = offsetCoordinates(livePos.latitude, livePos.longitude, 2600, 1900);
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

  const handleInlineResponderAction = async (
    alertId: string,
    status: 'ACKNOWLEDGED' | 'EN_ROUTE' | 'RESOLVED'
  ) => {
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
      const res = await recordResponderAction({
        alertId,
        responder: priya,
        status,
        responderLatitude: responderPos.latitude,
        responderLongitude: responderPos.longitude,
      });
      setStatusLog(
        `Priya updated ${res.alert.userId} to ${status} (Dist: ${formatDistance(res.action.distanceMeters)}, ETA: ${formatEtaEstimate(res.action.etaSeconds)}).`
      );
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const allAlerts = incidents.flatMap((x) => x.alerts);

  return (
    <ScreenContainer>
      <SimulationBanner label="LIVE GPS & INTERACTIVE COORDINATION — No Real Emergency Dispatch" />
      <QuickRoleBar />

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

        <View style={styles.toggleRow}>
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
              GPS: {watchingGps ? 'LIVE' : 'PAUSED'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() =>
              setMapTapMode((m) => (m === 'DROP_SOS' ? 'MOVE_RESPONDER' : 'DROP_SOS'))
            }
            style={[
              styles.watchPill,
              {
                backgroundColor:
                  mapTapMode === 'DROP_SOS' ? palette.emergencyRedSoft : palette.responderBlueSoft,
                borderColor:
                  mapTapMode === 'DROP_SOS' ? palette.emergencyRed : palette.responderBlue,
              },
            ]}
          >
            <Ionicons
              name={mapTapMode === 'DROP_SOS' ? 'add-circle-outline' : 'navigate-outline'}
              size={15}
              color={mapTapMode === 'DROP_SOS' ? palette.emergencyRed : palette.responderBlue}
            />
            <Text style={[styles.watchText, { color: palette.textPrimary }]}>
              {mapTapMode === 'DROP_SOS' ? 'Map Tap: Drop SOS' : 'Map Tap: Move Responder'}
            </Text>
          </Pressable>
        </View>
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
        responderCoordinate={responderPos}
        height={265}
        interactiveHint={
          mapTapMode === 'DROP_SOS'
            ? 'Interactive Map: Click anywhere on the street to drop a live SOS alert'
            : 'Interactive Map: Click anywhere on the street to reposition Responder & ETA'
        }
        onMapSelectCoordinate={handleMapTap}
      />

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>
          Multi-User Scenario Quick Triggers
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
            onPress={handleResetDemo}
            style={[styles.btn, { backgroundColor: palette.background, borderWidth: 1, borderColor: palette.border }]}
          >
            <Text style={[styles.darkBtnText, { color: palette.textSecondary }]}>Reset All Alerts</Text>
          </Pressable>
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>
          Interactive Grouped Incidents ({incidents.length})
        </Text>
        {incidents.length === 0 ? (
          <Text style={[styles.meta, { color: palette.textSecondary }]}>
            Click the OpenStreetMap above or tap &ldquo;1. Trigger SOS at My Live Location&rdquo;.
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
              {alerts.map((a) => {
                const dist =
                  a.latitude !== null && a.longitude !== null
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
                  <View key={a.alertId} style={[styles.memberRow, { borderTopColor: palette.border }]}>
                    <Text style={[styles.meta, { color: palette.textPrimary }]}>
                      {a.userId} &bull; <Text style={{ fontWeight: '800' }}>{a.status}</Text>
                      {a.escalated ? ' (ESCALATED)' : ''} &bull; {formatDistance(dist)} (
                      {formatEtaEstimate(eta)})
                    </Text>
                    {a.status !== 'RESOLVED' && a.status !== 'CANCELLED' && (
                      <View style={styles.inlineBtns}>
                        {a.status === 'ACTIVE' && (
                          <Pressable
                            disabled={busy}
                            onPress={() => handleInlineResponderAction(a.alertId, 'ACKNOWLEDGED')}
                            style={[styles.inlineBtn, { backgroundColor: palette.responderBlue }]}
                          >
                            <Text style={styles.inlineBtnDark}>Acknowledge</Text>
                          </Pressable>
                        )}
                        {a.status === 'ACKNOWLEDGED' && (
                          <Pressable
                            disabled={busy}
                            onPress={() => handleInlineResponderAction(a.alertId, 'EN_ROUTE')}
                            style={[styles.inlineBtn, { backgroundColor: palette.amber }]}
                          >
                            <Text style={styles.inlineBtnDark}>En Route</Text>
                          </Pressable>
                        )}
                        <Pressable
                          disabled={busy}
                          onPress={() => handleInlineResponderAction(a.alertId, 'RESOLVED')}
                          style={[styles.inlineBtn, { backgroundColor: palette.emerald }]}
                        >
                          <Text style={styles.inlineBtnLight}>Resolve</Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                );
              })}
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
  toggleRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  watchPill: {
    flex: 1,
    minHeight: 38,
    borderWidth: 1,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: SPACING.xs,
  },
  watchText: {
    fontSize: 11,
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
    gap: 6,
  },
  incTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  memberRow: {
    borderTopWidth: 1,
    paddingTop: 6,
    gap: 4,
  },
  inlineBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  inlineBtn: {
    minHeight: 34,
    borderRadius: RADII.md,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  inlineBtnDark: {
    color: '#070B14',
    fontSize: 11,
    fontWeight: '800',
  },
  inlineBtnLight: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  meta: {
    fontSize: 11,
  },
});
