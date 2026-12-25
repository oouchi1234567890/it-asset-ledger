export type AwsService = 'ec2' | 'ebs' | 'vpc' | 'storage_gateway' | 'other';
export type AwsCommitmentType = 'on_demand' | 'reserved_instance' | 'savings_plan' | 'capacity_reservation' | 'other';
export type AwsRecordStatus = 'active' | 'ended' | 'cancelled';
export type AwsVerificationStatus = 'needs_review' | 'confirmed';
export type AwsPaymentOption = 'all_upfront' | 'partial_upfront' | 'no_upfront';
export type AwsUpfrontPaymentStatus = 'not_applicable' | 'unconfirmed' | 'unpaid' | 'paid';
export type AwsUpfrontDueState = 'not_applicable' | 'paid' | 'unconfirmed' | 'overdue' | 'due_soon' | 'pending';

export interface AwsAccount { id: string; managementCode: string; displayId: string; displayName: string; iamSigninUrl: string; ownerOrganization: string; environment: string; notes: string; recordStatus: AwsRecordStatus; managerName: string; createdAt: string; updatedAt: string; version: number }
export interface AwsResource { id: string; managementCode: string; accountId: string; service: AwsService; resourceType: string; resourceName: string; providerResourceId: string; arn: string; region: string; availabilityZone: string; lifecycleState: string; ownerOrganization: string; environment: string; tags: Record<string,string>; attributes: Record<string, unknown>; vcpuCount: number | null; startDate: string; retirementDate: string; verifiedDate: string; verificationStatus: AwsVerificationStatus; evidenceReference: string; notes: string; recordStatus: AwsRecordStatus; managerName: string; createdAt: string; updatedAt: string; version: number }
export interface AwsCommitment { id: string; managementCode: string; accountId: string; commitmentType: AwsCommitmentType; displayName: string; quantity: string; quantityUnit: string; region: string; availabilityZone: string; operatingSystem: string; tenancy: string; offeringClass: string; paymentOption: string; savingsPlanKind: string; instanceFamily: string; hourlyCommitmentUsd: string; termYears: number | null; costCurrency: string; costTaxBasis: string; upfrontAmount: string; remainingContractAmount: string; contractTotal: string | null; monthlyEquivalent: string | null; upfrontChargeDate: string; upfrontPaymentDueDate: string; upfrontPaymentStatus: AwsUpfrontPaymentStatus; upfrontPaidDate: string; upfrontInvoiceReference: string; upfrontDueState: AwsUpfrontDueState; startDate: string; endDate: string; reviewDate: string; evidenceReference: string; verificationStatus: AwsVerificationStatus; notes: string; recordStatus: AwsRecordStatus; managerName: string; createdAt: string; updatedAt: string; version: number }
export interface AwsRelation { id: string; fromResourceId: string; toResourceId: string; relationType: string; notes: string; createdBy: string; createdAt: string }
export interface AwsCommitmentResourceLink { id: string; commitmentId: string; resourceId: string; linkStatus: 'candidate'|'confirmed'|'excluded'; notes: string; createdBy: string; createdAt: string }
export interface AwsPriceLine { id:string; accountId:string; resourceId:string; commitmentId:string; description:string; quantity:string; unit:string; unitPrice:string; currency:string; taxBasis:string; priceRegion:string; priceUrl:string; verifiedDate:string; periodLabel:string; assumptionText:string; notes:string; createdBy:string; createdAt:string; estimatedTotal:string|null; subtotalKey:string }
export interface AwsPriceSubtotal { key:string; accountId:string; unit:string; currency:string; taxBasis:string; periodLabel:string; priceRegion:string; verifiedDate:string; total:string; lineCount:number }

