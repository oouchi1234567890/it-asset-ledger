import type { AllocationRecord } from './assets';
import type { LicenseRecord, OracleMetricBasis } from './license';
import type { ManualConsumptionRecord } from './manualConsumption';

export type HoldingUncertainReason = 'needs_review'|'quantity_unknown'|'contract_type_unknown'|'start_unknown'|'end_unknown'|'acquisition_unknown'|'lifecycle_unknown'|'quantity_history_incomplete';
export type ConfirmedExclusionReason = 'future_start'|'expired'|'lifecycle_inactive';
export type RegisteredPurchaseTotal = {purchaseUnit:string;contracts:number;purchaseQuantity:number};
export type RegisteredPeriodCounts = {inPeriod:number;future:number;expired:number;dateUnknown:number};
export type LicenseHistoryEntry = {licenseId:string;operation:string;changedFieldsJson:string;occurredAt:string};
export type LicenseLifecycleEntry = {id:string;entityId:string;effectiveDate:string;createdAt:string;eventType:'retire'|'reopen'|'correction';nextStatus?:string|null;correctedEventId?:string|null};
export type HoldingBreakdown = {contracts:number;quantity:number};
export type HoldingUnitTotal = {calculationUnit:string;contracts:number;quantity:number};
export type HoldingSummaryRow = {
  key:string;manufacturer:string;productName:string;productVersion:string;editionPlan:string;calculationUnit:string;purchaseUnit:string;ownerOrganization:string;allowedEnvironment:string;
  oracleMetricBasis?:OracleMetricBasis;
  subscription:HoldingBreakdown;perpetual:HoldingBreakdown;subtotal:HoldingBreakdown;allocated:number;available:number;uncertainContracts:number;uncertainReasons:Partial<Record<HoldingUncertainReason,number>>;
};
export type ConsumptionExclusionReason = HoldingUncertainReason|'holding_not_found'|'office_os_links_unintegrated'|'m365_user_assignments_not_recorded'|'oracle_simulation_not_allocation';
export type ConfirmedConsumptionItem = {key:string;manufacturer:string;productName:string;productVersion:string;editionPlan:string;calculationUnit:string;quantity:number;allocationCount:number};
export type ConfirmedConsumptionGroup = {calculationUnit:string;items:ConfirmedConsumptionItem[]};
export type ConsumptionExclusion = {reason:ConsumptionExclusionReason;recordCount?:number};
export type ConfirmedConsumptionSummary = {groups:ConfirmedConsumptionGroup[];includedAllocations:number;excludedAllocations:number;exclusions:ConsumptionExclusion[]};
export type HoldingSummary = {asOf:string;today:string;isFuture:boolean;rows:HoldingSummaryRow[];confirmedContracts:number;confirmedQuantity:number;confirmedByUnit:HoldingUnitTotal[];perpetualByUnit:HoldingUnitTotal[];subscriptionByUnit:HoldingUnitTotal[];unconfirmedContracts:number;unconfirmedByPurchaseUnit:RegisteredPurchaseTotal[];unconfirmedPeriod:RegisteredPeriodCounts;confirmedExcludedContracts:number;confirmedExcludedReasons:Partial<Record<HoldingUncertainReason|ConfirmedExclusionReason,number>>;uncertainContracts:number;uncertainReasons:Partial<Record<HoldingUncertainReason,number>>;consumption:ConfirmedConsumptionSummary};

