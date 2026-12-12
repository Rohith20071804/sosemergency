import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getThemeColors, SPACING } from '../constants/theme';

interface Props {
  children: ReactNode;
  scrollable?: boolean;
}

export function ScreenContainer({ children, scrollable = true }: Props) {
  const palette = getThemeColors(useColorScheme());

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
      {scrollable ? (
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={styles.content}>{children}</View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    padding: SPACING.md,
    gap: SPACING.md,
  },
});
