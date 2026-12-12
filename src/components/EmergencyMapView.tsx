import { StyleSheet, Text, View, useColorScheme } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { getThemeColors, RADII, SPACING } from '../constants/theme';
import type { LocationUpdate, SOSAlert } from '../types/models';

export interface MapIncidentCluster {
  incidentId: string;
  latitude: number;
  longitude: number;
  totalUsers: number;
}

interface Props {
  alerts: SOSAlert[];
  trajectories?: Record<string, LocationUpdate[]>;
  incidentClusters?: MapIncidentCluster[];
  responderCoordinate?: { latitude: number; longitude: number } | null;
  height?: number;
}

export function EmergencyMapView({
  alerts,
  trajectories = {},
  incidentClusters = [],
  responderCoordinate,
  height = 240,
}: Props) {
  const palette = getThemeColors(useColorScheme());
  const firstAlert = alerts.find((a) => a.latitude !== null && a.longitude !== null);
  const center = firstAlert
    ? { latitude: firstAlert.latitude as number, longitude: firstAlert.longitude as number }
    : responderCoordinate ?? { latitude: 12.9716, longitude: 77.5946 };

  return (
    <View style={[styles.container, { borderColor: palette.border, backgroundColor: palette.surface }]}>
      <MapView
        style={{ width: '100%', height }}
        initialRegion={{
          latitude: center.latitude,
          longitude: center.longitude,
          latitudeDelta: 0.015,
          longitudeDelta: 0.015,
        }}
      >
        {responderCoordinate && (
          <Marker
            coordinate={responderCoordinate}
            title="Responder Position"
            pinColor="#38BDF8"
          />
        )}

        {incidentClusters.map((inc) => (
          <Marker
            key={`cluster_${inc.incidentId}`}
            coordinate={{ latitude: inc.latitude, longitude: inc.longitude }}
            title={`Incident ${inc.incidentId}`}
            description={`${inc.totalUsers} user alert(s)`}
            pinColor="#F59E0B"
          />
        ))}

        {alerts.map((a) => {
          if (a.latitude === null || a.longitude === null || a.sharingStopped) return null;
          return (
            <Marker
              key={a.alertId}
              coordinate={{ latitude: a.latitude, longitude: a.longitude }}
              title={`Alert ${a.alertId}`}
              description={`Status: ${a.status} | Bat: ${a.batteryPercentage ?? '--'}%`}
              pinColor={a.status === 'RESOLVED' ? '#10B981' : '#EF4444'}
            />
          );
        })}

        {Object.entries(trajectories).map(([alertId, points]) => {
          if (points.length < 2) return null;
          return (
            <Polyline
              key={`trail_${alertId}`}
              coordinates={points.map((p) => ({ latitude: p.latitude, longitude: p.longitude }))}
              strokeColor="#EF4444"
              strokeWidth={3}
            />
          );
        })}
      </MapView>
      <View style={[styles.legend, { borderTopColor: palette.border }]}>
        <Text style={[styles.legendText, { color: palette.textSecondary }]}>
          Red: Individual SOS &bull; Amber: Incident Center &bull; Blue: Responder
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
