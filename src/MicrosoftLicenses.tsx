import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Boxes, Calculator, Pencil, Save } from 'lucide-react';
import type { Locale } from './shared/i18n';
import type { MicrosoftOverviewItem, MicrosoftProfile, MicrosoftProfileInput } from './shared/microsoft';
import { OsSamplePicker } from './OsSamplePicker';
import { profileSample, type OsSampleKind } from './shared/osSamples';
import { PaginatedList } from './Pagination';
import { VendorContractSummary } from './VendorContractSummary';
import { findFieldByLabels, labelIsRequired, syncDomRequired, withRequiredControl } from './RequiredControl';

type HTMLSelectElement = Element & { focus(): void; value: string };

const tr = (locale: Locale, ja: string, en: string) => locale === 'en' ? en : ja;
const categories: Record<string, [string, string]> = {
  all: ['すべて', 'All'], client_os: ['Windows クライアント', 'Windows client'], server_os: ['Windows Server OS', 'Windows Server OS'],
  office_perpetual: ['Office 永続版／LTSC', 'Perpetual Office / LTSC'], microsoft_365: ['Microsoft 365 / Office 365', 'Microsoft 365 / Office 365'],
  server_product: ['サーバー製品', 'Server products'], sql_server: ['SQL Server', 'SQL Server'], other: ['カスタム製品', 'Custom products'], unclassified: ['未分類', 'Unclassified'],
};
const families: Record<string, [string, string]> = {
  windows_client: ['Windows client', 'Windows client'], office_ltsc: ['Office LTSC', 'Office LTSC'], microsoft_365: ['Microsoft 365 / Office 365', 'Microsoft 365 / Office 365'],
  windows_server: ['Windows Server', 'Windows Server'], sql_server: ['SQL Server', 'SQL Server'], exchange_server: ['Exchange Server', 'Exchange Server'],
  sharepoint_server: ['SharePoint Server', 'SharePoint Server'], system_center: ['System Center', 'System Center'], project: ['Project', 'Project'], visio: ['Visio', 'Visio'], custom: ['カスタム', 'Custom'],
};
const models: Record<string, [string, string]> = {
  per_core: ['コア単位', 'Per Core'], server_plus_cal: ['Server + CAL', 'Server + CAL'], user_cal: ['User CAL', 'User CAL'], device_cal: ['Device CAL', 'Device CAL'],
  per_user_subscription: ['ユーザーサブスクリプション', 'Per-user subscription'], per_device: ['デバイス単位', 'Per device'], per_server: ['サーバー単位', 'Per server'], other: ['その他', 'Other'], unknown: ['未確認', 'Needs review'],
};
const enumLabels:Record<string,[string,string]>={core:['コア','Core'],server:['サーバー','Server'],user:['ユーザー','User'],device:['端末','Device'],tenant:['テナント','Tenant'],other:['その他','Other'],not_applicable:['該当なし','Not applicable'],unknown:['未確認','Needs review'],oem_bound:['OEM紐付け','OEM-bound'],volume:['ボリューム','Volume'],retail:['リテール','Retail'],active:['有効','Active'],inactive:['無効','Inactive'],confirmed:['確認済み','Confirmed'],none:['依存なし','No dependency'],base_cal:['Base CAL','Base CAL'],additive_cal:['追加CAL','Additive CAL'],perpetual:['永続','Perpetual'],subscription:['サブスクリプション','Subscription'],license:['ライセンス','License'],'2core_pack':['2コアパック','2-core pack']};
const emptyProfile: MicrosoftProfileInput = {
  licenseId: '', productCategory: 'other', productFamily: 'custom', licenseModel: 'unknown', assignmentScope: 'unknown', microsoft365Plan: '',
  transferRestriction: 'unknown', softwareAssurance: 'unknown', virtualizationRights: 'unknown', requirementQuantity: null, requirementUnit: null,
  requirementStatus: 'needs_review', calDependency: 'unknown', dependencyNotes: '', conditionNotes: '', managerName: 'デモ利用者',
};

