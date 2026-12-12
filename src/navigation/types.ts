export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
};

export type UserStackParamList = {
  UserDashboard: undefined;
  SOSCountdown: { alertId: string };
  ActiveEmergency: { alertId: string };
  EmergencyHistory: undefined;
  ProfileSettings: undefined;
};

export type ResponderStackParamList = {
  ResponderHome: undefined;
  ProfileSettings: undefined;
};
