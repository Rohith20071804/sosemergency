import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getCurrentUserProfile,
  listAvailableUsers,
  loginUser,
  logoutUser,
  registerUser,
} from '../services/firebase/authService';
import { validateEmail, validateName, validatePassword } from '../utils/validation';

describe('Phase 2: Authentication and user roles', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('validates user registration fields strictly', () => {
    expect(validateName('')).not.toBeNull();
    expect(validateName('A')).not.toBeNull();
    expect(validateName('Asha')).toBeNull();

    expect(validateEmail('bad-email')).not.toBeNull();
    expect(validateEmail('asha@example.com')).toBeNull();

    expect(validatePassword('123')).not.toBeNull();
    expect(validatePassword('securePass1')).toBeNull();
  });

  it('registers a USER and RESPONDER, rejects duplicate email, and persists session', async () => {
    const u1 = await registerUser({
      name: 'Neha Rao',
      email: 'Neha@Example.com',
      password: 'password123',
      role: 'USER',
    });
    expect(u1.role).toBe('USER');
    expect(u1.email).toBe('neha@example.com');

    const active = await getCurrentUserProfile();
    expect(active?.uid).toBe(u1.uid);

    await expect(
      registerUser({
        name: 'Duplicate',
        email: 'neha@example.com',
        password: 'password123',
        role: 'USER',
      })
    ).rejects.toThrow(/already registered/i);

    const r1 = await registerUser({
      name: 'Dr. Kiran',
      email: 'kiran@responder.org',
      password: 'password123',
      role: 'RESPONDER',
    });
    expect(r1.role).toBe('RESPONDER');

    await logoutUser();
    expect(await getCurrentUserProfile()).toBeNull();
  });

  it('logs in seeded demo users and rejects wrong passwords', async () => {
    const users = await listAvailableUsers();
    expect(users.some((u) => u.email === 'asha@sos.sim' && u.role === 'USER')).toBe(true);
    expect(users.some((u) => u.email === 'priya@sos.sim' && u.role === 'RESPONDER')).toBe(true);

    await expect(
      loginUser({ email: 'asha@sos.sim', password: 'wrongpassword' })
    ).rejects.toThrow(/Invalid email or password/i);

    const loggedIn = await loginUser({ email: 'priya@sos.sim', password: 'password123' });
    expect(loggedIn.role).toBe('RESPONDER');
    expect((await getCurrentUserProfile())?.uid).toBe(loggedIn.uid);
  });
});
