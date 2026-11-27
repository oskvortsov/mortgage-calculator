import type { FormValues } from './AssumptionsPanel';
import { isSavedForm, type SavedForm, type Strategy } from './formStorage';

const strategyParam = 'strategy';
const parametersParam = 'params';

export function createStrategyLink(pageUrl: string, values: FormValues, strategy: Strategy): string {
  const url = new URL(pageUrl);
  url.searchParams.set(strategyParam, strategy);
  url.searchParams.set(parametersParam, JSON.stringify(values));
  url.hash = '';
  return url.href;
}

export function readStrategyLink(search: string): SavedForm | null {
  const query = new URLSearchParams(search);
  const strategy = query.get(strategyParam);
  const parameters = query.get(parametersParam);
  if (parameters === null || (strategy !== 'scheduled' && strategy !== 'prepaid')) return null;

  try {
    const values: unknown = JSON.parse(parameters);
    const form = { values, strategy, showExample: false };
    return isSavedForm(form) ? form : null;
  } catch {
    return null;
  }
}
