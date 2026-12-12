import {
  COORDINATION_CONFIG,
  isFirebaseConfigured,
  type FirebaseEnvConfig,
} from '../constants/config';
import { DARK_THEME, LIGHT_THEME, getThemeColors } from '../constants/theme';
import { getFirebaseServices, resetFirebaseServiceCacheForTests } from '../services/firebase/config';

describe('Phase 1: Project setup and configuration', () => {
  afterEach(() => {
    resetFirebaseServiceCacheForTests();
  });

  it('rejects empty or placeholder Firebase config without fabricating credentials', () => {
    const emptyConfig: FirebaseEnvConfig = {
      apiKey: '',
      authDomain: '',
      projectId: '',
      storageBucket: '',
      messagingSenderId: '',
      appId: '',
    };
    const placeholderConfig: FirebaseEnvConfig = {
      apiKey: 'your_firebase_api_key_here',
      authDomain: 'your-project-id.firebaseapp.com',
      projectId: 'your-project-id',
      storageBucket: 'your-project-id.appspot.com',
      messagingSenderId: '123456789012',
      appId: '1:123456789012:web:abcdef1234567890',
    };

    expect(isFirebaseConfigured(emptyConfig)).toBe(false);
    expect(isFirebaseConfigured(placeholderConfig)).toBe(false);
    expect(() => getFirebaseServices()).toThrow(/Firebase is not configured/i);
  });

  it('accepts a valid non-placeholder Firebase config', () => {
    const validConfig: FirebaseEnvConfig = {
      apiKey: 'AIzaSyTestExampleKey12345',
      authDomain: 'sos-guard-demo.firebaseapp.com',
      projectId: 'sos-guard-demo',
      storageBucket: 'sos-guard-demo.appspot.com',
      messagingSenderId: '998877665544',
      appId: '1:998877665544:web:112233445566',
    };
    expect(isFirebaseConfigured(validConfig)).toBe(true);
  });

  it('exposes PS04 default coordination rules and simulation mode flag', () => {
    expect(COORDINATION_CONFIG.sosCountdownSeconds).toBe(5);
    expect(COORDINATION_CONFIG.incidentRadiusMeters).toBe(500);
    expect(COORDINATION_CONFIG.incidentWindowSeconds).toBe(300);
    expect(COORDINATION_CONFIG.escalationTimeoutSeconds).toBe(30);
    expect(COORDINATION_CONFIG.simulationMode).toBe(true);
  });

  it('returns distinct accessible light and dark theme palettes', () => {
    expect(getThemeColors('dark')).toEqual(DARK_THEME);
    expect(getThemeColors('light')).toEqual(LIGHT_THEME);
    expect(DARK_THEME.emergencyRed).toBe('#EF4444');
    expect(LIGHT_THEME.emergencyRed).toBe('#DC2626');
  });
});
