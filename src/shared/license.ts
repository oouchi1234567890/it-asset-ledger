export const contractTypes = ['perpetual', 'subscription', 'unknown'] as const;
export const purchaseUnits = ['2core_pack', 'license', 'user', 'device', 'server', 'other'] as const;
export const calculationUnits = ['core', 'user', 'device', 'server', 'other'] as const;
export const renewalOptions = ['yes', 'no', 'unknown', 'not_applicable'] as const;
export const recordStatuses = ['active', 'ended', 'cancelled'] as const;
export const createModes = ['draft', 'confirmed'] as const;
export const consumptionModes = ['none', 'manual_hardware'] as const;
export const quantityNormalizationModes = ['product_rule', 'user_entitlement_1to1'] as const;
export const oracleMetrics = ['processor', 'nup'] as const;
export const oracleMetricBases = ['demo_fixture', 'contract_recorded'] as const;
export type OracleMetricLabel = (typeof oracleMetrics)[number];
export type OracleMetricBasis = (typeof oracleMetricBases)[number];

export type ContractType = (typeof contractTypes)[number];
export type PurchaseUnit = (typeof purchaseUnits)[number];
export type CalculationUnit = (typeof calculationUnits)[number];
export type RenewalOption = (typeof renewalOptions)[number];
export type RecordStatus = (typeof recordStatuses)[number];
export type CreateMode = (typeof createModes)[number];
export type ConsumptionMode = (typeof consumptionModes)[number];
export type QuantityNormalizationMode = (typeof quantityNormalizationModes)[number];

export interface LicenseCreateInput {
  mode: CreateMode;
  sourceContractNumber?: string;
  manufacturer: string;
  productName: string;
  productVersion?: string;
  editionPlan?: string;
  contractType: ContractType;
  purchaseQuantity: number;
  purchaseUnit: PurchaseUnit;
  calculationUnit: CalculationUnit;
  consumptionMode?: ConsumptionMode;
  quantityNormalizationMode?: QuantityNormalizationMode;
  oracleMetric?: OracleMetricLabel;
  oracleMetricBasis?: OracleMetricBasis;
  vendor?: string;
  purchaseDate?: string;
  startDate?: string;
  endDate?: string;
  renewalOption: RenewalOption;
  nextRenewalDate?: string;
  cancellationDeadline?: string;
  ownerOrganization: string;
  allowedEnvironment?: string;
  evidenceReference?: string;
  openQuestions?: string;
  managerName: string;
  department: string;
  recordStatus: RecordStatus;
}

