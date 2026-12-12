export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
};

export type UserStackParamList = {
  UserDashboard: undefined;
  ActiveEmergency: { alertId: string };
  EmergencyHistory: undefined;
  ProfileSettings: undefined;
};

export type ResponderStackParamList = {
  ResponderHome: undefined;
  ProfileSettings: undefined;
};
