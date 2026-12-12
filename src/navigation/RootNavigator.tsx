import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useColorScheme } from 'react-native';
import { getThemeColors } from '../constants/theme';
import { useAuth } from '../hooks/useAuth';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { RegisterScreen } from '../screens/auth/RegisterScreen';
import { SplashScreen } from '../screens/auth/SplashScreen';
import { ResponderHomeScreen } from '../screens/responder/ResponderHomeScreen';
import { ActiveEmergencyScreen } from '../screens/user/ActiveEmergencyScreen';
import { EmergencyHistoryScreen } from '../screens/user/EmergencyHistoryScreen';
import { ProfileSettingsScreen } from '../screens/user/ProfileSettingsScreen';
import { SOSCountdownScreen } from '../screens/user/SOSCountdownScreen';
import { UserDashboardScreen } from '../screens/user/UserDashboardScreen';
import type {
  AuthStackParamList,
  ResponderStackParamList,
  UserStackParamList,
} from './types';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const UserStack = createNativeStackNavigator<UserStackParamList>();
const ResponderStack = createNativeStackNavigator<ResponderStackParamList>();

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
      </AuthStack.Navigator>
    );
  }

  if (user.role === 'RESPONDER') {
    return (
      <ResponderStack.Navigator screenOptions={commonHeader}>
        <ResponderStack.Screen
          name="ResponderHome"
          component={ResponderHomeScreen}
          options={{ title: 'Responder Console' }}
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
        name="EmergencyHistory"
        component={EmergencyHistoryScreen}
        options={{ title: 'Emergency History' }}
      />
      <UserStack.Screen
        name="ProfileSettings"
        component={ProfileSettingsScreen}
        options={{ title: 'Profile & Settings' }}
      />
    </UserStack.Navigator>
  );
}
