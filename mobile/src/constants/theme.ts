// Tema Arena Restobar - Amber/Dark
export const COLORS = {
  // Primary (Amber)
  primary: '#F59E0B',
  primaryDark: '#D97706',
  primaryLight: '#FBBF24',

  // Accent
  accent: '#FF5252',
  accentDark: '#D32F2F',

  // Background (Dark)
  background: '#0C0A09',
  backgroundSecondary: '#1C1917',
  backgroundDark: '#0C0A09',

  // Surface
  surface: '#292524',
  surfaceSecondary: '#1C1917',

  // Text
  text: '#FFFFFF',
  textSecondary: '#A8A29E',
  textLight: '#78716C',
  textWhite: '#FFFFFF',

  // Status
  success: '#22C55E',
  warning: '#FBBF24',
  error: '#EF4444',
  info: '#3B82F6',

  // Order Status
  statusPending: '#FBBF24',
  statusInProgress: '#3B82F6',
  statusReady: '#22C55E',
  statusDelivered: '#22C55E',
  statusCancelled: '#EF4444',

  // Others
  border: '#44403C',
  shadow: '#000000',
  overlay: 'rgba(0, 0, 0, 0.7)',

  // Gradient
  gradientStart: '#F59E0B',
  gradientEnd: '#D97706',
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const BORDER_RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  full: 9999,
};

export const FONT_SIZE = {
  xs: 10,
  sm: 12,
  md: 14,
  lg: 16,
  xl: 18,
  xxl: 22,
  xxxl: 28,
  title: 32,
};

export const FONT_WEIGHT = {
  regular: '400' as const,
  medium: '500' as const,
  semibold: '600' as const,
  bold: '700' as const,
};

export const SHADOWS = {
  small: {
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 2,
  },
  medium: {
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  large: {
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 8,
  },
};

export const ICON_SIZE = {
  sm: 16,
  md: 20,
  lg: 24,
  xl: 28,
  xxl: 32,
};