export const awsServices: AwsService[] = ['ec2','ebs','vpc','storage_gateway','other'];
export const awsCommitmentTypes: AwsCommitmentType[] = ['on_demand','reserved_instance','savings_plan','capacity_reservation','other'];
const statuses: AwsRecordStatus[] = ['active','ended','cancelled'];
const verifications: AwsVerificationStatus[] = ['needs_review','confirmed'];
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
export function validDate(value: unknown): boolean {
  if (value === '' || value === null || value === undefined) return true;
  if (typeof value !== 'string' || !datePattern.test(value)) return false;
  return new Date(`${value}T00:00:00.000Z`).toISOString().slice(0,10) === value;
}
const text = (v: unknown) => typeof v === 'string' ? v.trim() : '';
const finiteDecimal = (v: unknown) => v === '' || v === null || v === undefined || (typeof v === 'string' && /^\d+(\.\d+)?$/.test(v));
const positiveDecimal = (v: unknown) => typeof v === 'string' && /^\d+(?:\.\d+)?$/.test(v) && /[1-9]/.test(v);
const paymentOptions: AwsPaymentOption[] = ['all_upfront','partial_upfront','no_upfront'];
const upfrontStatuses: AwsUpfrontPaymentStatus[] = ['not_applicable','unconfirmed','unpaid','paid'];
export function validateAwsResource(value: Record<string, unknown>): Record<string,string> {
  const errors: Record<string,string> = {};
  if (!text(value.accountId)) errors.accountId = 'AWS account is required.';
  if (!awsServices.includes(value.service as AwsService)) errors.service = 'Select a supported service.';
  if (!text(value.resourceType)) errors.resourceType = 'Resource type is required.';
  if (!text(value.resourceName)) errors.resourceName = 'Resource name is required.';
  if (!text(value.lifecycleState)) errors.lifecycleState = 'Lifecycle state is required.';
  if (!text(value.ownerOrganization)) errors.ownerOrganization = 'Owner organization is required.';
  if (!text(value.environment)) errors.environment = 'Environment is required.';
  if (!text(value.managerName)) errors.managerName = 'Manager is required.';
  if (!statuses.includes(value.recordStatus as AwsRecordStatus)) errors.recordStatus = 'Invalid record status.';
  if (!verifications.includes(value.verificationStatus as AwsVerificationStatus)) errors.verificationStatus = 'Invalid verification status.';
  if (value.vcpuCount !== null && value.vcpuCount !== '' && value.vcpuCount !== undefined && (!Number.isSafeInteger(Number(value.vcpuCount)) || Number(value.vcpuCount) < 1 || Number(value.vcpuCount) > 4096)) errors.vcpuCount = 'vCPU must be a whole number from 1 to 4096 or blank.';
  for (const field of ['startDate','retirementDate','verifiedDate']) if (!validDate(value[field])) errors[field] = 'Enter a real date.';
  if (text(value.startDate) && text(value.retirementDate) && text(value.retirementDate) < text(value.startDate)) errors.retirementDate = 'Retirement date must not precede start date.';
  if (!value.tags || typeof value.tags !== 'object' || Array.isArray(value.tags)) errors.tags = 'Tags must be an object.';
  if (!value.attributes || typeof value.attributes !== 'object' || Array.isArray(value.attributes)) errors.attributes = 'Attributes must be an object.';
  return errors;
}
export function validateAwsCommitment(value: Record<string, unknown>): Record<string,string> {
  const errors: Record<string,string> = {};
  const kind = value.commitmentType as AwsCommitmentType;
  if (!text(value.accountId)) errors.accountId = 'AWS account is required.';
  if (!awsCommitmentTypes.includes(kind)) errors.commitmentType = 'Select a supported commitment type.';
  if (!text(value.displayName)) errors.displayName = 'Display name is required.';
  if (!text(value.managerName)) errors.managerName = 'Manager is required.';
  if (!statuses.includes(value.recordStatus as AwsRecordStatus)) errors.recordStatus = 'Invalid record status.';
  if (!verifications.includes(value.verificationStatus as AwsVerificationStatus)) errors.verificationStatus = 'Invalid verification status.';
  for (const field of ['startDate','endDate','reviewDate']) if (!validDate(value[field])) errors[field] = 'Enter a real date.';
  if (text(value.startDate) && text(value.endDate) && text(value.endDate) < text(value.startDate)) errors.endDate = 'End date must not precede start date.';
  if (kind === 'on_demand' && text(value.endDate)) errors.endDate = 'On-Demand normally has no contract end date.';
  if (kind === 'reserved_instance' || kind === 'savings_plan') {
    if (![1,3].includes(Number(value.termYears))) errors.termYears = 'RI and Savings Plans use a 1- or 3-year term.';
    if (!text(value.startDate) || !text(value.endDate)) errors.endDate = 'Start and end dates are required for this commitment.';
    if (!paymentOptions.includes(value.paymentOption as AwsPaymentOption)) errors.paymentOption = 'Select All, Partial, or No Upfront.';
  }
  if (kind === 'savings_plan' && !finiteDecimal(value.hourlyCommitmentUsd)) errors.hourlyCommitmentUsd = 'Enter a non-negative USD/hour amount or leave blank.';
  const isDiscountCommitment = kind === 'reserved_instance' || kind === 'savings_plan';
  const option = value.paymentOption as AwsPaymentOption;
  const upfront = text(value.upfrontAmount), remaining = text(value.remainingContractAmount);
  const hasCost = !!(upfront || remaining);
  if (!finiteDecimal(value.upfrontAmount)) errors.upfrontAmount = 'Enter a non-negative amount or leave blank when unknown.';
  if (!finiteDecimal(value.remainingContractAmount)) errors.remainingContractAmount = 'Enter a non-negative amount or leave blank when unknown.';
  if (!isDiscountCommitment && (text(value.paymentOption) || hasCost || text(value.costCurrency) || text(value.costTaxBasis))) errors.paymentOption = 'Cost breakdown is available only for RI or Savings Plans.';
  if (isDiscountCommitment && hasCost) {
    if (!text(value.costCurrency)) errors.costCurrency = 'Currency is required when an amount is entered.';
    if (!['tax_excluded','tax_included','unknown'].includes(text(value.costTaxBasis))) errors.costTaxBasis = 'Select a tax basis.';
  }
  if (option === 'all_upfront') {
    if (upfront && !positiveDecimal(upfront)) errors.upfrontAmount = 'All Upfront must be greater than zero; leave blank when unknown.';
    if (remaining && remaining !== '0') errors.remainingContractAmount = 'All Upfront has no remaining commitment payment; use 0 or blank.';
  }
  if (option === 'partial_upfront') {
    if ((upfront || remaining) && (!positiveDecimal(upfront) || !positiveDecimal(remaining))) {
      if (!positiveDecimal(upfront)) errors.upfrontAmount = 'Partial Upfront requires an upfront amount greater than zero, or leave both amounts blank.';
      if (!positiveDecimal(remaining)) errors.remainingContractAmount = 'Partial Upfront requires a remaining amount greater than zero, or leave both amounts blank.';
    }
  }
  if (option === 'no_upfront') {
    if (upfront && upfront !== '0') errors.upfrontAmount = 'No Upfront must have an upfront amount of 0 or blank.';
    if (remaining && !positiveDecimal(remaining)) errors.remainingContractAmount = 'The remaining commitment amount must be greater than zero, or blank when unknown.';
  }
  const status = value.upfrontPaymentStatus as AwsUpfrontPaymentStatus;
  if (isDiscountCommitment && !upfrontStatuses.includes(status)) errors.upfrontPaymentStatus = 'Select a valid upfront payment status.';
  if (option === 'no_upfront' && status !== 'not_applicable') errors.upfrontPaymentStatus = 'No Upfront has no upfront payment deadline.';
  if ((option === 'all_upfront' || option === 'partial_upfront') && status === 'not_applicable') errors.upfrontPaymentStatus = 'An upfront payment is applicable for this option.';
  for (const field of ['upfrontChargeDate','upfrontPaymentDueDate','upfrontPaidDate']) if (!validDate(value[field])) errors[field] = 'Enter a real date.';
  if (option === 'no_upfront' && (text(value.upfrontChargeDate) || text(value.upfrontPaymentDueDate) || text(value.upfrontPaidDate))) errors.upfrontPaymentDueDate = 'No Upfront has no upfront charge, due, or paid date.';
  if (status === 'paid') {
    if (!text(value.upfrontPaidDate)) errors.upfrontPaidDate = 'Enter the actual card/bank debit or payment date.';
    if (!text(value.upfrontInvoiceReference)) errors.upfrontInvoiceReference = 'Enter an invoice number or evidence memo.';
  } else if (text(value.upfrontPaidDate)) errors.upfrontPaidDate = 'A paid date requires payment status Paid.';
  return errors;
}

