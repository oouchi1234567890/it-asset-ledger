export const oracleCloudServiceCategories=['infrastructure','applications','mixed','unknown'] as const;
export const oracleCloudContractModels=['payg','annual_universal_credits','monthly_universal_credits','non_metered','muc','other','unknown'] as const;
export const oracleCloudLicenseModels=['byol','license_included','service_specific_mixed','not_applicable','unknown'] as const;
export const oracleCloudStatuses=['planned','active','ended','cancelled','unknown'] as const;
export const oracleCloudBillingFrequencies=['monthly','annual','other','unknown'] as const;
export const oracleCloudRenewalMethods=['automatic','manual','none','unknown'] as const;
export const oracleCloudUsageUnits=['ocpu_hour','ecpu_hour','vcpu_hour','gb_month','request','other'] as const;
export const oracleCloudTaxBases=['tax_excluded','tax_included','unknown'] as const;

const text=(value:unknown)=>typeof value==='string'?value.trim():'';
const decimal=/^\d+(?:\.\d+)?$/;
const date=/^\d{4}-\d{2}-\d{2}$/;
const realDate=(value:string)=>!value||(date.test(value)&&new Date(`${value}T00:00:00.000Z`).toISOString().slice(0,10)===value);

export function validateOracleCloudSubscription(value:Record<string,unknown>){
  const errors:Record<string,string>={};
  if(!text(value.displayName))errors.displayName='Display name is required.';
  if(!oracleCloudServiceCategories.includes(value.serviceCategory as never))errors.serviceCategory='Select a service category.';
  if(!oracleCloudContractModels.includes(value.contractModel as never))errors.contractModel='Select a contract model.';
  if(!oracleCloudLicenseModels.includes(value.licenseModel as never))errors.licenseModel='Select a license model.';
  if(!oracleCloudStatuses.includes(value.subscriptionStatus as never))errors.subscriptionStatus='Select a status.';
  if(!oracleCloudBillingFrequencies.includes(value.billingFrequency as never))errors.billingFrequency='Select a billing frequency.';
  if(!oracleCloudRenewalMethods.includes(value.renewalMethod as never))errors.renewalMethod='Select a renewal method.';
  for(const field of ['startDate','endDate','nextPaymentDueDate'])if(!realDate(text(value[field])))errors[field]='Enter a real date.';
  if(text(value.startDate)&&text(value.endDate)&&text(value.endDate)<text(value.startDate))errors.endDate='End date must not precede start date.';
  if(text(value.contractTotal)&&!decimal.test(text(value.contractTotal)))errors.contractTotal='Enter zero or a positive decimal, or leave blank when unknown.';
  if(text(value.contractTotal)&&!text(value.contractCurrency))errors.contractCurrency='Currency is required when a contract total is entered.';
  if(value.verificationStatus!=='needs_review'&&value.verificationStatus!=='confirmed')errors.verificationStatus='Select a verification status.';
  if(value.verificationStatus==='confirmed'&&!text(value.evidenceReference))errors.evidenceReference='Confirmed records require evidence.';
  if(!text(value.managerName))errors.managerName='Manager is required.';
  return errors;
}

export function validateOracleCloudUsage(value:Record<string,unknown>){
  const errors:Record<string,string>={};
  for(const field of ['subscriptionId','lineName','serviceName','createdBy'])if(!text(value[field]))errors[field]='Required.';
  if(!oracleCloudUsageUnits.includes(value.usageUnit as never))errors.usageUnit='Select an explicit usage unit.';
  if(!oracleCloudTaxBases.includes(value.taxBasis as never))errors.taxBasis='Select a tax basis.';
  const quantity=text(value.usageQuantity),price=text(value.unitPrice),hasAmount=!!(quantity||price);
  if(quantity&&!decimal.test(quantity))errors.usageQuantity='Enter a non-negative decimal.';
  if(price&&!decimal.test(price))errors.unitPrice='Enter a non-negative decimal.';
  if(hasAmount){
    if(!quantity)errors.usageQuantity='Quantity and unit price are both required to calculate.';
    if(!price)errors.unitPrice='Quantity and unit price are both required to calculate.';
    for(const field of ['currency','priceRegion','periodLabel','priceUrl','priceCheckedDate','assumptionText'])if(!text(value[field]))errors[field]='Required for a calculated estimate.';
  }
  if(!realDate(text(value.priceCheckedDate)))errors.priceCheckedDate='Enter a real date.';
  return errors;
}
