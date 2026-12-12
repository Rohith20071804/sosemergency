import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SimulationBanner } from '../../components/SimulationBanner';
import { COORDINATION_CONFIG } from '../../constants/config';
import { getThemeColors, RADII, SPACING } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import type { UserStackParamList } from '../../navigation/types';
import { readDeviceBattery, type BatteryReading } from '../../services/location/batteryService';
import {
  FALLBACK_HUBBALLI_ANCHOR,
  getLiveCurrentPosition,
  watchLivePosition,
  type SampleCoordinate,
} from '../../services/location/locationService';
import { getActiveSOSForUser, triggerSOSAlert } from '../../services/sos/sosService';
import type { SOSAlert } from '../../types/models';

type Props = NativeStackScreenProps<UserStackParamList, 'UserDashboard'>;

export function UserDashboardScreen({ navigation }: Props) {
  const palette = getThemeColors(useColorScheme());
  const { user } = useAuth();
  const [battery, setBattery] = useState<BatteryReading>({
    batteryPercentage: 84,
    batterySimulated: true,
  });
  const [liveLocation, setLiveLocation] = useState<SampleCoordinate>({
    ...FALLBACK_HUBBALLI_ANCHOR,
    accuracyMeters: null,
    isSimulated: true,
  });
  const [activeAlert, setActiveAlert] = useState<SOSAlert | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const syncState = () => {
      if (!user) return;
      Promise.all([
        readDeviceBattery(),
        getActiveSOSForUser(user.uid),
        getLiveCurrentPosition(),
      ]).then(([bat, openAlert, pos]) => {
        if (!active) return;
        setBattery(bat);
        setActiveAlert(openAlert);
        setLiveLocation(pos);
      });
    };
    syncState();
    const unsubFocus = navigation.addListener('focus', syncState);
    const unsubWatch = watchLivePosition((pos) => {
      if (active) setLiveLocation(pos);
    });
    return () => {
      active = false;
      unsubFocus();
      unsubWatch();
    };
  }, [navigation, user]);

  const handleSOSPress = async () => {
    if (!user || busy) return;
    setError(null);
    setBusy(true);
    try {
      if (activeAlert) {
        if (activeAlert.status === 'PENDING') {
          navigation.navigate('SOSCountdown', { alertId: activeAlert.alertId });
        } else {
          navigation.navigate('ActiveEmergency', { alertId: activeAlert.alertId });
        }
        return;
      }

      const freshPos = await getLiveCurrentPosition();
      setLiveLocation(freshPos);
      const idempotencyKey = `tap_${user.uid}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const pending = await triggerSOSAlert({
        user,
        idempotencyKey,
        latitude: freshPos.latitude,
        longitude: freshPos.longitude,
        batteryPercentage: battery.batteryPercentage,
        batterySimulated: battery.batterySimulated,
        isSimulatedLocation: freshPos.isSimulated,
        initialStatus: 'PENDING',
      });
      setActiveAlert(pending);
      navigation.navigate('SOSCountdown', { alertId: pending.alertId });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start SOS.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenContainer>
      <SimulationBanner />

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.greeting, { color: palette.textPrimary }]}>
          Hi, {user?.name ?? 'User'}
        </Text>
        <Text style={[styles.subText, { color: palette.textSecondary }]}>
          Trusted Contacts: {user?.trustedContacts.length ?? 0} configured
        </Text>
        <View style={styles.telemetryRow}>
          <Ionicons name="battery-half" size={16} color={palette.emerald} />
          <Text style={[styles.telemetryText, { color: palette.textPrimary }]}>
            Battery: {battery.batteryPercentage}%
            {battery.batterySimulated ? ' (simulated)' : ''}
          </Text>
        </View>
        <View style={styles.telemetryRow}>
          <Ionicons name="locate" size={16} color={palette.responderBlue} />
          <Text style={[styles.telemetryText, { color: palette.textSecondary }]}>
            Location: {liveLocation.latitude.toFixed(5)}, {liveLocation.longitude.toFixed(5)}
            {liveLocation.isSimulated
              ? ' (fallback)'
              : ` • Live GPS (±${liveLocation.accuracyMeters ?? '?'}m)`}
          </Text>
        </View>
      </View>

      {error && (
        <View
          style={[
            styles.errorBox,
            { backgroundColor: palette.emergencyRedSoft, borderColor: palette.emergencyRed },
          ]}
        >
          <Text style={[styles.errorText, { color: palette.textPrimary }]}>{error}</Text>
        </View>
      )}

      <View style={styles.sosCenter}>
        {activeAlert ? (
          <Pressable
            accessibilityRole="button"
            onPress={handleSOSPress}
            style={[
              styles.activeResumeCard,
              {
                backgroundColor: palette.emergencyRedSoft,
                borderColor: palette.emergencyRed,
              },
            ]}
          >
            <Ionicons name="alert-circle" size={32} color={palette.emergencyRed} />
            <Text style={[styles.activeResumeTitle, { color: palette.textPrimary }]}>
              Active SOS Session ({activeAlert.status})
            </Text>
            <Text style={[styles.activeResumeSub, { color: palette.textSecondary }]}>
              Tap to view live emergency controls
            </Text>
          </Pressable>
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Trigger Emergency SOS"
              disabled={busy}
              onPress={handleSOSPress}
              style={({ pressed }) => [
                styles.sosButton,
                {
                  backgroundColor: palette.emergencyRed,
                  borderColor: '#FCA5A5',
                  transform: [{ scale: pressed ? 0.96 : 1 }],
                },
              ]}
            >
              {busy ? (
                <ActivityIndicator size="large" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="shield" size={44} color="#FFFFFF" />
                  <Text style={styles.sosButtonText}>SOS</Text>
                  <Text style={styles.sosButtonSub}>
                    {COORDINATION_CONFIG.sosCountdownSeconds}s Cancellable
                  </Text>
                </>
              )}
            </Pressable>
            <Text style={[styles.helperText, { color: palette.textSecondary }]}>
              Pressing SOS starts a {COORDINATION_CONFIG.sosCountdownSeconds}-second countdown before
              notifying trusted contacts.
            </Text>
          </>
        )}
      </View>

      <View style={styles.actionsGrid}>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('TrustedContacts')}
          style={[styles.navBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Ionicons name="people-outline" size={20} color={palette.responderBlue} />
          <Text style={[styles.navBtnText, { color: palette.textPrimary }]}>Contacts</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('LiveLocationMap')}
          style={[styles.navBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Ionicons name="map-outline" size={20} color={palette.emerald} />
          <Text style={[styles.navBtnText, { color: palette.textPrimary }]}>Live Map</Text>
        </Pressable>
      </View>

      <View style={styles.actionsGrid}>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('EmergencyHistory')}
          style={[styles.navBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Ionicons name="time-outline" size={20} color={palette.responderBlue} />
          <Text style={[styles.navBtnText, { color: palette.textPrimary }]}>History</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('ProfileSettings')}
          style={[styles.navBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Ionicons name="settings-outline" size={20} color={palette.textPrimary} />
          <Text style={[styles.navBtnText, { color: palette.textPrimary }]}>Settings</Text>
        </Pressable>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => navigation.navigate('JudgeDemo')}
        style={[
          styles.navBtn,
          { backgroundColor: palette.amberSoft, borderColor: palette.amber },
        ]}
      >
        <Ionicons name="locate" size={20} color={palette.amber} />
        <Text style={[styles.navBtnText, { color: palette.textPrimary }]}>
          Live Location &amp; Multi-User Coordination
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
    gap: 6,
  },
  greeting: {
    fontSize: 20,
    fontWeight: '800',
  },
  subText: {
    fontSize: 13,
  },
  telemetryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  telemetryText: {
    fontSize: 13,
    fontWeight: '600',
  },
  errorBox: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
  },
  sosCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.lg,
    gap: SPACING.md,
  },
  sosButton: {
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
  sosButtonText: {
    color: '#FFFFFF',
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: 2,
    marginTop: 4,
  },
  sosButtonSub: {
    color: '#FEE2E2',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  helperText: {
    fontSize: 12,
    textAlign: 'center',
    paddingHorizontal: SPACING.md,
  },
  activeResumeCard: {
    width: '100%',
    borderWidth: 1.5,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.xs,
  },
  activeResumeTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  activeResumeSub: {
    fontSize: 13,
  },
  actionsGrid: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  navBtn: {
    flex: 1,
    minHeight: 52,
    borderWidth: 1,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  navBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
