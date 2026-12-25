import type { AllocationRecord } from './assets';
import type { FieldErrors, LicenseRecord } from './license';

export type OracleEdition = 'EE' | 'SE2';
export type OracleMetric = 'processor' | 'nup';
export type OracleEnvironment = 'physical' | 'virtual' | 'cloud' | 'rac' | 'dr' | 'options' | 'restricted';

export interface OraclePriceInput {
  unitPrice: string;
  supportAmount: string;
  currency: string;
  taxBasis: string;
  comparisonPeriod: string;
  quoteExpires?: string;
}

export interface OracleSimulationInput {
  edition: OracleEdition;
  environment: OracleEnvironment;
  physicalCoresByCpu: number[];
  installedSockets: number | null;
  maxCapableSockets: number | null;
  cpuThreadsPerInstance: number | null;
  nupCount: number | null;
  cpuModel: string;
  coreFactor: string;
  factorSource: string;
  factorVersion: string;
  factorApplicabilityConfirmed: boolean;
  factorEvidence: string;
  se2McmConfirmed: boolean;
  se2ThreadConditionConfirmed: boolean;
  processorPoolId?: string;
  nupPoolId?: string;
  processorMetricConfirmed: boolean;
  nupMetricConfirmed: boolean;
  asOf: string;
  processorPrice: OraclePriceInput;
  nupPrice: OraclePriceInput;
  priceConditionsConfirmed: boolean;
}

export interface OracleHoldingResult {
  id: string;
  managementCode: string;
  metric: OracleMetric;
  quantity: number | null;
  activeAllocated: number;
  eligibleUnallocated: number;
  eligible: boolean;
  reasons: string[];
}

export interface OracleScenarioResult {
  metric: OracleMetric;
  required: number | null;
  eligibleUnallocated: number;
  additionalRequired: number | null;
  definitive: boolean;
  totalPrice: string | null;
  currency: string;
  holds: string[];
  holdings: OracleHoldingResult[];
}

