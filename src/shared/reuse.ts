import type { BalancePool } from './demand';

export const reuseDecisions = ['allowed','prohibited','conditional','unknown'] as const;
export const reuseReleaseRequirements = ['release_required','concurrent_allowed','concurrent_limited','unknown'] as const;
export type ReuseDecision = typeof reuseDecisions[number];
export type ReuseReleaseRequirement = typeof reuseReleaseRequirements[number];
export type ReuseVerification = 'needs_review'|'confirmed';
export type ReuseRecordStatus = 'active'|'ended'|'cancelled';

export interface ReuseAssessmentInput {
  licenseId:string;
  assessedQuantity:number;
  decision:ReuseDecision;
  destinationScope:'same_pool';
  releaseRequirement:ReuseReleaseRequirement;
  concurrentLimit:number|null;
  waitingPeriodDays:number|null;
  earliestReuseDate?:string;
  evidenceReference?:string;
  evidenceValidFrom?:string;
  evidenceValidTo?:string;
  verificationStatus:ReuseVerification;
  notes?:string;
  managerName:string;
  recordStatus:ReuseRecordStatus;
}

export interface ReuseAssessment extends ReuseAssessmentInput {
  id:string; managementCode:string; createdAt:string; updatedAt:string; version:number;
}

export interface ReuseHoldingOption {
  id:string; managementCode:string; manufacturer:string; productName:string; productVersion:string; editionPlan:string;
  ownerOrganization:string; allowedEnvironment:string; calculationUnit:'device'|'server'; calculatedLicenses:number;
  verificationStatus:'needs_review'|'confirmed'; recordStatus:'active'|'ended'|'cancelled';
}

export interface ReuseHoldingCandidate { licenseId:string; poolKey:string; quantity:number; calculationUnit:string }
export interface ReuseAllocationFact { licenseId:string; hardwareId:string; quantity:number; effectiveDate:string; endedDate:string }
export interface ReuseBindingFact { licenseId:string; hardwareId:string; quantity:number }

const date=/^\d{4}-\d{2}-\d{2}$/;
const realDate=(value:string)=>date.test(value)&&new Date(`${value}T00:00:00Z`).toISOString().slice(0,10)===value;
const text=(value:unknown)=>typeof value==='string'?value.trim():'';
const nullableInt=(value:unknown)=>value===null||value===''||value===undefined?null:Number(value);

export function validateReuseAssessment(value:Record<string,unknown>){
  const errors:Record<string,string>={};
  if(!text(value.licenseId))errors.licenseId='対象保有を選択してください。';
  const quantity=Number(value.assessedQuantity);
  if(!Number.isSafeInteger(quantity)||quantity<1)errors.assessedQuantity='対象数量は1以上の整数にしてください。';
  if(!reuseDecisions.includes(value.decision as ReuseDecision))errors.decision='再利用可否を選択してください。';
  if(value.destinationScope!=='same_pool')errors.destinationScope='初期版は同一製品条件プールだけを対象にします。';
  if(!reuseReleaseRequirements.includes(value.releaseRequirement as ReuseReleaseRequirement))errors.releaseRequirement='旧割当の解除条件を選択してください。';
  const concurrent=nullableInt(value.concurrentLimit),waiting=nullableInt(value.waitingPeriodDays);
  if(value.releaseRequirement==='concurrent_limited'&&(!Number.isSafeInteger(concurrent)||Number(concurrent)<1))errors.concurrentLimit='同時使用上限は1以上の整数にしてください。';
  if(value.releaseRequirement!=='concurrent_limited'&&concurrent!==null)errors.concurrentLimit='同時使用上限は制限ありの場合だけ入力してください。';
  if(waiting!==null&&(!Number.isSafeInteger(waiting)||Number(waiting)<0))errors.waitingPeriodDays='待機日数は0以上の整数にしてください。';
  for(const field of ['earliestReuseDate','evidenceValidFrom','evidenceValidTo'] as const){const v=text(value[field]);if(v&&!realDate(v))errors[field]='存在する日付をYYYY-MM-DDで入力してください。'}
  if(text(value.evidenceValidFrom)&&text(value.evidenceValidTo)&&text(value.evidenceValidTo)<text(value.evidenceValidFrom))errors.evidenceValidTo='根拠終了日は開始日以降にしてください。';
  if(!['needs_review','confirmed'].includes(text(value.verificationStatus)))errors.verificationStatus='確認状態を選択してください。';
  if(!['active','ended','cancelled'].includes(text(value.recordStatus)))errors.recordStatus='状態を選択してください。';
  if(!text(value.managerName))errors.managerName='確認者を入力してください。';
  if(value.verificationStatus==='confirmed'){
    if(value.decision==='unknown')errors.decision='確認済みでは再利用可否を明示してください。';
    if(!text(value.evidenceReference))errors.evidenceReference='確認済みには契約根拠参照先が必要です。';
    if(!text(value.evidenceValidFrom))errors.evidenceValidFrom='確認済みには根拠適用開始日が必要です。';
    if(!text(value.evidenceValidTo))errors.evidenceValidTo='確認済みには根拠適用終了日が必要です。';
    if(value.decision!=='prohibited'){
      if(value.releaseRequirement==='unknown')errors.releaseRequirement='確認済みには旧割当の解除条件が必要です。';
      if(waiting===null)errors.waitingPeriodDays='確認済みには待機日数を0を含め明示してください。';
      if(waiting!==null&&waiting>0&&!text(value.earliestReuseDate))errors.earliestReuseDate='待機期間がある場合は最短再利用日が必要です。';
      if(value.decision==='conditional'&&!text(value.notes))errors.notes='条件付きの場合は条件を備考に記載してください。';
    }
  }
  return errors;
}

