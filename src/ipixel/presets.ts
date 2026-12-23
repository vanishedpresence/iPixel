/**
 * Built-in starter pixel sprites & scene presets sized dynamically to any board.
 */

export interface PixelSprite {
  id: string;
  label: string;
  width: number;
  height: number;
  colors: Record<string, string>;
  rows: string[];
}

export const STARTER_SPRITES: PixelSprite[] = [
  {
    id: 'heart',
    label: 'Heart',
    width: 11,
    height: 9,
    colors: { R: '#ef4444', P: '#fca5a5', D: '#991b1b' },
    rows: [
      '.RRR...RRR.',
      'RPRRR.RRRRR',
      'RPPRRRRRRRR',
      'RRRRRRRRRRR',
      '.RRRRRRRRR.',
      '..RRRRRRR..',
      '...RRRRD...',
      '....RRD....',
      '.....D.....',
    ],
  },
  {
    id: 'bolt',
    label: 'Bolt',
    width: 9,
    height: 11,
    colors: { Y: '#facc15', O: '#f97316', W: '#fef9c3' },
    rows: [
      '....YYYY.',
      '...YYWY..',
      '..YYWY...',
      '.YYWYY...',
      'YYYYYYYYY',
      'OOOYWYYOO',
      '....YWY..',
      '...YWY...',
      '..YYO....',
      '.YYO.....',
      '.OO......',
    ],
  },
  {
    id: 'smile',
    label: 'Smile',
    width: 9,
    height: 9,
    colors: { Y: '#f59e0b', B: '#0f172a', C: '#fb923c' },
    rows: [
      '..YYYYY..',
      '.YYYYYYY.',
      'YYBYYYBYY',
      'YYYYYYYYY',
      'YCCYYYCCY',
      'YYBYYYBYY',
      '.YYBBBYY.',
      '.YYYYYYY.',
      '..YYYYY..',
    ],
  },
  {
    id: 'arrow',
    label: 'Arrow',
    width: 11,
    height: 7,
    colors: { G: '#22c55e', L: '#86efac' },
    rows: [
      '......LL...',
      '......LGL..',
      'LLLLLLLLGL.',
      'GGGGGGGGGG.',
      'LLLLLLLLGL.',
      '......LGL..',
      '......LL...',
    ],
  },
];

export const COLOR_SWATCHES = [
  '#ffffff',
  '#f97316',
  '#ef4444',
  '#facc15',
  '#22c55e',
  '#06b6d4',
  '#3b82f6',
  '#a855f7',
  '#ec4899',
  '#000000',
];

export function stampSpriteToRgba(
  sprite: PixelSprite,
  targetWidth: number,
  targetHeight: number
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(targetWidth * targetHeight * 4);
  const startX = Math.floor((targetWidth - sprite.width) / 2);
  const startY = Math.floor((targetHeight - sprite.height) / 2);

  for (let sy = 0; sy < sprite.height; sy++) {
    const row = sprite.rows[sy];
    for (let sx = 0; sx < sprite.width; sx++) {
      const ch = row[sx];
      const hex = sprite.colors[ch];
      if (!hex) continue;
      const tx = startX + sx;
      const ty = startY + sy;
      if (tx < 0 || tx >= targetWidth || ty < 0 || ty >= targetHeight) continue;
      const idx = (ty * targetWidth + tx) * 4;
      rgba[idx] = parseInt(hex.slice(1, 3), 16);
      rgba[idx + 1] = parseInt(hex.slice(3, 5), 16);
      rgba[idx + 2] = parseInt(hex.slice(5, 7), 16);
      rgba[idx + 3] = 255;
    }
  }
  return rgba;
}

export function createEmptyRgba(width: number, height: number): Uint8ClampedArray {
  return new Uint8ClampedArray(width * height * 4);
}
