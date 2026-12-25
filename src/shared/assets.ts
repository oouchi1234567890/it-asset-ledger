import type { LicenseRecord } from './license';

export interface ServerRecord {
  id: string;
  managementCode: string;
  serverName: string;
  ownerOrganization: string;
  environment: string;
  coresPerCpu: number[];
  recordStatus: 'active' | 'ended' | 'cancelled';
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface AllocationRecord {
  id: string;
  serverId: string;
  licenseId: string;
  allocatedQuantity: number;
  status: 'active' | 'released' | 'expired';
  createdAt: string;
  updatedAt: string;
  releasedAt: string | null;
  createdBy: string;
  releasedBy: string | null;
  version: number;
}

export interface EligibilityResult { eligible: boolean; reasons: string[] }
export interface ServerMetrics {
  required: number;
  effectiveAssigned: number;
  allocationShortfall: number;
  applicableUnallocated: number;
  provisionalAdditionalPurchase: number;
  additionalPurchaseDefinitive: boolean;
  hasUnconfirmedRelated: boolean;
}

const normalize = (value: string | undefined) => (value ?? '').toLowerCase().replace(/\s/g, '');
export function isSql2025Standard(license: Pick<LicenseRecord, 'manufacturer' | 'productName' | 'productVersion' | 'editionPlan'>): boolean {
  return ['microsoft', 'マイクロソフト'].includes(normalize(license.manufacturer)) &&
    normalize(license.productName) === 'sqlserver' && normalize(license.productVersion) === '2025' &&
    ['standard', 'スタンダード'].includes(normalize(license.editionPlan));
}

export function requiredCores(server: Pick<ServerRecord, 'coresPerCpu'>): number {
  return server.coresPerCpu.reduce((sum, cores) => sum + Math.max(cores, 4), 0);
}

export function eligibility(license: LicenseRecord, server: ServerRecord, asOf: string): EligibilityResult {
  const reasons: string[] = [];
  if (!isSql2025Standard(license)) reasons.push('対象製品・版が異なります');
  if (license.calculationUnit !== 'core') reasons.push('算定単位がコアではありません');
  if (license.purchaseUnit !== '2core_pack' || license.conversionFactor !== 2 || license.calculatedLicenses === null) reasons.push('換算が確認済みではありません');
  if (license.ownerOrganization !== server.ownerOrganization) reasons.push('保有組織が異なります');
  if (!/(オンプレミス|on-prem)/i.test(license.allowedEnvironment ?? '')) reasons.push('利用範囲がオンプレミスと確認できません');
  if (license.verificationStatus !== 'confirmed') reasons.push('利用条件が要確認です');
  if (license.recordStatus !== 'active') reasons.push('保有台帳が有効ではありません');
  if (server.recordStatus !== 'active') reasons.push('サーバー台帳が有効ではありません');
  if (license.startDate && license.startDate > asOf) reasons.push('利用開始前です');
  if (license.endDate && license.endDate < asOf) reasons.push('期限切れです');
  return { eligible: reasons.length === 0, reasons };
}

export function calculateMetrics(licenses: LicenseRecord[], servers: ServerRecord[], allocations: AllocationRecord[], server: ServerRecord, asOf: string): ServerMetrics {
  const active = allocations.filter((item) => item.status === 'active');
  const allocatedByLicense = new Map<string, number>();
  for (const item of active) allocatedByLicense.set(item.licenseId, (allocatedByLicense.get(item.licenseId) ?? 0) + item.allocatedQuantity);
  const effectiveAssigned = active.filter((item) => item.serverId === server.id).reduce((sum, item) => {
    const license = licenses.find((candidate) => candidate.id === item.licenseId);
    return sum + (license && eligibility(license, server, asOf).eligible ? item.allocatedQuantity : 0);
  }, 0);
  const applicableUnallocated = licenses.filter((item) => eligibility(item, server, asOf).eligible).reduce((sum, item) =>
    sum + Math.max((item.calculatedLicenses ?? 0) - (allocatedByLicense.get(item.id) ?? 0), 0), 0);
  const required = requiredCores(server);
  const allocationShortfall = Math.max(required - effectiveAssigned, 0);
  const provisionalAdditionalPurchase = Math.max(allocationShortfall - applicableUnallocated, 0);
  const hasUnconfirmedRelated = licenses.some((item) => isSql2025Standard(item) && item.ownerOrganization === server.ownerOrganization && !eligibility(item, server, asOf).eligible);
  return { required, effectiveAssigned, allocationShortfall, applicableUnallocated, provisionalAdditionalPurchase, additionalPurchaseDefinitive: !hasUnconfirmedRelated, hasUnconfirmedRelated };
}