function decimalParts(value: string): { integer: bigint; scale: number } {
  const [whole, fraction=''] = value.split('.');
  return { integer: BigInt(whole + fraction), scale: fraction.length };
}
export function addDecimalStrings(a: string, b: string): string {
  const pa=decimalParts(a), pb=decimalParts(b), scale=Math.max(pa.scale,pb.scale);
  const total=pa.integer*10n**BigInt(scale-pa.scale)+pb.integer*10n**BigInt(scale-pb.scale);
  const raw=total.toString().padStart(scale+1,'0');
  return scale ? `${raw.slice(0,-scale)}.${raw.slice(-scale)}`.replace(/\.?0+$/,'') : raw;
}
export function divideDecimalString(value: string, divisor: number, scale=2): string {
  const parsed=decimalParts(value), factor=10n**BigInt(scale), denominator=BigInt(divisor)*10n**BigInt(parsed.scale);
  const scaled=parsed.integer*factor, rounded=(scaled+denominator/2n)/denominator, raw=rounded.toString().padStart(scale+1,'0');
  return scale ? `${raw.slice(0,-scale)}.${raw.slice(-scale)}`.replace(/\.?0+$/,'') : raw;
}
export function calculateCommitmentCosts(paymentOption: unknown, upfrontAmount: unknown, remainingAmount: unknown, termYears: unknown): { contractTotal: string|null; monthlyEquivalent: string|null } {
  const option=paymentOption as AwsPaymentOption, upfront=text(upfrontAmount), remaining=text(remainingAmount);
  let total:string|null=null;
  if (option==='all_upfront' && finiteDecimal(upfront) && upfront!=='') total=upfront;
  if (option==='no_upfront' && finiteDecimal(remaining) && remaining!=='') total=remaining;
  if (option==='partial_upfront' && finiteDecimal(upfront) && finiteDecimal(remaining) && upfront!=='' && remaining!=='') total=addDecimalStrings(upfront,remaining);
  const years=Number(termYears);
  return { contractTotal:total, monthlyEquivalent:total&&[1,3].includes(years)?divideDecimalString(total,years*12):null };
}
export function upfrontDueState(paymentOption: unknown, paymentStatus: unknown, dueDate: unknown, now=new Date()): AwsUpfrontDueState {
  if (paymentOption==='no_upfront' || paymentStatus==='not_applicable') return 'not_applicable';
  if (paymentStatus==='paid') return 'paid';
  const due=text(dueDate); if (!due || !validDate(due)) return 'unconfirmed';
  const jstToday=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  const day=(v:string)=>Date.parse(`${v}T00:00:00Z`)/86400000, delta=day(due)-day(jstToday);
  if (delta<0) return 'overdue';
  if (delta<=7) return 'due_soon';
  return 'pending';
}

export function multiplyDecimalStrings(quantity: string, unitPrice: string): string | null {
  if (!quantity || !unitPrice || !/^\d+(?:\.\d+)?$/.test(quantity) || !/^\d+(?:\.\d+)?$/.test(unitPrice)) return null;
  const [qa, qb=''] = quantity.split('.'), [pa, pb=''] = unitPrice.split('.');
  const scale = qb.length + pb.length, raw = (BigInt(qa + qb) * BigInt(pa + pb)).toString().padStart(scale + 1, '0');
  if (!scale) return raw;
  const value = `${raw.slice(0,-scale)}.${raw.slice(-scale)}`.replace(/\.?0+$/,'');
  return value || '0';
}
