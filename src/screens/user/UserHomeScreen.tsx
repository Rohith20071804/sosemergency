import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SimulationBanner } from '../../components/SimulationBanner';
import { getThemeColors, RADII, SPACING } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import type { UserStackParamList } from '../../navigation/types';

type Props = NativeStackScreenProps<UserStackParamList, 'UserHome'>;

export function UserHomeScreen({ navigation }: Props) {
  const palette = getThemeColors(useColorScheme());
  const { user, logout } = useAuth();

  return (
    <ScreenContainer>
      <SimulationBanner />

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.greeting, { color: palette.textPrimary }]}>
          Welcome, {user?.name}
        </Text>
        <Text style={[styles.roleText, { color: palette.textSecondary }]}>
          Signed in with role: USER (Normal User Session)
        </Text>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => navigation.navigate('ProfileSettings')}
        style={[styles.btn, { backgroundColor: palette.surfaceElevated, borderColor: palette.border }]}
      >
        <Ionicons name="settings-outline" size={20} color={palette.textPrimary} />
        <Text style={[styles.btnText, { color: palette.textPrimary }]}>Profile &amp; Settings</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={logout}
        style={[styles.btn, { backgroundColor: palette.emergencyRedSoft, borderColor: palette.emergencyRed }]}
      >
        <Ionicons name="log-out-outline" size={20} color={palette.emergencyRed} />
        <Text style={[styles.btnText, { color: palette.textPrimary }]}>Sign Out</Text>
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
  greeting: {
    fontSize: 20,
    fontWeight: '800',
  },
  roleText: {
    fontSize: 13,
  },
  btn: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  btnText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