export interface LicenseRecord extends Omit<LicenseCreateInput, 'mode' | 'consumptionMode'> {
  id: string;
  managementCode: string;
  conversionFactor: number | null;
  calculatedLicenses: number | null;
  consumptionMode?: ConsumptionMode;
  verificationStatus: 'needs_review' | 'confirmed';
  verifiedBy: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export type FieldErrors = Record<string, string>;

export interface ValidationResult {
  errors: FieldErrors;
  conversionFactor: number | null;
  calculatedLicenses: number | null;
}

export function determineConversionFactor(input: Pick<LicenseCreateInput, 'manufacturer' | 'productName' | 'productVersion' | 'editionPlan' | 'purchaseUnit' | 'calculationUnit' | 'consumptionMode' | 'quantityNormalizationMode' | 'oracleMetric' | 'oracleMetricBasis'>): number | null {
  const maker = input.manufacturer.trim().toLowerCase();
  const product = input.productName.replace(/\s+/g, '').toLowerCase();
  const version = input.productVersion?.trim().toLowerCase();
  const edition = input.editionPlan?.trim().toLowerCase();
  const isSqlDemo =
    (maker === 'microsoft' || maker === 'マイクロソフト') &&
    product === 'sqlserver' &&
    version === '2025' &&
    (edition === 'standard' || edition === 'スタンダード') &&
    input.purchaseUnit === '2core_pack' &&
    input.calculationUnit === 'core';
  const isExplicitOneToOne = input.consumptionMode === 'manual_hardware' &&
    (input.calculationUnit === 'device' || input.calculationUnit === 'server') && input.purchaseUnit === input.calculationUnit;
  const isUserEntitlementOneToOne = input.quantityNormalizationMode === 'user_entitlement_1to1' &&
    input.purchaseUnit === 'user' && input.calculationUnit === 'user' && input.consumptionMode !== 'manual_hardware';
  const isOracleDemo = (input.quantityNormalizationMode ?? 'product_rule') === 'product_rule' && maker === 'oracle' &&
    oracleMetrics.includes(input.oracleMetric as OracleMetricLabel) && oracleMetricBases.includes(input.oracleMetricBasis as OracleMetricBasis) && input.purchaseUnit === 'license' &&
    input.calculationUnit === 'other' && (input.consumptionMode ?? 'none') === 'none';
  return isSqlDemo ? 2 : isExplicitOneToOne || isUserEntitlementOneToOne || isOracleDemo ? 1 : null;
}

const isoDate = /^\d{4}-\d{2}-\d{2}$/;
function isRealDate(value: string): boolean {
  if (!isoDate.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function validateLicense(input: LicenseCreateInput): ValidationResult {
  const errors: FieldErrors = {};
  if (!createModes.includes(input.mode)) errors.mode = '登録方式が不正です。';
  if (!input.manufacturer.trim()) errors.manufacturer = 'メーカーを入力してください。';
  if (!input.productName.trim()) errors.productName = '製品名を入力してください。';
  if (!contractTypes.includes(input.contractType)) errors.contractType = '契約区分が不正です。';
  if (!Number.isSafeInteger(input.purchaseQuantity) || input.purchaseQuantity <= 0) errors.purchaseQuantity = '購入数量は1以上の整数で入力してください。';
  if (!purchaseUnits.includes(input.purchaseUnit)) errors.purchaseUnit = '購入単位が不正です。';
  if (!calculationUnits.includes(input.calculationUnit)) errors.calculationUnit = '算定単位が不正です。';
  if (!renewalOptions.includes(input.renewalOption)) errors.renewalOption = '更新区分が不正です。';
  if (!input.ownerOrganization.trim()) errors.ownerOrganization = '保有組織を入力してください。';
  if (!input.managerName.trim()) errors.managerName = '担当者を入力してください。';
  if (!input.department.trim()) errors.department = '部署を入力してください。';
  if (!recordStatuses.includes(input.recordStatus)) errors.recordStatus = '状態が不正です。';

  for (const field of ['purchaseDate', 'startDate', 'endDate', 'nextRenewalDate', 'cancellationDeadline'] as const) {
    const value = input[field];
    if (value && !isRealDate(value)) errors[field] = '実在する日付をYYYY-MM-DD形式で入力してください。';
  }
  if (input.startDate && input.endDate && input.endDate < input.startDate) errors.endDate = '終了日は開始日以降にしてください。';

  if (!consumptionModes.includes(input.consumptionMode ?? 'none')) errors.consumptionMode = 'Invalid consumption allocation mode.';
  if (!quantityNormalizationModes.includes(input.quantityNormalizationMode ?? 'product_rule')) errors.quantityNormalizationMode = '数量換算根拠が不正です。';
  if (input.consumptionMode === 'manual_hardware' && !(['device','server'] as string[]).includes(input.calculationUnit)) errors.consumptionMode = 'Manual hardware consumption supports device or server metrics only.';
  if (input.consumptionMode === 'manual_hardware' && input.purchaseUnit !== input.calculationUnit) errors.purchaseUnit = 'Manual hardware consumption requires matching purchase and calculation units.';
  if (input.quantityNormalizationMode === 'user_entitlement_1to1' && (input.purchaseUnit !== 'user' || input.calculationUnit !== 'user')) errors.quantityNormalizationMode = 'ユーザー1:1保有は購入単位・算定単位をともにユーザーにしてください。';
  if (input.quantityNormalizationMode === 'user_entitlement_1to1' && input.consumptionMode === 'manual_hardware') errors.consumptionMode = 'ユーザー保有数は機器への手動割当と併用できません。';
  if (input.oracleMetric && !oracleMetrics.includes(input.oracleMetric)) errors.oracleMetric = 'Oracle指標が不正です。';
  if (input.oracleMetricBasis && !oracleMetricBases.includes(input.oracleMetricBasis)) errors.oracleMetricBasis = 'Oracle指標の根拠区分が不正です。';
  if (input.oracleMetric && !input.oracleMetricBasis) errors.oracleMetricBasis = 'Oracle指標の根拠区分を明示してください。';
  if (input.oracleMetricBasis && !input.oracleMetric) errors.oracleMetric = 'ProcessorまたはNUPを明示してください。';
  if (input.oracleMetric && (input.quantityNormalizationMode ?? 'product_rule') !== 'product_rule') errors.oracleMetric = 'Oracle指標には製品設定モードが必要です。';
  if (input.oracleMetric || input.oracleMetricBasis) {
    if (input.manufacturer.trim().toLowerCase() !== 'oracle') errors.manufacturer = 'Oracle指標はOracleメーカーだけに使用できます。';
    if (input.purchaseUnit !== 'license' || input.calculationUnit !== 'other') errors.calculationUnit = 'Oracle指標の権利数量は購入ライセンス／算定その他で記録してください。CPU・コア・一般ユーザーから換算しません。';
    if ((input.consumptionMode ?? 'none') !== 'none') errors.consumptionMode = 'Oracle指標の保有は機器割当を自動作成しません。';
    if (input.oracleMetricBasis === 'demo_fixture' && !/DEMO|デモ|架空/i.test(input.evidenceReference ?? '')) errors.evidenceReference = '架空DEMOの根拠を明記してください。実契約根拠には使えません。';
    if (input.oracleMetricBasis === 'contract_recorded') {
      if (/DEMO|デモ|架空/i.test(`${input.evidenceReference ?? ''} ${input.sourceContractNumber ?? ''}`)) errors.evidenceReference = 'DEMO根拠・番号は実契約の根拠区分へ転用できません。';
      if (input.mode === 'confirmed') {
        if (!input.editionPlan?.trim()) errors.editionPlan = '契約根拠に記載されたエディション／プランを入力してください。';
        if (!input.startDate) errors.startDate = '契約根拠の開始日を入力してください。';
        if (input.contractType === 'subscription' && !input.endDate) errors.endDate = 'サブスクリプションの終了日を入力してください。';
        if (input.contractType === 'unknown') errors.contractType = '確認済みには契約区分の確認が必要です。';
      }
    }
  }
  if (input.manufacturer.trim().toLowerCase() === 'oracle' && input.productName.replace(/\s+/g,'').toLowerCase().startsWith('oracledatabase') && input.quantityNormalizationMode === 'user_entitlement_1to1') errors.quantityNormalizationMode = 'Oracle NUPは一般ユーザー1:1保有方式に置き換えられません。';
  const conversionFactor = determineConversionFactor(input);
  const calculatedLicenses = conversionFactor === null ? null : input.purchaseQuantity * conversionFactor;
  if (input.mode === 'confirmed') {
    if (conversionFactor === null) errors.purchaseUnit = '確認済み製品設定の換算係数がありません。要確認として仮登録してください。';
    if (!input.allowedEnvironment?.trim()) errors.allowedEnvironment = '確認登録には利用可能製品版・環境が必要です。';
    if (!input.evidenceReference?.trim()) errors.evidenceReference = '確認登録には根拠参照先が必要です。';
    if (input.quantityNormalizationMode === 'user_entitlement_1to1' && !input.editionPlan?.trim()) errors.editionPlan = 'ユーザー1:1保有の確認登録には正確なエディション／プランが必要です。';
  }
  return { errors, conversionFactor, calculatedLicenses };
}