export interface OracleSimulationResult {
  edition: OracleEdition;
  supported: boolean;
  readOnly: true;
  allocationSupported: false;
  processor: OracleScenarioResult;
  nup: OracleScenarioResult;
  comparison: 'processor_lower' | 'nup_lower' | 'equal' | 'indeterminate';
  priceDifference: string | null;
  comparisonCurrency: string | null;
  comparisonReasons: string[];
}

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const decimalPattern = /^(0|[1-9]\d*)(\.\d{1,4})?$/;
const normalize = (value: string | undefined) => (value ?? '').trim().toLowerCase().replace(/\s+/g, '');
export function isOracleHolding(license: Pick<LicenseRecord, 'manufacturer'>): boolean {
  return normalize(license.manufacturer) === 'oracle';
}
function isRealDate(value: string): boolean {
  if (!datePattern.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function isOracleDatabase(license: Pick<LicenseRecord, 'manufacturer' | 'productName'>): boolean {
  return isOracleHolding(license) && normalize(license.productName).includes('database');
}

export function validateOracleSimulation(input: OracleSimulationInput): FieldErrors {
  const errors: FieldErrors = {};
  if (!['EE', 'SE2'].includes(input.edition)) errors.edition = 'EE または SE2 を選択してください。';
  if (!['physical', 'virtual', 'cloud', 'rac', 'dr', 'options', 'restricted'].includes(input.environment)) errors.environment = '環境区分が不正です。';
  if (!isRealDate(input.asOf)) errors.asOf = '基準日は実在する日付を YYYY-MM-DD 形式で入力してください。';
  if (!Array.isArray(input.physicalCoresByCpu) || input.physicalCoresByCpu.length < 1 || input.physicalCoresByCpu.length > 16 || input.physicalCoresByCpu.some((v) => !Number.isSafeInteger(v) || v < 1 || v > 4096)) errors.physicalCoresByCpu = 'CPU数は1〜16、CPUごとの物理コア数は1〜4096の整数で入力してください。';
  if (input.nupCount !== null && (!Number.isSafeInteger(input.nupCount) || input.nupCount < 0)) errors.nupCount = 'NUP利用者/端末数は0以上の整数または未確認にしてください。';
  if (input.edition === 'EE') {
    if (!input.cpuModel.trim()) errors.cpuModel = 'CPUモデルを入力してください。';
    if (!decimalPattern.test(input.coreFactor) || Number(input.coreFactor) <= 0) errors.coreFactor = '確認済みCore Factorを正の小数（小数4桁まで）で入力してください。';
    if (!input.factorSource.trim() || !input.factorVersion.trim() || !input.factorEvidence.trim()) errors.factorEvidence = 'Factorの出典・版・適用根拠を入力してください。';
  }
  if (input.edition === 'SE2') {
    if (input.installedSockets === null || !Number.isSafeInteger(input.installedSockets) || input.installedSockets < 1) errors.installedSockets = '実装ソケット数を1以上の整数で入力してください。';
    if (input.maxCapableSockets === null || !Number.isSafeInteger(input.maxCapableSockets) || input.maxCapableSockets < 1) errors.maxCapableSockets = '最大搭載可能ソケット数を1以上の整数で入力してください。';
    if (input.cpuThreadsPerInstance === null || !Number.isSafeInteger(input.cpuThreadsPerInstance) || input.cpuThreadsPerInstance < 1) errors.cpuThreadsPerInstance = 'インスタンスあたりCPUスレッド数を1以上の整数で入力してください。';
    if (input.installedSockets !== null && input.installedSockets !== input.physicalCoresByCpu.length && !input.se2McmConfirmed) errors.se2McmConfirmed = 'CPU数と実装ソケット数が異なります。MCMを含むソケット数の扱いを証憑で確認してください。';
  }
  for (const [prefix, price] of [['processor', input.processorPrice], ['nup', input.nupPrice]] as const) {
    if (price.unitPrice && !decimalPattern.test(price.unitPrice)) errors[`${prefix}UnitPrice`] = '単価は0以上の小数（小数4桁まで）で入力してください。';
    if (price.supportAmount && !decimalPattern.test(price.supportAmount)) errors[`${prefix}SupportAmount`] = 'サポート額は0以上の小数（小数4桁まで）で入力してください。';
    if (price.quoteExpires && !isRealDate(price.quoteExpires)) errors[`${prefix}QuoteExpires`] = '見積期限は実在する日付を YYYY-MM-DD 形式で入力してください。';
  }
  return errors;
}

function editionMatches(license: LicenseRecord, edition: OracleEdition): boolean {
  const value = normalize(license.editionPlan);
  return edition === 'EE' ? value.includes('enterprise') || value === 'ee' : value.includes('standardedition2') || value === 'se2';
}

function metricMatches(license: LicenseRecord, metric: OracleMetric): boolean {
  return license.oracleMetric === metric;
}

function samePool(item: LicenseRecord, anchor: LicenseRecord): boolean {
  return anchor.sourceContractNumber ? item.sourceContractNumber === anchor.sourceContractNumber : item.id === anchor.id;
}

function holdingPool(licenses: LicenseRecord[], allocations: AllocationRecord[], anchorId: string | undefined, metric: OracleMetric, metricConfirmed: boolean, edition: OracleEdition, asOf: string): OracleHoldingResult[] {
  if (!anchorId) return [];
  const anchor = licenses.find((item) => item.id === anchorId);
  if (!anchor) return [];
  const allocated = new Map<string, number>();
  for (const item of allocations.filter((value) => value.status === 'active')) allocated.set(item.licenseId, (allocated.get(item.licenseId) ?? 0) + item.allocatedQuantity);
  const duplicateKeys = new Set<string>();
  return licenses.filter((item) => samePool(item, anchor)).map((item) => {
    const reasons: string[] = [];
    if (!isOracleDatabase(item)) reasons.push('Oracle Databaseではありません');
    if (!editionMatches(item, edition)) reasons.push('Editionが一致しません');
    if (!metricMatches(item, metric)) reasons.push('台帳の算定単位が指標と一致しません');
    if (item.oracleMetricBasis === 'demo_fixture') reasons.push('DEMO保有は実契約の権利充当に使用できません');
    else if (item.oracleMetricBasis === 'contract_recorded') reasons.push('契約指標と数量の記録だけでは利用条件への適合を確定できず、自動充当しません');
    else reasons.push('Oracle指標の根拠区分が未確認です');
    if (!metricConfirmed) reasons.push('この試算でのライセンス指標確認が未完了です');
    if (item.ownerOrganization !== anchor.ownerOrganization) reasons.push('保有組織が基準台帳と一致しません');
    if (normalize(item.allowedEnvironment) !== normalize(anchor.allowedEnvironment)) reasons.push('利用範囲が基準台帳と一致しません');
    if (item.contractType !== anchor.contractType || item.startDate !== anchor.startDate || item.endDate !== anchor.endDate) reasons.push('契約期間または契約区分が基準台帳と一致しません');
    if (item.verificationStatus !== 'confirmed') reasons.push('台帳が確認済みではありません');
    if (item.recordStatus !== 'active') reasons.push('台帳が有効ではありません');
    if (!item.allowedEnvironment?.trim()) reasons.push('利用範囲が未確認です');
    else if (!/(on.?prem|physical|オンプレ|物理)/i.test(item.allowedEnvironment)) reasons.push('単一物理サーバーで利用可能な範囲と確認できません');
    if (item.startDate && item.startDate > asOf) reasons.push('利用開始前です');
    if (item.endDate && item.endDate < asOf) reasons.push('期間外です');
    const quantity = item.calculatedLicenses;
    if (quantity === null) reasons.push('保有数が未算定です');
    const duplicateKey = [item.sourceContractNumber ?? item.id, item.evidenceReference ?? '', normalize(item.productName), normalize(item.editionPlan), item.calculationUnit, quantity ?? 'null', item.ownerOrganization, normalize(item.allowedEnvironment)].join('|');
    if (duplicateKeys.has(duplicateKey)) reasons.push('同一証憑・数量の重複候補です');
    else duplicateKeys.add(duplicateKey);
    const activeAllocated = allocated.get(item.id) ?? 0;
    return { id: item.id, managementCode: item.managementCode, metric, quantity, activeAllocated, eligibleUnallocated: reasons.length ? 0 : Math.max((quantity ?? 0) - activeAllocated, 0), eligible: reasons.length === 0, reasons };
  });
}

type Decimal = { value: bigint; scale: number };
function decimal(value: string): Decimal { const [whole, fraction = ''] = value.split('.'); return { value: BigInt(whole + fraction), scale: fraction.length }; }
function add(left: Decimal, right: Decimal): Decimal { const scale = Math.max(left.scale, right.scale); return { value: left.value * 10n ** BigInt(scale - left.scale) + right.value * 10n ** BigInt(scale - right.scale), scale }; }
function multiply(value: Decimal, count: number): Decimal { return { value: value.value * BigInt(count), scale: value.scale }; }
function formatDecimal(input: Decimal): string { const negative = input.value < 0n; const digits = (negative ? -input.value : input.value).toString().padStart(input.scale + 1, '0'); const raw = input.scale ? `${digits.slice(0, -input.scale)}.${digits.slice(-input.scale)}` : digits; return `${negative ? '-' : ''}${raw.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1')}`; }
function compareDecimal(left: string, right: string): number { const a = decimal(left); const b = decimal(right); const scale = Math.max(a.scale, b.scale); const av = a.value * 10n ** BigInt(scale - a.scale); const bv = b.value * 10n ** BigInt(scale - b.scale); return av === bv ? 0 : av < bv ? -1 : 1; }
function absoluteDifference(left: string, right: string): string { const a = decimal(left); const b = decimal(right); const scale = Math.max(a.scale, b.scale); const av = a.value * 10n ** BigInt(scale - a.scale); const bv = b.value * 10n ** BigInt(scale - b.scale); return formatDecimal({ value: av >= bv ? av - bv : bv - av, scale }); }

function priced(required: number | null, available: number, price: OraclePriceInput): { additional: number | null; total: string | null } {
  const additional = required === null ? null : Math.max(required - available, 0);
  if (additional === null || price.unitPrice === '' || price.supportAmount === '') return { additional, total: null };
  return { additional, total: formatDecimal(add(multiply(decimal(price.unitPrice), additional), decimal(price.supportAmount))) };
}

export function simulateOracle(licenses: LicenseRecord[], allocations: AllocationRecord[], input: OracleSimulationInput): OracleSimulationResult {
  const errors = validateOracleSimulation(input);
  if (Object.keys(errors).length) throw Object.assign(new Error('入力内容を確認してください。'), { fields: errors });
  const supported = input.environment === 'physical';
  const totalCores = input.physicalCoresByCpu.reduce((sum, value) => sum + value, 0);
  const processorHolds: string[] = [];
  const nupHolds: string[] = [];
  if (!supported) processorHolds.push('仮想化・クラウド・RAC・DR・Options・制限条件は今回の対象外です');
  if (!supported) nupHolds.push('仮想化・クラウド・RAC・DR・Options・制限条件は今回の対象外です');
  let processorRequired: number | null = null;
  if (input.edition === 'EE') {
    if (!input.factorApplicabilityConfirmed) processorHolds.push('Core Factorの適用確認が未完了です');
    else processorRequired = Math.ceil(totalCores * Number(input.coreFactor));
  } else {
    if (!input.se2McmConfirmed) processorHolds.push('MCM/ソケット数の確認が未完了です');
    if (!input.se2ThreadConditionConfirmed || (input.cpuThreadsPerInstance ?? 17) > 16) processorHolds.push('SE2の16 CPUスレッド条件を満たす確認ができません');
    if ((input.maxCapableSockets ?? 3) > 2) processorHolds.push('SE2の最大搭載可能2ソケット条件を超えています');
    if (processorHolds.length === 0) processorRequired = input.installedSockets;
  }
  let nupRequired: number | null = null;
  if (input.nupCount === null) nupHolds.push('NUP利用者/端末数が未確認です');
  else if (input.edition === 'EE') {
    if (!input.factorApplicabilityConfirmed) nupHolds.push('最小NUP算定に必要なProcessor数が未確定です');
    else nupRequired = Math.max(input.nupCount, 25 * (processorRequired ?? 0));
  } else nupRequired = Math.max(input.nupCount, 10);

  const processorHoldings = holdingPool(licenses, allocations, input.processorPoolId, 'processor', input.processorMetricConfirmed, input.edition, input.asOf);
  const nupHoldings = holdingPool(licenses, allocations, input.nupPoolId, 'nup', input.nupMetricConfirmed, input.edition, input.asOf);
  const processorAvailable = processorHoldings.reduce((sum, item) => sum + item.eligibleUnallocated, 0);
  const nupAvailable = nupHoldings.reduce((sum, item) => sum + item.eligibleUnallocated, 0);
  const processorPricing = priced(processorRequired, processorAvailable, input.processorPrice);
  const nupPricing = priced(nupRequired, nupAvailable, input.nupPrice);
  if (input.processorPoolId && processorHoldings.every((item) => !item.eligible)) processorHolds.push('Processor保有根拠を有効数へ充当できません');
  if (input.nupPoolId && nupHoldings.every((item) => !item.eligible)) nupHolds.push('NUP保有根拠を有効数へ充当できません');
  if (input.processorPrice.unitPrice === '' || input.processorPrice.supportAmount === '') processorHolds.push('Processor見積額が未入力です');
  if (input.nupPrice.unitPrice === '' || input.nupPrice.supportAmount === '') nupHolds.push('NUP見積額が未入力です');
  if (input.processorPrice.quoteExpires && input.processorPrice.quoteExpires < input.asOf) processorHolds.push('Processor見積の有効期限が切れています');
  if (input.nupPrice.quoteExpires && input.nupPrice.quoteExpires < input.asOf) nupHolds.push('NUP見積の有効期限が切れています');
  const comparisonReasons: string[] = [];
  if (!input.priceConditionsConfirmed) comparisonReasons.push('価格条件の同等性確認が未完了です');
  if (!input.processorPrice.currency || !input.nupPrice.currency || !input.processorPrice.taxBasis || !input.nupPrice.taxBasis || !input.processorPrice.comparisonPeriod || !input.nupPrice.comparisonPeriod) comparisonReasons.push('通貨・税区分・比較期間が未入力です');
  if (input.processorPrice.currency !== input.nupPrice.currency) comparisonReasons.push('通貨が一致しません');
  if (input.processorPrice.taxBasis !== input.nupPrice.taxBasis) comparisonReasons.push('税区分が一致しません');
  if (input.processorPrice.comparisonPeriod !== input.nupPrice.comparisonPeriod) comparisonReasons.push('比較期間が一致しません');
  comparisonReasons.push(...processorHolds.filter((reason) => reason.includes('対象外') || reason.includes('期限')), ...nupHolds.filter((reason) => reason.includes('対象外') || reason.includes('期限')));
  if (processorPricing.total === null || nupPricing.total === null) comparisonReasons.push('両方式の数量と価格が確定していません');
  let comparison: OracleSimulationResult['comparison'] = 'indeterminate';
  let priceDifference: string | null = null;
  if (comparisonReasons.length === 0 && processorPricing.total !== null && nupPricing.total !== null) {
    const compared = compareDecimal(processorPricing.total, nupPricing.total);
    comparison = compared === 0 ? 'equal' : compared < 0 ? 'processor_lower' : 'nup_lower';
    priceDifference = absoluteDifference(processorPricing.total, nupPricing.total);
  }
  return {
    edition: input.edition, supported, readOnly: true, allocationSupported: false,
    processor: { metric: 'processor', required: processorRequired, eligibleUnallocated: processorAvailable, additionalRequired: processorPricing.additional, definitive: processorRequired !== null && processorHolds.length === 0, totalPrice: processorPricing.total, currency: input.processorPrice.currency, holds: processorHolds, holdings: processorHoldings },
    nup: { metric: 'nup', required: nupRequired, eligibleUnallocated: nupAvailable, additionalRequired: nupPricing.additional, definitive: nupRequired !== null && nupHolds.length === 0, totalPrice: nupPricing.total, currency: input.nupPrice.currency, holds: nupHolds, holdings: nupHoldings },
    comparison, priceDifference, comparisonCurrency: input.processorPrice.currency === input.nupPrice.currency && input.processorPrice.currency ? input.processorPrice.currency : null,
    comparisonReasons: [...new Set(comparisonReasons)],
  };
}
