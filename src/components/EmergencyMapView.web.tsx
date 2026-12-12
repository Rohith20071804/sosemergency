import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View, useColorScheme } from 'react-native';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { getThemeColors, RADII, SPACING } from '../constants/theme';
import type { LocationUpdate, SOSAlert } from '../types/models';
import type { LiveUserLocationPin, MapIncidentCluster } from './EmergencyMapView';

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

const PULSE_CSS = `
.sos-web-dot {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ef4444;
  border: 2px solid #ffffff;
  box-shadow: 0 0 0 6px rgba(239, 68, 68, 0.35);
}
.sos-web-gps {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #2563eb;
  border: 2px solid #e0f2fe;
  box-shadow: 0 0 0 6px rgba(37, 99, 235, 0.35);
}
.sos-dark-map .leaflet-tile-pane {
  filter: invert(100%) hue-rotate(180deg) brightness(92%) contrast(92%) saturate(85%);
}
`;

export function EmergencyMapView({
  alerts,
  trajectories = {},
  incidentClusters = [],
  responderCoordinate,
  userLocation,
  height = 260,
  interactiveHint,
  onMapSelectCoordinate,
}: Props) {
  const palette = getThemeColors(useColorScheme());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const clickHandlerRef = useRef(onMapSelectCoordinate);

  useEffect(() => {
    clickHandlerRef.current = onMapSelectCoordinate;
  }, [onMapSelectCoordinate]);

  useEffect(() => {
    if (typeof document !== 'undefined' && !document.getElementById('sos-leaflet-pulse-css')) {
      const styleEl = document.createElement('style');
      styleEl.id = 'sos-leaflet-pulse-css';
      styleEl.textContent = PULSE_CSS;
      document.head.appendChild(styleEl);
    }

    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { zoomControl: true }).setView([15.3941, 75.1189], 15);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    map.on('click', (evt: L.LeafletMouseEvent) => {
      clickHandlerRef.current?.(
        Number(evt.latlng.lat.toFixed(6)),
        Number(evt.latlng.lng.toFixed(6))
      );
    });

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const bounds: [number, number][] = [];

    if (userLocation) {
      const gpsPos: [number, number] = [userLocation.latitude, userLocation.longitude];
      bounds.push(gpsPos);
      if (userLocation.accuracyMeters) {
        L.circle(gpsPos, {
          radius: Math.min(120, Math.max(15, userLocation.accuracyMeters)),
          color: '#38bdf8',
          fillColor: '#38bdf8',
          fillOpacity: 0.14,
          weight: 1.5,
        }).addTo(group);
      }
      L.marker(gpsPos, {
        icon: L.divIcon({
          className: '',
          html: '<div class="sos-web-gps"></div>',
          iconSize: [14, 14],
          iconAnchor: [7, 7],
        }),
      })
        .bindPopup(
          `<strong>${userLocation.isSimulated ? 'Fallback Location' : 'Your Live GPS'}</strong><br/>${userLocation.latitude.toFixed(5)}, ${userLocation.longitude.toFixed(5)}`
        )
        .addTo(group);
    }

    if (responderCoordinate) {
      const rPos: [number, number] = [responderCoordinate.latitude, responderCoordinate.longitude];
      bounds.push(rPos);
      L.circleMarker(rPos, {
        radius: 8,
        color: '#e0f2fe',
        fillColor: '#0284c7',
        fillOpacity: 0.95,
        weight: 2,
      })
        .bindPopup('Responder Position (tap map to move)')
        .addTo(group);
    }

    for (const inc of incidentClusters) {
      const pt: [number, number] = [inc.latitude, inc.longitude];
      bounds.push(pt);
      L.circle(pt, {
        radius: 500,
        color: '#f59e0b',
        dashArray: '6, 6',
        fillColor: '#f59e0b',
        fillOpacity: 0.08,
        weight: 2,
      }).addTo(group);
      L.circleMarker(pt, {
        radius: 6,
        color: '#fef3c7',
        fillColor: '#f59e0b',
        fillOpacity: 1,
        weight: 2,
      })
        .bindPopup(`<strong>Incident ${inc.incidentId}</strong><br/>Users: ${inc.totalUsers}`)
        .addTo(group);
    }

    for (const a of alerts) {
      if (a.latitude === null || a.longitude === null || a.sharingStopped) continue;
      const trail = trajectories[a.alertId] ?? [];
      if (trail.length > 1) {
        L.polyline(
          trail.map((p) => [p.latitude, p.longitude] as [number, number]),
          { color: '#ef4444', weight: 3.5, opacity: 0.85 }
        ).addTo(group);
      }

      const pos: [number, number] = [a.latitude, a.longitude];
      bounds.push(pos);
      if (a.status === 'RESOLVED') {
        L.circleMarker(pos, {
          radius: 7,
          color: '#d1fae5',
          fillColor: '#10b981',
          fillOpacity: 0.95,
          weight: 2,
        })
          .bindPopup(`<strong>${a.userId}</strong><br/>Status: RESOLVED`)
          .addTo(group);
      } else {
        L.marker(pos, {
          icon: L.divIcon({
            className: '',
            html: '<div class="sos-web-dot"></div>',
            iconSize: [16, 16],
            iconAnchor: [8, 8],
          }),
        })
          .bindPopup(
            `<strong>${a.userId}</strong> (${a.category ?? 'General'})<br/>Status: ${a.status}<br/>Bat: ${a.batteryPercentage ?? '--'}%`
          )
          .addTo(group);
      }
    }

    if (bounds.length === 1) {
      map.setView(bounds[0], 16);
    } else if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 16 });
    }
  }, [alerts, trajectories, incidentClusters, responderCoordinate, userLocation]);

  return (
    <View style={[styles.container, { borderColor: palette.border, backgroundColor: palette.surface }]}>
      <div
        ref={containerRef}
        className={palette.mode === 'dark' ? 'sos-dark-map' : ''}
        style={{
          width: '100%',
          height,
          cursor: onMapSelectCoordinate ? 'crosshair' : 'grab',
        }}
      />
      <View style={[styles.legend, { borderTopColor: palette.border }]}>
        <Text style={[styles.legendText, { color: palette.textSecondary }]}>
          {interactiveHint ??
            'OpenStreetMap • Blue: Live GPS • Red: SOS • Amber 500m: Cluster'}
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