// Date-only release records do not prove the exact release time. Keep the quantity
// unavailable through that calendar day and count it as free from the next day.
const activeAt=(item:ReuseAllocationFact,asOf:string)=>item.effectiveDate<=asOf&&(!item.endedDate||item.endedDate>=asOf);
export type ReuseBalancePool=BalancePool&{freeCandidateQuantity:number|null;oemBoundQuantity:number|null;waitingQuantity:number|null};

export function applyReusableSurplus(
  pools:BalancePool[],holdings:ReuseHoldingCandidate[],assessments:ReuseAssessment[],allocations:ReuseAllocationFact[],bindings:ReuseBindingFact[],asOf:string,
):ReuseBalancePool[]{
  const assessmentByLicense=new Map(assessments.filter(a=>a.recordStatus==='active').map(a=>[a.licenseId,a]));
  return pools.map(pool=>{
    const reasons=pool.reasons.filter(reason=>reason!=='reuse_eligibility_not_confirmed');
    if(!['device','server'].includes(pool.calculationUnit))return{...pool,reusableSurplus:null,freeCandidateQuantity:null,oemBoundQuantity:null,waitingQuantity:null,reasons:[...reasons,'reuse_unit_not_supported']};
    if(pool.calculatedSurplus===null)return{...pool,reusableSurplus:null,freeCandidateQuantity:null,oemBoundQuantity:null,waitingQuantity:null,reasons:[...reasons,'reuse_balance_indeterminate']};
    const candidates=holdings.filter(h=>h.poolKey===pool.key);
    let free=0,bound=0,waiting=0,known=0,unknownPotential=0;
    const reasonSet=new Set(reasons);
    for(const holding of candidates){
      const byHardware=new Map<string,number>();
      for(const a of allocations.filter(a=>a.licenseId===holding.licenseId&&activeAt(a,asOf)))byHardware.set(a.hardwareId,(byHardware.get(a.hardwareId)??0)+a.quantity);
      const boundByHardware=new Map<string,number>();
      for(const b of bindings.filter(b=>b.licenseId===holding.licenseId))boundByHardware.set(b.hardwareId,(boundByHardware.get(b.hardwareId)??0)+b.quantity);
      const fixed=[...boundByHardware.values()].reduce((sum,n)=>sum+n,0);
      const nonFixedActive=[...byHardware].reduce((sum,[hardwareId,n])=>sum+Math.max(n-(boundByHardware.get(hardwareId)??0),0),0);
      const candidate=Math.max(holding.quantity-fixed-nonFixedActive,0);
      free+=candidate;bound+=fixed;
      if(candidate===0)continue;
      const assessment=assessmentByLicense.get(holding.licenseId);
      if(!assessment){unknownPotential+=candidate;reasonSet.add('reuse_evidence_missing');continue}
      const assessed=Math.min(candidate,assessment.assessedQuantity),unassessed=Math.max(candidate-assessment.assessedQuantity,0);
      if(unassessed){unknownPotential+=unassessed;reasonSet.add('reuse_quantity_partially_assessed')}
      if(assessment.verificationStatus!=='confirmed'){unknownPotential+=assessed;reasonSet.add('reuse_condition_unconfirmed');continue}
      if(!assessment.evidenceValidFrom||!assessment.evidenceValidTo||asOf<assessment.evidenceValidFrom||asOf>assessment.evidenceValidTo){unknownPotential+=assessed;reasonSet.add('reuse_evidence_expired');continue}
      if(assessment.decision==='prohibited'){reasonSet.add('transfer_prohibited');continue}
      if(assessment.decision==='unknown'||assessment.releaseRequirement==='unknown'){unknownPotential+=assessed;reasonSet.add('reuse_condition_unconfirmed');continue}
      // A recorded concurrency cap is not proof that this quantity can move to a new destination.
      // Until destination-level concurrency is modelled, keep that part indeterminate.
      if(assessment.releaseRequirement==='concurrent_limited'){unknownPotential+=assessed;reasonSet.add('reuse_concurrent_limit_unassessed');continue}
      if(assessment.earliestReuseDate&&asOf<assessment.earliestReuseDate){waiting+=assessed;reasonSet.add('waiting_period_active');continue}
      known+=assessed;
    }
    const reusable=pool.calculatedSurplus===0?(candidates.length&&candidates.every(h=>assessmentByLicense.has(h.licenseId))?0:null):known>=pool.calculatedSurplus?pool.calculatedSurplus:unknownPotential>0?null:Math.min(pool.calculatedSurplus,known);
    if(bound)reasonSet.add('oem_device_bound');
    if(reusable===null)reasonSet.add('reuse_eligibility_not_confirmed');
    return{...pool,reusableSurplus:reusable,freeCandidateQuantity:free,oemBoundQuantity:bound,waitingQuantity:waiting,reasons:[...reasonSet]};
  });
}
