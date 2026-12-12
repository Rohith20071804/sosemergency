import { StyleSheet, Text, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getThemeColors, RADII, SPACING } from '../constants/theme';

interface Props {
  label?: string;
}

export function SimulationBanner({ label = 'SIMULATION PROTOTYPE — No real emergency dispatch' }: Props) {
  const palette = getThemeColors(useColorScheme());

  return (
    <View
      accessibilityRole="text"
      style={[
        styles.banner,
        {
          backgroundColor: palette.amberSoft,
          borderColor: palette.amber,
        },
      ]}
    >
      <Ionicons name="warning-outline" size={16} color={palette.amber} />
      <Text style={[styles.text, { color: palette.textPrimary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  text: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
  },
});
