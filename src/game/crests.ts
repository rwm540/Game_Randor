import { CrestId, EnemyFaction, Faction } from './types';

export interface CrestOption {
  id: CrestId;
  labelFa: string;
  src: string;
  accentColor: string;
}

export const CREST_OPTIONS: CrestOption[] = [
  {
    id: 'crest5',
    labelFa: 'صلیب آبی',
    src: '/assets/aistudio/crest5_aa1dfdf9.PNG',
    accentColor: '#1D4ED8',
  },
  {
    id: 'crest1',
    labelFa: 'شیر سرخ',
    src: '/assets/aistudio/crest1_04f70610.PNG',
    accentColor: '#B91C1C',
  },
  {
    id: 'crest2',
    labelFa: 'عقاب نارنجی',
    src: '/assets/aistudio/crest2_d2f15c35.PNG',
    accentColor: '#EA580C',
  },
  {
    id: 'crest3',
    labelFa: 'نشان سبز',
    src: '/assets/aistudio/crest3_c25c195a.PNG',
    accentColor: '#15803D',
  },
  {
    id: 'crest4',
    labelFa: 'گاو فیروزه‌ای',
    src: '/assets/aistudio/crest4_d8fbb13b.PNG',
    accentColor: '#0F766E',
  },
  {
    id: 'crest6',
    labelFa: 'زنبق زرشکی',
    src: '/assets/aistudio/crest6_5c88a627.PNG',
    accentColor: '#9F1239',
  },
  {
    id: 'crest7',
    labelFa: 'برج بنفش',
    src: '/assets/aistudio/crest7_6c89b719.PNG',
    accentColor: '#7C3AED',
  },
  {
    id: 'crest8',
    labelFa: 'باروی سرخابی',
    src: '/assets/aistudio/crest8_c13007c2.PNG',
    accentColor: '#BE185D',
  },
  {
    id: 'crest9',
    labelFa: 'شطرنجی طلایی',
    src: '/assets/aistudio/crest9_de5d648d.PNG',
    accentColor: '#CA8A04',
  },
  {
    id: 'crest10',
    labelFa: 'اژدهای خاکستری',
    src: '/assets/aistudio/crest10_38aef7de.PNG',
    accentColor: '#4B5563',
  },
  {
    id: 'crest0',
    labelFa: 'شطرنجی سیاه',
    src: '/assets/aistudio/crest0_da34f53d.PNG',
    accentColor: '#24221C',
  },
  {
    id: 'black_knight',
    labelFa: 'شوالیه جمجمه',
    src: '/assets/aistudio/black_knight_crest_fb2e7bcb.png',
    accentColor: '#18181B',
  },
  {
    id: 'white_knight',
    labelFa: 'تک‌شاخ طلایی',
    src: '/assets/aistudio/white_knight_crest_cf5072d7.png',
    accentColor: '#D97706',
  },
];

export const DEFAULT_CREST_ID: CrestId = 'crest5';

export function isValidCrestId(val: unknown): val is CrestId {
  return typeof val === 'string' && CREST_OPTIONS.some((c) => c.id === val);
}

export function getCrestOption(id: CrestId): CrestOption {
  return CREST_OPTIONS.find((c) => c.id === id) ?? CREST_OPTIONS[0];
}

export function assignFactionCrests(
  playerCrestId: CrestId,
  enemies: EnemyFaction[]
): Record<Faction, CrestId> {
  const result = {} as Record<Faction, CrestId>;
  const safePlayer = isValidCrestId(playerCrestId) ? playerCrestId : DEFAULT_CREST_ID;
  result.player = safePlayer;

  const remaining = CREST_OPTIONS.filter((c) => c.id !== safePlayer);
  for (let i = 0; i < 12; i++) {
    const ef = `enemy_${i + 1}` as EnemyFaction;
    result[ef] = remaining[i % remaining.length].id;
  }
  // Ensure active enemies use distinct remaining crests first
  for (let i = 0; i < enemies.length; i++) {
    result[enemies[i]] = remaining[i % remaining.length].id;
  }
  return result;
}
