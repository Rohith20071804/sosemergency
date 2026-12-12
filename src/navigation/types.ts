export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
  JudgeDemo: undefined;
};

export type UserStackParamList = {
  UserDashboard: undefined;
  SOSCountdown: { alertId: string };
  ActiveEmergency: { alertId: string };
  TrustedContacts: undefined;
  LiveLocationMap: undefined;
  EmergencyHistory: undefined;
  ProfileSettings: undefined;
  JudgeDemo: undefined;
};

export type ResponderStackParamList = {
  ResponderDashboard: undefined;
  IncidentList: undefined;
  IncidentDetails: { incidentId: string };
  LiveLocationMap: undefined;
  JudgeDemo: undefined;
  ProfileSettings: undefined;
};

export type DepartmentStackParamList = {
  DepartmentDashboard: undefined;
  JudgeDemo: undefined;
  ProfileSettings: undefined;
};
