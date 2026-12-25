import type { LicenseRecord } from './license';

export const microsoftCategories = ['client_os','server_os','office_perpetual','microsoft_365','server_product','sql_server','other'] as const;
export const microsoftProductFamilies = ['windows_client','office_ltsc','microsoft_365','windows_server','sql_server','exchange_server','sharepoint_server','system_center','project','visio','custom'] as const;
export const microsoftLicenseModels = ['per_core','server_plus_cal','user_cal','device_cal','per_user_subscription','per_device','per_server','other','unknown'] as const;
export const microsoftAssignmentScopes = ['core','server','user','device','tenant','not_applicable','unknown'] as const;
export const microsoftTransferRestrictions = ['oem_bound','volume','retail','not_applicable','unknown'] as const;
export const microsoftSaStatuses = ['active','inactive','not_applicable','unknown'] as const;
export const microsoftVirtualizationStatuses = ['confirmed','not_applicable','unknown'] as const;
export const microsoftRequirementUnits = ['core','user','device','server','other'] as const;
export const microsoftCalDependencies = ['none','base_cal','additive_cal','unknown'] as const;

export type MicrosoftCategory = typeof microsoftCategories[number];
export type MicrosoftProductFamily = typeof microsoftProductFamilies[number];
export type MicrosoftLicenseModel = typeof microsoftLicenseModels[number];
export type MicrosoftAssignmentScope = typeof microsoftAssignmentScopes[number];
export type MicrosoftTransferRestriction = typeof microsoftTransferRestrictions[number];
export type MicrosoftSaStatus = typeof microsoftSaStatuses[number];
export type MicrosoftVirtualizationStatus = typeof microsoftVirtualizationStatuses[number];
export type MicrosoftRequirementUnit = typeof microsoftRequirementUnits[number];
export type MicrosoftCalDependency = typeof microsoftCalDependencies[number];
export type MicrosoftRequirementStatus = 'needs_review'|'confirmed';

export interface MicrosoftProfileInput {
  licenseId:string; productCategory:MicrosoftCategory; productFamily:MicrosoftProductFamily; licenseModel:MicrosoftLicenseModel; assignmentScope:MicrosoftAssignmentScope;
  microsoft365Plan?:string; transferRestriction:MicrosoftTransferRestriction; softwareAssurance:MicrosoftSaStatus;
  virtualizationRights:MicrosoftVirtualizationStatus; requirementQuantity:number|null; requirementUnit:MicrosoftRequirementUnit|null;
  requirementStatus:MicrosoftRequirementStatus; calDependency:MicrosoftCalDependency; dependencyNotes?:string; conditionNotes?:string; managerName:string;
}
export interface MicrosoftProfile extends MicrosoftProfileInput {
  id:string; createdAt:string; updatedAt:string; version:number;
}
export interface MicrosoftMetrics {
  purchasedQuantity:number; purchaseUnit:string; normalizedHolding:number|null; calculationUnit:string;
  effectiveAllocated:number|null; requiredQuantity:number|null; requiredUnit:string|null;
  holdingShortfall:number|null; allocationShortfall:number|null; definitive:boolean; reasons:string[];
}
export interface MicrosoftOverviewItem {
  license:LicenseRecord; profile:MicrosoftProfile|null; displayCategory:MicrosoftCategory|'unclassified'; categorySource:'profile'|'existing_sql_reference'|'unclassified'; metrics:MicrosoftMetrics;
}

const normalize=(value:string|undefined)=>(value??'').toLowerCase().replace(/[\s_-]/g,'');
export function isMicrosoftHolding(license:Pick<LicenseRecord,'manufacturer'>):boolean {
  return ['microsoft','マイクロソフト'].includes(normalize(license.manufacturer));
}
export function isSqlServerHolding(license:Pick<LicenseRecord,'manufacturer'|'productName'>):boolean {
  return isMicrosoftHolding(license)&&normalize(license.productName)==='sqlserver';
}
export function displayMicrosoftCategory(license:Pick<LicenseRecord,'manufacturer'|'productName'>,profile:MicrosoftProfile|null):Pick<MicrosoftOverviewItem,'displayCategory'|'categorySource'> {
  if(profile)return {displayCategory:profile.productCategory,categorySource:'profile'};
  if(isSqlServerHolding(license))return {displayCategory:'sql_server',categorySource:'existing_sql_reference'};
  return {displayCategory:'unclassified',categorySource:'unclassified'};
}

