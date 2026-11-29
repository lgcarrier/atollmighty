import { HatType, PowerType } from './types';

export const WORLD_HEIGHT = 720;
export const WATER_LEVEL = 548;
export const GRAVITY = 1280;
export const ZERO_GRAVITY = -24;
export const MAX_ISLANDERS = 14;
export const INITIAL_ISLANDERS = 5;

export const ISLAND_HALF_WIDTH = 285;
export const VOLCANO_HALF_WIDTH = 315;

export const IMPACT_STUN_SPEED = 480;
export const IMPACT_LETHAL_SPEED = 860;
export const FLICK_MAX_SPEED = 1450;

export const SKIN_TONES = ['#d69c6d', '#c58657', '#dfaa7e', '#b57447', '#cc9062'];
export const SKIRT_COLORS = ['#65a30d', '#84cc16', '#4d7c0f', '#ca8a04', '#d97706', '#0d9488'];
export const HAT_TYPES: HatType[] = ['none', 'none', 'leaf', 'feather', 'flower', 'bandana'];

export interface PowerMeta {
  id: PowerType;
  label: string;
  shortHint: string;
  hotkey: string;
  accent: string;
}

export const POWERS: PowerMeta[] = [
  {
    id: 'hand',
    label: 'Main',
    shortHint: 'Attraper, lancer, fusionner nuages & glisser le soleil',
    hotkey: '1',
    accent: '#f59e0b',
  },
  {
    id: 'lightning',
    label: 'Foudre',
    shortHint: 'Frappe éclair instantanée, enflamme & électrise l’eau',
    hotkey: '2',
    accent: '#38bdf8',
  },
  {
    id: 'tornado',
    label: 'Tornade',
    shortHint: 'Maintenir pour aspirer et projeter tout sur l’île',
    hotkey: '3',
    accent: '#94a3b8',
  },
  {
    id: 'meteor',
    label: 'Météore',
    shortHint: 'Fait tomber une boule de feu avec onde de choc',
    hotkey: '4',
    accent: '#f97316',
  },
  {
    id: 'gravity',
    label: 'Gravité',
    shortHint: 'Clic : Gravité Zéro · Maintenir : Aimant divin',
    hotkey: '5',
    accent: '#a855f7',
  },
  {
    id: 'laser',
    label: 'Laser',
    shortHint: 'Maintenir : rayon brûlant depuis les yeux du Tiki',
    hotkey: '6',
    accent: '#ef4444',
  },
  {
    id: 'blizzard',
    label: 'Blizzard',
    shortHint: 'Gèle l’océan et emprisonne les insulaires dans la glace',
    hotkey: '7',
    accent: '#67e8f9',
  },
  {
    id: 'trex',
    label: 'T-Rex',
    shortHint: 'Invoque un dinosaure affamé sur l’île',
    hotkey: '8',
    accent: '#22c55e',
  },
  {
    id: 'bees',
    label: 'Abeilles',
    shortHint: 'Lâche un essaim furieux jusqu’à ce qu’ils plongent',
    hotkey: '9',
    accent: '#eab308',
  },
];
