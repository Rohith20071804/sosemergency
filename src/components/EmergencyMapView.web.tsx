import { StyleSheet, Text, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getThemeColors, RADII, SPACING } from '../constants/theme';
import type { LocationUpdate, SOSAlert } from '../types/models';
import type { MapIncidentCluster } from './EmergencyMapView';

interface Props {
  alerts: SOSAlert[];
  trajectories?: Record<string, LocationUpdate[]>;
  incidentClusters?: MapIncidentCluster[];
  responderCoordinate?: { latitude: number; longitude: number } | null;
  height?: number;
}

/**
 * Web-compatible dark coordinate radar fallback when running in Expo Web,
 * keeping native react-native-maps cleanly isolated to iOS/Android.
 */
export function EmergencyMapView({
  alerts,
  trajectories = {},
  incidentClusters = [],
  responderCoordinate,
  height = 240,
}: Props) {
  const palette = getThemeColors(useColorScheme());
  const visibleAlerts = alerts.filter(
    (a) => a.latitude !== null && a.longitude !== null && !a.sharingStopped
  );

  const allPoints = [
    ...visibleAlerts.map((a) => ({ lat: a.latitude as number, lng: a.longitude as number })),
    ...incidentClusters.map((c) => ({ lat: c.latitude, lng: c.longitude })),
    ...(responderCoordinate ? [{ lat: responderCoordinate.latitude, lng: responderCoordinate.longitude }] : []),
  ];

  const minLat = allPoints.length > 0 ? Math.min(...allPoints.map((p) => p.lat)) - 0.002 : 12.968;
  const maxLat = allPoints.length > 0 ? Math.max(...allPoints.map((p) => p.lat)) + 0.002 : 12.976;
  const minLng = allPoints.length > 0 ? Math.min(...allPoints.map((p) => p.lng)) - 0.002 : 77.59;
  const maxLng = allPoints.length > 0 ? Math.max(...allPoints.map((p) => p.lng)) + 0.002 : 77.6;

  const projectX = (lng: number) =>
    `${Math.max(8, Math.min(92, ((lng - minLng) / Math.max(0.0001, maxLng - minLng)) * 100))}%` as const;
  const projectY = (lat: number) =>
    `${Math.max(10, Math.min(88, (1 - (lat - minLat) / Math.max(0.0001, maxLat - minLat)) * 100))}%` as const;

  return (
    <View style={[styles.container, { borderColor: palette.border, backgroundColor: palette.surface }]}>
      <View style={[styles.canvas, { height, backgroundColor: '#091122' }]}>
        <View style={styles.gridOverlay}>
          <Text style={styles.gridLabel}>LIVE COORDINATE GRID (WEB PREVIEW)</Text>
        </View>

        {incidentClusters.map((inc) => (
          <View
            key={`cluster_${inc.incidentId}`}
            style={[
              styles.markerWrapper,
              { left: projectX(inc.longitude), top: projectY(inc.latitude) },
            ]}
          >
            <View style={[styles.clusterRing, { borderColor: palette.amber }]} />
            <Text style={[styles.markerTag, { color: palette.amber }]}>
              {inc.incidentId.slice(0, 8)} ({inc.totalUsers})
            </Text>
          </View>
        ))}

        {responderCoordinate && (
          <View
            style={[
              styles.markerWrapper,
              { left: projectX(responderCoordinate.longitude), top: projectY(responderCoordinate.latitude) },
            ]}
          >
            <View style={[styles.dot, { backgroundColor: palette.responderBlue }]} />
            <Text style={[styles.markerTag, { color: palette.responderBlue }]}>Responder</Text>
          </View>
        )}

        {visibleAlerts.map((a) => {
          const trailCount = (trajectories[a.alertId] ?? []).length;
          return (
            <View
              key={a.alertId}
              style={[
                styles.markerWrapper,
                { left: projectX(a.longitude as number), top: projectY(a.latitude as number) },
              ]}
            >
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor:
                      a.status === 'RESOLVED' ? palette.emerald : palette.emergencyRed,
                  },
                ]}
              />
              <Text style={styles.markerTag}>
                {a.userId.slice(0, 10)} {trailCount > 0 ? `(${trailCount} pts)` : ''}
              </Text>
            </View>
          );
        })}

        {visibleAlerts.length === 0 && (
          <View style={styles.emptyCenter}>
            <Ionicons name="locate-outline" size={24} color={palette.textSecondary} />
            <Text style={[styles.emptyText, { color: palette.textSecondary }]}>
              Waiting for active SOS location markers...
            </Text>
          </View>
        )}
      </View>

      <View style={[styles.legend, { borderTopColor: palette.border }]}>
        <Text style={[styles.legendText, { color: palette.textSecondary }]}>
          Red: Individual SOS &bull; Amber Ring: Incident Cluster &bull; Blue: Responder
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    overflow: 'hidden',
  },
  canvas: {
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
  },
  gridOverlay: {
    position: 'absolute',
    top: 8,
    left: 10,
  },
  gridLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#475569',
    letterSpacing: 0.8,
  },
  markerWrapper: {
    position: 'absolute',
    transform: [{ translateX: -8 }, { translateY: -8 }],
    alignItems: 'center',
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  clusterRing: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderStyle: 'dashed',
  },
  markerTag: {
    marginTop: 2,
    fontSize: 10,
    fontWeight: '700',
    color: '#F8FAFC',
    backgroundColor: 'rgba(7,11,20,0.75)',
    paddingHorizontal: 4,
    borderRadius: 4,
  },
  emptyCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  emptyText: {
    fontSize: 12,
  },
  legend: {
    borderTopWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '600',
  },
});
