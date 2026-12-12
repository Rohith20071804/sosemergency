import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import type { EmergencyCategory, SOSAlert } from '../../types/models';

type Props = NativeStackScreenProps<UserStackParamList, 'UserDashboard'>;

const CATEGORIES: EmergencyCategory[] = ['General', 'Medical', 'Accident', 'Harassment', 'Fire'];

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
  const [category, setCategory] = useState<EmergencyCategory>('General');
  const [note, setNote] = useState('');
  const [journeyRemainingS, setJourneyRemainingS] = useState<number | null>(null);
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

  useEffect(() => {
    if (journeyRemainingS === null || activeAlert || !user) return;
    const timer = setTimeout(() => {
      if (journeyRemainingS <= 1) {
        setJourneyRemainingS(null);
        const idempotencyKey = `journey_${user.uid}_${Date.now()}`;
        triggerSOSAlert({
          user,
          idempotencyKey,
          latitude: liveLocation.latitude,
          longitude: liveLocation.longitude,
          batteryPercentage: battery.batteryPercentage,
          batterySimulated: battery.batterySimulated,
          isSimulatedLocation: liveLocation.isSimulated,
          initialStatus: 'PENDING',
          category,
          note: note.trim() || 'Safe-journey check-in timer expired',
        })
          .then((pending) => {
            setActiveAlert(pending);
            navigation.navigate('SOSCountdown', { alertId: pending.alertId });
          })
          .catch(() => null);
      } else {
        setJourneyRemainingS((prev) => (prev !== null ? prev - 1 : null));
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [journeyRemainingS, activeAlert, user, liveLocation, battery, category, note, navigation]);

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

      const idempotencyKey = `tap_${user.uid}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const pending = await triggerSOSAlert({
        user,
        idempotencyKey,
        latitude: liveLocation.latitude,
        longitude: liveLocation.longitude,
        batteryPercentage: battery.batteryPercentage,
        batterySimulated: battery.batterySimulated,
        isSimulatedLocation: liveLocation.isSimulated,
        initialStatus: 'PENDING',
        category,
        note: note.trim() || undefined,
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
      <QuickRoleBar />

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
              ? ' (tap map to adjust)'
              : ` • Live GPS (±${liveLocation.accuracyMeters ?? '?'}m)`}
          </Text>
        </View>
      </View>

      <EmergencyMapView
        alerts={activeAlert ? [activeAlert] : []}
        userLocation={liveLocation}
        height={180}
        interactiveHint="Tap anywhere on map to reposition your active pin before SOS"
        onMapSelectCoordinate={(lat, lng) =>
          setLiveLocation({
            latitude: lat,
            longitude: lng,
            accuracyMeters: 10,
            isSimulated: true,
          })
        }
      />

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

      {!activeAlert && (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.sectionLabel, { color: palette.textSecondary }]}>
            Emergency Type &amp; Note (Optional)
          </Text>
          <View style={styles.chipRow}>
            {CATEGORIES.map((cat) => {
              const selected = category === cat;
              return (
                <Pressable
                  key={cat}
                  onPress={() => setCategory(cat)}
                  style={[
                    styles.catChip,
                    {
                      borderColor: selected ? palette.emergencyRed : palette.border,
                      backgroundColor: selected ? palette.emergencyRedSoft : palette.background,
                    },
                  ]}
                >
                  <Text style={[styles.catChipText, { color: palette.textPrimary }]}>{cat}</Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Describe emergency (e.g. Feeling unsafe near gate)..."
            placeholderTextColor={palette.textSecondary}
            style={[
              styles.input,
              {
                backgroundColor: palette.background,
                borderColor: palette.border,
                color: palette.textPrimary,
              },
            ]}
          />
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
              Tap to view live tracking, SMS fallback &amp; resolution controls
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

      {!activeAlert && (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <View style={styles.journeyHeader}>
            <Text style={[styles.sectionLabel, { color: palette.textPrimary }]}>
              Safe-Journey Check-In Timer
            </Text>
            {journeyRemainingS !== null && (
              <Text style={[styles.journeyTimer, { color: palette.amber }]}>
                {journeyRemainingS}s remaining
              </Text>
            )}
          </View>
          {journeyRemainingS === null ? (
            <View style={styles.chipRow}>
              {[15, 60].map((sec) => (
                <Pressable
                  key={sec}
                  onPress={() => setJourneyRemainingS(sec)}
                  style={[
                    styles.journeyBtn,
                    { backgroundColor: palette.responderBlueSoft, borderColor: palette.responderBlue },
                  ]}
                >
                  <Text style={[styles.catChipText, { color: palette.textPrimary }]}>
                    Start {sec}s Safe Check-In
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Pressable
              onPress={() => setJourneyRemainingS(null)}
              style={[styles.journeyConfirmBtn, { backgroundColor: palette.emerald }]}
            >
              <Text style={styles.whiteText}>Confirm Safe Arrival (Cancel Timer)</Text>
            </Pressable>
          )}
        </View>
      )}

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
    gap: 8,
  },
  greeting: {
    fontSize: 20,
    fontWeight: '800',
  },
  subText: {
    fontSize: 13,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  telemetryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  telemetryText: {
    fontSize: 12,
    fontWeight: '600',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  catChip: {
    minHeight: 34,
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.sm,
    fontSize: 13,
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
    paddingVertical: SPACING.md,
    gap: SPACING.md,
  },
  sosButton: {
    width: 184,
    height: 184,
    borderRadius: 92,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
  sosButtonText: {
    color: '#FFFFFF',
    fontSize: 32,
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
    textAlign: 'center',
  },
  journeyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  journeyTimer: {
    fontSize: 13,
    fontWeight: '800',
  },
  journeyBtn: {
    flex: 1,
    minHeight: 42,
    borderWidth: 1,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  journeyConfirmBtn: {
    minHeight: 44,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  whiteText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  actionsGrid: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  navBtn: {
    flex: 1,
    minHeight: 50,
    borderWidth: 1,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  navBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
