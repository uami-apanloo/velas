export type CakeFlavorId = 'strawberry' | 'chocolate' | 'vanilla' | 'pistachio';

export interface CakeFlavor {
  id: CakeFlavorId;
  label: string;
  spongeTop: string;
  spongeBottom: string;
  spongeShade: string;
  frostingMain: string;
  frostingHighlight: string;
  frostingShadow: string;
  sprinkleColors: string[];
  candlePalette: string[];
}

export const CAKE_FLAVORS: Record<CakeFlavorId, CakeFlavor> = {
  strawberry: {
    id: 'strawberry',
    label: 'Fresa y Crema',
    spongeTop: '#f6d1c6',
    spongeBottom: '#e5a99c',
    spongeShade: '#c98074',
    frostingMain: '#fff4ef',
    frostingHighlight: '#ffffff',
    frostingShadow: '#efd5cb',
    sprinkleColors: ['#ff6b8b', '#ffd166', '#ff9f68', '#a0e7e5'],
    candlePalette: ['#ff7b9c', '#ffd166', '#9bf6ff', '#ffafcc'],
  },
  chocolate: {
    id: 'chocolate',
    label: 'Chocolate Intenso',
    spongeTop: '#5c3728',
    spongeBottom: '#3e2217',
    spongeShade: '#2a150e',
    frostingMain: '#331c15',
    frostingHighlight: '#543226',
    frostingShadow: '#1f100b',
    sprinkleColors: ['#f7b801', '#f18701', '#ffe5b4', '#ff758f'],
    candlePalette: ['#ffd166', '#f4a261', '#ffe8d6', '#e76f51'],
  },
  vanilla: {
    id: 'vanilla',
    label: 'Vainilla Clásica',
    spongeTop: '#f7e3b5',
    spongeBottom: '#e5c687',
    spongeShade: '#c7a25c',
    frostingMain: '#fffaf0',
    frostingHighlight: '#ffffff',
    frostingShadow: '#ede0c8',
    sprinkleColors: ['#ff758f', '#4cc9f0', '#ffd166', '#b5e48c'],
    candlePalette: ['#f77f00', '#fcbf49', '#90e0ef', '#ef476f'],
  },
  pistachio: {
    id: 'pistachio',
    label: 'Pistache y Limón',
    spongeTop: '#cfe3b4',
    spongeBottom: '#a7c682',
    spongeShade: '#81a15b',
    frostingMain: '#f5faec',
    frostingHighlight: '#ffffff',
    frostingShadow: '#dbe8c8',
    sprinkleColors: ['#ffd166', '#ff758f', '#80ed99', '#ffe5ec'],
    candlePalette: ['#80ed99', '#ffd166', '#ff8fab', '#caf0f8'],
  },
};

export type MicStatus = 'idle' | 'requesting' | 'suspended' | 'active' | 'denied' | 'unsupported';

export interface CandleState {
  id: number;
  xRatio: number;
  yOffset: number;
  height: number;
  color: string;
  stripeColor: string;
  lit: boolean;
  health: number; // 1 = full flame, 0 = extinguished
  resistance: number; // natural variance so candles go out gradually
  tilt: number; // current wind bend angle
  ember: number; // 0..1 glowing wick cooldown after snuffing
  phase: number;
}
