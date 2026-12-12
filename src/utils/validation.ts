import type { DepartmentType, UserRole } from '../types/models';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(email: string): string | null {
  const trimmed = email.trim().toLowerCase();
  if (!trimmed) return 'Email address is required.';
  if (!EMAIL_REGEX.test(trimmed)) return 'Enter a valid email address.';
  return null;
}

export function validatePassword(password: string): string | null {
  if (!password) return 'Password is required.';
  if (password.length < 6) return 'Password must be at least 6 characters.';
  return null;
}

export function validateName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Full name is required.';
  if (trimmed.length < 2) return 'Name must be at least 2 characters.';
  return null;
}

export function validateRole(role: string): role is UserRole {
  return (
    role === 'USER' ||
    role === 'RESPONDER' ||
    role === 'POLICE_RESPONDER' ||
    role === 'FIRE_RESPONDER' ||
    role === 'MEDICAL_RESPONDER' ||
    role === 'ADMIN'
  );
}

export function departmentForRole(role: UserRole): DepartmentType | null {
  if (role === 'POLICE_RESPONDER') return 'POLICE';
  if (role === 'FIRE_RESPONDER') return 'FIRE';
  if (role === 'MEDICAL_RESPONDER') return 'MEDICAL';
  return null;
}

export function isDepartmentResponderRole(role: UserRole): boolean {
  return departmentForRole(role) !== null;
}

export function isAnyResponderRole(role: UserRole): boolean {
  return role === 'RESPONDER' || isDepartmentResponderRole(role);
}
