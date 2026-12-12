import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useColorScheme } from 'react-native';
import { getThemeColors } from '../constants/theme';
import { useAuth } from '../hooks/useAuth';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { RegisterScreen } from '../screens/auth/RegisterScreen';
import { SplashScreen } from '../screens/auth/SplashScreen';
import { IncidentDetailsScreen } from '../screens/incidents/IncidentDetailsScreen';
import { IncidentListScreen } from '../screens/incidents/IncidentListScreen';
import { LiveLocationMapScreen } from '../screens/incidents/LiveLocationMapScreen';
import { DepartmentDashboardScreen } from '../screens/department/DepartmentDashboardScreen';
import { JudgeDemoScreen } from '../screens/responder/JudgeDemoScreen';
import { ResponderDashboardScreen } from '../screens/responder/ResponderDashboardScreen';
import { ActiveEmergencyScreen } from '../screens/user/ActiveEmergencyScreen';
import { EmergencyHistoryScreen } from '../screens/user/EmergencyHistoryScreen';
import { ProfileSettingsScreen } from '../screens/user/ProfileSettingsScreen';
import { SOSCountdownScreen } from '../screens/user/SOSCountdownScreen';
import { TrustedContactsScreen } from '../screens/user/TrustedContactsScreen';
import { UserDashboardScreen } from '../screens/user/UserDashboardScreen';
import type {
  AuthStackParamList,
  DepartmentStackParamList,
  ResponderStackParamList,
  UserStackParamList,
} from './types';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const UserStack = createNativeStackNavigator<UserStackParamList>();
const ResponderStack = createNativeStackNavigator<ResponderStackParamList>();
const DepartmentStack = createNativeStackNavigator<DepartmentStackParamList>();

export function RootNavigator() {
  const palette = getThemeColors(useColorScheme());
  const { user, initializing } = useAuth();

  const commonHeader = {
    headerStyle: { backgroundColor: palette.surface },
    headerTintColor: palette.textPrimary,
    headerTitleStyle: { fontWeight: '700' as const },
    contentStyle: { backgroundColor: palette.background },
  };

  if (initializing) {
    return <SplashScreen />;
  }

  if (!user) {
    return (
      <AuthStack.Navigator screenOptions={commonHeader}>
        <AuthStack.Screen
          name="Login"
          component={LoginScreen}
          options={{ title: 'SOS Guard — Sign In' }}
        />
        <AuthStack.Screen
          name="Register"
          component={RegisterScreen}
          options={{ title: 'Create Account' }}
        />
        <AuthStack.Screen
          name="JudgeDemo"
          component={JudgeDemoScreen}
          options={{ title: 'Live Location & Coordination' }}
        />
      </AuthStack.Navigator>
    );
  }

  if (
    user.role === 'POLICE_RESPONDER' ||
    user.role === 'FIRE_RESPONDER' ||
    user.role === 'MEDICAL_RESPONDER' ||
    user.role === 'ADMIN'
  ) {
    const title =
      user.role === 'POLICE_RESPONDER'
        ? 'Police Department Dispatch'
        : user.role === 'FIRE_RESPONDER'
          ? 'Fire Department Dispatch'
          : user.role === 'MEDICAL_RESPONDER'
            ? 'Medical / Ambulance Dispatch'
            : 'Department Operations';
    return (
      <DepartmentStack.Navigator screenOptions={commonHeader}>
        <DepartmentStack.Screen
          name="DepartmentDashboard"
          component={DepartmentDashboardScreen}
          options={{ title }}
        />
        <DepartmentStack.Screen
          name="JudgeDemo"
          component={JudgeDemoScreen}
          options={{ title: 'Live Location & Coordination' }}
        />
        <DepartmentStack.Screen
          name="ProfileSettings"
          component={ProfileSettingsScreen}
          options={{ title: 'Profile & Settings' }}
        />
      </DepartmentStack.Navigator>
    );
  }

  if (user.role === 'RESPONDER') {
    return (
      <ResponderStack.Navigator screenOptions={commonHeader}>
        <ResponderStack.Screen
          name="ResponderDashboard"
          component={ResponderDashboardScreen}
          options={{ title: 'Responder Command Center' }}
        />
        <ResponderStack.Screen
          name="IncidentList"
          component={IncidentListScreen}
          options={{ title: 'Active & Past Incidents' }}
        />
        <ResponderStack.Screen
          name="IncidentDetails"
          component={IncidentDetailsScreen}
          options={{ title: 'Incident Details' }}
        />
        <ResponderStack.Screen
          name="LiveLocationMap"
          component={LiveLocationMapScreen}
          options={{ title: 'Live Location Map' }}
        />
        <ResponderStack.Screen
          name="JudgeDemo"
          component={JudgeDemoScreen}
          options={{ title: 'Live Location & Coordination' }}
        />
        <ResponderStack.Screen
          name="ProfileSettings"
          component={ProfileSettingsScreen}
          options={{ title: 'Profile & Settings' }}
        />
      </ResponderStack.Navigator>
    );
  }

  return (
    <UserStack.Navigator screenOptions={commonHeader}>
      <UserStack.Screen
        name="UserDashboard"
        component={UserDashboardScreen}
        options={{ title: 'SOS Guard' }}
      />
      <UserStack.Screen
        name="SOSCountdown"
        component={SOSCountdownScreen}
        options={{ title: 'Confirm Emergency', headerBackVisible: false }}
      />
      <UserStack.Screen
        name="ActiveEmergency"
        component={ActiveEmergencyScreen}
        options={{ title: 'Active Emergency' }}
      />
      <UserStack.Screen
        name="TrustedContacts"
        component={TrustedContactsScreen}
        options={{ title: 'Trusted Contacts' }}
      />
      <UserStack.Screen
        name="LiveLocationMap"
        component={LiveLocationMapScreen}
        options={{ title: 'Live GPS & Map' }}
      />
      <UserStack.Screen
        name="EmergencyHistory"
        component={EmergencyHistoryScreen}
        options={{ title: 'Emergency History' }}
      />
      <UserStack.Screen
        name="ProfileSettings"
        component={ProfileSettingsScreen}
        options={{ title: 'Profile & Settings' }}
      />
      <UserStack.Screen
        name="JudgeDemo"
        component={JudgeDemoScreen}
        options={{ title: 'Live Location & Coordination' }}
      />
    </UserStack.Navigator>
  );
}