const microsoftRequiredLabels = new Set(['Microsoft holding','Product category','Product family','License model','Assignment scope','Acquisition / transfer condition','Software Assurance','Virtualization rights','CAL dependency','Requirement status','Manager','Microsoft保有台帳','製品カテゴリ','製品群','ライセンスモデル','割当単位','取得・移管条件','仮想化権','CAL依存','確認状態','担当者']);
Object.assign(emptyProfile,{productCategory:'',productFamily:''});
let microsoftSyncQueued = false;
function scheduleMicrosoftConditionalRequired() {
  if (microsoftSyncQueued || typeof document === 'undefined') return;
  microsoftSyncQueued = true;
  queueMicrotask(() => {
    microsoftSyncQueued = false;
    const root = document.querySelector('.microsoft-form');
    const status = findFieldByLabels(root, ['Requirement status','必要数の確認状態'])?.querySelector('select') as HTMLSelectElement | null;
    syncDomRequired(findFieldByLabels(root, ['Exact Microsoft 365 / Office 365 plan','正確なMicrosoft 365 / Office 365プラン']), true);
    syncDomRequired(findFieldByLabels(root, ['Required quantity (verified only)','必要数量（確認済みのみ）']), status?.value === 'confirmed');
    syncDomRequired(findFieldByLabels(root, ['Requirement unit','必要単位']), status?.value === 'confirmed');
  });
}
function Field({ label, error, help, children }: { label: string; error?: string; help?: string; children: ReactNode }) {
  const required = labelIsRequired(label) || microsoftRequiredLabels.has(label);
  scheduleMicrosoftConditionalRequired();
  const placeholderLabel=typeof document!=='undefined'&&document.documentElement.lang==='ja'?'選択してください':'Select';
  return <label className={`aws-field ${required ? 'required-field' : ''}`} data-required={required || undefined}><span>{label}{required && !labelIsRequired(label) ? ' *' : ''}</span>{withRequiredControl(children, required, ['', 'unknown'],placeholderLabel)}{help && <small>{help}</small>}{error && <b role="alert">{error}</b>}</label>;
}
const numberText = (value: number | null, locale: Locale) => value === null ? tr(locale, '未算定', 'Not calculated') : new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'ja-JP').format(value);
const reasonText = (locale: Locale, reason: string) => ({
  normalized_holding_unconfirmed: tr(locale, '正規化保有数は未確認です。購入パック数を0として扱いません。', 'Normalized holding is unconfirmed; purchased packs are not treated as zero.'),
  requirement_unconfirmed: tr(locale, '必要数量または適用条件は未確認です。', 'Required quantity or applicable conditions are unconfirmed.'),
  unit_mismatch: tr(locale, '保有と必要数の単位が異なるため、自動変換・合算しません。', 'Holding and requirement units differ; no automatic conversion or addition.'),
  assignment_not_implemented: tr(locale, 'この分類の汎用割当計算は未実装です。', 'General assignment calculation is not implemented for this category.'),
}[reason] ?? reason);

