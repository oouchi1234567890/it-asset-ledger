import {useEffect,useRef,useState} from 'react';
import type {Locale} from './shared/i18n';
import type {ReuseAssessment,ReuseAssessmentInput,ReuseHoldingOption} from './shared/reuse';

const blank=():ReuseAssessmentInput=>({licenseId:'',assessedQuantity:0,decision:'unknown',destinationScope:'same_pool',releaseRequirement:'unknown',concurrentLimit:null,waitingPeriodDays:null,earliestReuseDate:'',evidenceReference:'',evidenceValidFrom:'',evidenceValidTo:'',verificationStatus:'needs_review',notes:'',managerName:'',recordStatus:'active'});
type Failure={error?:{message?:string;fields?:Record<string,string>}};
export function ReuseAssessmentPanel({locale,onSaved}:{locale:Locale;onSaved:()=>Promise<void>}){
  const en=locale==='en';
  const [form,setForm]=useState<ReuseAssessmentInput>(blank);
  const [items,setItems]=useState<ReuseAssessment[]>([]);
  const [holdings,setHoldings]=useState<ReuseHoldingOption[]>([]);
  const [editing,setEditing]=useState<ReuseAssessment|null>(null);
  const [errors,setErrors]=useState<Record<string,string>>({});
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const key=useRef(crypto.randomUUID());
  const set=<K extends keyof ReuseAssessmentInput>(name:K,value:ReuseAssessmentInput[K])=>{setForm(old=>({...old,[name]:value}));setErrors(old=>({...old,[name]:''}));};
  async function load(){const response=await fetch('/api/reuse-assessments');if(!response.ok)throw new Error(en?'Could not load reuse assessments.':'再利用条件を読み込めませんでした。');const data=await response.json() as {items:ReuseAssessment[];holdings:ReuseHoldingOption[]};setItems(data.items);setHoldings(data.holdings);}
  useEffect(()=>{load().catch(error=>setMessage(String(error)));},[]);
  const selected=holdings.find(holding=>holding.id===form.licenseId);
  function edit(item:ReuseAssessment){setEditing(item);setForm({licenseId:item.licenseId,assessedQuantity:item.assessedQuantity,decision:item.decision,destinationScope:item.destinationScope,releaseRequirement:item.releaseRequirement,concurrentLimit:item.concurrentLimit,waitingPeriodDays:item.waitingPeriodDays,earliestReuseDate:item.earliestReuseDate,evidenceReference:item.evidenceReference,evidenceValidFrom:item.evidenceValidFrom,evidenceValidTo:item.evidenceValidTo,verificationStatus:item.verificationStatus,notes:item.notes,managerName:item.managerName,recordStatus:item.recordStatus});setErrors({});setMessage('');queueMicrotask(()=>document.getElementById('reuseHolding')?.focus());}
  function cancel(){setForm(blank());setEditing(null);setErrors({});setMessage(en?'Input cleared without saving.':'入力を破棄しました。保存していません。');key.current=crypto.randomUUID();}
  async function save(){if(busy)return;setBusy(true);setErrors({});setMessage('');try{const response=await fetch(editing?`/api/reuse-assessments/${editing.id}`:'/api/reuse-assessments',{method:editing?'PUT':'POST',headers:{'Content-Type':'application/json',...(editing?{'If-Match':`W/"${editing.version}"`}:{'Idempotency-Key':key.current})},body:JSON.stringify(form)});const data=await response.json() as Failure;if(!response.ok){setErrors(data.error?.fields??{});setMessage(data.error?.message??(en?'Could not save.':'保存できませんでした。'));return}key.current=crypto.randomUUID();setForm(blank());setEditing(null);setMessage(en?'Reuse assessment saved.':'再利用条件を保存しました。');await load();await onSaved();}catch{setMessage(en?'The local API could not be reached. Entries remain on screen.':'ローカルAPIに接続できません。入力内容は画面に残しています。');}finally{setBusy(false)}}
  const field=(id:string,label:string,control:React.ReactNode,help?:string)=><div className="field" key={id}><label htmlFor={id}>{label}</label>{control}{help&&<p className="hint">{help}</p>}{(errors[id]||(id==='reuseHolding'?errors.licenseId:''))&&<p className="field-error" role="alert">{errors[id]||(id==='reuseHolding'?errors.licenseId:'')}</p>}</div>;
  return <div className="card reuse-panel">
    <h2>{en?'Contract evidence for reuse':'再利用条件の契約根拠'}</h2>
    <p className="section-help">{en?'Manual demo assessment only. No contract is auto-confirmed. URLs are stored as text, never fetched. This does not guarantee compliance.':'担当者によるデモ上の確認です。契約を自動で確認済みにしません。URLは文字列として保存し、自動取得しません。契約適合を保証しません。'}</p>
    {message&&<div className="notice" role="status">{message}</div>}
    <h3>{editing?(en?`Edit ${editing.managementCode}`:`${editing.managementCode} を編集`):(en?'Register assessment':'再利用条件を登録')}</h3>
    <div className="grid">
      {field('reuseHolding',en?'Holding *':'対象保有 *',<select id="reuseHolding" value={form.licenseId} disabled={!!editing} onChange={e=>set('licenseId',e.target.value)}><option value="">{en?'Select holding':'保有を選択'}</option>{holdings.map(h=><option key={h.id} value={h.id}>{h.managementCode} · {h.manufacturer} {h.productName} · {h.calculatedLicenses} {h.calculationUnit}</option>)}</select>)}
      {selected&&<div className="field"><span>{en?'Selected product conditions':'選択した製品条件'}</span><strong>{selected.productVersion||'—'} / {selected.editionPlan||'—'} / {selected.ownerOrganization} / {selected.allowedEnvironment||'—'}</strong><p className="hint">{en?`Holding: ${selected.calculatedLicenses} ${selected.calculationUnit}`:`保有: ${selected.calculatedLicenses} ${selected.calculationUnit==='device'?'端末':'サーバー'}`}</p></div>}
      {field('assessedQuantity',en?'Assessed quantity *':'審査対象数量 *',<input id="assessedQuantity" type="number" min="1" step="1" value={form.assessedQuantity||''} onChange={e=>set('assessedQuantity',Number(e.target.value))}/>)}
      {field('decision',en?'Transfer / reuse decision *':'移管・再利用の結論 *',<select id="decision" value={form.decision} onChange={e=>set('decision',e.target.value as ReuseAssessmentInput['decision'])}><option value="unknown">{en?'Unknown':'不明'}</option><option value="allowed">{en?'Allowed':'可能'}</option><option value="conditional">{en?'Conditional':'条件付き'}</option><option value="prohibited">{en?'Prohibited':'禁止'}</option></select>)}
      {field('releaseRequirement',en?'Previous allocation condition *':'旧割当の解除条件 *',<select id="releaseRequirement" value={form.releaseRequirement} onChange={e=>set('releaseRequirement',e.target.value as ReuseAssessmentInput['releaseRequirement'])}><option value="unknown">{en?'Unknown':'不明'}</option><option value="release_required">{en?'Release required':'解除が必要'}</option><option value="concurrent_allowed">{en?'Concurrent use allowed':'同時使用可能'}</option><option value="concurrent_limited">{en?'Concurrent use limited':'同時使用に上限あり'}</option></select>)}
      {field('concurrentLimit',en?'Concurrent limit':'同時使用上限',<input id="concurrentLimit" type="number" min="1" step="1" value={form.concurrentLimit??''} onChange={e=>set('concurrentLimit',e.target.value===''?null:Number(e.target.value))}/>)}
      {field('waitingPeriodDays',en?'Waiting days (0 if none)':'待機日数（なしは0）',<input id="waitingPeriodDays" type="number" min="0" step="1" value={form.waitingPeriodDays??''} onChange={e=>set('waitingPeriodDays',e.target.value===''?null:Number(e.target.value))}/>)}
      {field('earliestReuseDate',en?'Earliest reuse date':'最短再利用日',<input id="earliestReuseDate" type="date" value={form.earliestReuseDate??''} onChange={e=>set('earliestReuseDate',e.target.value)}/>)}
      {field('evidenceReference',en?'Contract evidence reference':'契約根拠参照先',<input id="evidenceReference" value={form.evidenceReference??''} onChange={e=>set('evidenceReference',e.target.value)}/>)}
      {field('evidenceValidFrom',en?'Evidence valid from':'根拠適用開始日',<input id="evidenceValidFrom" type="date" value={form.evidenceValidFrom??''} onChange={e=>set('evidenceValidFrom',e.target.value)}/>)}
      {field('evidenceValidTo',en?'Evidence valid to':'根拠適用終了日',<input id="evidenceValidTo" type="date" value={form.evidenceValidTo??''} onChange={e=>set('evidenceValidTo',e.target.value)}/>)}
      {field('verificationStatus',en?'Verification *':'確認状態 *',<select id="verificationStatus" value={form.verificationStatus} onChange={e=>set('verificationStatus',e.target.value as ReuseAssessmentInput['verificationStatus'])}><option value="needs_review">{en?'Needs review':'要確認'}</option><option value="confirmed">{en?'Confirmed by operator (demo)':'担当者が確認（デモ）'}</option></select>)}
      {field('recordStatus',en?'Record status *':'記録状態 *',<select id="recordStatus" value={form.recordStatus} onChange={e=>set('recordStatus',e.target.value as ReuseAssessmentInput['recordStatus'])}><option value="active">{en?'Active':'有効'}</option><option value="ended">{en?'Ended':'終了'}</option><option value="cancelled">{en?'Cancelled':'取消'}</option></select>)}
      {field('managerName',en?'Reviewer *':'確認者 *',<input id="managerName" value={form.managerName} onChange={e=>set('managerName',e.target.value)}/>)}
      {field('notes',en?'Conditions / notes':'条件・備考',<textarea id="notes" rows={3} value={form.notes??''} onChange={e=>set('notes',e.target.value)}/>)}
    </div>
    <div className="actions"><button className="ghost" disabled={busy} onClick={cancel}>{en?'Cancel':'キャンセル'}</button><button className="primary" disabled={busy} onClick={save}>{busy?(en?'Saving…':'保存中…'):(en?'Validate and save':'確認して保存')}</button></div>
    <h3>{en?'Assessment records':'再利用条件の一覧'}</h3>
    <div className="table-wrap"><table><thead><tr><th>{en?'No. / holding':'管理番号／保有'}</th><th>{en?'Decision / quantity':'結論／数量'}</th><th>{en?'Evidence period':'根拠期間'}</th><th>{en?'State':'状態'}</th><th>{en?'Action':'操作'}</th></tr></thead><tbody>{items.length?items.map(item=><tr key={item.id}><td>{item.managementCode}<small>{holdings.find(h=>h.id===item.licenseId)?.managementCode??item.licenseId}</small></td><td>{item.decision} / {item.assessedQuantity}<small>{item.earliestReuseDate||'—'}</small></td><td>{item.evidenceValidFrom||'—'} – {item.evidenceValidTo||'—'}</td><td>{item.verificationStatus==='confirmed'?(en?'Confirmed':'確認済み'):(en?'Needs review':'要確認')} / {item.recordStatus}</td><td><button className="secondary small-button" onClick={()=>edit(item)}>{en?'Edit':'編集'}</button></td></tr>):<tr><td colSpan={5}>{en?'No assessments yet. Reusable quantities remain undetermined.':'審査記録はありません。再利用可能数量は未判定です。'}</td></tr>}</tbody></table></div>
  </div>;
}
