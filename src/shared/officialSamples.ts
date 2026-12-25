import type { AzureArcSqlInput } from './azure';
import type { LicenseCostInput } from './cost';

export const publicPriceCheckedDate = '2026-10-12';

export const oracleComparisonBlankPriceFields = {
  processorUnitPrice: '', processorSupport: '', processorCurrency: '', processorTax: '', processorPeriod: '', processorExpiry: '',
  nupUnitPrice: '', nupSupport: '', nupCurrency: '', nupTax: '', nupPeriod: '', nupExpiry: '', priceConditionsConfirmed: false,
} as const;

export const officialPriceUrls = {
  microsoftApps: 'https://www.microsoft.com/ja-jp/microsoft-365/business/microsoft-365-apps-for-business',
  microsoftBusinessStandard: 'https://www.microsoft.com/ja-jp/microsoft-365/business/microsoft-365-business-standard',
  awsEc2: 'https://aws.amazon.com/ec2/pricing/on-demand/',
  awsEbs: 'https://aws.amazon.com/ebs/pricing/',
  awsIpv4: 'https://aws.amazon.com/vpc/pricing/',
  azureSql: 'https://www.microsoft.com/en-us/sql-server/sql-server-2025-pricing',
  oracleCloud: 'https://www.oracle.com/cloud/price-list/',
  oracleCloudGlobalPdf: 'https://www.oracle.com/africa/a/ocom/docs/corporate/pricing/oracle-paas-and-iaas-global-price-list.pdf',
} as const;

type MicrosoftPriceSampleKind = 'apps_monthly' | 'apps_annual' | 'business_standard_annual';

export function microsoftPriceSample(kind: MicrosoftPriceSampleKind, locale: 'ja' | 'en'): LicenseCostInput {
  const monthly = kind === 'apps_monthly';
  const businessStandard = kind === 'business_standard_annual';
  const productName = businessStandard ? 'Microsoft 365 Business Standard with Teams' : 'Microsoft 365 Apps for business';
  const editionPlan = monthly ? 'Monthly commitment' : 'Annual commitment / annual payment';
  const recurringPriceExTax = monthly ? 1799 : businessStandard ? 25176 : 17988;
  const evidenceReference = businessStandard ? officialPriceUrls.microsoftBusinessStandard : officialPriceUrls.microsoftApps;
  const notes = locale === 'en'
    ? `Official public list price checked ${publicPriceCheckedDate}; tax excluded. Price effective dates are not confirmed. DEMO quantity/organization only; not a quote, contract price, invoice, or tenant selection.`
    : `公式公開価格を${publicPriceCheckedDate}に確認、税別。価格の発効期間は未確認。数量・組織はDEMO仮定で、見積・契約価格・請求額・テナント選択ではありません。`;
  return {
    manufacturer: 'Microsoft', productName, productVersion: '', editionPlan,
    ownerOrganization: 'Demo Oshin', allowedEnvironment: locale === 'en' ? 'DEMO users; tenant and assignment not selected' : 'DEMOユーザー。テナント・割当は未選択',
    calculationUnit: 'user', currency: 'JPY', priceUnit: 'entitlement', packSize: null, minimumPurchaseQuantity: 1,
    initialPriceExTax: null, recurringPriceExTax, recurringPeriod: monthly ? 'monthly' : 'annual', taxRateBps: 1000,
    validFrom: '', validTo: '', sourceType: 'demo', evidenceReference, verificationStatus: 'needs_review', notes,
    managerName: locale === 'en' ? 'Demo user' : 'デモ利用者', recordStatus: 'active', reductionTiming: 'unknown',
    earliestReductionDate: '', cancellationDeadline: '', minimumRetainedQuantity: null, complexPricing: false,
    prepaidThroughDate: '', earlyTerminationFeeExTax: null, constraintVerificationStatus: 'needs_review',
    constraintNotes: locale === 'en' ? 'Confirm actual contract term, billing, tax, cancellation, and price validity before use.' : '利用前に実契約の期間、請求、税、解約条件、価格有効期間を確認してください。',
  };
}

