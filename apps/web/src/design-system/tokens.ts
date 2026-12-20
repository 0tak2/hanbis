export const palette = {
  neutral: {
    0: '#FFFFFF', 50: '#FCFCFB', 100: '#F5F5F3', 200: '#E3E4E0',
    300: '#CBCDC7', 400: '#A3A79E', 500: '#73786D', 600: '#555B51',
    700: '#3E443C', 800: '#292D28', 900: '#20231F', 950: '#161916',
  },
  leaf: {
    50: '#F0F4EE', 100: '#E3EBDF', 200: '#CCDCC6', 300: '#B0C7A8',
    400: '#8CAA82', 500: '#64845B', 600: '#456449', 700: '#36513A',
    800: '#293E2D', 900: '#1E2E21', 950: '#142017',
  },
  paprika: {
    50: '#FDF3F1', 100: '#F9E4DF', 200: '#F1C8BF', 300: '#E0A396',
    400: '#C9705D', 500: '#BD503C', 600: '#AD3C29', 700: '#88301F',
    800: '#64271D', 900: '#462018', 950: '#30140E',
  },
  mustard: {
    50: '#FFFBF2', 100: '#F9F0D9', 200: '#F0DEAB', 300: '#E8C87B',
    400: '#D8A742', 500: '#B6852A', 600: '#8C641D', 700: '#6E4F19',
    800: '#523A15', 900: '#39290F', 950: '#251B0A',
  },
} as const;

export const colors = {
  canvas: [palette.neutral[50], palette.neutral[950]],
  surface: [palette.neutral[0], palette.neutral[900]],
  mutedSurface: [palette.neutral[100], palette.neutral[800]],
  storeAvailable: [palette.leaf[50], palette.leaf[900]],
  storeUnavailable: [palette.neutral[100], palette.neutral[800]],
  ink: [palette.neutral[950], palette.neutral[50]],
  secondaryInk: [palette.neutral[600], palette.neutral[300]],
  border: [palette.neutral[200], palette.neutral[700]],
  strongBorder: [palette.neutral[400], palette.neutral[500]],
  brand: [palette.paprika[600], palette.paprika[400]],
  accent: [palette.mustard[400], palette.mustard[300]],
  accentText: [palette.mustard[700], palette.mustard[300]],
  accentMuted: [palette.mustard[100], palette.mustard[800]],
  onAccent: [palette.mustard[950], palette.mustard[950]],
  success: [palette.leaf[700], palette.leaf[300]],
  successSurface: [palette.leaf[100], palette.leaf[900]],
  onSuccess: [palette.neutral[0], palette.leaf[950]],
  warning: [palette.mustard[700], palette.mustard[300]],
  warningSurface: [palette.mustard[100], palette.mustard[900]],
  error: [palette.paprika[700], palette.paprika[300]],
  errorSurface: [palette.paprika[50], palette.paprika[900]],
  favorite: [palette.mustard[600], palette.mustard[300]],
} as const;

export const typography = {
  family: 'var(--font-pretendard, Pretendard), "Apple SD Gothic Neo", "Malgun Gothic", sans-serif',
  size: { caption: '0.75rem', secondary: '0.875rem', body: '1rem', large: '1.125rem', card: '1.375rem', section: '1.75rem', title: '2.25rem', display: '3rem' },
  weight: { regular: '400', bold: '700' },
  lineHeight: { caption: '1rem', secondary: '1.25rem', body: '1.5rem', large: '1.75rem', card: '1.875rem', section: '2.25rem', title: '2.75rem', display: '3.5rem' },
  letterSpacing: { body: '-0.01em', heading: '-0.025em' },
  width: 'normal',
} as const;

export const layout = {
  pageWidth: 1440,
  readingWidth: 960,
  formWidth: 480,
  storeCardMinWidth: 280,
  storeColumns: 4,
} as const;
