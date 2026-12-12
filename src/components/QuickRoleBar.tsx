import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { getThemeColors, RADII, SPACING } from '../constants/theme';
import { useAuth } from '../hooks/useAuth';

const DEMO_ACCOUNTS = [
  { email: 'asha@sos.sim', label: 'Asha (User)' },
  { email: 'rohan@sos.sim', label: 'Rohan (User)' },
  { email: 'priya@sos.sim', label: 'Priya (Primary)' },
  { email: 'vikram@sos.sim', label: 'Vikram (Secondary)' },
  { email: 'police@sos.sim', label: 'Police Dept' },
  { email: 'fire@sos.sim', label: 'Fire Dept' },
  { email: 'medical@sos.sim', label: 'Medical Dept' },
  { email: 'admin@sos.sim', label: 'Admin' },
] as const;

export function QuickRoleBar() {
  const palette = getThemeColors(useColorScheme());
  const { user, isSimulationAuth, login, authBusy } = useAuth();

  if (!isSimulationAuth || !user) return null;

  return (
    <View style={[styles.wrapper, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <Text style={[styles.label, { color: palette.textSecondary }]}>
        1-Tap Role Switch (Live Demo):
      </Text>
      <View style={styles.row}>
        {DEMO_ACCOUNTS.map((acc) => {
          const active = user.email.toLowerCase() === acc.email;
          return (
            <Pressable
              key={acc.email}
              disabled={authBusy || active}
              onPress={() => login({ email: acc.email, password: 'password123' }).catch(() => null)}
              style={[
                styles.chip,
                {
                  borderColor: active ? palette.responderBlue : palette.border,
                  backgroundColor: active ? palette.responderBlueSoft : palette.background,
                },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: active ? palette.responderBlue : palette.textPrimary },
                ]}
              >
                {acc.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.sm,
    gap: 6,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    minHeight: 34,
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
