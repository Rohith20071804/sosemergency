import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SimulationBanner } from '../../components/SimulationBanner';
import { getThemeColors, RADII, SPACING } from '../../constants/theme';
import type { ResponderStackParamList } from '../../navigation/types';
import { listIncidentsWithAlerts } from '../../services/incident/incidentService';
import type { Incident, SOSAlert } from '../../types/models';

type Props = NativeStackScreenProps<ResponderStackParamList, 'IncidentList'>;

export function IncidentListScreen({ navigation }: Props) {
  const palette = getThemeColors(useColorScheme());
  const [items, setItems] = useState<{ incident: Incident; alerts: SOSAlert[] }[]>([]);
  const [includeResolved, setIncludeResolved] = useState(false);

  useEffect(() => {
    let active = true;
    const sync = () => {
      listIncidentsWithAlerts(includeResolved).then((list) => {
        if (active) setItems(list);
      });
    };
    sync();
    const unsub = navigation.addListener('focus', sync);
    return () => {
      active = false;
      unsub();
    };
  }, [navigation, includeResolved]);

  return (
    <ScreenContainer>
      <SimulationBanner />

      <View style={styles.filterRow}>
        <Pressable
          onPress={() => setIncludeResolved(false)}
          style={[
            styles.filterBtn,
            {
              borderColor: !includeResolved ? palette.responderBlue : palette.border,
              backgroundColor: !includeResolved ? palette.responderBlueSoft : palette.surface,
            },
          ]}
        >
          <Text style={[styles.filterText, { color: palette.textPrimary }]}>Active Incidents</Text>
        </Pressable>
        <Pressable
          onPress={() => setIncludeResolved(true)}
          style={[
            styles.filterBtn,
            {
              borderColor: includeResolved ? palette.responderBlue : palette.border,
              backgroundColor: includeResolved ? palette.responderBlueSoft : palette.surface,
            },
          ]}
        >
          <Text style={[styles.filterText, { color: palette.textPrimary }]}>All / History</Text>
        </Pressable>
      </View>

      {items.length === 0 ? (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.empty, { color: palette.textSecondary }]}>
            No incidents found for the current filter. Trigger an SOS or open Live Location &amp;
            Coordination to view grouped incidents.
          </Text>
        </View>
      ) : (
        items.map(({ incident, alerts }) => {
          const openCount = alerts.filter(
            (a) => a.status !== 'RESOLVED' && a.status !== 'CANCELLED'
          ).length;
          return (
            <Pressable
              key={incident.incidentId}
              onPress={() =>
                navigation.navigate('IncidentDetails', { incidentId: incident.incidentId })
              }
              style={[
                styles.card,
                {
                  backgroundColor: palette.surface,
                  borderColor:
                    incident.incidentStatus === 'ACTIVE' ? palette.amber : palette.emerald,
                },
              ]}
            >
              <View style={styles.headerRow}>
                <Ionicons
                  name="layers-outline"
                  size={20}
                  color={incident.incidentStatus === 'ACTIVE' ? palette.amber : palette.emerald}
                />
                <Text style={[styles.incId, { color: palette.textPrimary }]}>
                  {incident.incidentId}
                </Text>
                <View
                  style={[
                    styles.pill,
                    {
                      backgroundColor:
                        incident.incidentStatus === 'ACTIVE'
                          ? palette.amberSoft
                          : palette.emeraldSoft,
                    },
                  ]}
                >
                  <Text style={[styles.pillText, { color: palette.textPrimary }]}>
                    {incident.incidentStatus}
                  </Text>
                </View>
              </View>
              <Text style={[styles.meta, { color: palette.textSecondary }]}>
                Users involved: {incident.totalUsers} ({openCount} open)
              </Text>
              <Text style={[styles.meta, { color: palette.textSecondary }]}>
                Representative Center: {incident.representativeLatitude.toFixed(4)},{' '}
                {incident.representativeLongitude.toFixed(4)}
              </Text>
            </Pressable>
          );
        })
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  filterRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  filterBtn: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterText: {
    fontSize: 13,
    fontWeight: '700',
  },
  card: {
    borderWidth: 1.5,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  incId: {
    flex: 1,
    fontSize: 15,
    fontWeight: '800',
  },
  pill: {
    borderRadius: RADII.full,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  meta: {
    fontSize: 12,
  },
  empty: {
    fontSize: 13,
    textAlign: 'center',
  },
});
