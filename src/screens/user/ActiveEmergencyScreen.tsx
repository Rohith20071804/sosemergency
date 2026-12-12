import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { EmergencyMapView } from '../../components/EmergencyMapView';
import { QuickRoleBar } from '../../components/QuickRoleBar';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SimulationBanner } from '../../components/SimulationBanner';
import { getThemeColors, RADII, SPACING } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import type { UserStackParamList } from '../../navigation/types';
import { readDeviceBattery } from '../../services/location/batteryService';
import { simulatedDepartmentNotificationService } from '../../services/department/departmentNotificationService';
import {
  listLocationTrajectory,
  recordLocationUpdate,
  sampleLocationUpdate,
  type LocationMode,
} from '../../services/location/locationService';
import {
  getSOSAlertById,
  resolveSOSAlert,
  stopSharingForSOS,
} from '../../services/sos/sosService';
import type { DepartmentNotification, LocationUpdate, SOSAlert } from '../../types/models';

type Props = NativeStackScreenProps<UserStackParamList, 'ActiveEmergency'>;

export function ActiveEmergencyScreen({ navigation, route }: Props) {
  const palette = getThemeColors(useColorScheme());
  const { user } = useAuth();
  const [alert, setAlert] = useState<SOSAlert | null>(null);
  const [deptNotifications, setDeptNotifications] = useState<DepartmentNotification[]>([]);
  const [trajectory, setTrajectory] = useState<LocationUpdate[]>([]);
  const [streamMode, setStreamMode] = useState<LocationMode>('SIM_WALKING');
  const [autoStream, setAutoStream] = useState(true);
  const [smsVisible, setSmsVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const stepRef = useRef(0);

  useEffect(() => {
    let active = true;
    const syncDeptStatus = async () => {
      if (!user) return;
      const found = await getSOSAlertById(route.params.alertId);
      if (!active) return;
      setAlert(found);
      if (found) {
        const [pts, depts] = await Promise.all([
          listLocationTrajectory(found.alertId, found.sharingStopped),
          simulatedDepartmentNotificationService.listNotificationsForActor(user),
        ]);
        if (active) {
          if (pts.length > 0) {
            setTrajectory(pts);
            stepRef.current = pts.length;
          }
          setDeptNotifications(
            depts.filter(
              (d) =>
                d.alertId === found.alertId ||
                (found.incidentId !== null && d.incidentId === found.incidentId) ||
                d.memberAlerts.some((m) => m.alertId === found.alertId)
            )
          );
        }
      }
    };
    void syncDeptStatus();
    const poll = setInterval(() => void syncDeptStatus(), 3000);
    return () => {
      active = false;
      clearInterval(poll);
    };
  }, [route.params.alertId, user]);

  useEffect(() => {
    if (!autoStream || !alert || alert.sharingStopped || alert.status === 'RESOLVED' || alert.status === 'CANCELLED') {
      return;
    }
    const timer = setInterval(async () => {
      try {
        stepRef.current += 1;
        const base = {
          latitude: alert.latitude ?? 15.3941,
          longitude: alert.longitude ?? 75.1189,
        };
        const sampled = await sampleLocationUpdate(streamMode, base, stepRef.current);
        const bat = await readDeviceBattery();
        const ping = await recordLocationUpdate({
          alert,
          latitude: sampled.latitude,
          longitude: sampled.longitude,
          accuracyMeters: sampled.accuracyMeters,
          batteryPercentage: bat.batteryPercentage,
          isSimulated: sampled.isSimulated,
        });
        setTrajectory((prev) => [...prev, ping]);
        setAlert((prev) =>
          prev
            ? {
                ...prev,
                latitude: ping.latitude,
                longitude: ping.longitude,
                batteryPercentage: ping.batteryPercentage,
                timestamp: ping.timestamp,
              }
            : prev
        );
      } catch {
        // ignore if sharing stopped concurrently
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [autoStream, alert, streamMode]);

  const handleStopSharing = async () => {
    if (!user || !alert || busy) return;
    setBusy(true);
    try {
      const updated = await stopSharingForSOS(alert.alertId, user.uid);
      setAlert(updated);
      setAutoStream(false);
      setSmsVisible(false);
    } finally {
      setBusy(false);
    }
  };

  const handleResolve = async () => {
    if (!user || !alert || busy) return;
    setBusy(true);
    try {
      await resolveSOSAlert(alert.alertId, user.uid);
      navigation.popToTop();
    } finally {
      setBusy(false);
    }
  };

  const smsLink =
    alert && alert.latitude !== null && alert.longitude !== null
      ? `https://www.openstreetmap.org/?mlat=${alert.latitude.toFixed(6)}&mlon=${alert.longitude.toFixed(6)}#map=17/${alert.latitude.toFixed(6)}/${alert.longitude.toFixed(6)}`
      : null;

  return (
    <ScreenContainer>
      <SimulationBanner />
      <QuickRoleBar />

      <View
        style={[
          styles.card,
          { backgroundColor: palette.emergencyRedSoft, borderColor: palette.emergencyRed },
        ]}
      >
        <View style={styles.row}>
          <Ionicons name="radio" size={24} color={palette.emergencyRed} />
          <View style={styles.info}>
            <Text style={[styles.title, { color: palette.textPrimary }]}>
              SOS Status: {alert?.status ?? 'LOADING'} ({alert?.category ?? 'General'})
            </Text>
            <Text style={[styles.meta, { color: palette.textSecondary }]}>
              Alert ID: {route.params.alertId}
            </Text>
          </View>
        </View>
      </View>

      {alert && !alert.sharingStopped && (
        <EmergencyMapView
          alerts={[alert]}
          trajectories={{ [alert.alertId]: trajectory }}
          height={210}
          interactiveHint={`Live trail: ${trajectory.length} point(s) • Streaming every 3s`}
        />
      )}

      {alert && (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
            Live Telemetry &amp; Response Status
          </Text>
          <Text style={[styles.meta, { color: palette.textSecondary }]}>
            Location Sharing:{' '}
            {alert.sharingStopped
              ? 'Stopped by user'
              : `${alert.latitude?.toFixed(5) ?? '--'}, ${alert.longitude?.toFixed(5) ?? '--'}${alert.isSimulatedLocation ? ' (simulated)' : ' (Live GPS)'}`}
          </Text>
          <Text style={[styles.meta, { color: palette.textSecondary }]}>
            Battery: {alert.batteryPercentage ?? '--'}%
            {alert.batterySimulated ? ' (simulated)' : ''} &bull; Pings sent: {trajectory.length}
          </Text>
          <Text style={[styles.meta, { color: palette.textSecondary }]}>
            Responder: {alert.acknowledgedBy ?? 'Waiting for primary responder...'}
          </Text>
          <Text style={[styles.meta, { color: palette.textSecondary }]}>
            Escalation: {alert.escalated ? 'Escalated to secondary contacts' : 'Monitoring'}
          </Text>
          {alert.note && (
            <Text style={[styles.meta, { color: palette.textPrimary }]}>Note: {alert.note}</Text>
          )}
        </View>
      )}

      {deptNotifications.length > 0 && (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.responderBlue }]}>
          <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
            Simulated Department Dispatch Status
          </Text>
          {deptNotifications.map((dn) => (
            <View
              key={dn.notificationId}
              style={{
                borderTopWidth: 1,
                borderTopColor: palette.border,
                paddingTop: 6,
                gap: 2,
              }}
            >
              <Text style={[styles.meta, { color: palette.textPrimary, fontWeight: '700' }]}>
                {dn.departmentType} Department &bull; {dn.notificationStatus} (SIMULATED)
              </Text>
              <Text style={[styles.meta, { color: palette.responderBlue }]}>
                Response Status: {dn.responseStatus}
                {dn.responderName ? ` (Assigned: ${dn.responderName})` : ''}
              </Text>
              {dn.responseNotes && (
                <Text style={[styles.meta, { color: palette.textSecondary }]}>
                  Dispatch Note: {dn.responseNotes}
                </Text>
              )}
            </View>
          ))}
        </View>
      )}

      {alert && !alert.sharingStopped && (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
            Movement Stream (Every 3s)
          </Text>
          <View style={styles.chipRow}>
            {(
              [
                ['SIM_WALKING', 'Walk'],
                ['SIM_VEHICLE', 'Vehicle'],
                ['REAL_GPS', 'Device GPS'],
              ] as const
            ).map(([m, label]) => (
              <Pressable
                key={m}
                onPress={() => setStreamMode(m)}
                style={[
                  styles.chip,
                  {
                    borderColor: streamMode === m ? palette.responderBlue : palette.border,
                    backgroundColor:
                      streamMode === m ? palette.responderBlueSoft : palette.background,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: palette.textPrimary }]}>{label}</Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() => setAutoStream((v) => !v)}
              style={[
                styles.chip,
                {
                  borderColor: autoStream ? palette.emerald : palette.border,
                  backgroundColor: autoStream ? palette.emeraldSoft : palette.background,
                },
              ]}
            >
              <Text style={[styles.chipText, { color: palette.textPrimary }]}>
                {autoStream ? 'Auto: ON' : 'Auto: PAUSED'}
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {alert && !alert.sharingStopped && (
        <Pressable
          accessibilityRole="button"
          onPress={() => setSmsVisible((v) => !v)}
          style={[
            styles.actionBtn,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Ionicons name="chatbubble-ellipses-outline" size={20} color={palette.amber} />
          <Text style={[styles.actionBtnText, { color: palette.textPrimary }]}>
            {smsVisible ? 'Hide Offline SMS Payload' : 'Simulated Offline SMS Payload'}
          </Text>
        </Pressable>
      )}

      {smsVisible && alert && !alert.sharingStopped && (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.amber }]}>
          <Text style={[styles.sectionTitle, { color: palette.amber }]}>
            OFFLINE SMS FALLBACK (SIMULATION)
          </Text>
          <Text style={[styles.meta, { color: palette.textPrimary }]}>
            [SIMULATION] SOS from {user?.name}. Coords: {alert.latitude?.toFixed(5)},{' '}
            {alert.longitude?.toFixed(5)}. Map: {smsLink ?? 'N/A'}
          </Text>
        </View>
      )}

      {alert && !alert.sharingStopped && (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={handleStopSharing}
          style={[
            styles.actionBtn,
            { backgroundColor: palette.amberSoft, borderColor: palette.amber },
          ]}
        >
          <Ionicons name="eye-off-outline" size={20} color={palette.amber} />
          <Text style={[styles.actionBtnText, { color: palette.textPrimary }]}>
            Stop Sharing Location
          </Text>
        </Pressable>
      )}

      <Pressable
        accessibilityRole="button"
        disabled={busy || !alert}
        onPress={handleResolve}
        style={[
          styles.actionBtn,
          { backgroundColor: palette.emerald, borderColor: palette.emerald },
        ]}
      >
        <Ionicons name="checkmark-circle-outline" size={22} color="#FFFFFF" />
        <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>
          I&apos;m Safe (Resolve SOS)
        </Text>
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  info: {
    flex: 1,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 4,
  },
  meta: {
    fontSize: 12,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    minHeight: 36,
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  actionBtn: {
    minHeight: 50,
    borderWidth: 1.5,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  actionBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
});