export type AwsOfficialPriceSampleKind = 'ec2_t3_small' | 'ebs_gp3' | 'public_ipv4';
export function awsOfficialPriceSample(kind: AwsOfficialPriceSampleKind, locale: 'ja' | 'en') {
  const shared = { currency: 'USD', taxBasis: 'tax_excluded', priceRegion: 'ap-northeast-1', verifiedDate: publicPriceCheckedDate, periodLabel: 'DEMO month input', managerName: locale === 'en' ? 'Demo user' : 'デモ利用者' };
  if (kind === 'ec2_t3_small') return { ...shared, description: 'Amazon EC2 t3.small Linux/Unix shared On-Demand (DEMO)', quantity: '730', unit: 'instance-hours', unitPrice: '0.0272', priceUrl: officialPriceUrls.awsEc2, assumptionText: locale === 'en' ? 'Official Tokyo public price checked 2026-10-12. DEMO assumes 1 instance × 730 hours. Excludes CPU credits, EBS, IPv4, data transfer, discounts, FX, and tax.' : '東京リージョンの公式公開価格を2026-10-12に確認。数量はDEMO仮定の1台×730時間。CPUクレジット、EBS、IPv4、通信、割引、為替、税を含みません。' };
  if (kind === 'ebs_gp3') return { ...shared, description: 'Amazon EBS gp3 capacity (DEMO)', quantity: '100', unit: 'GB-month', unitPrice: '0.096', priceUrl: officialPriceUrls.awsEbs, assumptionText: locale === 'en' ? 'Official Tokyo public price checked 2026-10-12. DEMO assumes 100 GB-month. Additional IOPS, throughput, snapshots, FX, and tax are separate.' : '東京リージョンの公式公開価格を2026-10-12に確認。数量はDEMO仮定の100 GB-month。追加IOPS、throughput、snapshot、為替、税は別です。' };
  return { ...shared, description: 'AWS Public IPv4 address (DEMO)', quantity: '730', unit: 'address-hours', unitPrice: '0.005', priceUrl: officialPriceUrls.awsIpv4, assumptionText: locale === 'en' ? 'Official VPC public price checked 2026-10-12. DEMO assumes 1 address × 730 hours. No free/in-use inference; FX and tax are separate.' : 'VPC公式公開価格を2026-10-12に確認。数量はDEMO仮定の1アドレス×730時間。無料・使用中を推定せず、為替・税は別です。' };
}

export function azureArcSqlPriceSample(locale: 'ja' | 'en'): AzureArcSqlInput {
  return {
    displayName: 'DEMO Azure Arc-enabled SQL Server 2025 Standard PAYG', resourceKind: 'azure_arc_sql_server', targetServerName: 'DEMO-ARC-SQL-001',
    edition: 'standard', deploymentScope: 'physical_core_no_vm', arcLicenseType: 'PAYG', entitlementBasis: 'payg_subscription', activationState: 'planned',
    billingQuantity: 2920, billingUnit: 'physical_core_hour', unitPrice: 0.1, currency: 'USD', estimatedHours: 730, estimateAmount: 292,
    estimateConditions: locale === 'en' ? 'Official public reference price: USD 0.100/physical-core-hour. DEMO assumes 4 physical cores × 730 hours. Excludes Azure infrastructure, Defender, tax, discounts, and FX.' : '公式公開参考価格0.100 USD/物理コア時間。数量はDEMO仮定の4物理コア×730時間。Azure基盤、Defender、税、割引、為替を含みません。',
    evidenceReference: `${officialPriceUrls.azureSql} (checked ${publicPriceCheckedDate})`, verificationStatus: 'needs_review',
    notes: locale === 'en' ? 'Public reference price is not a quote, contract price, invoice, or proof of Azure registration.' : '公開参考価格であり、見積・契約価格・請求額・Azure登録の証拠ではありません。',
    managerName: locale === 'en' ? 'Demo user' : 'デモ利用者',
  };
}

