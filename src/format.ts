// Matches Intl.NumberFormat's rounding on both sides of zero.
export function roundRubles(value: number) {
  const rounded = Math.round(Math.abs(value));
  return rounded === 0 ? 0 : Math.sign(value) * rounded;
}

const wholeRubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  maximumFractionDigits: 0,
});

export const rubles = (value: number) => wholeRubles.format(roundRubles(value));

const compact = new Intl.NumberFormat('ru-RU', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

export const compactRubles = (value: number) => compact.format(value) + ' ₽';
export const percentage = (value: number) => new Intl.NumberFormat('ru-RU', {
  maximumFractionDigits: 2,
}).format(value) + '%';

export function reportBalance(balance: { assetsRub: number; debtRub: number }) {
  const assetsRub = roundRubles(balance.assetsRub);
  const debtRub = roundRubles(balance.debtRub);
  return { assetsRub, debtRub, netRub: assetsRub - debtRub };
}

const rublesWithKopecks = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function advantageRubles(value: number) {
  const amount = Math.abs(value);
  if (amount === 0 || amount >= 1) return rubles(amount);
  if (amount < 0.01) return '< 0,01 ₽';
  return rublesWithKopecks.format(amount);
}
