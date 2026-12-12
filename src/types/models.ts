export type UserRole = 'USER' | 'RESPONDER';

export type TrustedPriority = 'PRIMARY' | 'SECONDARY';

export type SOSStatus =
  | 'PENDING'
  | 'ACTIVE'
  | 'ACKNOWLEDGED'
  | 'EN_ROUTE'
  | 'RESOLVED'
  | 'CANCELLED';

export type IncidentStatus = 'ACTIVE' | 'RESOLVED';

export interface TrustedContact {
  contactId: string;
  name: string;
  email: string;
  priority: TrustedPriority;
  addedAt: number;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: number;
  trustedContacts: TrustedContact[];
}

export type EmergencyCategory = 'Medical' | 'Accident' | 'Harassment' | 'Fire' | 'General';

export interface SOSAlert {
  alertId: string;
  userId: string;
  incidentId: string | null;
  idempotencyKey: string;
  latitude: number | null;
  longitude: number | null;
  batteryPercentage: number | null;
  batterySimulated: boolean;
  isSimulatedLocation: boolean;
  sharingStopped: boolean;
  note?: string;
  category?: EmergencyCategory;
  timestamp: number;
  status: SOSStatus;
  acknowledgedBy: string | null;
  escalated: boolean;
  escalatedAt: number | null;
  createdAt: number;
  resolvedAt: number | null;
  cancelledAt: number | null;
}

export interface Incident {
  incidentId: string;
  anchorAlertId: string;
  anchorLatitude: number;
  anchorLongitude: number;
  anchorTimestamp: number;
  representativeLatitude: number;
  representativeLongitude: number;
  memberAlertIds: string[];
  totalUsers: number;
  createdAt: number;
  updatedAt: number;
  incidentStatus: IncidentStatus;
}

export interface LocationUpdate {
  updateId: string;
  alertId: string;
  userId: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  timestamp: number;
  batteryPercentage: number | null;
  isSimulated: boolean;
}

export interface ResponderAction {
  actionId: string;
  alertId: string;
  responderId: string;
  status: 'ACKNOWLEDGED' | 'EN_ROUTE' | 'RESOLVED';
  timestamp: number;
  distanceMeters: number | null;
  etaSeconds: number | null;
  etaIsEstimate: boolean;
}

export interface CoordinationConfig {
  sosCountdownSeconds: number;
  incidentRadiusMeters: number;
  incidentWindowSeconds: number;
  escalationTimeoutSeconds: number;
  assumedResponderSpeedMps: number;
  simulationMode: boolean;
}
