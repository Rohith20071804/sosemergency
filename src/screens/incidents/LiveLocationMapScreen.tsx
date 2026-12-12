import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { EmergencyMapView } from '../../components/EmergencyMapView';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SimulationBanner } from '../../components/SimulationBanner';
import { getThemeColors, RADII, SPACING } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import { readDeviceBattery } from '../../services/location/batteryService';
import {
  FALLBACK_HUBBALLI_ANCHOR,
  getLiveCurrentPosition,
  listLocationTrajectory,
  PRESET_LOCATIONS,
  recordLocationUpdate,
  sampleLocationUpdate,
  watchLivePosition,
  type LocationMode,
  type SampleCoordinate,
} from '../../services/location/locationService';
import { getActiveSOSForUser } from '../../services/sos/sosService';
import type { LocationUpdate, SOSAlert } from '../../types/models';

export function LiveLocationMapScreen() {
  const palette = getThemeColors(useColorScheme());
  const { user } = useAuth();
  const [alert, setAlert] = useState<SOSAlert | null>(null);
  const [trajectory, setTrajectory] = useState<LocationUpdate[]>([]);
  const [livePos, setLivePos] = useState<SampleCoordinate>({
    ...FALLBACK_HUBBALLI_ANCHOR,
    accuracyMeters: null,
    isSimulated: true,
  });
  const [mode, setMode] = useState<LocationMode>('REAL_GPS');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    let active = true;
    getLiveCurrentPosition().then((pos) => {
      if (active) setLivePos(pos);
    });
    const unsubWatch = watchLivePosition((pos) => {
      if (active) setLivePos(pos);
    });
    getActiveSOSForUser(user.uid).then(async (found) => {
      if (!active) return;
      setAlert(found);
      if (found) {
        const pts = await listLocationTrajectory(found.alertId, found.sharingStopped);
        if (active) setTrajectory(pts);
      }
    });
    return () => {
      active = false;
      unsubWatch();
    };
  }, [user]);

  const handleSendPing = async () => {
    if (!alert || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const base = {
        latitude: alert.latitude ?? PRESET_LOCATIONS.userA.latitude,
        longitude: alert.longitude ?? PRESET_LOCATIONS.userA.longitude,
      };
      const sampled = await sampleLocationUpdate(mode, base, trajectory.length + 1);
      if (sampled.notice) setNotice(sampled.notice);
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
              isSimulatedLocation: ping.isSimulated,
              timestamp: ping.timestamp,
            }
          : prev
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to send location ping.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenContainer>
      <SimulationBanner />

      <EmergencyMapView
        alerts={alert ? [alert] : []}
        trajectories={alert ? { [alert.alertId]: trajectory } : {}}
        userLocation={livePos}
        height={260}
      />

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>GPS &amp; Simulation Source</Text>
        <View style={styles.modeGrid}>
          {(
            [
              ['SIM_WALKING', 'Sim Walking'],
              ['SIM_VEHICLE', 'Sim Vehicle'],
              ['SIM_STATIONARY', 'Sim Static'],
              ['REAL_GPS', 'Device GPS'],
            ] as const
          ).map(([value, label]) => (
            <Pressable
              key={value}
              onPress={() => setMode(value)}
              style={[
                styles.modeBtn,
                {
                  borderColor: mode === value ? palette.responderBlue : palette.border,
                  backgroundColor:
                    mode === value ? palette.responderBlueSoft : palette.background,
                },
              ]}
            >
              <Text style={[styles.modeText, { color: palette.textPrimary }]}>{label}</Text>
            </Pressable>
          ))}
        </View>

        {notice && (
          <Text style={[styles.notice, { color: palette.amber }]}>{notice}</Text>
        )}

        <Pressable
          accessibilityRole="button"
          disabled={!alert || alert.sharingStopped || busy}
          onPress={handleSendPing}
          style={[
            styles.pingBtn,
            {
              backgroundColor:
                alert && !alert.sharingStopped ? palette.responderBlue : palette.surfaceElevated,
            },
          ]}
        >
          <Ionicons
            name="navigate"
            size={18}
            color={alert && !alert.sharingStopped ? '#070B14' : palette.textSecondary}
          />
          <Text
            style={[
              styles.pingBtnText,
              {
                color: alert && !alert.sharingStopped ? '#070B14' : palette.textSecondary,
              },
            ]}
          >
            {alert
              ? alert.sharingStopped
                ? 'Sharing Stopped'
                : 'Send Live Location Update'
              : 'Trigger SOS to Share Live Location'}
          </Text>
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>
          Trajectory Points ({trajectory.length})
        </Text>
        {trajectory.length === 0 ? (
          <Text style={[styles.empty, { color: palette.textSecondary }]}>
            No movement updates recorded yet for the active alert.
          </Text>
        ) : (
          trajectory
            .slice(-6)
            .reverse()
            .map((pt) => (
              <Text key={pt.updateId} style={[styles.pointRow, { color: palette.textSecondary }]}>
                {pt.latitude.toFixed(5)}, {pt.longitude.toFixed(5)} &bull;{' '}
                {pt.isSimulated ? 'Simulated' : 'GPS'} &bull; Bat {pt.batteryPercentage ?? '--'}%
              </Text>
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
  title: {
    fontSize: 15,
    fontWeight: '800',
  },
  modeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  modeBtn: {
    minHeight: 42,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    justifyContent: 'center',
  },
  modeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  notice: {
    fontSize: 12,
    fontWeight: '600',
  },
  pingBtn: {
    minHeight: 48,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  pingBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  empty: {
    fontSize: 12,
  },
  pointRow: {
    fontSize: 12,
  },
});
