import { useEffect, useState } from 'react';
import { StyleSheet, Text, View, useColorScheme } from 'react-native';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SimulationBanner } from '../../components/SimulationBanner';
import { getThemeColors, RADII, SPACING } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import { getUserAlertHistory } from '../../services/sos/sosService';
import type { SOSAlert } from '../../types/models';

export function EmergencyHistoryScreen() {
  const palette = getThemeColors(useColorScheme());
  const { user } = useAuth();
  const [history, setHistory] = useState<SOSAlert[]>([]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    getUserAlertHistory(user.uid).then((items) => {
      if (active) setHistory(items);
    });
    return () => {
      active = false;
    };
  }, [user]);

  return (
    <ScreenContainer>
      <SimulationBanner />

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>
          Emergency History ({history.length})
        </Text>
        {history.length === 0 ? (
          <Text style={[styles.empty, { color: palette.textSecondary }]}>
            No SOS alerts recorded for this account yet.
          </Text>
        ) : (
          history.map((item) => (
            <View
              key={item.alertId}
              style={[
                styles.item,
                { backgroundColor: palette.background, borderColor: palette.border },
              ]}
            >
              <View style={styles.itemHeader}>
                <Text style={[styles.status, { color: palette.textPrimary }]}>{item.status}</Text>
                <Text style={[styles.date, { color: palette.textSecondary }]}>
                  {new Date(item.createdAt).toLocaleString()}
                </Text>
              </View>
              <Text style={[styles.meta, { color: palette.textSecondary }]}>
                ID: {item.alertId}
              </Text>
            </View>
          ))
        )}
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
  title: {
    fontSize: 17,
    fontWeight: '800',
  },
  empty: {
    fontSize: 13,
  },
  item: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm,
    gap: 4,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  status: {
    fontSize: 13,
    fontWeight: '800',
  },
  date: {
    fontSize: 11,
  },
  meta: {
    fontSize: 11,
  },
});
