import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useColorScheme } from 'react-native';
import { getThemeColors } from '../constants/theme';
import { SetupStatusScreen } from '../screens/SetupStatusScreen';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const palette = getThemeColors(useColorScheme());

  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: palette.surface },
        headerTintColor: palette.textPrimary,
        headerTitleStyle: { fontWeight: '700' },
        contentStyle: { backgroundColor: palette.background },
      }}
    >
      <Stack.Screen
        name="SetupStatus"
        component={SetupStatusScreen}
        options={{ title: 'SOS Guard Setup' }}
      />
    </Stack.Navigator>
  );
}
