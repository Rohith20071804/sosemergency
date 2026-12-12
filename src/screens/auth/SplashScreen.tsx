import { ActivityIndicator, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '../../components/ScreenContainer';
import { getThemeColors, SPACING } from '../../constants/theme';

export function SplashScreen() {
  const palette = getThemeColors(useColorScheme());

  return (
    <ScreenContainer scrollable={false}>
      <View style={styles.center}>
        <View
          style={[
            styles.iconCircle,
            { backgroundColor: palette.emergencyRedSoft, borderColor: palette.emergencyRed },
          ]}
        >
          <Ionicons name="shield-checkmark" size={44} color={palette.emergencyRed} />
        </View>
        <Text style={[styles.title, { color: palette.textPrimary }]}>SOS Guard</Text>
        <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
          Personal Emergency &amp; Trusted Responder Coordination
        </Text>
        <ActivityIndicator size="large" color={palette.emergencyRed} style={styles.spinner} />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  iconCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: SPACING.lg,
  },
  spinner: {
    marginTop: SPACING.lg,
  },
});
