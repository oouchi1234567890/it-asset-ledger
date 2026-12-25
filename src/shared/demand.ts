import type { HoldingSummary } from './overview';
import type { OracleMetricBasis, OracleMetricLabel } from './license';

export const demandUnits = ['core', 'user', 'device', 'server', 'other'] as const;
export type DemandUnit = typeof demandUnits[number];
export type DemandVerification = 'needs_review' | 'confirmed';
export type DemandStatus = 'active' | 'ended' | 'cancelled';
export interface LicenseDemandInput {
  demandName: string; manufacturer: string; productName: string; productVersion?: string; editionPlan?: string;
  ownerOrganization: string; allowedEnvironment?: string; calculationUnit: DemandUnit; requiredQuantity: number | null;
  oracleMetric?: OracleMetricLabel; oracleMetricBasis?: OracleMetricBasis;
  startDate?: string; endDate?: string; evidenceReference?: string; verificationStatus: DemandVerification; notes?: string;
  managerName: string; recordStatus: DemandStatus;
}
export interface LicenseDemand extends LicenseDemandInput { id: string; managementCode: string; createdAt: string; updatedAt: string; version: number }
export interface BalancePool {
  key: string; manufacturer: string; productName: string; productVersion: string; editionPlan: string; ownerOrganization: string;
  allowedEnvironment: string; calculationUnit: string; asOf: string; holdingQuantity: number; allocatedQuantity: number;
  requiredQuantity: number | null; shortage: number | null; calculatedSurplus: number | null; reusableSurplus: number | null;
  demandCount: number; status: 'calculated' | 'indeterminate'; reasons: string[];
  oracleMetric?: OracleMetricLabel; oracleMetricBasis?: OracleMetricBasis;
  freeCandidateQuantity?: number | null; oemBoundQuantity?: number | null; waitingQuantity?: number | null;
}

const date = /^\d{4}-\d{2}-\d{2}$/;
const realDate = (value: string) => date.test(value) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';

export function validateDemand(value: Record<string, unknown>) {
  const errors: Record<string, string> = {};
  if (!text(value.demandName)) errors.demandName = '必要数名を入力してください。';
  if (!text(value.manufacturer)) errors.manufacturer = 'メーカーを入力してください。';
  if (!text(value.productName)) errors.productName = '製品名を入力してください。';
  if (!text(value.ownerOrganization)) errors.ownerOrganization = '組織を入力してください。';
  if (!demandUnits.includes(value.calculationUnit as DemandUnit)) errors.calculationUnit = '算定単位を選択してください。';
  if (!['needs_review', 'confirmed'].includes(String(value.verificationStatus))) errors.verificationStatus = '確認状態を選択してください。';
  if (!['active', 'ended', 'cancelled'].includes(String(value.recordStatus))) errors.recordStatus = '状態を選択してください。';
  if (!text(value.managerName)) errors.managerName = '担当者を入力してください。';
  const oracle = text(value.manufacturer).toLocaleLowerCase() === 'oracle';
  const metric = text(value.oracleMetric), basis = text(value.oracleMetricBasis);
  if (oracle) {
    if ((metric || basis) && (!['processor', 'nup'].includes(metric) || !['demo_fixture', 'contract_recorded'].includes(basis))) {
      errors.oracleMetric = 'ProcessorまたはNUPと根拠区分を両方選択してください。';
      errors.oracleMetricBasis = '指標と根拠区分を両方選択してください。';
    }
    if (value.calculationUnit !== 'other') errors.calculationUnit = 'Oracle指標付き需要は算定単位「その他」で保存してください。';
    const evidence = text(value.evidenceReference);
    const isDemoEvidence = /demo|デモ|架空/i.test(evidence);
    if (basis === 'demo_fixture' && !isDemoEvidence) errors.evidenceReference = '架空DEMOの根拠を明記してください。';
    if (basis === 'contract_recorded' && isDemoEvidence) errors.evidenceReference = 'DEMO根拠を実契約根拠として使えません。';
  } else if (metric || basis) {
    errors.oracleMetric = 'Oracle以外にOracle指標は設定できません。';
    errors.oracleMetricBasis = 'Oracle以外にOracle根拠区分は設定できません。';
  }
  const quantity = value.requiredQuantity === '' ? null : value.requiredQuantity;
  if (quantity !== null && quantity !== undefined && (!Number.isSafeInteger(Number(quantity)) || Number(quantity) < 0)) errors.requiredQuantity = '必要数は0以上の整数、または未入力にしてください。';
  for (const field of ['startDate', 'endDate']) { const v = text(value[field]); if (v && !realDate(v)) errors[field] = '存在する日付をYYYY-MM-DDで入力してください。'; }
  if (text(value.startDate) && text(value.endDate) && text(value.endDate) < text(value.startDate)) errors.endDate = '終了日は開始日以降にしてください。';
  if (value.verificationStatus === 'confirmed') {
    if (quantity === null || quantity === undefined) errors.requiredQuantity = '確認済み需要は0を含む必要数を明示してください。';
    if (!text(value.startDate)) errors.startDate = '確認済み需要には開始日が必要です。';
    if (!text(value.endDate)) errors.endDate = '確認済み需要には終了日が必要です。';
    if (!text(value.allowedEnvironment)) errors.allowedEnvironment = '確認済み需要には利用条件・環境が必要です。';
    if (!text(value.evidenceReference)) errors.evidenceReference = '確認済み需要には根拠参照先が必要です。';
    if (oracle) {
      if (!metric) errors.oracleMetric = '確認済みOracle需要にはProcessorまたはNUPが必要です。';
      if (!basis) errors.oracleMetricBasis = '確認済みOracle需要には根拠区分が必要です。';
      if (!text(value.productVersion)) errors.productVersion = '確認済みOracle需要には版が必要です。';
      if (!text(value.editionPlan)) errors.editionPlan = '確認済みOracle需要にはエディションが必要です。';
    }
  }
  return errors;
}

