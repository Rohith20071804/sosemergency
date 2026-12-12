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
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SimulationBanner } from '../../components/SimulationBanner';
import { getThemeColors, RADII, SPACING } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import type { AuthStackParamList } from '../../navigation/types';
import type { UserRole } from '../../types/models';

type Props = NativeStackScreenProps<AuthStackParamList, 'Register'>;

export function RegisterScreen({ navigation }: Props) {
  const palette = getThemeColors(useColorScheme());
  const { register, authBusy, error, clearError } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('USER');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleRegister = async () => {
    setLocalError(null);
    clearError();
    try {
      await register({ name, email, password, role });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Registration failed.');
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
        <Text style={[styles.title, { color: palette.textPrimary }]}>Create Account</Text>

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
          <Text style={[styles.label, { color: palette.textSecondary }]}>Full Name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. Asha Kulkarni"
            placeholderTextColor={palette.textSecondary}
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
          <Text style={[styles.label, { color: palette.textSecondary }]}>Email</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="asha@example.com"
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

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: palette.textSecondary }]}>Account Role</Text>
          <View style={styles.roleRow}>
            {(
              [
                ['USER', 'Normal User'],
                ['RESPONDER', 'Trusted Responder'],
                ['POLICE_RESPONDER', 'Police Dept'],
                ['FIRE_RESPONDER', 'Fire Dept'],
                ['MEDICAL_RESPONDER', 'Medical Dept'],
                ['ADMIN', 'Admin'],
              ] as const
            ).map(([option, label]) => {
              const selected = role === option;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => setRole(option)}
                  style={[
                    styles.roleBtn,
                    {
                      backgroundColor: selected
                        ? option === 'USER'
                          ? palette.emergencyRedSoft
                          : palette.responderBlueSoft
                        : palette.background,
                      borderColor: selected
                        ? option === 'USER'
                          ? palette.emergencyRed
                          : palette.responderBlue
                        : palette.border,
                    },
                  ]}
                >
                  <Text style={[styles.roleText, { color: palette.textPrimary }]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          disabled={authBusy}
          onPress={handleRegister}
          style={[styles.primaryBtn, { backgroundColor: palette.emergencyRed, opacity: authBusy ? 0.75 : 1 }]}
        >
          {authBusy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>Register</Text>
          )}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.goBack()}
          style={[styles.secondaryBtn, { borderColor: palette.border }]}
        >
          <Text style={[styles.secondaryBtnText, { color: palette.textSecondary }]}>
            Already have an account? Sign In
          </Text>
        </Pressable>
      </View>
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
  title: {
    fontSize: 20,
    fontWeight: '800',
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
  roleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  roleBtn: {
    flexGrow: 1,
    minWidth: '47%',
    minHeight: 46,
    borderWidth: 1.5,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  roleText: {
    fontSize: 13,
    fontWeight: '700',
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
    fontSize: 13,
    fontWeight: '600',
  },
});
