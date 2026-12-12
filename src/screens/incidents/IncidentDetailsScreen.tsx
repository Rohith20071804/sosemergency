import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { EmergencyMapView } from '../../components/EmergencyMapView';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SimulationBanner } from '../../components/SimulationBanner';
import { COORDINATION_CONFIG } from '../../constants/config';
import { getThemeColors, RADII, SPACING } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import type { ResponderStackParamList } from '../../navigation/types';
import {
  listIncidentsWithAlerts,
  recordResponderAction,
} from '../../services/incident/incidentService';
import { listLocationTrajectory } from '../../services/location/locationService';
import type { Incident, LocationUpdate, SOSAlert } from '../../types/models';
import {
  estimateTravelEtaSeconds,
  formatDistance,
  formatEtaEstimate,
  haversineDistanceMeters,
} from '../../utils/geo';

type Props = NativeStackScreenProps<ResponderStackParamList, 'IncidentDetails'>;

const DEMO_RESPONDER_POS = { latitude: 12.9765, longitude: 77.5992 };

export function IncidentDetailsScreen({ route }: Props) {
  const palette = getThemeColors(useColorScheme());
  const { user } = useAuth();
  const [incident, setIncident] = useState<Incident | null>(null);
  const [alerts, setAlerts] = useState<SOSAlert[]>([]);
  const [trajectories, setTrajectories] = useState<Record<string, LocationUpdate[]>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const reload = async () => {
    const all = await listIncidentsWithAlerts(true);
    const match = all.find((x) => x.incident.incidentId === route.params.incidentId);
    if (!match) return;
    setIncident(match.incident);
    setAlerts(match.alerts);
    const trajEntries = await Promise.all(
      match.alerts.map(async (a) => [a.alertId, await listLocationTrajectory(a.alertId, a.sharingStopped)] as const)
    );
    setTrajectories(Object.fromEntries(trajEntries));
  };

  useEffect(() => {
    let active = true;
    listIncidentsWithAlerts(true).then(async (all) => {
      if (!active) return;
      const match = all.find((x) => x.incident.incidentId === route.params.incidentId);
      if (!match) return;
      setIncident(match.incident);
      setAlerts(match.alerts);
      const trajEntries = await Promise.all(
        match.alerts.map(
          async (a) => [a.alertId, await listLocationTrajectory(a.alertId, a.sharingStopped)] as const
        )
      );
      if (active) setTrajectories(Object.fromEntries(trajEntries));
    });
    return () => {
      active = false;
    };
  }, [route.params.incidentId]);

  const handleStatusUpdate = async (
    alertId: string,
    status: 'ACKNOWLEDGED' | 'EN_ROUTE' | 'RESOLVED'
  ) => {
    if (!user || busyId) return;
    setBusyId(alertId);
    try {
      await recordResponderAction({
        alertId,
        responder: user,
        status,
        responderLatitude: DEMO_RESPONDER_POS.latitude,
        responderLongitude: DEMO_RESPONDER_POS.longitude,
      });
      await reload();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ScreenContainer>
      <SimulationBanner />

      <EmergencyMapView
        alerts={alerts}
        trajectories={trajectories}
        incidentClusters={
          incident
            ? [
                {
                  incidentId: incident.incidentId,
                  latitude: incident.representativeLatitude,
                  longitude: incident.representativeLongitude,
                  totalUsers: incident.totalUsers,
                },
              ]
            : []
        }
        responderCoordinate={DEMO_RESPONDER_POS}
        height={230}
      />

      {incident && (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.amber }]}>
          <Text style={[styles.title, { color: palette.textPrimary }]}>
            Incident {incident.incidentId} ({incident.incidentStatus})
          </Text>
          <Text style={[styles.meta, { color: palette.textSecondary }]}>
            Total Users Involved: {incident.totalUsers} &bull; Center:{' '}
            {incident.representativeLatitude.toFixed(5)}, {incident.representativeLongitude.toFixed(5)}
          </Text>
        </View>
      )}

      {alerts.map((a) => {
        const distMeters =
          !a.sharingStopped && a.latitude !== null && a.longitude !== null
            ? haversineDistanceMeters(
                DEMO_RESPONDER_POS.latitude,
                DEMO_RESPONDER_POS.longitude,
                a.latitude,
                a.longitude
              )
            : null;
        const etaSec =
          distMeters !== null
            ? estimateTravelEtaSeconds(distMeters, COORDINATION_CONFIG.assumedResponderSpeedMps)
            : null;

        return (
          <View
            key={a.alertId}
            style={[
              styles.card,
              {
                backgroundColor: palette.surface,
                borderColor:
                  a.status === 'RESOLVED'
                    ? palette.emerald
                    : a.escalated
                      ? palette.emergencyRed
                      : palette.border,
              },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.userTitle, { color: palette.textPrimary }]}>
                User: {a.userId}
              </Text>
              <Text
                style={[
                  styles.statusPill,
                  {
                    color: a.status === 'RESOLVED' ? palette.emerald : palette.emergencyRed,
                  },
                ]}
              >
                {a.status}
                {a.escalated ? ' (ESCALATED)' : ''}
              </Text>
            </View>
            <Text style={[styles.meta, { color: palette.textSecondary }]}>
              Alert ID: {a.alertId}
            </Text>
            <Text style={[styles.meta, { color: palette.responderBlue }]}>
              {a.sharingStopped
                ? 'Location sharing terminated by user'
                : `${formatDistance(distMeters)} • ${formatEtaEstimate(etaSec)}`}
            </Text>
            {!a.sharingStopped && (
              <Text style={[styles.meta, { color: palette.textSecondary }]}>
                Coords: {a.latitude?.toFixed(5) ?? '--'}, {a.longitude?.toFixed(5) ?? '--'}
                {a.isSimulatedLocation ? ' (sim)' : ''} &bull; Battery: {a.batteryPercentage ?? '--'}%
              </Text>
            )}

            {a.status !== 'RESOLVED' && a.status !== 'CANCELLED' && (
              <View style={styles.actionsRow}>
                {a.status === 'ACTIVE' && (
                  <Pressable
                    disabled={busyId === a.alertId}
                    onPress={() => handleStatusUpdate(a.alertId, 'ACKNOWLEDGED')}
                    style={[styles.actionBtn, { backgroundColor: palette.responderBlue }]}
                  >
                    <Ionicons name="checkmark" size={16} color="#070B14" />
                    <Text style={styles.darkBtnText}>Acknowledge</Text>
                  </Pressable>
                )}
                {a.status === 'ACKNOWLEDGED' && (
                  <Pressable
                    disabled={busyId === a.alertId}
                    onPress={() => handleStatusUpdate(a.alertId, 'EN_ROUTE')}
                    style={[styles.actionBtn, { backgroundColor: palette.amber }]}
                  >
                    <Ionicons name="navigate" size={16} color="#070B14" />
                    <Text style={styles.darkBtnText}>En Route</Text>
                  </Pressable>
                )}
                <Pressable
                  disabled={busyId === a.alertId}
                  onPress={() => handleStatusUpdate(a.alertId, 'RESOLVED')}
                  style={[styles.actionBtn, { backgroundColor: palette.emerald }]}
                >
                  <Ionicons name="checkmark-done" size={16} color="#FFFFFF" />
                  <Text style={styles.lightBtnText}>Resolve</Text>
                </Pressable>
              </View>
            )}
          </View>
        );
      })}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1.5,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: 6,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
  },
  userTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  statusPill: {
    fontSize: 12,
    fontWeight: '800',
  },
  meta: {
    fontSize: 12,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: 6,
  },
  actionBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  darkBtnText: {
    color: '#070B14',
    fontSize: 12,
    fontWeight: '800',
  },
  lightBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
});