const dateOnly=/^\d{4}-\d{2}-\d{2}$/;
export const validOverviewDate=(value:string)=>{if(!dateOnly.test(value))return false;const[y,m,d]=value.split('-').map(Number),date=new Date(Date.UTC(y,m-1,d));return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d};
export const todayInJst=(now=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
const timestampDateJst=(value:string)=>dateOnly.test(value)?value:todayInJst(new Date(value));
const normalized=(value:string|undefined)=>value?.trim().replace(/\s+/g,' ').toLocaleLowerCase()??'';
const holdingMetric=(item:LicenseRecord)=>normalized(item.manufacturer)==='oracle'&&item.oracleMetric&&item.oracleMetricBasis?item.oracleMetric:item.calculationUnit;
const groupKey=(item:LicenseRecord)=>[item.manufacturer,item.productName,item.productVersion,item.editionPlan,holdingMetric(item),item.purchaseUnit,item.ownerOrganization,item.allowedEnvironment,normalized(item.manufacturer)==='oracle'?item.oracleMetricBasis:''].map(normalized).join('\u001f');
const addReason=<T extends string>(target:Partial<Record<T,number>>,reason:T)=>{target[reason]=(target[reason]??0)+1};

function effectiveLifecycle(events:LicenseLifecycleEntry[]){
  const originals=events.filter(event=>event.eventType!=='correction');
  return originals.map(original=>{
    const correction=events.filter(event=>event.eventType==='correction'&&event.correctedEventId===original.id).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0];
    return correction?{...original,effectiveDate:correction.effectiveDate,createdAt:correction.createdAt,nextStatus:correction.nextStatus??original.nextStatus}:original;
  }).sort((a,b)=>a.effectiveDate.localeCompare(b.effectiveDate)||a.createdAt.localeCompare(b.createdAt));
}

export function lifecycleAt(item:LicenseRecord,asOf:string,events:LicenseLifecycleEntry[]):'active'|'inactive'|'unknown'{
  const effective=effectiveLifecycle(events);
  if(effective.length===0)return item.recordStatus==='active'?'active':'unknown';
  let state='active';
  for(const event of effective)if(event.effectiveDate<=asOf)state=event.nextStatus??(event.eventType==='reopen'?'active':'ended');
  return state==='active'?'active':'inactive';
}

function quantityAt(item:LicenseRecord,asOf:string,history:LicenseHistoryEntry[]):number|null|'history_unknown'{
  if(item.calculatedLicenses===null)return null;
  const after=history.filter(entry=>timestampDateJst(entry.occurredAt)>asOf&&entry.operation!=='create').sort((a,b)=>b.occurredAt.localeCompare(a.occurredAt));
  if(timestampDateJst(item.updatedAt)>asOf&&item.version>1&&after.length===0)return 'history_unknown';
  let quantity=item.calculatedLicenses;
  for(const entry of after){
    let changed:Record<string,unknown>;try{changed=JSON.parse(entry.changedFieldsJson)}catch{return 'history_unknown'}
    if(!('beforeCalculatedLicenses'in changed)||!('afterCalculatedLicenses'in changed))return 'history_unknown';
    const previous=changed.beforeCalculatedLicenses===null?null:Number(changed.beforeCalculatedLicenses),next=changed.afterCalculatedLicenses===null?null:Number(changed.afterCalculatedLicenses);
    if(next!==quantity||previous===null||!Number.isFinite(previous))return 'history_unknown';
    quantity=previous;
  }
  return quantity;
}

type ClassificationResult={included:boolean;quantity?:number;uncertainReason?:HoldingUncertainReason;exclusionReason?:ConfirmedExclusionReason};
export function classifyHoldingAt(item:LicenseRecord,asOf:string,history:LicenseHistoryEntry[],events:LicenseLifecycleEntry[]):ClassificationResult{
  if(item.verificationStatus!=='confirmed')return{included:false,uncertainReason:'needs_review'};
  if(item.contractType==='unknown')return{included:false,uncertainReason:'contract_type_unknown'};
  if(item.contractType==='subscription'){
    if(!item.startDate)return{included:false,uncertainReason:'start_unknown'};
    if(!item.endDate)return{included:false,uncertainReason:'end_unknown'};
    if(asOf<item.startDate)return{included:false,exclusionReason:'future_start'};
    if(asOf>item.endDate)return{included:false,exclusionReason:'expired'};
  }else{
    const acquisition=item.purchaseDate??item.startDate;
    if(!acquisition)return{included:false,uncertainReason:'acquisition_unknown'};
    if(asOf<acquisition)return{included:false,exclusionReason:'future_start'};
  }
  const lifecycle=lifecycleAt(item,asOf,events);
  if(lifecycle==='unknown')return{included:false,uncertainReason:'lifecycle_unknown'};
  if(lifecycle==='inactive')return{included:false,exclusionReason:'lifecycle_inactive'};
  const quantity=quantityAt(item,asOf,history);
  if(quantity==='history_unknown')return{included:false,uncertainReason:'quantity_history_incomplete'};
  if(quantity===null)return{included:false,uncertainReason:'quantity_unknown'};
  return{included:true,quantity};
}

