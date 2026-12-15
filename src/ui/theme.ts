import type { Discipline } from '@/exercises/types';

/** Dark-studio palette: warm graphite surfaces, ivory type, one muted hue per discipline. */
export const C = {
  bg: '#0C0D0F',
  surface: '#141619',
  surface2: '#1B1E22',
  surface3: '#23272C',
  line: '#272B31',
  lineSoft: '#1D2025',
  text: '#EEEAE2',
  textDim: '#ABA9A2',
  textMute: '#70737A',
  good: '#7FC796',
  warn: '#E2B24E',
  bad: '#E36B58',
  ink: '#0C0D0F',
};

export const DISC_COLOR: Record<Discipline, string> = {
  vocals: '#E5806C',
  guitar: '#E6A83F',
  theory: '#6DBBA9',
  ear: '#7FA8E3',
  rhythm: '#B799E8',
  songwriting: '#C3CE6E',
};

export const F = {
  display: 'InstrumentSerif_400Regular',
  displayItalic: 'InstrumentSerif_400Regular_Italic',
  sans: 'Inter_400Regular',
  sansMed: 'Inter_500Medium',
  sansSemi: 'Inter_600SemiBold',
  mono: 'JetBrainsMono_400Regular',
  monoMed: 'JetBrainsMono_500Medium',
};

export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, pad: 20 };
export const R = { sm: 6, md: 10, lg: 16, pill: 999 };

export const scoreColor = (s: number) => (s >= 80 ? C.good : s >= 55 ? C.warn : C.bad);
export const scoreWord = (s: number) => (s >= 92 ? 'Outstanding' : s >= 80 ? 'Solid' : s >= 65 ? 'Getting there' : s >= 45 ? 'Keep working' : 'Needs practice');
