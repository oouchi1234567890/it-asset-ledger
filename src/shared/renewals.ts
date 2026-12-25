import type { LicenseRecord } from './license';

const MS_PER_DAY = 86_400_000;

export type RenewalCategory = 'overdue' | 'today' | 'within7' | 'within30' | 'future' | 'perpetual' | 'unset';
export type RenewalFilter = 'all' | RenewalCategory | 'within90' | 'within180' | 'within1year';
export type RenewalSort = 'dateAsc' | 'dateDesc' | 'management';
export type RenewalField = 'endDate' | 'nextRenewalDate' | 'cancellationDeadline';

export interface RenewalEvent {
  eventId: string;
  licenseId: string;
  managementCode: string;
  productLabel: string;
  field: RenewalField;
  typeLabel: string;
  date: string | null;
  category: RenewalCategory;
  managerName: string;
  renewalOption: LicenseRecord['renewalOption'];
}

export const renewalDefinitions: ReadonlyArray<readonly [RenewalField, string]> = [
  ['endDate', '契約終了日'],
  ['nextRenewalDate', '次回更新日'],
  ['cancellationDeadline', '解約通知期限'],
];

export function parseDateOnly(value: string | null | undefined): { value: string; ordinal: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { value: `${match[1]}-${match[2]}-${match[3]}`, ordinal: Math.floor(date.getTime() / MS_PER_DAY) };
}

export function todayInTokyo(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now).reduce<Record<string, string>>((result, part) => {
    result[part.type] = part.value;
    return result;
  }, {});
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function classifyRenewalDate(value: string | null | undefined, todayValue: string): RenewalCategory {
  if (!value) return 'unset';
  const date = parseDateOnly(value), today = parseDateOnly(todayValue);
  if (!date || !today) return 'unset';
  const days = date.ordinal - today.ordinal;
  if (days < 0) return 'overdue';
  if (days === 0) return 'today';
  if (days <= 7) return 'within7';
  if (days <= 30) return 'within30';
  return 'future';
}

export function addOneCalendarYearClamped(todayValue: string): string | null {
  const parsed = parseDateOnly(todayValue);
  if (!parsed) return null;
  const [year, month, day] = parsed.value.split('-').map(Number);
  const targetYear = year + 1;
  const lastDay = new Date(Date.UTC(targetYear, month, 0)).getUTCDate();
  return `${targetYear.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${Math.min(day, lastDay).toString().padStart(2, '0')}`;
}

export function buildRenewalEvents(licenses: LicenseRecord[], todayValue = todayInTokyo()): RenewalEvent[] {
  return licenses.flatMap((license) => renewalDefinitions.map(([field, typeLabel]) => {
    const date = license[field] || null;
    return {
      eventId: `${license.id}:${field}`,
      licenseId: license.id,
      managementCode: license.managementCode,
      productLabel: [license.manufacturer, license.productName, license.productVersion, license.editionPlan].filter(Boolean).join(' '),
      field, typeLabel, date, category: date === null && license.contractType === 'perpetual' ? 'perpetual' : classifyRenewalDate(date, todayValue),
      managerName: license.managerName, renewalOption: license.renewalOption,
    };
  }));
}

export function filterRenewalEvents(events: RenewalEvent[], filter: RenewalFilter, todayValue: string): RenewalEvent[] {
  if (filter === 'all') return [...events];
  if (filter === 'within90' || filter === 'within180') {
    const today = parseDateOnly(todayValue);
    if (!today) return [];
    const limit = today.ordinal + (filter === 'within90' ? 90 : 180);
    return events.filter((event) => {
      const date = parseDateOnly(event.date);
      return date !== null && date.ordinal >= today.ordinal && date.ordinal <= limit;
    });
  }
  if (filter === 'within1year') {
    const today = parseDateOnly(todayValue), upper = parseDateOnly(addOneCalendarYearClamped(todayValue));
    if (!today || !upper) return [];
    return events.filter((event) => {
      const date = parseDateOnly(event.date);
      return date !== null && date.ordinal >= today.ordinal && date.ordinal <= upper.ordinal;
    });
  }
  return events.filter((event) => event.category === filter);
}

export function sortRenewalEvents(events: RenewalEvent[], sort: RenewalSort): RenewalEvent[] {
  return [...events].sort((a, b) => {
    if (sort === 'management') return a.managementCode.localeCompare(b.managementCode, 'ja') || a.typeLabel.localeCompare(b.typeLabel, 'ja');
    if (a.date === null && b.date === null) return a.managementCode.localeCompare(b.managementCode, 'ja') || a.typeLabel.localeCompare(b.typeLabel, 'ja');
    if (a.date === null) return 1;
    if (b.date === null) return -1;
    const comparison = a.date.localeCompare(b.date) || a.managementCode.localeCompare(b.managementCode, 'ja') || a.typeLabel.localeCompare(b.typeLabel, 'ja');
    return sort === 'dateDesc' ? -comparison : comparison;
  });
}