function registeredPeriod(item:LicenseRecord,asOf:string):keyof RegisteredPeriodCounts{
  if(item.contractType==='subscription'){
    if(!item.startDate||!item.endDate)return'dateUnknown';
    if(asOf<item.startDate)return'future';
    if(asOf>item.endDate)return'expired';
    return'inPeriod';
  }
  const acquisition=item.purchaseDate??item.startDate;
  if(!acquisition)return'dateUnknown';
  return asOf<acquisition?'future':'inPeriod';
}

export function buildHoldingSummary(items:LicenseRecord[],allocations:AllocationRecord[],history:LicenseHistoryEntry[],lifecycle:LicenseLifecycleEntry[],asOf:string,today=todayInJst(),unintegratedOfficeOsLinks=0,manualAllocations:ManualConsumptionRecord[]=[]):HoldingSummary{
  if(!validOverviewDate(asOf))throw new Error('INVALID_AS_OF_DATE');
  const rows=new Map<string,HoldingSummaryRow>(),globalReasons:Partial<Record<HoldingUncertainReason,number>>={},confirmedExcludedReasons:Partial<Record<HoldingUncertainReason|ConfirmedExclusionReason,number>>={},unconfirmedUnits=new Map<string,RegisteredPurchaseTotal>(),unconfirmedPeriod:RegisteredPeriodCounts={inPeriod:0,future:0,expired:0,dateUnknown:0},seenHoldingIds=new Set<string>();let confirmedContracts=0,confirmedQuantity=0,uncertainContracts=0,unconfirmedContracts=0,confirmedExcludedContracts=0;
  for(const item of items){
    if(seenHoldingIds.has(item.id))continue;seenHoldingIds.add(item.id);
    const key=groupKey(item);let row=rows.get(key);if(!row){row={key,manufacturer:item.manufacturer,productName:item.productName,productVersion:item.productVersion??'',editionPlan:item.editionPlan??'',calculationUnit:holdingMetric(item),purchaseUnit:item.purchaseUnit,ownerOrganization:item.ownerOrganization,allowedEnvironment:item.allowedEnvironment??'',oracleMetricBasis:normalized(item.manufacturer)==='oracle'?item.oracleMetricBasis:undefined,subscription:{contracts:0,quantity:0},perpetual:{contracts:0,quantity:0},subtotal:{contracts:0,quantity:0},allocated:0,available:0,uncertainContracts:0,uncertainReasons:{}};rows.set(key,row)}
    if(item.verificationStatus!=='confirmed'){
      unconfirmedContracts++;
      const total=unconfirmedUnits.get(item.purchaseUnit)??{purchaseUnit:item.purchaseUnit,contracts:0,purchaseQuantity:0};total.contracts++;total.purchaseQuantity+=item.purchaseQuantity;unconfirmedUnits.set(item.purchaseUnit,total);
      unconfirmedPeriod[registeredPeriod(item,asOf)]++;
    }
    const result=classifyHoldingAt(item,asOf,history.filter(entry=>entry.licenseId===item.id),lifecycle.filter(entry=>entry.entityId===item.id));
    if(result.uncertainReason){uncertainContracts++;row.uncertainContracts++;addReason(globalReasons,result.uncertainReason);addReason(row.uncertainReasons,result.uncertainReason);if(item.verificationStatus==='confirmed'){confirmedExcludedContracts++;addReason(confirmedExcludedReasons,result.uncertainReason)}continue}
    if(result.exclusionReason){confirmedExcludedContracts++;addReason(confirmedExcludedReasons,result.exclusionReason);continue}
    if(!result.included)continue;
    const quantity=result.quantity!;const bucket=item.contractType==='subscription'?row.subscription:row.perpetual;bucket.contracts++;bucket.quantity+=quantity;row.subtotal.contracts++;row.subtotal.quantity+=quantity;confirmedContracts++;confirmedQuantity+=quantity;
    row.allocated+=allocations.filter(allocation=>allocation.licenseId===item.id&&timestampDateJst(allocation.createdAt)<=asOf&&(!allocation.releasedAt||timestampDateJst(allocation.releasedAt)>asOf)).reduce((sum,allocation)=>sum+allocation.allocatedQuantity,0);
    row.allocated+=manualAllocations.filter(allocation=>allocation.licenseId===item.id&&allocation.effectiveDate<=asOf&&(!allocation.endedDate||allocation.endedDate>asOf)).reduce((sum,allocation)=>sum+allocation.allocatedQuantity,0);
  }
  const visible=[...rows.values()].filter(row=>row.subtotal.contracts>0||row.uncertainContracts>0).map(row=>({...row,available:Math.max(0,row.subtotal.quantity-row.allocated)})).sort((a,b)=>`${a.manufacturer}${a.productName}${a.productVersion}${a.editionPlan}${a.calculationUnit}`.localeCompare(`${b.manufacturer}${b.productName}${b.productVersion}${b.editionPlan}${b.calculationUnit}`));
  const byUnit=new Map<string,HoldingUnitTotal>(),perpetualByUnitMap=new Map<string,HoldingUnitTotal>(),subscriptionByUnitMap=new Map<string,HoldingUnitTotal>();
  const addUnit=(target:Map<string,HoldingUnitTotal>,calculationUnit:string,value:HoldingBreakdown)=>{if(value.contracts===0)return;const total=target.get(calculationUnit)??{calculationUnit,contracts:0,quantity:0};total.contracts+=value.contracts;total.quantity+=value.quantity;target.set(calculationUnit,total)};
  for(const row of visible){addUnit(byUnit,row.calculationUnit,row.subtotal);addUnit(perpetualByUnitMap,row.calculationUnit,row.perpetual);addUnit(subscriptionByUnitMap,row.calculationUnit,row.subscription)}
  const sorted=(values:Map<string,HoldingUnitTotal>)=>[...values.values()].sort((a,b)=>a.calculationUnit.localeCompare(b.calculationUnit));
  const confirmedByUnit=sorted(byUnit),perpetualByUnit=sorted(perpetualByUnitMap),subscriptionByUnit=sorted(subscriptionByUnitMap);
  const unconfirmedByPurchaseUnit=[...unconfirmedUnits.values()].sort((a,b)=>a.purchaseUnit.localeCompare(b.purchaseUnit));
  return{asOf,today,isFuture:asOf>today,rows:visible,confirmedContracts,confirmedQuantity,confirmedByUnit,perpetualByUnit,subscriptionByUnit,unconfirmedContracts,unconfirmedByPurchaseUnit,unconfirmedPeriod,confirmedExcludedContracts,confirmedExcludedReasons,uncertainContracts,uncertainReasons:globalReasons,consumption:buildConfirmedConsumptionSummary(items,allocations,history,lifecycle,asOf,unintegratedOfficeOsLinks,manualAllocations)};
}

