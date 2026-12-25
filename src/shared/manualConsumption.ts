import type { HardwareAsset } from './hardware';
import type { LicenseRecord } from './license';

export type ManualConsumptionStatus='active'|'released'|'retired';
export interface ManualConsumptionRecord{
  id:string;licenseId:string;hardwareId:string;allocatedQuantity:number;status:ManualConsumptionStatus;
  effectiveDate:string;endedDate:string|null;endReason:string|null;notes:string|null;createdBy:string;endedBy:string|null;
  createdAt:string;updatedAt:string;version:number;
}
export interface ManualConsumptionInput{licenseId:string;hardwareId:string;quantity:number;effectiveDate:string;notes?:string;managerName:string}

export const validManualDate=(value:string)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const date=new Date(`${value}T00:00:00.000Z`);return Number.isFinite(date.valueOf())&&date.toISOString().slice(0,10)===value};

export function validateManualConsumptionInput(input:Partial<ManualConsumptionInput>):Record<string,string>{
  const errors:Record<string,string>={};
  if(!input.licenseId?.trim())errors.licenseId='License holding is required.';
  if(!input.hardwareId?.trim())errors.hardwareId='Target hardware is required.';
  if(!Number.isSafeInteger(input.quantity)||Number(input.quantity)<1)errors.quantity='Quantity must be a positive integer.';
  if(!validManualDate(input.effectiveDate??''))errors.effectiveDate='A valid effective date is required.';
  if(!input.managerName?.trim())errors.managerName='Actor is required.';
  return errors;
}

export function manualConsumptionEligibility(license:LicenseRecord,hardware:HardwareAsset,effectiveDate:string):string[]{
  const reasons:string[]=[];
  if(license.consumptionMode!=='manual_hardware')reasons.push('manual_mode_required');
  if(license.verificationStatus!=='confirmed')reasons.push('holding_not_confirmed');
  if(license.recordStatus!=='active')reasons.push('holding_not_active');
  if(license.calculatedLicenses===null||license.conversionFactor!==1)reasons.push('holding_quantity_not_confirmed');
  if(license.purchaseUnit!==license.calculationUnit||!['device','server'].includes(license.calculationUnit))reasons.push('same_unit_required');
  if(license.calculationUnit==='device'&&hardware.hardwareKind!=='pc')reasons.push('device_requires_pc');
  if(license.calculationUnit==='server'&&hardware.hardwareKind!=='server')reasons.push('server_requires_server');
  if(hardware.recordStatus!=='active'||hardware.isDisposed||hardware.usageStatus!=='in_use')reasons.push('hardware_not_active');
  if(license.ownerOrganization!==hardware.ownerOrganization)reasons.push('owner_organization_mismatch');
  const acquisition=license.purchaseDate??license.startDate;
  if(!acquisition)reasons.push('acquisition_date_required');else if(effectiveDate<acquisition)reasons.push('before_acquisition');
  if(license.startDate&&effectiveDate<license.startDate)reasons.push('before_start');
  if(license.endDate&&effectiveDate>license.endDate)reasons.push('after_end');
  if(!license.evidenceReference?.trim())reasons.push('evidence_required');
  return reasons;
}