export type OciOfficialPriceSampleKind = 'e5_ocpu' | 'e5_memory' | 'balanced_capacity' | 'balanced_performance';
export function ociOfficialPriceSample(kind: OciOfficialPriceSampleKind, locale: 'ja' | 'en') {
  const shared = { subscriptionId: '', currency: 'USD', taxBasis: 'tax_excluded', priceRegion: 'Tokyo / AP-TOKYO-1', periodLabel: 'DEMO month input', priceUrl: officialPriceUrls.oracleCloud, priceCheckedDate: publicPriceCheckedDate, createdBy: locale === 'en' ? 'Demo user' : 'デモ利用者' };
  if (kind === 'e5_ocpu') return { ...shared, lineName: 'VM.Standard.E5.Flex OCPU (DEMO)', serviceName: 'OCI Compute VM.Standard.E5.Flex', usageQuantity: '730', usageUnit: 'ocpu_hour', unitPrice: '0.030', assumptionText: locale === 'en' ? 'Official public price checked 2026-10-12. DEMO assumes 1 OCPU × 730 hours. Memory, storage, transfer, tax, discounts, and FX are separate.' : '公式公開価格を2026-10-12に確認。数量はDEMO仮定の1 OCPU×730時間。memory、storage、通信、税、割引、為替は別です。', evidenceReference: `${officialPriceUrls.oracleCloud} / Compute E5 Flex OCPU` };
  if (kind === 'e5_memory') return { ...shared, lineName: 'VM.Standard.E5.Flex memory (DEMO)', serviceName: 'OCI Compute VM.Standard.E5.Flex memory', usageQuantity: '11680', usageUnit: 'other', unitPrice: '0.002', assumptionText: locale === 'en' ? 'Official public price checked 2026-10-12. Unit is GB-hour; DEMO assumes 16 GB × 730 hours. OCPU, storage, transfer, tax, discounts, and FX are separate.' : '公式公開価格を2026-10-12に確認。単位はGB-hour、数量はDEMO仮定の16GB×730時間。OCPU、storage、通信、税、割引、為替は別です。', evidenceReference: `${officialPriceUrls.oracleCloud} / Compute E5 Flex memory (GB-hour)` };
  if (kind === 'balanced_performance') return { ...shared, priceUrl: officialPriceUrls.oracleCloudGlobalPdf, lineName: 'Balanced Block Volume performance 10 VPU/GB × 100GB (DEMO)', serviceName: 'OCI Block Volume Balanced performance', usageQuantity: '1000', usageUnit: 'other', unitPrice: '0.0017', assumptionText: locale === 'en' ? 'Official SKU B91962 price checked 2026-10-12: USD 0.0017 per Performance Unit per GB-month. DEMO assumes 10 VPUs/GB × 100 GB = 1,000 VPU-GB-month, totaling USD 1.70. The web list shows the same 10-VPU bundle as USD 0.017/GB-month. Capacity, backup, transfer, tax, discounts, and FX are separate.' : '公式SKU B91962を2026-10-12に確認。単価は0.0017 USD/Performance Unit/GB-month。数量はDEMO仮定の10 VPU/GB×100GB=1,000 VPU-GB-month、合計1.70 USD。Web価格表の0.017 USD/GB-monthは同じ10 VPU分の合計です。capacity、backup、通信、税、割引、為替は別です。', evidenceReference: `${officialPriceUrls.oracleCloudGlobalPdf} / SKU B91962 / Performance Units Per Gigabyte Per Month` };
  return { ...shared, lineName: 'Balanced Block Volume capacity (DEMO)', serviceName: 'OCI Block Volume Balanced capacity', usageQuantity: '100', usageUnit: 'gb_month', unitPrice: '0.0255', assumptionText: locale === 'en' ? 'Official public price checked 2026-10-12. DEMO assumes 100 GB-month. Performance VPUs, backup, transfer, tax, discounts, and FX are separate and unpriced here.' : '公式公開価格を2026-10-12に確認。数量はDEMO仮定の100 GB-month。performance VPU、backup、通信、税、割引、為替は別で、この例では価格未入力です。', evidenceReference: `${officialPriceUrls.oracleCloud} / Balanced Block Volume capacity` };
}