export function validateMicrosoftProfile(input:Record<string,unknown>):Record<string,string>{
  const errors:Record<string,string>={};
  const text=(value:unknown)=>typeof value==='string'?value.trim():'';
  if(!text(input.licenseId))errors.licenseId='Select a Microsoft holding.';
  if(!microsoftCategories.includes(input.productCategory as MicrosoftCategory))errors.productCategory='Select a product category.';
  if(!microsoftProductFamilies.includes(input.productFamily as MicrosoftProductFamily))errors.productFamily='Select a product family.';
  if(!microsoftLicenseModels.includes(input.licenseModel as MicrosoftLicenseModel))errors.licenseModel='Select a license model.';
  if(!microsoftAssignmentScopes.includes(input.assignmentScope as MicrosoftAssignmentScope))errors.assignmentScope='Select an assignment scope.';
  if(!microsoftTransferRestrictions.includes(input.transferRestriction as MicrosoftTransferRestriction))errors.transferRestriction='Select a transfer restriction status.';
  if(!microsoftSaStatuses.includes(input.softwareAssurance as MicrosoftSaStatus))errors.softwareAssurance='Select a Software Assurance status.';
  if(!microsoftVirtualizationStatuses.includes(input.virtualizationRights as MicrosoftVirtualizationStatus))errors.virtualizationRights='Select a virtualization-rights status.';
  if(!microsoftCalDependencies.includes(input.calDependency as MicrosoftCalDependency))errors.calDependency='Select a CAL dependency type.';
  if(!['needs_review','confirmed'].includes(String(input.requirementStatus)))errors.requirementStatus='Select a requirement status.';
  if(!text(input.managerName))errors.managerName='Manager is required.';
  if(input.productCategory==='microsoft_365'&&!text(input.microsoft365Plan))errors.microsoft365Plan='Microsoft 365 requires an explicit plan name.';
  if(input.productCategory!=='microsoft_365'&&text(input.microsoft365Plan))errors.microsoft365Plan='Plan name is only for Microsoft 365; do not mix it with perpetual Office.';
  const familyByCategory:Record<string,string[]>={client_os:['windows_client'],server_os:['windows_server'],office_perpetual:['office_ltsc','project','visio','custom'],microsoft_365:['microsoft_365'],server_product:['exchange_server','sharepoint_server','system_center','custom'],sql_server:['sql_server'],other:['custom']};
  if(familyByCategory[String(input.productCategory)]&&!familyByCategory[String(input.productCategory)].includes(String(input.productFamily)))errors.productFamily='Product family does not match the selected category.';
  if(input.licenseModel==='user_cal'&&input.assignmentScope!=='user')errors.assignmentScope='User CAL must be assigned by user, not concurrent connection or device.';
  if(input.licenseModel==='device_cal'&&input.assignmentScope!=='device')errors.assignmentScope='Device CAL must be assigned by device, not concurrent connection or user.';
  if(!['user_cal','device_cal'].includes(String(input.licenseModel))&&!['none','unknown'].includes(String(input.calDependency)))errors.calDependency='Base/additive dependency is only for an actual User CAL or Device CAL record.';
  const quantity=input.requirementQuantity;
  if(quantity!==null&&quantity!==undefined&&(!Number.isSafeInteger(Number(quantity))||Number(quantity)<1))errors.requirementQuantity='Required quantity must be a whole number of 1 or more, or blank.';
  if(input.requirementUnit!==null&&input.requirementUnit!==undefined&&!microsoftRequirementUnits.includes(input.requirementUnit as MicrosoftRequirementUnit))errors.requirementUnit='Select a supported requirement unit.';
  if(input.requirementStatus==='confirmed'&&(quantity===null||quantity===undefined||!input.requirementUnit))errors.requirementQuantity='Confirmed requirements need both quantity and unit.';
  return errors;
}

export function calculateMicrosoftMetrics(license:LicenseRecord,profile:MicrosoftProfile|null,effectiveAllocated:number|null):MicrosoftMetrics{
  const reasons:string[]=[];
  const normalizedHolding=license.verificationStatus==='confirmed'&&license.recordStatus==='active'?license.calculatedLicenses:null;
  if(normalizedHolding===null)reasons.push('normalized_holding_unconfirmed');
  const requiredQuantity=profile?.requirementStatus==='confirmed'?profile.requirementQuantity:null;
  const requiredUnit=profile?.requirementStatus==='confirmed'?profile.requirementUnit:null;
  if(!profile||profile.requirementStatus!=='confirmed')reasons.push('requirement_unconfirmed');
  const unitMatches=!!requiredUnit&&requiredUnit===license.calculationUnit;
  if(requiredUnit&&!unitMatches)reasons.push('unit_mismatch');
  if(effectiveAllocated===null)reasons.push('assignment_not_implemented');
  const holdingShortfall=requiredQuantity!==null&&normalizedHolding!==null&&unitMatches?Math.max(requiredQuantity-normalizedHolding,0):null;
  const allocationShortfall=requiredQuantity!==null&&effectiveAllocated!==null&&unitMatches?Math.max(requiredQuantity-effectiveAllocated,0):null;
  return {purchasedQuantity:license.purchaseQuantity,purchaseUnit:license.purchaseUnit,normalizedHolding,calculationUnit:license.calculationUnit,effectiveAllocated,requiredQuantity,requiredUnit,holdingShortfall,allocationShortfall,definitive:holdingShortfall!==null&&allocationShortfall!==null,reasons};
}