export function MicrosoftLicenses({ locale, onOpenLicense, onOpenSql, onOpenAzure }: { locale: Locale; onOpenLicense: (id: string) => void; onOpenSql: () => void; onOpenAzure: () => void }) {
  const [items, setItems] = useState<MicrosoftOverviewItem[]>([]);
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [form, setForm] = useState<MicrosoftProfileInput>(emptyProfile);
  const [editing, setEditing] = useState<MicrosoftProfile | null>(null);
  const [category, setCategory] = useState('all');
  const [family, setFamily] = useState('all');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [osSampleOpen, setOsSampleOpen] = useState(false);
  const osSampleTrigger = useRef<HTMLButtonElement>(null);
  const idempotency = useRef(crypto.randomUUID());

  const load = async () => {
    const response = await fetch('/api/microsoft/overview');
    const data: any = await response.json();
    if (!response.ok) throw new Error(data.error?.message ?? 'load failed');
    setItems(data.items); setSummary(data.summary);
  };
  useEffect(() => { load().catch(() => setMessage(tr(locale, 'Microsoft 製品台帳を読み込めませんでした。', 'Could not load the Microsoft overview.'))); }, []);
  const filtered = useMemo(() => items.filter((item) => {
    const displayFamily = item.profile?.productFamily ?? (item.displayCategory === 'sql_server' ? 'sql_server' : '');
    return (category === 'all' || item.displayCategory === category) && (family === 'all' || displayFamily === family);
  }), [items, category, family]);
  const set = (name: keyof MicrosoftProfileInput, value: unknown) => {
    setForm((old) => ({ ...old, [name]: value })); setErrors((old) => ({ ...old, [name]: '' }));
  };
  const reset = () => { setEditing(null); setForm(emptyProfile); setErrors({}); idempotency.current = crypto.randomUUID(); };
  const edit = (item: MicrosoftOverviewItem) => {
    if (item.profile) { setEditing(item.profile); setForm({ ...item.profile }); }
    else setForm({ ...emptyProfile, licenseId: item.license.id, productCategory: item.displayCategory === 'sql_server' ? 'sql_server' : 'other', productFamily: item.displayCategory === 'sql_server' ? 'sql_server' : 'custom', licenseModel: item.displayCategory === 'sql_server' ? 'per_core' : 'unknown', assignmentScope: item.displayCategory === 'sql_server' ? 'core' : 'unknown' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const save = async () => {
    setBusy(true); setErrors({});
    try {
      const response = await fetch(editing ? `/api/microsoft/profiles/${editing.id}` : '/api/microsoft/profiles', {
        method: editing ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json', ...(editing ? { 'If-Match': `"${editing.version}"` } : { 'Idempotency-Key': idempotency.current }) }, body: JSON.stringify(form),
      });
      const data: any = await response.json();
      if (!response.ok) { setErrors(data.error?.fields ?? {}); throw new Error(data.error?.message ?? 'save failed'); }
      reset(); await load(); setMessage(tr(locale, 'Microsoft分類情報を保存しました。元の保有台帳は書き換えていません。', 'Microsoft classification saved. The original holding was not rewritten.'));
    } catch (error) { setMessage(String((error as Error).message)); } finally { setBusy(false); }
  };
  const label = (map: Record<string, [string, string]>, key: string) => { const pair = map[key] ?? [key, key]; return tr(locale, pair[0], pair[1]); };
  const enumLabel=(key:string)=>{const pair=enumLabels[key];return pair?tr(locale,pair[0],pair[1]):tr(locale,'要確認（未対応の値）','Needs review (unsupported value)');};
  const formEnumLabel=(key:string)=>key==='unknown'?tr(locale,'選択してください','Select'):enumLabel(key);
  const closeOsSample = () => {
    setOsSampleOpen(false);
    queueMicrotask(() => osSampleTrigger.current?.focus());
  };
  const applyOsSample = (kind: OsSampleKind) => {
    setForm((current) => profileSample(kind, current));
    setErrors({});
    setMessage(tr(locale, 'OS分類のダミー入力を反映しました。保存はしていません。', 'Filled the dummy OS classification. Nothing was saved.'));
    setOsSampleOpen(false);
    queueMicrotask(() => document.querySelector<HTMLElement>('.microsoft-form select')?.focus());
  };

  return <section className="microsoft-page">
    <div className="notice microsoft-count-definition" role="note"><strong>{tr(locale, 'この下の分類カードは購入数量ではなく、分類プロファイルを保存した保有契約の件数です。', 'The classification cards below count holdings with a saved profile, not purchased seats.')}</strong> {tr(locale, '製品名が Microsoft 365 でも自動分類はしません。確認済み保有数と実ユーザー割当は別管理です。', 'A Microsoft 365 product name is not auto-classified. Confirmed holdings and actual user assignments remain separate.')}</div>
    <div className="context-link"><span>{tr(locale, 'Azure はクラウド資産へ移動しました。SQLライセンス参照は維持されます。', 'Azure is now under Cloud assets. SQL license references are preserved.')}</span><button className="secondary small-button" onClick={onOpenAzure}>{tr(locale, 'Azure を開く', 'Open Azure')}</button></div>
    <div className="page-heading"><div><p className="eyebrow">Microsoft license overview</p><h1>{tr(locale, 'Microsoft製品 統合管理', 'Microsoft product overview')}</h1><p>{tr(locale, '既存の保有台帳を参照し、製品分類と確認条件だけを追加管理します。', 'References existing holdings and adds only classification and condition metadata.')}</p></div><button className="secondary icon-button" onClick={onOpenSql}><Calculator aria-hidden="true" />{tr(locale, '既存SQL Server試算', 'Existing SQL Server estimator')}</button></div>
    <VendorContractSummary vendor="microsoft" locale={locale} onOpenLicense={onOpenLicense} />
    <div className="warning"><strong>{tr(locale, '全製品の自動最適化ではありません。', 'This is not automatic optimization for every product.')}</strong> {tr(locale, '自動の必要数・不足計算は既存の SQL Server 2025 Standard 物理コア方式だけです。Windows Server最低コア、CAL、OEM、SA、仮想化、M365構成権など未確認条件は未算定にします。', 'Automated requirement/shortfall calculations remain limited to the existing SQL Server 2025 Standard physical-core scenario. Unverified Windows Server minimums, CALs, OEM, SA, virtualization, and M365 component rights remain undetermined.')}</div>
    <div className="microsoft-summary-heading"><h2>{tr(locale, '分類済み保有契約件数', 'Classified holding contracts')}</h2><p>{tr(locale, '各カードの数値は契約レコード数です。購入数量・確認済み保有数量・消費数量ではありません。', 'Each card shows a number of contract records, not purchased, confirmed holding, or consumed quantities.')}</p></div>
    <div className="metric-grid microsoft-summary">{Object.keys(categories).filter((key) => key !== 'all').map((key) => <button key={key} className={`card summary-card ${category === key ? 'selected' : ''} ${key === 'unclassified' && (summary[key] ?? 0) > 0 ? 'attention' : ''}`} onClick={() => { setCategory(key); setFamily('all'); }}><span>{label(categories, key)}</span><strong>{summary[key] ?? 0}</strong><small>{tr(locale, '分類済み保有契約', 'classified contracts')}</small>{key === 'unclassified' && (summary[key] ?? 0) > 0 && <small>{tr(locale, '選択して分類登録へ', 'Select to classify')}</small>}</button>)}</div>
    {(summary.unclassified ?? 0) > 0 && <div className="warning microsoft-unclassified-guide" role="status"><div><strong>{tr(locale, `未分類の保有契約が${summary.unclassified}件あります。`, `${summary.unclassified} holding contract(s) are unclassified.`)}</strong><p>{tr(locale, '購入情報を推測せず、対象行の「分類登録」で正確な製品・プラン・割当単位を確認してください。', 'Do not infer purchase details. Use Classify on the target row to confirm the exact product, plan, and assignment scope.')}</p></div><button type="button" className="secondary" onClick={() => { setCategory('unclassified'); setFamily('all'); queueMicrotask(() => document.querySelector<HTMLSelectElement>('.microsoft-category-filter')?.focus()); }}>{tr(locale, '未分類を表示', 'Show unclassified')}</button></div>}
    <div className="card"><div className="form-card-heading"><h2><Boxes aria-hidden="true" />{editing ? tr(locale, '分類条件を編集', 'Edit classification conditions') : tr(locale, '分類条件を登録', 'Register classification conditions')}</h2><button ref={osSampleTrigger} type="button" className="secondary" aria-haspopup="dialog" aria-expanded={osSampleOpen} onClick={() => setOsSampleOpen(true)}>{tr(locale, 'OS・Office分類サンプル', 'OS / Office classification samples')}</button></div><p className="section-help">{tr(locale, '製品名・版・エディション・契約形態・購入数量は元の保有台帳を参照し、この画面では上書きしません。', 'Product, version, edition, contract, and purchase quantity remain in the original holding and are not overwritten here.')}</p>
      {osSampleOpen && <OsSamplePicker locale={locale} context="profile" onApply={applyOsSample} onCancel={closeOsSample} />}
      <div className="grid microsoft-form">
        <Field label={tr(locale, 'Microsoft保有台帳', 'Microsoft holding')} error={errors.licenseId}><select value={form.licenseId} onChange={(event) => set('licenseId', event.target.value)} disabled={!!editing}><option value="">{tr(locale, '選択してください', 'Select')}</option>{items.map((item) => <option key={item.license.id} value={item.license.id}>{item.license.managementCode} / {item.license.productName} {item.license.productVersion} {item.license.editionPlan}</option>)}</select></Field>
        <Field label={tr(locale, '製品カテゴリ', 'Product category')} error={errors.productCategory}><select value={form.productCategory} onChange={(event) => { const value = event.target.value as MicrosoftProfileInput['productCategory']; setForm((old) => ({ ...old, productCategory: value, productFamily: value === 'client_os' ? 'windows_client' : value === 'server_os' ? 'windows_server' : value === 'office_perpetual' ? 'office_ltsc' : value === 'microsoft_365' ? 'microsoft_365' : value === 'sql_server' ? 'sql_server' : 'custom', microsoft365Plan: value === 'microsoft_365' ? old.microsoft365Plan : '' })); }}>{Object.keys(categories).filter((key) => !['all', 'unclassified'].includes(key)).map((key) => <option key={key} value={key}>{label(categories, key)}</option>)}</select></Field>
        <Field label={tr(locale, '製品群', 'Product family')} error={errors.productFamily}><select value={form.productFamily} onChange={(event) => set('productFamily', event.target.value)}>{Object.keys(families).map((key) => <option key={key} value={key}>{label(families, key)}</option>)}</select></Field>
        <Field label={tr(locale, 'ライセンスモデル', 'License model')} error={errors.licenseModel}><select value={form.licenseModel} onChange={(event) => set('licenseModel', event.target.value)}>{Object.keys(models).map((key) => <option key={key} value={key}>{key==='unknown'?tr(locale,'選択してください','Select'):label(models, key)}</option>)}</select></Field>
        <Field label={tr(locale, '割当単位', 'Assignment scope')} error={errors.assignmentScope} help={tr(locale, 'CALを同時接続数に置き換えません。User CALとDevice CALは別管理です。', 'CALs are not concurrent connections. User and Device CALs remain separate.')}><select value={form.assignmentScope} onChange={(event) => set('assignmentScope', event.target.value)}>{['core', 'server', 'user', 'device', 'tenant', 'not_applicable', 'unknown'].map((value) => <option key={value} value={value}>{formEnumLabel(value)}</option>)}</select></Field>
        {form.productCategory === 'microsoft_365' && <Field label={tr(locale, '正確なMicrosoft 365 / Office 365プラン', 'Exact Microsoft 365 / Office 365 plan')} error={errors.microsoft365Plan}><input value={form.microsoft365Plan ?? ''} onChange={(event) => set('microsoft365Plan', event.target.value)} /></Field>}
        <Field label={tr(locale, '取得・移管条件', 'Acquisition / transfer condition')} error={errors.transferRestriction}><select value={form.transferRestriction} onChange={(event) => set('transferRestriction', event.target.value)}>{['oem_bound', 'volume', 'retail', 'not_applicable', 'unknown'].map((value) => <option key={value} value={value}>{formEnumLabel(value)}</option>)}</select></Field>
        <Field label="Software Assurance" error={errors.softwareAssurance}><select value={form.softwareAssurance} onChange={(event) => set('softwareAssurance', event.target.value)}>{['active', 'inactive', 'not_applicable', 'unknown'].map((value) => <option key={value} value={value}>{formEnumLabel(value)}</option>)}</select></Field>
        <Field label={tr(locale, '仮想化権利', 'Virtualization rights')} error={errors.virtualizationRights}><select value={form.virtualizationRights} onChange={(event) => set('virtualizationRights', event.target.value)}>{['confirmed', 'not_applicable', 'unknown'].map((value) => <option key={value} value={value}>{formEnumLabel(value)}</option>)}</select></Field>
        <Field label={tr(locale, 'CAL依存', 'CAL dependency')} error={errors.calDependency} help={tr(locale, 'Exchange Enterprise CALやRDS CALなどの追加CALはBase CALと別レコードで保持します。', 'Additive CALs such as Exchange Enterprise or RDS CAL remain separate from their base CAL.')}><select value={form.calDependency} onChange={(event) => set('calDependency', event.target.value)}>{['none', 'base_cal', 'additive_cal', 'unknown'].map((value) => <option key={value} value={value}>{formEnumLabel(value)}</option>)}</select></Field>
        <Field label={tr(locale, 'CAL依存メモ', 'CAL dependency note')}><input value={form.dependencyNotes ?? ''} onChange={(event) => set('dependencyNotes', event.target.value)} /></Field>
        <Field label={tr(locale, '必要数の確認状態', 'Requirement status')} error={errors.requirementStatus}><select value={form.requirementStatus} onChange={(event) => set('requirementStatus', event.target.value)}><option value="needs_review">{tr(locale, '要確認', 'Needs review')}</option><option value="confirmed">{tr(locale, '確認済み', 'Confirmed')}</option></select></Field>
        <Field label={tr(locale, '必要数量（確認値のみ）', 'Required quantity (verified only)')} error={errors.requirementQuantity}><input type="number" min="1" step="1" value={form.requirementQuantity ?? ''} onChange={(event) => set('requirementQuantity', event.target.value === '' ? null : Number(event.target.value))} /></Field>
        <Field label={tr(locale, '必要数の単位', 'Requirement unit')} error={errors.requirementUnit} help={tr(locale, '保有台帳の計算単位と一致しない場合は、自動変換・合算しません。', 'No automatic conversion or addition is performed when this differs from the holding calculation unit.')}><select value={form.requirementUnit ?? ''} onChange={(event) => set('requirementUnit', event.target.value || null)}><option value="">{tr(locale, '未入力', 'Not entered')}</option>{['core', 'user', 'device', 'server', 'other'].map((value) => <option key={value} value={value}>{enumLabel(value)}</option>)}</select></Field>
        <Field label={tr(locale, '未確認条件・根拠メモ', 'Unverified conditions / evidence notes')}><textarea value={form.conditionNotes ?? ''} onChange={(event) => set('conditionNotes', event.target.value)} /></Field>
      </div><div className="actions"><button className="ghost" onClick={reset}>{tr(locale, '取消', 'Cancel')}</button><button className="primary icon-button" disabled={busy} onClick={save}><Save aria-hidden="true" />{tr(locale, '分類情報を保存', 'Save classification')}</button></div>
    </div>
    {message && <div className="notice" role="status">{message}</div>}
    <div className="card microsoft-ledger-card"><div className="microsoft-quantity-legend" role="note"><div><strong>{tr(locale, '購入数量', 'Purchased quantity')}</strong><span>{tr(locale, '注文・契約に記録した元数量と購入単位', 'Original quantity and purchase unit from the order or contract')}</span></div><div><strong>{tr(locale, '確認済み保有数量', 'Confirmed holding quantity')}</strong><span>{tr(locale, '根拠に基づき同一算定単位へ正規化できた数量', 'Quantity normalized to the calculation unit from verified evidence')}</span></div><div><strong>{tr(locale, '記録済み消費数量', 'Recorded consumption')}</strong><span>{tr(locale, '実装済み割当台帳の数量だけ。M365実ユーザー割当は未実装', 'Only implemented assignment ledgers; M365 named-user assignment is not implemented')}</span></div><div><strong>{tr(locale, '未算定', 'Not calculated')}</strong><span>{tr(locale, '0ではありません。換算・必要数・割当の根拠が未確認です', 'Not zero; conversion, requirement, or assignment evidence is unconfirmed')}</span></div></div><div className="aws-filter"><select className="microsoft-category-filter" aria-label={tr(locale, 'カテゴリで絞り込み', 'Filter by category')} value={category} onChange={(event) => setCategory(event.target.value)}>{Object.keys(categories).map((key) => <option key={key} value={key}>{label(categories, key)}</option>)}</select><select aria-label={tr(locale, '製品群で絞り込み', 'Filter by product family')} value={family} onChange={(event) => setFamily(event.target.value)}><option value="all">{tr(locale, 'すべての製品群', 'All product families')}</option>{Object.keys(families).map((key) => <option key={key} value={key}>{label(families, key)}</option>)}</select></div>
      <PaginatedList items={filtered} locale={locale} resetKey={`${category}|${family}`}>{pageItems=><div className="table-wrap"><table className="microsoft-table"><thead><tr><th>{tr(locale, '製品・契約', 'Product / contract')}</th><th>{tr(locale, '分類・モデル', 'Category / model')}</th><th>{tr(locale, '購入と正規化保有', 'Purchased / normalized')}</th><th>{tr(locale, '割当', 'Assigned')}</th><th>{tr(locale, '必要／不足', 'Required / shortfall')}</th><th>{tr(locale, '確認状態', 'Conditions')}</th><th>{tr(locale, '操作', 'Actions')}</th></tr></thead><tbody>{pageItems.length ? pageItems.map((item) => <tr key={item.license.id}><td><button className="link" onClick={() => onOpenLicense(item.license.id)}>{item.license.managementCode}</button><strong>{item.license.productName} {item.license.productVersion}</strong><small>{item.license.editionPlan || tr(locale, 'エディション未入力', 'Edition not entered')} / {enumLabel(item.license.contractType)}</small></td><td>{label(categories, item.displayCategory)}<small>{item.profile ? `${label(families, item.profile.productFamily)} / ${label(models, item.profile.licenseModel)}` : tr(locale, '分類プロファイル未保存', 'Classification profile not saved')}</small></td><td>{item.metrics.purchasedQuantity} {enumLabel(item.metrics.purchaseUnit)}<small>{tr(locale, '正規化', 'Normalized')}: {numberText(item.metrics.normalizedHolding, locale)} {enumLabel(item.metrics.calculationUnit)}</small></td><td>{numberText(item.metrics.effectiveAllocated, locale)}<small>{item.displayCategory === 'sql_server' ? tr(locale, '既存SQL割当のみ', 'Existing SQL allocations only') : tr(locale, '汎用割当は今回未実装', 'General assignment not implemented')}</small></td><td>{tr(locale, '必要', 'Required')}: {numberText(item.metrics.requiredQuantity, locale)} {item.metrics.requiredUnit?enumLabel(item.metrics.requiredUnit):tr(locale,'単位未入力','Unit not entered')}<small>{tr(locale, '保有不足', 'Holding shortfall')}: {numberText(item.metrics.holdingShortfall, locale)}</small><small>{tr(locale, '割当不足', 'Allocation shortfall')}: {numberText(item.metrics.allocationShortfall, locale)}</small></td><td><span className={`badge ${item.metrics.definitive ? 'confirmed' : 'needs_review'}`}>{item.metrics.definitive ? tr(locale, '算定済み', 'Calculated') : tr(locale, '未算定', 'Not calculated')}</span>{item.metrics.reasons.slice(0, 2).map((reason) => <small key={reason}>{reasonText(locale, reason)}</small>)}</td><td><button className="secondary small-button icon-button" onClick={() => edit(item)}><Pencil aria-hidden="true" />{item.profile ? tr(locale, '分類編集', 'Edit profile') : tr(locale, '分類登録', 'Classify')}</button>{item.displayCategory === 'sql_server' && <button className="ghost small-button" onClick={onOpenSql}>{tr(locale, 'SQL試算', 'SQL estimator')}</button>}</td></tr>) : <tr><td colSpan={7}>{tr(locale, '該当するMicrosoft保有台帳はありません。', 'No matching Microsoft holdings.')}</td></tr>}</tbody></table></div>}</PaginatedList>
    </div>
  </section>;
}
