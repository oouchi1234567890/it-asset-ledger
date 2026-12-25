import { eligibility, isSql2025Standard, requiredCores, type AllocationRecord, type ServerRecord } from './assets';
import type { FieldErrors, LicenseRecord } from './license';

export interface CapacitySimulationInput {
  licensePoolId: string;
  coresPerCpu: number[];
  asOf: string;
}

export type CapacitySimulationStatus = 'covered' | 'shortage' | 'surplus' | 'indeterminate';

export interface CapacitySimulationHolding {
  id: string;
  managementCode: string;
  sourceContractNumber?: string;
  calculatedLicenses: number | null;
  activeAllocated: number;
  eligibleUnallocated: number;
  eligible: boolean;
  reasons: string[];
}

export interface CapacitySimulationResult {
  asOf: string;
  status: CapacitySimulationStatus;
  definitive: boolean;
  requiredCores: number;
  eligibleUnallocatedCores: number;
  coveredByExistingCores: number;
  purchaseShortfallCores: number;
  purchaseTwoCorePacks: number;
  surplusCores: number;
  hasUnconfirmedPoolHolding: boolean;
  pool: {
    anchorId: string;
    managementCode: string;
    sourceContractNumber?: string;
    manufacturer: string;
    productName: string;
    productVersion?: string;
    editionPlan?: string;
    ownerOrganization: string;
    allowedEnvironment?: string;
    contractType: LicenseRecord['contractType'];
    startDate?: string;
    endDate?: string;
  };
  holdings: CapacitySimulationHolding[];
}

const isoDate = /^\d{4}-\d{2}-\d{2}$/;
function isRealDate(value: string): boolean {
  if (!isoDate.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const normalize = (value: string | undefined) => (value ?? '').trim().toLowerCase().replace(/\s+/g, '');
const sameOptional = (left: string | undefined, right: string | undefined) => (left ?? '') === (right ?? '');

export function validateCapacitySimulation(input: CapacitySimulationInput): FieldErrors {
  const errors: FieldErrors = {};
  if (!input.licensePoolId?.trim()) errors.licensePoolId = '試算に使う保有契約を選択してください。';
  if (!Array.isArray(input.coresPerCpu) || input.coresPerCpu.length < 1 || input.coresPerCpu.length > 16 ||
    input.coresPerCpu.some((value) => !Number.isSafeInteger(value) || value < 1 || value > 1024)) {
    errors.coresPerCpu = 'CPUは1～16基、各物理コア数は1～1024の整数で入力してください。';
  }
  if (!isRealDate(input.asOf)) errors.asOf = '基準日は実在する日付をYYYY-MM-DD形式で入力してください。';
  return errors;
}

export function sameLicensePool(license: LicenseRecord, anchor: LicenseRecord): boolean {
  const contractMatches = anchor.sourceContractNumber
    ? license.sourceContractNumber === anchor.sourceContractNumber
    : license.id === anchor.id;
  return contractMatches &&
    normalize(license.manufacturer) === normalize(anchor.manufacturer) &&
    normalize(license.productName) === normalize(anchor.productName) &&
    normalize(license.productVersion) === normalize(anchor.productVersion) &&
    normalize(license.editionPlan) === normalize(anchor.editionPlan) &&
    license.ownerOrganization === anchor.ownerOrganization &&
    normalize(license.allowedEnvironment) === normalize(anchor.allowedEnvironment) &&
    license.contractType === anchor.contractType &&
    sameOptional(license.startDate, anchor.startDate) &&
    sameOptional(license.endDate, anchor.endDate);
}

function isUnconfirmed(license: LicenseRecord): boolean {
  return license.verificationStatus !== 'confirmed' || license.calculatedLicenses === null || license.conversionFactor !== 2 || !license.allowedEnvironment?.trim();
}

export function simulateServerCapacity(
  licenses: LicenseRecord[],
  allocations: AllocationRecord[],
  input: CapacitySimulationInput,
): CapacitySimulationResult {
  const errors = validateCapacitySimulation(input);
  if (Object.keys(errors).length) throw Object.assign(new Error('入力内容を確認してください。'), { fields: errors });
  const anchor = licenses.find((item) => item.id === input.licensePoolId);
  if (!anchor) throw Object.assign(new Error('選択した保有契約が見つかりません。'), { code: 'SIMULATION_POOL_NOT_FOUND' });
  if (!isSql2025Standard(anchor)) throw Object.assign(new Error('現在の試算対象はSQL Server 2025 Standardのみです。'), { fields: { licensePoolId: 'SQL Server 2025 Standardの保有契約を選択してください。' } });

  const candidate: ServerRecord = {
    id: 'SIMULATION-UNSAVED', managementCode: 'SIMULATION-UNSAVED', serverName: '未保存の増設サーバー',
    ownerOrganization: anchor.ownerOrganization, environment: anchor.allowedEnvironment ?? '', coresPerCpu: input.coresPerCpu,
    recordStatus: 'active', createdAt: '', updatedAt: '', version: 0,
  };
  const activeAllocatedByLicense = new Map<string, number>();
  for (const allocation of allocations.filter((item) => item.status === 'active')) {
    activeAllocatedByLicense.set(allocation.licenseId, (activeAllocatedByLicense.get(allocation.licenseId) ?? 0) + allocation.allocatedQuantity);
  }

  const poolHoldings = licenses.filter((item) => sameLicensePool(item, anchor));
  const holdings = poolHoldings.map<CapacitySimulationHolding>((license) => {
    const check = eligibility(license, candidate, input.asOf);
    const activeAllocated = activeAllocatedByLicense.get(license.id) ?? 0;
    const eligibleUnallocated = check.eligible ? Math.max((license.calculatedLicenses ?? 0) - activeAllocated, 0) : 0;
    return {
      id: license.id, managementCode: license.managementCode, sourceContractNumber: license.sourceContractNumber,
      calculatedLicenses: license.calculatedLicenses, activeAllocated, eligibleUnallocated,
      eligible: check.eligible, reasons: check.reasons,
    };
  });
  const eligibleUnallocatedCores = holdings.reduce((sum, item) => sum + item.eligibleUnallocated, 0);
  const required = requiredCores(candidate);
  const coveredByExistingCores = Math.min(required, eligibleUnallocatedCores);
  const purchaseShortfallCores = Math.max(required - eligibleUnallocatedCores, 0);
  const surplusCores = Math.max(eligibleUnallocatedCores - required, 0);
  const hasUnconfirmedPoolHolding = poolHoldings.some(isUnconfirmed);
  const status: CapacitySimulationStatus = hasUnconfirmedPoolHolding
    ? 'indeterminate'
    : purchaseShortfallCores > 0 ? 'shortage' : surplusCores > 0 ? 'surplus' : 'covered';

  return {
    asOf: input.asOf, status, definitive: !hasUnconfirmedPoolHolding,
    requiredCores: required, eligibleUnallocatedCores, coveredByExistingCores,
    purchaseShortfallCores, purchaseTwoCorePacks: Math.ceil(purchaseShortfallCores / 2), surplusCores,
    hasUnconfirmedPoolHolding,
    pool: {
      anchorId: anchor.id, managementCode: anchor.managementCode, sourceContractNumber: anchor.sourceContractNumber,
      manufacturer: anchor.manufacturer, productName: anchor.productName, productVersion: anchor.productVersion,
      editionPlan: anchor.editionPlan, ownerOrganization: anchor.ownerOrganization,
      allowedEnvironment: anchor.allowedEnvironment, contractType: anchor.contractType,
      startDate: anchor.startDate, endDate: anchor.endDate,
    },
    holdings,
  };
}
