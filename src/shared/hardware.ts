export const hardwareKinds = ['server','pc'] as const;
export const hardwareRelationTypes = ['reference','consumption'] as const;
export const acquisitionTypes = ['oem','preinstalled','dsp','retail','volume','subscription','other','unknown'] as const;
export const transferConditions = ['prohibited','conditional','allowed','unknown'] as const;
export type HardwareKind = typeof hardwareKinds[number];
export type HardwareRelationType = typeof hardwareRelationTypes[number];
export type AcquisitionType = typeof acquisitionTypes[number];
export type TransferCondition = typeof transferConditions[number];
export type HardwareUsageStatus = 'in_use'|'returned'|'disposed';

export interface HardwareAsset {
  id:string; managementCode:string; assetCode:string; hardwareKind:HardwareKind; displayName:string;
  ownerOrganization:string; environment:string; coresPerCpu:number[]; recordStatus:'active'|'ended'|'cancelled';
  isDisposed:boolean; disposedDate:string|null; disposalReason:string|null; disposedBy:string|null;
  usageStatus:HardwareUsageStatus; statusEffectiveDate:string|null; statusReason:string|null; statusChangedBy:string|null;
  createdAt:string; updatedAt:string; version:number;
}
export interface HardwareLicenseLink {
  id:string; hardwareId:string; licenseId:string; relationType:HardwareRelationType; allocatedQuantity:number|null;
  acquisitionType:AcquisitionType; transferCondition:TransferCondition; status:'active'|'retired'|'released'; notes:string|null;
  retirementReason:string|null; retiredAt:string|null; createdBy:string; releasedBy:string|null; createdAt:string; updatedAt:string; version:number;
}
export function validateHardwareInput(value:Record<string,unknown>):Record<string,string>{
  const errors:Record<string,string>={}; const text=(v:unknown)=>typeof v==='string'?v.trim():'';
  if(!text(value.assetCode))errors.assetCode='資産コードを入力してください。';
  if(text(value.assetCode).length>80)errors.assetCode='資産コードは80文字以内です。';
  if(!hardwareKinds.includes(value.hardwareKind as HardwareKind))errors.hardwareKind='機器区分を選択してください。';
  if(!text(value.displayName))errors.displayName='機器名を入力してください。';
  if(!text(value.ownerOrganization))errors.ownerOrganization='保有組織を入力してください。';
  if(!text(value.environment))errors.environment='利用環境を入力してください。';
  if(!text(value.managerName))errors.managerName='担当者を入力してください。';
  const cores=Array.isArray(value.coresPerCpu)?value.coresPerCpu:[];
  if(value.hardwareKind==='server'&&(!cores.length||cores.length>16||cores.some(v=>!Number.isSafeInteger(v)||Number(v)<1||Number(v)>1024)))errors.coresPerCpu='サーバーはCPUを1〜16基、各コア数を1〜1024で入力してください。';
  if(value.hardwareKind==='pc'&&cores.length)errors.coresPerCpu='PCのCPU構成はSQL Server必要数計算に使用しないため入力しません。';
  return errors;
}

export function validateHardwareLinkInput(value:Record<string,unknown>):Record<string,string>{
  const errors:Record<string,string>={}; const text=(v:unknown)=>typeof v==='string'?v.trim():'';
  if(!text(value.licenseId))errors.licenseId='保有ライセンスを選択してください。';
  if(!hardwareRelationTypes.includes(value.relationType as HardwareRelationType))errors.relationType='関係区分を選択してください。';
  if(!acquisitionTypes.includes(value.acquisitionType as AcquisitionType))errors.acquisitionType='取得形態を選択してください。';
  if(!transferConditions.includes(value.transferCondition as TransferCondition))errors.transferCondition='移管条件を選択してください。';
  const quantity=value.allocatedQuantity;
  if(value.relationType==='reference'&&quantity!==null&&quantity!==undefined&&quantity!=='')errors.allocatedQuantity='参照関係に消費数量は設定しません。';
  if(value.relationType==='consumption'&&(!Number.isSafeInteger(Number(quantity))||Number(quantity)<1))errors.allocatedQuantity='消費割当は1以上の整数数量が必要です。';
  if(!text(value.managerName))errors.managerName='担当者を入力してください。';
  return errors;
}

export function validDateOnly(value:string):boolean{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=new Date(`${value}T00:00:00.000Z`); return Number.isFinite(date.valueOf())&&date.toISOString().slice(0,10)===value;
}
