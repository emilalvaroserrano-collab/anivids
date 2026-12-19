// Facial expressions, copied from Stickman Studio
// (aitrends-2d-studio/engine/rig2d.js, EXPR).

export type Eyes = 'dot' | 'happy' | 'ring' | 'wide' | 'closed';
export type Brows = 'raised' | 'worried' | 'angry' | 'confused' | null;
export type Mouth =
  | 'smallSmile'
  | 'grin'
  | 'smile'
  | 'o'
  | 'oBig'
  | 'wavy'
  | 'flat'
  | 'smallFlat'
  | 'frown'
  | 'smirk';

export interface Expression {
  eyes: Eyes;
  brows: Brows;
  mouth: Mouth;
  sweat?: boolean;
  tears?: boolean;
  look?: readonly [number, number];
}

export const EXPRESSIONS = {
  neutral: {eyes: 'dot', brows: null, mouth: 'smallSmile'},
  happy: {eyes: 'happy', brows: null, mouth: 'grin'},
  joy: {eyes: 'happy', brows: 'raised', mouth: 'grin'},
  smile: {eyes: 'dot', brows: null, mouth: 'smile'},
  surprised: {eyes: 'ring', brows: 'raised', mouth: 'o'},
  shocked: {eyes: 'wide', brows: 'raised', mouth: 'oBig'},
  scared: {eyes: 'ring', brows: 'worried', mouth: 'wavy'},
  worried: {eyes: 'dot', brows: 'worried', mouth: 'wavy'},
  nervous: {eyes: 'dot', brows: 'worried', mouth: 'flat', sweat: true},
  angry: {eyes: 'dot', brows: 'angry', mouth: 'flat'},
  determined: {eyes: 'dot', brows: 'angry', mouth: 'smallFlat'},
  sad: {eyes: 'dot', brows: 'worried', mouth: 'frown'},
  cry: {eyes: 'closed', brows: 'worried', mouth: 'frown', tears: true},
  smirk: {eyes: 'dot', brows: null, mouth: 'smirk'},
  sleepy: {eyes: 'closed', brows: null, mouth: 'flat'},
  thinking: {
    eyes: 'dot',
    brows: 'raised',
    mouth: 'smallFlat',
    look: [0.5, -0.6],
  },
  confused: {eyes: 'dot', brows: 'confused', mouth: 'wavy'},
  awe: {eyes: 'wide', brows: 'raised', mouth: 'o'},
} satisfies Record<string, Expression>;

export type ExpressionName = keyof typeof EXPRESSIONS;

export const EXPRESSION_NAMES = Object.keys(EXPRESSIONS) as ExpressionName[];

export function isExpressionName(name: string): name is ExpressionName {
  return name in EXPRESSIONS;
}
