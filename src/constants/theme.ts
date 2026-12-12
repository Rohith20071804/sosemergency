import type { ColorSchemeName } from 'react-native';

export interface ThemePalette {
  mode: 'dark' | 'light';
  background: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  emergencyRed: string;
  emergencyRedSoft: string;
  amber: string;
  amberSoft: string;
  emerald: string;
  emeraldSoft: string;
  responderBlue: string;
  responderBlueSoft: string;
}

export const DARK_THEME: ThemePalette = {
  mode: 'dark',
  background: '#070B14',
  surface: '#0E1628',
  surfaceElevated: '#152038',
  border: '#1E293B',
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  emergencyRed: '#EF4444',
  emergencyRedSoft: '#3B1117',
  amber: '#F59E0B',
  amberSoft: '#3A280A',
  emerald: '#10B981',
  emeraldSoft: '#0B2F24',
  responderBlue: '#38BDF8',
  responderBlueSoft: '#0C2A3D',
};

export const LIGHT_THEME: ThemePalette = {
  mode: 'light',
  background: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceElevated: '#F1F5F9',
  border: '#CBD5E1',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  emergencyRed: '#DC2626',
  emergencyRedSoft: '#FEE2E2',
  amber: '#D97706',
  amberSoft: '#FEF3C7',
  emerald: '#059669',
  emeraldSoft: '#D1FAE5',
  responderBlue: '#0284C7',
  responderBlueSoft: '#E0F2FE',
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const RADII = {
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

export function getThemeColors(scheme: ColorSchemeName | null): ThemePalette {
  return scheme === 'light' ? LIGHT_THEME : DARK_THEME;
}
