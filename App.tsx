import { NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { AuthProvider } from './src/hooks/useAuth';
import { RootNavigator } from './src/navigation/RootNavigator';

export default function App() {
  const colorScheme = useColorScheme();

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <NavigationContainer>
          <StatusBar style={colorScheme === 'light' ? 'dark' : 'light'} />
          <RootNavigator />
          <SpeedInsights />
        </NavigationContainer>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
