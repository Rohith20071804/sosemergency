import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SimulationBanner } from '../../components/SimulationBanner';
import { getThemeColors, RADII, SPACING } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import type { AuthStackParamList } from '../../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;

export function LoginScreen({ navigation }: Props) {
  const palette = getThemeColors(useColorScheme());
  const { login, authBusy, error, isSimulationAuth, clearError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleLogin = async (overrideEmail?: string, overridePassword?: string) => {
    setLocalError(null);
    clearError();
    try {
      await login({
        email: overrideEmail ?? email,
        password: overridePassword ?? password,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Login failed.');
    }
  };

  const activeError = localError ?? error;

  return (
    <ScreenContainer>
      <SimulationBanner />

      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={styles.header}>
          <Ionicons name="lock-closed" size={24} color={palette.emergencyRed} />
          <Text style={[styles.title, { color: palette.textPrimary }]}>Sign In to SOS Guard</Text>
        </View>
        <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
          {isSimulationAuth
            ? 'Local simulation auth active (.env Firebase keys optional for demo).'
            : 'Connected to Firebase Authentication.'}
        </Text>

        {activeError && (
          <View
            style={[
              styles.errorBox,
              { backgroundColor: palette.emergencyRedSoft, borderColor: palette.emergencyRed },
            ]}
          >
            <Text style={[styles.errorText, { color: palette.textPrimary }]}>{activeError}</Text>
          </View>
        )}

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: palette.textSecondary }]}>Email</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={palette.textSecondary}
            autoCapitalize="none"
            keyboardType="email-address"
            style={[
              styles.input,
              {
                backgroundColor: palette.background,
                borderColor: palette.border,
                color: palette.textPrimary,
              },
            ]}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: palette.textSecondary }]}>Password</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Minimum 6 characters"
            placeholderTextColor={palette.textSecondary}
            secureTextEntry
            style={[
              styles.input,
              {
                backgroundColor: palette.background,
                borderColor: palette.border,
                color: palette.textPrimary,
              },
            ]}
          />
        </View>

        <Pressable
          accessibilityRole="button"
          disabled={authBusy}
          onPress={() => handleLogin()}
          style={({ pressed }) => [
            styles.primaryBtn,
            { backgroundColor: palette.emergencyRed, opacity: pressed || authBusy ? 0.75 : 1 },
          ]}
        >
          {authBusy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>Sign In</Text>
          )}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('Register')}
          style={[styles.secondaryBtn, { borderColor: palette.border }]}
        >
          <Text style={[styles.secondaryBtnText, { color: palette.responderBlue }]}>
            Create New Account
          </Text>
        </Pressable>
      </View>

      {isSimulationAuth && (
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.demoTitle, { color: palette.textPrimary }]}>
            Quick Demo Sign-In (SIMULATION)
          </Text>
          <View style={styles.demoRow}>
            <Pressable
              onPress={() => handleLogin('asha@sos.sim', 'password123')}
              style={[styles.demoBtn, { backgroundColor: palette.surfaceElevated, borderColor: palette.border }]}
            >
              <Text style={[styles.demoBtnText, { color: palette.textPrimary }]}>
                Asha (User)
              </Text>
            </Pressable>
            <Pressable
              onPress={() => handleLogin('priya@sos.sim', 'password123')}
              style={[styles.demoBtn, { backgroundColor: palette.responderBlueSoft, borderColor: palette.responderBlue }]}
            >
              <Text style={[styles.demoBtnText, { color: palette.textPrimary }]}>
                Priya (Responder)
              </Text>
            </Pressable>
          </View>
          <View style={styles.demoRow}>
            <Pressable
              onPress={() => handleLogin('police@sos.sim', 'password123')}
              style={[styles.demoBtn, { backgroundColor: palette.responderBlueSoft, borderColor: palette.responderBlue }]}
            >
              <Text style={[styles.demoBtnText, { color: palette.textPrimary }]}>
                Police Dept
              </Text>
            </Pressable>
            <Pressable
              onPress={() => handleLogin('fire@sos.sim', 'password123')}
              style={[styles.demoBtn, { backgroundColor: palette.emergencyRedSoft, borderColor: palette.emergencyRed }]}
            >
              <Text style={[styles.demoBtnText, { color: palette.textPrimary }]}>
                Fire Dept
              </Text>
            </Pressable>
            <Pressable
              onPress={() => handleLogin('medical@sos.sim', 'password123')}
              style={[styles.demoBtn, { backgroundColor: palette.emeraldSoft, borderColor: palette.emerald }]}
            >
              <Text style={[styles.demoBtnText, { color: palette.textPrimary }]}>
                Medical Dept
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      <Pressable
        accessibilityRole="button"
        onPress={() => navigation.navigate('JudgeDemo')}
        style={[
          styles.secondaryBtn,
          { backgroundColor: palette.amberSoft, borderColor: palette.amber },
        ]}
      >
        <Text style={[styles.secondaryBtnText, { color: palette.textPrimary }]}>
          Live Location &amp; Coordination Map
        </Text>
      </Pressable>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 12,
  },
  errorBox: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    fontSize: 15,
  },
  primaryBtn: {
    minHeight: 50,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  secondaryBtn: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  demoTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  demoRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  demoBtn: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  demoBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
