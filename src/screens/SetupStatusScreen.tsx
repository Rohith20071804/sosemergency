import { StyleSheet, Text, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '../components/ScreenContainer';
import { SimulationBanner } from '../components/SimulationBanner';
import { COORDINATION_CONFIG, FIREBASE_CONFIG, isFirebaseConfigured } from '../constants/config';
import { getThemeColors, RADII, SPACING } from '../constants/theme';

export function SetupStatusScreen() {
  const palette = getThemeColors(useColorScheme());
  const firebaseReady = isFirebaseConfigured();

  return (
    <ScreenContainer>
      <SimulationBanner />

      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={styles.headerRow}>
          <Ionicons name="shield-checkmark" size={24} color={palette.emergencyRed} />
          <View style={styles.headerText}>
            <Text style={[styles.title, { color: palette.textPrimary }]}>
              PS04 Emergency SOS Guard
            </Text>
            <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
              Phase 1: Project Setup &amp; Modular Architecture
            </Text>
          </View>
        </View>
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          Firebase Configuration Status
        </Text>
        <View style={styles.statusRow}>
          <Ionicons
            name={firebaseReady ? 'checkmark-circle' : 'alert-circle'}
            size={20}
            color={firebaseReady ? palette.emerald : palette.amber}
          />
          <Text style={[styles.statusText, { color: palette.textPrimary }]}>
            {firebaseReady
              ? `Configured (${FIREBASE_CONFIG.projectId})`
              : 'Pending .env credentials (using .env.example template)'}
          </Text>
        </View>
        {!firebaseReady && (
          <Text style={[styles.hint, { color: palette.textSecondary }]}>
            Copy .env.example to .env and populate EXPO_PUBLIC_FIREBASE_* keys from your Firebase
            Console before enabling live auth and Firestore sync in Phase 2.
          </Text>
        )}
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          Configured Coordination Rules
        </Text>
        <Text style={[styles.rowText, { color: palette.textSecondary }]}>
          SOS Countdown: {COORDINATION_CONFIG.sosCountdownSeconds}s
        </Text>
        <Text style={[styles.rowText, { color: palette.textSecondary }]}>
          Incident Grouping Radius: {COORDINATION_CONFIG.incidentRadiusMeters}m
        </Text>
        <Text style={[styles.rowText, { color: palette.textSecondary }]}>
          Incident Matching Window: {COORDINATION_CONFIG.incidentWindowSeconds}s
        </Text>
        <Text style={[styles.rowText, { color: palette.textSecondary }]}>
          Escalation Timeout: {COORDINATION_CONFIG.escalationTimeoutSeconds}s
        </Text>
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  statusText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  hint: {
    fontSize: 12,
    lineHeight: 18,
  },
  rowText: {
    fontSize: 13,
  },
});
