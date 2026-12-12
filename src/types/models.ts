export type UserRole =
  | 'USER'
  | 'RESPONDER'
  | 'POLICE_RESPONDER'
  | 'FIRE_RESPONDER'
  | 'MEDICAL_RESPONDER'
  | 'ADMIN';

export type DepartmentType = 'POLICE' | 'FIRE' | 'MEDICAL';

export type DepartmentEmergencyCategory =
  | 'Personal Safety / Assault'
  | 'Fire Accident'
  | 'Road Accident'
  | 'Medical Emergency'
  | 'Harassment'
  | 'Multiple Emergencies'
  | 'Other Emergency';

export type DepartmentResponseStatus =
  | 'Alert Received'
  | 'Acknowledged'
  | 'Response Team Assigned'
  | 'Team En Route'
  | 'Assistance Provided'
  | 'Resolved';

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

export type EmergencyCategory =
  | 'Medical'
  | 'Accident'
  | 'Harassment'
  | 'Fire'
  | 'General'
  | DepartmentEmergencyCategory;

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
  categories?: EmergencyCategory[];
  targetDepartments?: DepartmentType[];
  timestamp: number;
  status: SOSStatus;
  acknowledgedBy: string | null;
  escalated: boolean;
  escalatedAt: number | null;
  createdAt: number;
  resolvedAt: number | null;
  cancelledAt: number | null;
}

export interface DepartmentRecord {
  departmentId: string;
  departmentName: string;
  departmentType: DepartmentType;
  testAccountIds: string[];
  activeStatus: boolean;
}

export interface DepartmentAlertMemberSummary {
  alertId: string;
  userId: string;
  userName: string;
  status: SOSStatus;
  latitude: number | null;
  longitude: number | null;
  batteryPercentage: number | null;
  sharingStopped: boolean;
  contactEmail?: string;
}

export interface DepartmentNotification {
  notificationId: string;
  incidentId: string;
  alertId: string;
  departmentId: string;
  departmentType: DepartmentType;
  emergencyCategory: string;
  emergencyCategories: string[];
  emergencyDescription: string;
  userId: string;
  userName: string;
  memberAlerts: DepartmentAlertMemberSummary[];
  latitude: number | null;
  longitude: number | null;
  locationLink: string | null;
  batteryPercentage: number | null;
  contactDetails: string | null;
  notificationStatus: 'DELIVERED' | 'SIMULATED_ONLY';
  acknowledgedAt: number | null;
  responderId: string | null;
  responderName: string | null;
  responseStatus: DepartmentResponseStatus;
  responseNotes?: string;
  createdAt: number;
  updatedAt: number;
  isSimulated: true;
}

export interface DepartmentResponseRecord {
  responseId: string;
  notificationId: string;
  incidentId: string;
  departmentId: string;
  departmentType: DepartmentType;
  responderId: string;
  responderName: string;
  responseStatus: DepartmentResponseStatus;
  timestamp: number;
  notes: string;
  isSimulated: true;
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
