import type { FuzzyDate } from '../api/types';
import type { DatePart } from './bridge';

export const defaultDateFieldOrder: DatePart[] = ['day', 'month', 'year'];

export const datePartLabels: Record<DatePart, string> = { day: 'Jour', month: 'Mois', year: 'Année' };

/** How many digits fill each box: typing the last one moves on to the next box. */
export const datePartLengths: Record<DatePart, number> = { day: 2, month: 2, year: 4 };

const datePartRanges: Record<DatePart, [number, number]> = { day: [1, 31], month: [1, 12], year: [1900, 2100] };

/** The saved order when it holds each part once, else day / month / year. */
export function dateFieldOrderFor(saved: readonly DatePart[] | undefined): DatePart[] {
  const isComplete = saved?.length === defaultDateFieldOrder.length && defaultDateFieldOrder.every((part) => saved.includes(part));
  return isComplete ? [...saved] : defaultDateFieldOrder;
}

/** The number typed in a box, or null while it is empty, incomplete or out of range. */
export function readDatePart(part: DatePart, text: string): number | null {
  if (text.length < (part === 'year' ? datePartLengths.year : 1)) return null;
  const value = Number(text);
  const [lowest, highest] = datePartRanges[part];
  return Number.isInteger(value) && value >= lowest && value <= highest ? value : null;
}

export const datePartText = (part: DatePart, value: number | null) => (value === null ? '' : String(value).padStart(part === 'year' ? 4 : 2, '0'));

export const sameFuzzyDate = (first: FuzzyDate, second: FuzzyDate) =>
  first.year === second.year && first.month === second.month && first.day === second.day;
