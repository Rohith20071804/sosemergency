import { StyleSheet, Text, View, useColorScheme } from 'react-native';
import MapView, { Circle, Marker, Polyline } from 'react-native-maps';
import { getThemeColors, RADII, SPACING } from '../constants/theme';
import type { LocationUpdate, SOSAlert } from '../types/models';

export interface MapIncidentCluster {
  incidentId: string;
  latitude: number;
  longitude: number;
  totalUsers: number;
}

export interface LiveUserLocationPin {
  latitude: number;
  longitude: number;
  accuracyMeters?: number | null;
  isSimulated?: boolean;
}

interface Props {
  alerts: SOSAlert[];
  trajectories?: Record<string, LocationUpdate[]>;
  incidentClusters?: MapIncidentCluster[];
  responderCoordinate?: { latitude: number; longitude: number } | null;
  userLocation?: LiveUserLocationPin | null;
  height?: number;
  interactiveHint?: string;
  onMapSelectCoordinate?: (latitude: number, longitude: number) => void;
}

export function EmergencyMapView({
  alerts,
  trajectories = {},
  incidentClusters = [],
  responderCoordinate,
  userLocation,
  height = 240,
  interactiveHint,
  onMapSelectCoordinate,
}: Props) {
  const palette = getThemeColors(useColorScheme());
  const firstAlert = alerts.find((a) => a.latitude !== null && a.longitude !== null);
  const center = firstAlert
    ? { latitude: firstAlert.latitude as number, longitude: firstAlert.longitude as number }
    : userLocation
      ? { latitude: userLocation.latitude, longitude: userLocation.longitude }
      : responderCoordinate ?? { latitude: 15.3941, longitude: 75.1189 };

  return (
    <View style={[styles.container, { borderColor: palette.border, backgroundColor: palette.surface }]}>
      <MapView
        style={{ width: '100%', height }}
        onPress={(evt) => {
          if (onMapSelectCoordinate) {
            const { latitude, longitude } = evt.nativeEvent.coordinate;
            onMapSelectCoordinate(Number(latitude.toFixed(6)), Number(longitude.toFixed(6)));
          }
        }}
        region={{
          latitude: center.latitude,
          longitude: center.longitude,
          latitudeDelta: 0.012,
          longitudeDelta: 0.012,
        }}
      >
        {userLocation && (
          <>
            <Marker
              coordinate={{ latitude: userLocation.latitude, longitude: userLocation.longitude }}
              title={userLocation.isSimulated ? 'Anchor Location (Fallback)' : 'Your Live GPS'}
              pinColor="#2563EB"
            />
            {userLocation.accuracyMeters && (
              <Circle
                center={{ latitude: userLocation.latitude, longitude: userLocation.longitude }}
                radius={Math.min(120, Math.max(15, userLocation.accuracyMeters))}
                strokeColor="rgba(56, 189, 248, 0.7)"
                fillColor="rgba(56, 189, 248, 0.16)"
              />
            )}
          </>
        )}

        {responderCoordinate && (
          <Marker
            coordinate={responderCoordinate}
            title="Responder Position"
            pinColor="#38BDF8"
          />
        )}

        {incidentClusters.map((inc) => (
          <Circle
            key={`cluster_ring_${inc.incidentId}`}
            center={{ latitude: inc.latitude, longitude: inc.longitude }}
            radius={500}
            strokeColor="rgba(245, 158, 11, 0.75)"
            fillColor="rgba(245, 158, 11, 0.1)"
          />
        ))}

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
          {interactiveHint ??
            'Red: Individual SOS • Amber 500m: Incident Cluster • Blue: Live GPS / Responder'}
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
