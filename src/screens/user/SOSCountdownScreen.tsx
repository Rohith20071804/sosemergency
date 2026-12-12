import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  Vibration,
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
import {
  activatePendingSOS,
  cancelPendingSOS,
  getSOSAlertById,
} from '../../services/sos/sosService';

type Props = NativeStackScreenProps<UserStackParamList, 'SOSCountdown'>;

export function SOSCountdownScreen({ navigation, route }: Props) {
  const palette = getThemeColors(useColorScheme());
  const { user } = useAuth();
  const totalSeconds = COORDINATION_CONFIG.sosCountdownSeconds;
  const [secondsLeft, setSecondsLeft] = useState<number>(totalSeconds);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const settledRef = useRef(false);

  useEffect(() => {
    if (Platform.OS !== 'web') {
      try {
        Vibration.vibrate([120, 80, 120]);
      } catch {
        // Ignore unsupported vibration
      }
    }

    let active = true;
    const startDeadline = { value: Date.now() + totalSeconds * 1000 };

    getSOSAlertById(route.params.alertId).then((existing) => {
      if (!active || !existing) return;
      if (existing.status === 'ACTIVE' || existing.status === 'ACKNOWLEDGED' || existing.status === 'EN_ROUTE') {
        settledRef.current = true;
        navigation.replace('ActiveEmergency', { alertId: existing.alertId });
        return;
      }
      if (existing.status === 'CANCELLED' || existing.status === 'RESOLVED') {
        settledRef.current = true;
        navigation.popToTop();
        return;
      }
      startDeadline.value = existing.createdAt + totalSeconds * 1000;
    });

    const timer = setInterval(() => {
      if (!active || settledRef.current) return;
      const remaining = Math.max(0, Math.ceil((startDeadline.value - Date.now()) / 1000));
      setSecondsLeft(remaining);

      if (remaining <= 0 && user && !settledRef.current) {
        settledRef.current = true;
        clearInterval(timer);
        activatePendingSOS(route.params.alertId, user.uid, user)
          .then((activated) => {
            if (active) {
              navigation.replace('ActiveEmergency', { alertId: activated.alertId });
            }
          })
          .catch((err) => {
            if (active) {
              setError(err instanceof Error ? err.message : 'Unable to activate SOS.');
            }
          });
      }
    }, 200);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [navigation, route.params.alertId, totalSeconds, user]);

  const handleCancel = async () => {
    if (!user || busy || settledRef.current) return;
    settledRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await cancelPendingSOS(route.params.alertId, user.uid);
      navigation.popToTop();
    } catch (err) {
      settledRef.current = false;
      setError(err instanceof Error ? err.message : 'Cancellation failed.');
    } finally {
      setBusy(false);
    }
  };

  const progressRatio = Math.max(0, Math.min(1, secondsLeft / Math.max(1, totalSeconds)));

  return (
    <ScreenContainer scrollable={false}>
      <SimulationBanner />

      <View style={styles.center}>
        <Text style={[styles.eyebrow, { color: palette.amber }]}>
          ACCIDENTAL-TAP PROTECTION WINDOW
        </Text>

        <View
          style={[
            styles.ring,
            {
              borderColor: palette.amber,
              backgroundColor: palette.amberSoft,
            },
          ]}
        >
          <Text style={[styles.countText, { color: palette.textPrimary }]}>{secondsLeft}s</Text>
          <Text style={[styles.countLabel, { color: palette.textSecondary }]}>Dispatching</Text>
        </View>

        <View style={[styles.progressTrack, { backgroundColor: palette.surfaceElevated }]}>
          <View
            style={[
              styles.progressFill,
              { backgroundColor: palette.amber, width: `${Math.round(progressRatio * 100)}%` },
            ]}
          />
        </View>

        <Text style={[styles.notice, { color: palette.textSecondary }]}>
          No responder or trusted contact is notified until the countdown finishes.
        </Text>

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

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel SOS Countdown"
          disabled={busy}
          onPress={handleCancel}
          style={({ pressed }) => [
            styles.cancelBtn,
            {
              backgroundColor: palette.textPrimary,
              opacity: pressed || busy ? 0.8 : 1,
            },
          ]}
        >
          {busy ? (
            <ActivityIndicator color={palette.background} />
          ) : (
            <>
              <Ionicons name="close-circle" size={24} color={palette.background} />
              <Text style={[styles.cancelBtnText, { color: palette.background }]}>CANCEL SOS</Text>
            </>
          )}
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  ring: {
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: {
    fontSize: 54,
    fontWeight: '900',
  },
  countLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  progressTrack: {
    width: '100%',
    height: 10,
    borderRadius: RADII.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
  notice: {
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: SPACING.md,
  },
  errorBox: {
    width: '100%',
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm,
  },
  errorText: {
    fontSize: 13,
    textAlign: 'center',
    fontWeight: '600',
  },
  cancelBtn: {
    width: '100%',
    minHeight: 58,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  cancelBtnText: {
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 1,
  },
});
