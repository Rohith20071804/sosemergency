import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { isFirebaseConfigured } from '../constants/config';
import {
  getCurrentUserProfile,
  loginUser,
  logoutUser,
  registerUser,
  subscribeToAuthSession,
  type LoginInput,
  type RegisterInput,
} from '../services/firebase/authService';
import type { UserProfile } from '../types/models';

interface AuthContextValue {
  user: UserProfile | null;
  initializing: boolean;
  authBusy: boolean;
  error: string | null;
  isSimulationAuth: boolean;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setUserProfileState: (profile: UserProfile) => void;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeToAuthSession((profile) => {
      setUser(profile);
      setInitializing(false);
    });
    return unsub;
  }, []);

  const login = useCallback(async (input: LoginInput) => {
    setAuthBusy(true);
    setError(null);
    try {
      const profile = await loginUser(input);
      setUser(profile);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to sign in.';
      setError(message);
      throw err;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    setAuthBusy(true);
    setError(null);
    try {
      const profile = await registerUser(input);
      setUser(profile);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to create account.';
      setError(message);
      throw err;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setAuthBusy(true);
    setError(null);
    try {
      await logoutUser();
      setUser(null);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    const profile = await getCurrentUserProfile();
    if (profile) setUser(profile);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        initializing,
        authBusy,
        error,
        isSimulationAuth: !isFirebaseConfigured(),
        login,
        register,
        logout,
        refreshProfile,
        setUserProfileState: setUser,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
