import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SimulationBanner } from '../../components/SimulationBanner';
import { getThemeColors, RADII, SPACING } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import type { ResponderStackParamList } from '../../navigation/types';

type Props = NativeStackScreenProps<ResponderStackParamList, 'ResponderHome'>;

export function ResponderHomeScreen({ navigation }: Props) {
  const palette = getThemeColors(useColorScheme());
  const { user, logout } = useAuth();

  return (
    <ScreenContainer>
      <SimulationBanner />

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.responderBlue }]}>
        <View style={styles.row}>
          <Ionicons name="medkit" size={24} color={palette.responderBlue} />
          <View style={styles.info}>
            <Text style={[styles.greeting, { color: palette.textPrimary }]}>
              Responder: {user?.name}
            </Text>
            <Text style={[styles.roleText, { color: palette.textSecondary }]}>
              Role-based authorization active (RESPONDER)
            </Text>
          </View>
        </View>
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
    borderWidth: 1.5,
    borderRadius: RADII.lg,
    padding: SPACING.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  info: {
    flex: 1,
  },
  greeting: {
    fontSize: 18,
    fontWeight: '800',
  },
  roleText: {
    fontSize: 13,
    marginTop: 2,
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
