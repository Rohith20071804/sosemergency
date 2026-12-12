import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SimulationBanner } from '../../components/SimulationBanner';
import { COORDINATION_CONFIG } from '../../constants/config';
import { getThemeColors, RADII, SPACING } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';

export function ProfileSettingsScreen() {
  const palette = getThemeColors(useColorScheme());
  const { user, isSimulationAuth, logout, authBusy } = useAuth();

  if (!user) return null;

  return (
    <ScreenContainer>
      <SimulationBanner />

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={styles.row}>
          <Ionicons
            name={user.role === 'USER' ? 'person-circle' : 'medkit'}
            size={32}
            color={user.role === 'USER' ? palette.emergencyRed : palette.responderBlue}
          />
          <View style={styles.info}>
            <Text style={[styles.name, { color: palette.textPrimary }]}>{user.name}</Text>
            <Text style={[styles.meta, { color: palette.textSecondary }]}>{user.email}</Text>
          </View>
          <View
            style={[
              styles.badge,
              {
                backgroundColor:
                  user.role === 'USER' ? palette.emergencyRedSoft : palette.responderBlueSoft,
              },
            ]}
          >
            <Text style={[styles.badgeText, { color: palette.textPrimary }]}>{user.role}</Text>
          </View>
        </View>
        <Text style={[styles.meta, { color: palette.textSecondary }]}>UID: {user.uid}</Text>
        <Text style={[styles.meta, { color: palette.textSecondary }]}>
          Auth Backend: {isSimulationAuth ? 'Local Simulation Store' : 'Firebase Auth + Firestore'}
        </Text>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          Coordination Thresholds
        </Text>
        <Text style={[styles.meta, { color: palette.textSecondary }]}>
          Countdown: {COORDINATION_CONFIG.sosCountdownSeconds}s &bull; Radius:{' '}
          {COORDINATION_CONFIG.incidentRadiusMeters}m &bull; Window:{' '}
          {COORDINATION_CONFIG.incidentWindowSeconds}s &bull; Escalation:{' '}
          {COORDINATION_CONFIG.escalationTimeoutSeconds}s
        </Text>
      </View>

      <Pressable
        accessibilityRole="button"
        disabled={authBusy}
        onPress={logout}
        style={[styles.logoutBtn, { borderColor: palette.emergencyRed, backgroundColor: palette.emergencyRedSoft }]}
      >
        <Ionicons name="log-out-outline" size={20} color={palette.emergencyRed} />
        <Text style={[styles.logoutText, { color: palette.textPrimary }]}>Sign Out</Text>
      </Pressable>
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  info: {
    flex: 1,
  },
  name: {
    fontSize: 17,
    fontWeight: '800',
  },
  meta: {
    fontSize: 12,
  },
  badge: {
    borderRadius: RADII.full,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  logoutBtn: {
    minHeight: 50,
    borderWidth: 1.5,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  logoutText: {
    fontSize: 15,
    fontWeight: '800',
  },
});
