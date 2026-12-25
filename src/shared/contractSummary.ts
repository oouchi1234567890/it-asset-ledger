import type { LicenseRecord } from './license';
import { lifecycleAt, validOverviewDate, type LicenseLifecycleEntry } from './overview';
import { isMicrosoftHolding } from './microsoft';
import { isOracleHolding } from './oracle';

export type ContractVendorScope = 'all' | 'microsoft' | 'oracle';
export const inContractVendorScope = (item: LicenseRecord, scope: ContractVendorScope): boolean =>
  scope === 'all' || (scope === 'microsoft' ? isMicrosoftHolding(item) : isOracleHolding(item));

export type FutureContractStatus = 'confirmed' | 'needs_review' | 'indeterminate' | 'excluded';
export type ContractSummaryScope = 'allRegistered' | 'future';
export type UnitQuantity = { unit: string; contracts: number; quantity: number };
export type ContractSummaryRow = { license: LicenseRecord; futureStatus: FutureContractStatus; reason: string };
export type ContractQuantitySummary = {
  contracts: number;
  confirmedContracts: number;
  confirmedByUnit: UnitQuantity[];
  confirmedQuantityUnknown: number;
  unconfirmedContracts: number;
  unconfirmedByPurchaseUnit: UnitQuantity[];
  unconfirmedQuantityUnknown: number;
};
export type ContractPeriodSummary = {
  asOf: string;
  all: ContractQuantitySummary;
  future: ContractQuantitySummary & { indeterminateContracts: number; excludedContracts: number };
  rows: ContractSummaryRow[];
};

function futureStatus(item: LicenseRecord, asOf: string, lifecycle: LicenseLifecycleEntry[]): { status: FutureContractStatus; reason: string } {
  if (item.recordStatus !== 'active') return { status: 'excluded', reason: 'record_inactive' };
  if (item.contractType === 'unknown') return { status: 'indeterminate', reason: 'contract_type_unknown' };
  const start = item.contractType === 'subscription' ? item.startDate : item.startDate || item.purchaseDate;
  const end = item.endDate;
  if (!start || !validOverviewDate(start)) return { status: 'indeterminate', reason: 'start_unknown' };
  if (item.contractType === 'subscription' && (!end || !validOverviewDate(end))) return { status: 'indeterminate', reason: 'end_unknown' };
  if (end && !validOverviewDate(end)) return { status: 'indeterminate', reason: 'end_unknown' };
  if (end && end < start) return { status: 'indeterminate', reason: 'invalid_period' };
  if (end && end < asOf) return { status: 'excluded', reason: 'expired' };
  const firstRelevantDate = start > asOf ? start : asOf;
  const events = lifecycle.filter(event => event.entityId === item.id);
  // A holding retired before its rights begin can become eligible after a recorded reopen.
  const candidateDates = [firstRelevantDate, ...events.filter(event => event.eventType === 'reopen' || event.eventType === 'correction').map(event => event.effectiveDate)]
    .filter(date => validOverviewDate(date) && date >= firstRelevantDate && (!end || date <= end));
  const states = candidateDates.map(date => lifecycleAt(item, date, events));
  if (states.includes('unknown')) return { status: 'indeterminate', reason: 'lifecycle_unknown' };
  if (!states.includes('active')) return { status: 'excluded', reason: 'lifecycle_inactive' };
  return item.verificationStatus === 'confirmed'
    ? { status: 'confirmed', reason: 'period_recorded' }
    : { status: 'needs_review', reason: 'verification_needed' };
}

function quantities(items: LicenseRecord[]): ContractQuantitySummary {
  const confirmed = new Map<string, UnitQuantity>(), unconfirmed = new Map<string, UnitQuantity>();
  let confirmedContracts = 0, confirmedQuantityUnknown = 0, unconfirmedContracts = 0, unconfirmedQuantityUnknown = 0;
  for (const item of items) {
    if (item.verificationStatus === 'confirmed') {
      confirmedContracts++;
      if (item.calculatedLicenses === null || !Number.isSafeInteger(item.calculatedLicenses) || item.calculatedLicenses < 0) { confirmedQuantityUnknown++; continue; }
      if (isOracleHolding(item) && item.calculationUnit === 'other' && (!item.oracleMetric || !item.oracleMetricBasis)) { confirmedQuantityUnknown++; continue; }
      const unit = isOracleHolding(item) && item.oracleMetric && item.oracleMetricBasis ? item.oracleMetric : item.calculationUnit;
      const total = confirmed.get(unit) ?? { unit, contracts: 0, quantity: 0 };
      total.contracts++; total.quantity += item.calculatedLicenses; confirmed.set(unit, total);
    } else {
      unconfirmedContracts++;
      if (!Number.isSafeInteger(item.purchaseQuantity) || item.purchaseQuantity < 0) { unconfirmedQuantityUnknown++; continue; }
      const total = unconfirmed.get(item.purchaseUnit) ?? { unit: item.purchaseUnit, contracts: 0, quantity: 0 };
      total.contracts++; total.quantity += item.purchaseQuantity; unconfirmed.set(item.purchaseUnit, total);
    }
  }
  const sorted = (map: Map<string, UnitQuantity>) => [...map.values()].sort((a, b) => a.unit.localeCompare(b.unit));
  return { contracts: items.length, confirmedContracts, confirmedByUnit: sorted(confirmed), confirmedQuantityUnknown, unconfirmedContracts, unconfirmedByPurchaseUnit: sorted(unconfirmed), unconfirmedQuantityUnknown };
}

export function buildContractPeriodSummary(items: LicenseRecord[], lifecycle: LicenseLifecycleEntry[], asOf: string, vendor: ContractVendorScope = 'all'): ContractPeriodSummary {
  if (!validOverviewDate(asOf)) throw Error('INVALID_AS_OF_DATE');
  const seen = new Set<string>();
  const rows: ContractSummaryRow[] = [];
  for (const item of items) {
    if (!inContractVendorScope(item, vendor)) continue;
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    const result = futureStatus(item, asOf, lifecycle);
    rows.push({ license: item, futureStatus: result.status, reason: result.reason });
  }
  rows.sort((a, b) => a.license.managementCode.localeCompare(b.license.managementCode, 'ja'));
  const eligible = rows.filter(row => row.futureStatus === 'confirmed' || row.futureStatus === 'needs_review');
  return {
    asOf,
    all: quantities(rows.map(row => row.license)),
    future: { ...quantities(eligible.map(row => row.license)), indeterminateContracts: rows.filter(row => row.futureStatus === 'indeterminate').length, excludedContracts: rows.filter(row => row.futureStatus === 'excluded').length },
    rows,
  };
}