export function buildConfirmedConsumptionSummary(items:LicenseRecord[],allocations:AllocationRecord[],history:LicenseHistoryEntry[],lifecycle:LicenseLifecycleEntry[],asOf:string,unintegratedOfficeOsLinks=0,manualAllocations:ManualConsumptionRecord[]=[]):ConfirmedConsumptionSummary{
  if(!validOverviewDate(asOf))throw new Error('INVALID_AS_OF_DATE');
  const itemById=new Map(items.map(item=>[item.id,item])),seen=new Set<string>(),groups=new Map<string,ConfirmedConsumptionItem>(),exclusionCounts=new Map<ConsumptionExclusionReason,number>();
  let includedAllocations=0,excludedAllocations=0;
  const exclude=(reason:ConsumptionExclusionReason)=>{excludedAllocations++;exclusionCounts.set(reason,(exclusionCounts.get(reason)??0)+1)};
  for(const allocation of allocations){
    if(seen.has(allocation.id))continue;seen.add(allocation.id);
    if(timestampDateJst(allocation.createdAt)>asOf||(allocation.releasedAt&&timestampDateJst(allocation.releasedAt)<=asOf))continue;
    const item=itemById.get(allocation.licenseId);if(!item){exclude('holding_not_found');continue}
    const result=classifyHoldingAt(item,asOf,history.filter(entry=>entry.licenseId===item.id),lifecycle.filter(entry=>entry.entityId===item.id));
    if(result.uncertainReason){exclude(result.uncertainReason);continue}if(!result.included)continue;
    const key=[item.manufacturer,item.productName,item.productVersion,item.editionPlan,item.calculationUnit].map(normalized).join('\u001f');
    const current=groups.get(key)??{key,manufacturer:item.manufacturer,productName:item.productName,productVersion:item.productVersion??'',editionPlan:item.editionPlan??'',calculationUnit:item.calculationUnit,quantity:0,allocationCount:0};
    current.quantity+=allocation.allocatedQuantity;current.allocationCount++;groups.set(key,current);includedAllocations++;
  }
  for(const allocation of manualAllocations){
    const sourceId=`manual:${allocation.id}`;if(seen.has(sourceId))continue;seen.add(sourceId);
    if(allocation.effectiveDate>asOf||(allocation.endedDate&&allocation.endedDate<=asOf))continue;
    const item=itemById.get(allocation.licenseId);if(!item){exclude('holding_not_found');continue}
    if(item.consumptionMode!=='manual_hardware'){exclude('needs_review');continue}
    const result=classifyHoldingAt(item,asOf,history.filter(entry=>entry.licenseId===item.id),lifecycle.filter(entry=>entry.entityId===item.id));
    if(result.uncertainReason){exclude(result.uncertainReason);continue}if(!result.included)continue;
    const key=[item.manufacturer,item.productName,item.productVersion,item.editionPlan,item.calculationUnit].map(normalized).join('\u001f');
    const current=groups.get(key)??{key,manufacturer:item.manufacturer,productName:item.productName,productVersion:item.productVersion??'',editionPlan:item.editionPlan??'',calculationUnit:item.calculationUnit,quantity:0,allocationCount:0};
    current.quantity+=allocation.allocatedQuantity;current.allocationCount++;groups.set(key,current);includedAllocations++;
  }
  const byUnit=new Map<string,ConfirmedConsumptionItem[]>();for(const item of groups.values()){const values=byUnit.get(item.calculationUnit)??[];values.push(item);byUnit.set(item.calculationUnit,values)}
  const label=(item:ConfirmedConsumptionItem)=>`${item.manufacturer} ${item.productName} ${item.productVersion} ${item.editionPlan}`.trim();
  const resultGroups=[...byUnit.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([calculationUnit,values])=>({calculationUnit,items:values.sort((a,b)=>b.quantity-a.quantity||label(a).localeCompare(label(b)))}));
  const exclusions:ConsumptionExclusion[]=[...exclusionCounts.entries()].map(([reason,recordCount])=>({reason,recordCount}));
  if(unintegratedOfficeOsLinks>0)exclusions.push({reason:'office_os_links_unintegrated',recordCount:unintegratedOfficeOsLinks});
  exclusions.push({reason:'m365_user_assignments_not_recorded'},{reason:'oracle_simulation_not_allocation'});
  return{groups:resultGroups,includedAllocations,excludedAllocations,exclusions};
}
