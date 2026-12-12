import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SimulationBanner } from '../../components/SimulationBanner';
import { getThemeColors, RADII, SPACING } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import type { UserStackParamList } from '../../navigation/types';
import {
  getSOSAlertById,
  resolveSOSAlert,
  stopSharingForSOS,
} from '../../services/sos/sosService';
import type { SOSAlert } from '../../types/models';

type Props = NativeStackScreenProps<UserStackParamList, 'ActiveEmergency'>;

export function ActiveEmergencyScreen({ navigation, route }: Props) {
  const palette = getThemeColors(useColorScheme());
  const { user } = useAuth();
  const [alert, setAlert] = useState<SOSAlert | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getSOSAlertById(route.params.alertId).then((found) => {
      if (active) setAlert(found);
    });
    return () => {
      active = false;
    };
  }, [route.params.alertId]);

  const handleStopSharing = async () => {
    if (!user || !alert || busy) return;
    setBusy(true);
    try {
      const updated = await stopSharingForSOS(alert.alertId, user.uid);
      setAlert(updated);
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

  return (
    <ScreenContainer>
      <SimulationBanner />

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
              SOS Status: {alert?.status ?? 'LOADING'}
            </Text>
            <Text style={[styles.meta, { color: palette.textSecondary }]}>
              Alert ID: {route.params.alertId}
            </Text>
          </View>
        </View>
      </View>

      {alert && (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Live Session Info</Text>
          <Text style={[styles.meta, { color: palette.textSecondary }]}>
            Location Sharing:{' '}
            {alert.sharingStopped
              ? 'Stopped by user'
              : `${alert.latitude?.toFixed(5) ?? '--'}, ${alert.longitude?.toFixed(5) ?? '--'}${alert.isSimulatedLocation ? ' (simulated)' : ''}`}
          </Text>
          <Text style={[styles.meta, { color: palette.textSecondary }]}>
            Battery: {alert.batteryPercentage ?? '--'}%
            {alert.batterySimulated ? ' (simulated)' : ''}
          </Text>
          <Text style={[styles.meta, { color: palette.textSecondary }]}>
            Responder Acknowledgment: {alert.acknowledgedBy ?? 'Waiting for responder...'}
          </Text>
          <Text style={[styles.meta, { color: palette.textSecondary }]}>
            Escalation: {alert.escalated ? 'Escalated to secondary contacts' : 'Monitoring'}
          </Text>
        </View>
      )}

      {alert && !alert.sharingStopped && (
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('LiveLocationMap')}
          style={[
            styles.actionBtn,
            { backgroundColor: palette.responderBlueSoft, borderColor: palette.responderBlue },
          ]}
        >
          <Ionicons name="map-outline" size={20} color={palette.responderBlue} />
          <Text style={[styles.actionBtnText, { color: palette.textPrimary }]}>
            Open Live GPS Map &amp; Trajectory
          </Text>
        </Pressable>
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
    fontSize: 18,
    fontWeight: '800',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  meta: {
    fontSize: 13,
  },
  actionBtn: {
    minHeight: 52,
    borderWidth: 1.5,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  actionBtnText: {
    fontSize: 15,
    fontWeight: '800',
  },
});
