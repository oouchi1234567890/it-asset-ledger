import type { LicenseRecord } from './license';
import type { RenewalEvent } from './renewals';
import { parseDateOnly } from './renewals';

export interface TimelineMarker { kind: 'end' | 'renewal' | 'cancellation'; date: string; position: number; outside: 'before' | 'after' | null }
export interface TimelineRow {
  licenseId: string; managementCode: string; productLabel: string; perpetual: boolean;
  missingStart: boolean; missingEnd: boolean; bar: { left: number; width: number; clippedStart: boolean; clippedEnd: boolean } | null;
  markers: TimelineMarker[];
}
export interface TimelineMonth { key: string; label: string; left: number; width: number }
export interface TimelineModel { start: string; end: string; todayPosition: number | null; months: TimelineMonth[]; rows: TimelineRow[] }

export function selectTimelineLicenses(licenses: LicenseRecord[], visibleEvents: RenewalEvent[]): LicenseRecord[] {
  const byId = new Map(licenses.map(item => [item.id, item]));
  const seen = new Set<string>();
  return visibleEvents.flatMap(event => {
    if (seen.has(event.licenseId)) return [];
    seen.add(event.licenseId);
    const license = byId.get(event.licenseId);
    return license ? [license] : [];
  });
}

function iso(year: number, month: number, day: number): string {
  return `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
}
function monthStart(value: string): { year: number; month: number } {
  const parsed = parseDateOnly(value); if (!parsed) throw new Error('Invalid timeline date');
  const [year, month] = parsed.value.split('-').map(Number); return { year, month };
}
function shiftMonth(year: number, month: number, offset: number): { year: number; month: number } {
  const value = new Date(Date.UTC(year, month - 1 + offset, 1)); return { year: value.getUTCFullYear(), month: value.getUTCMonth() + 1 };
}
function position(ordinal: number, start: number, end: number): number { return ((ordinal - start) / Math.max(end - start + 1, 1)) * 100; }

export function buildTimeline(licenses: LicenseRecord[], visibleLicenseIds: Set<string>, today: string, monthCount: number): TimelineModel {
  if (!Number.isSafeInteger(monthCount) || monthCount < 1 || monthCount > 60) throw new Error('Invalid timeline month count');
  const base = monthStart(today), startValue = iso(base.year, base.month, 1), after = shiftMonth(base.year, base.month, monthCount);
  const endDate = new Date(Date.UTC(after.year, after.month - 1, 0)), endValue = iso(endDate.getUTCFullYear(), endDate.getUTCMonth() + 1, endDate.getUTCDate());
  const startOrdinal = parseDateOnly(startValue)!.ordinal, endOrdinal = parseDateOnly(endValue)!.ordinal;
  const months = Array.from({ length: monthCount }, (_, index) => {
    const current = shiftMonth(base.year, base.month, index), next = shiftMonth(base.year, base.month, index + 1);
    const currentOrdinal = parseDateOnly(iso(current.year, current.month, 1))!.ordinal;
    const nextOrdinal = parseDateOnly(iso(next.year, next.month, 1))!.ordinal;
    return { key: `${current.year}-${current.month}`, label: `${current.year}/${String(current.month).padStart(2, '0')}`, left: position(currentOrdinal, startOrdinal, endOrdinal), width: ((nextOrdinal - currentOrdinal) / (endOrdinal - startOrdinal + 1)) * 100 };
  });
  const rows = licenses.filter((item) => visibleLicenseIds.has(item.id)).map<TimelineRow>((item) => {
    const start = parseDateOnly(item.startDate), end = parseDateOnly(item.endDate);
    const barStart = start ? Math.max(start.ordinal, startOrdinal) : null, barEnd = end ? Math.min(end.ordinal, endOrdinal) : null;
    const bar = barStart !== null && barEnd !== null && barStart <= barEnd ? { left: position(barStart, startOrdinal, endOrdinal), width: ((barEnd - barStart + 1) / (endOrdinal - startOrdinal + 1)) * 100, clippedStart: start!.ordinal < startOrdinal, clippedEnd: end!.ordinal > endOrdinal } : null;
    const markers = ([['end', item.endDate], ['renewal', item.nextRenewalDate], ['cancellation', item.cancellationDeadline]] as const).flatMap(([kind, value]) => {
      const parsed = parseDateOnly(value); if (!parsed) return [];
      const outside = parsed.ordinal < startOrdinal ? 'before' : parsed.ordinal > endOrdinal ? 'after' : null;
      return [{ kind, date: parsed.value, outside, position: outside === 'before' ? 0 : outside === 'after' ? 100 : position(parsed.ordinal, startOrdinal, endOrdinal) } as TimelineMarker];
    });
    return { licenseId: item.id, managementCode: item.managementCode, productLabel: [item.manufacturer, item.productName, item.productVersion, item.editionPlan].filter(Boolean).join(' '), perpetual: item.contractType === 'perpetual', missingStart: !start, missingEnd: !end, bar, markers };
  });
  const todayParsed = parseDateOnly(today);
  return { start: startValue, end: endValue, months, rows, todayPosition: todayParsed && todayParsed.ordinal >= startOrdinal && todayParsed.ordinal <= endOrdinal ? position(todayParsed.ordinal, startOrdinal, endOrdinal) : null };
}