const norm = (value: string | undefined) => (value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
type PoolIdentity = { manufacturer: string; productName: string; productVersion?: string; editionPlan?: string; ownerOrganization: string; allowedEnvironment?: string; calculationUnit: string; oracleMetric?: OracleMetricLabel; oracleMetricBasis?: OracleMetricBasis };
export const demandPoolKey = (value: PoolIdentity) => {
  const oracle = norm(value.manufacturer) === 'oracle';
  const metric = oracle && value.calculationUnit === 'other' && value.oracleMetric && value.oracleMetricBasis ? value.oracleMetric : value.calculationUnit;
  const basis = oracle && ['processor', 'nup'].includes(metric) ? value.oracleMetricBasis : '';
  return [value.manufacturer, value.productName, value.productVersion, value.editionPlan, value.ownerOrganization, value.allowedEnvironment, metric, ...(basis ? [basis] : [])].map(norm).join('\u001f');
};

export function calculateDemandBalances(demands: LicenseDemand[], summary: HoldingSummary, asOf: string): BalancePool[] {
  const groups = new Map<string, { sample: LicenseDemand; confirmed: LicenseDemand[]; unconfirmed: number }>();
  for (const demand of demands) {
    if (demand.recordStatus !== 'active') continue;
    const key = demandPoolKey(demand), group = groups.get(key) ?? { sample: demand, confirmed: [], unconfirmed: 0 };
    if (demand.verificationStatus !== 'confirmed') group.unconfirmed += 1;
    else if (demand.startDate && demand.endDate && demand.startDate <= asOf && asOf <= demand.endDate) group.confirmed.push(demand);
    groups.set(key, group);
  }
  const result: BalancePool[] = [];
  for (const [key, group] of groups) {
    const rows = summary.rows.filter(row => demandPoolKey(row) === key);
    const holdingQuantity = rows.reduce((sum, row) => sum + row.subtotal.quantity, 0);
    const allocatedQuantity = rows.reduce((sum, row) => sum + row.allocated, 0);
    const holdingUnknown = rows.reduce((sum, row) => sum + row.uncertainContracts, 0);
    const requiredQuantity = group.confirmed.length ? group.confirmed.reduce((sum, demand) => sum + (demand.requiredQuantity ?? 0), 0) : null;
    const reasons: string[] = [];
    if (group.unconfirmed) reasons.push('unconfirmed_demand');
    if (holdingUnknown) reasons.push('unconfirmed_holding');
    if (requiredQuantity === null) reasons.push('no_confirmed_demand_at_date');
    const calculated = requiredQuantity !== null && !group.unconfirmed && !holdingUnknown;
    const sample = group.sample;
    result.push({ key, manufacturer: sample.manufacturer, productName: sample.productName, productVersion: sample.productVersion ?? '', editionPlan: sample.editionPlan ?? '', ownerOrganization: sample.ownerOrganization, allowedEnvironment: sample.allowedEnvironment ?? '', calculationUnit: norm(sample.manufacturer) === 'oracle' && sample.oracleMetric && sample.oracleMetricBasis ? sample.oracleMetric : sample.calculationUnit, oracleMetric: sample.oracleMetric, oracleMetricBasis: sample.oracleMetricBasis, asOf, holdingQuantity, allocatedQuantity, requiredQuantity, shortage: calculated ? Math.max(requiredQuantity - holdingQuantity, 0) : null, calculatedSurplus: calculated ? Math.max(holdingQuantity - requiredQuantity, 0) : null, reusableSurplus: null, demandCount: group.confirmed.length, status: calculated ? 'calculated' : 'indeterminate', reasons: [...reasons, 'reuse_eligibility_not_confirmed'] });
  }
  return result.sort((a, b) => `${a.manufacturer}${a.productName}${a.editionPlan}`.localeCompare(`${b.manufacturer}${b.productName}${b.editionPlan}`));
}
