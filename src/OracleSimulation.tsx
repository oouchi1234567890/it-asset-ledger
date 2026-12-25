import { createContext, useContext, useMemo, useState } from 'react';
import type { FieldErrors, LicenseRecord } from './shared/license';
import { isOracleDatabase, type OracleSimulationResult } from './shared/oracle';
import { CpuTopologyInput, createCpuTopology, emptyCpuTopology, topologyToCores, type CpuTopologyValue } from './CpuTopologyInput';
import { BookOpen, Calculator, RotateCcw } from 'lucide-react';
import { useRequiredFieldScope, withRequiredControl } from './RequiredControl';
import { oracleComparisonBlankPriceFields } from './shared/officialSamples';
import { VendorContractSummary } from './VendorContractSummary';

type Translate = (key: string, values?: Record<string, string | number>) => string;
type FormState = {
  edition: '' | 'EE' | 'SE2'; environment: string; topology: CpuTopologyValue; installedSockets: string; maxCapableSockets: string;
  cpuThreadsPerInstance: string; nupCount: string; cpuModel: string; coreFactor: string; factorSource: string;
  factorVersion: string; factorEvidence: string; factorApplicabilityConfirmed: boolean; se2McmConfirmed: boolean;
  se2ThreadConditionConfirmed: boolean; processorPoolId: string; nupPoolId: string; processorMetricConfirmed: boolean;
  nupMetricConfirmed: boolean; asOf: string; processorUnitPrice: string; processorSupport: string; processorCurrency: string;
  processorTax: string; processorPeriod: string; processorExpiry: string; nupUnitPrice: string; nupSupport: string;
  nupCurrency: string; nupTax: string; nupPeriod: string; nupExpiry: string; priceConditionsConfirmed: boolean;
};

const initial = (): FormState => ({
  edition: '', environment: '', topology: emptyCpuTopology(), installedSockets: '', maxCapableSockets: '', cpuThreadsPerInstance: '',
  nupCount: '', cpuModel: '', coreFactor: '', factorSource: '',
  factorVersion: '', factorEvidence: '', factorApplicabilityConfirmed: false,
  se2McmConfirmed: false, se2ThreadConditionConfirmed: false, processorPoolId: '', nupPoolId: '', processorMetricConfirmed: false,
  nupMetricConfirmed: false, asOf: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(new Date()),
  processorUnitPrice: '', processorSupport: '', processorCurrency: '', processorTax: '', processorPeriod: '', processorExpiry: '',
  nupUnitPrice: '', nupSupport: '', nupCurrency: '', nupTax: '', nupPeriod: '', nupExpiry: '', priceConditionsConfirmed: false,
});

const sample = (): FormState => ({
  ...initial(), edition:'EE', environment:'physical', topology:createCpuTopology(2,4), nupCount:'120', cpuModel:'Demo CPU', coreFactor:'0.5', factorSource:'Oracle Processor Core Factor Table', factorVersion:'DEMO-2026-01-28', factorEvidence:'DEMO-EVIDENCE (not verified for any real contract)', ...oracleComparisonBlankPriceFields,
});

const RequiredPlaceholderContext=createContext('Select');

function Input({ label, error, hint, requirement = 'optional', fieldId, children }: { label: string; error?: string; hint?: string; requirement?: 'quantity' | 'price' | 'conditional' | 'optional' | 'ledger'; fieldId?: string; children: React.ReactNode }) {
  const requiredPlaceholder=useContext(RequiredPlaceholderContext);
  const requirementLabels = { quantity: '数量試算に必須 / Required', price: '価格比較に必須 / Price required', conditional: '条件付き必須 / Conditional', optional: '任意 / Optional', ledger: '台帳から選択 / Ledger' } as const;
  const required = ['quantity','price','conditional'].includes(requirement);
  return <div className={`field ${required?'required-field':''}`} data-required={required||undefined} id={fieldId}><label>{label}{required?' *':''} <span className={`requirement-badge requirement-${requirement}`}>{requirementLabels[requirement]}</span></label>{withRequiredControl(children,required,[''],requiredPlaceholder)}{hint && <p className="hint">{hint}</p>}{error && <p className="field-error" role="alert">{error}</p>}</div>;
}

export function OracleSimulation({ items, tr, locale, onRegister, onOpenLicense }: { items: LicenseRecord[]; tr: Translate; locale: 'ja' | 'en'; onRegister: () => void; onOpenLicense: (id: string) => void }) {
  useRequiredFieldScope('.oracle-simulation-page', [], ['#oracle-factor .check-row input[type="checkbox"]','#oracle-se2 .check-row input[type="checkbox"]','#oracle-price > .check-row input[type="checkbox"]']);
  const [form, setForm] = useState<FormState>(initial);
  const [result, setResult] = useState<OracleSimulationResult | null>(null);
  const [fingerprint, setFingerprint] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const oracleHoldings = useMemo(() => items.filter(isOracleDatabase), [items]);
  const selectedProcessorHolding = oracleHoldings.find((item) => item.id === form.processorPoolId);
  const selectedNupHolding = oracleHoldings.find((item) => item.id === form.nupPoolId);
  const currentFingerprint = JSON.stringify(form);
  const stale = !!result && fingerprint !== currentFingerprint;
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => { setForm((old) => ({ ...old, [key]: value })); setErrors((old) => ({ ...old, [key]: '' })); };
  const setFactor = <K extends 'cpuModel' | 'coreFactor' | 'factorSource' | 'factorVersion' | 'factorEvidence'>(key: K, value: FormState[K]) => setForm((old) => ({ ...old, [key]: value, factorApplicabilityConfirmed: false }));
  const setPrice = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((old) => ({ ...old, [key]: value, priceConditionsConfirmed: false }));
  const nullable = (value: string) => value.trim() === '' ? null : Number(value);
  const payload = () => ({
    edition: form.edition, environment: form.environment, physicalCoresByCpu: topologyToCores(form.topology),
    installedSockets: nullable(form.installedSockets), maxCapableSockets: nullable(form.maxCapableSockets), cpuThreadsPerInstance: nullable(form.cpuThreadsPerInstance), nupCount: nullable(form.nupCount),
    cpuModel: form.cpuModel, coreFactor: form.coreFactor, factorSource: form.factorSource, factorVersion: form.factorVersion,
    factorApplicabilityConfirmed: form.factorApplicabilityConfirmed, factorEvidence: form.factorEvidence, se2McmConfirmed: form.se2McmConfirmed,
    se2ThreadConditionConfirmed: form.se2ThreadConditionConfirmed, processorPoolId: form.processorPoolId || undefined, nupPoolId: form.nupPoolId || undefined,
    processorMetricConfirmed: form.processorMetricConfirmed, nupMetricConfirmed: form.nupMetricConfirmed, asOf: form.asOf,
    processorPrice: { unitPrice: form.processorUnitPrice, supportAmount: form.processorSupport, currency: form.processorCurrency, taxBasis: form.processorTax, comparisonPeriod: form.processorPeriod, quoteExpires: form.processorExpiry || undefined },
    nupPrice: { unitPrice: form.nupUnitPrice, supportAmount: form.nupSupport, currency: form.nupCurrency, taxBasis: form.nupTax, comparisonPeriod: form.nupPeriod, quoteExpires: form.nupExpiry || undefined },
    priceConditionsConfirmed: form.priceConditionsConfirmed,
  });
  async function run() {
    if (busy) return;
    setBusy(true); setMessage(''); setErrors({});
    const requested = currentFingerprint;
    try {
      const response = await fetch('/api/simulations/oracle', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload()) });
      const data = await response.json() as { result?: OracleSimulationResult; readOnly?: boolean; mutated?: boolean; error?: { message?: string; fields?: FieldErrors } };
      if (!response.ok || !data.result || data.readOnly !== true || data.mutated !== false) { setErrors(data.error?.fields ?? {}); setMessage(data.error?.message ?? tr('Oracle試算に失敗しました。')); return; }
      setResult(data.result); setFingerprint(requested); setMessage(tr('Oracle比較試算が完了しました。台帳は変更していません。'));
    } catch { setMessage(tr('Oracle試算APIへ接続できません。台帳は変更していません。')); }
    finally { setBusy(false); }
  }
  const fmt = (value: number | null) => value === null ? tr('未算定') : new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'ja-JP').format(value);
  const money = (value: string | null, currency: string) => value === null ? tr('未算定') : `${currency} ${value}`;
  const comparisonLabel: Record<OracleSimulationResult['comparison'], string> = { processor_lower: 'Processor方式が安価', nup_lower: 'NUP方式が安価', equal: '同額', indeterminate: '比較保留' };
  const cpuValues = topologyToCores(form.topology);
  const inputGaps = [
    ...(!form.edition ? [{ id: 'oracle-edition', label: tr('Edition') }] : []),
    ...(!form.environment ? [{ id: 'oracle-environment', label: tr('環境区分') }] : []),
    ...(cpuValues.length === 0 || cpuValues.some((value) => !Number.isSafeInteger(value) || value < 1) ? [{ id: 'oracle-cpu', label: tr('CPU数と物理コア数') }] : []),
    ...(form.edition === 'EE' ? [
      ...(!form.cpuModel.trim() ? [{ id: 'oracle-factor', label: tr('CPUモデル') }] : []),
      ...(!form.coreFactor.trim() || !form.factorSource.trim() || !form.factorVersion.trim() || !form.factorEvidence.trim() ? [{ id: 'oracle-factor', label: tr('コア係数の値・出典・版・適用根拠') }] : []),
      ...(!form.factorApplicabilityConfirmed ? [{ id: 'oracle-factor', label: tr('コア係数の適用確認') }] : []),
    ] : form.edition === 'SE2' ? [
      ...(!form.installedSockets || !form.maxCapableSockets || !form.cpuThreadsPerInstance ? [{ id: 'oracle-se2', label: tr('SE2のソケット数とCPUスレッド数') }] : []),
      ...(!form.se2McmConfirmed || !form.se2ThreadConditionConfirmed ? [{ id: 'oracle-se2', label: tr('SE2条件の確認') }] : []),
    ] : []),
    ...(form.nupCount.trim() === '' ? [{ id: 'oracle-nup', label: tr('NUP対象利用者・端末数') }] : []),
    ...([form.processorUnitPrice, form.processorSupport, form.processorCurrency, form.processorTax, form.processorPeriod, form.processorExpiry, form.nupUnitPrice, form.nupSupport, form.nupCurrency, form.nupTax, form.nupPeriod, form.nupExpiry].some((value) => !value.trim()) ? [{ id: 'oracle-price', label: tr('両方式の見積価格・通貨・税区分・期間・有効期限') }] : []),
    ...(!form.priceConditionsConfirmed ? [{ id: 'oracle-price', label: tr('価格条件の比較可能確認') }] : []),
  ].filter((item, index, values) => values.findIndex((candidate) => candidate.id === item.id && candidate.label === item.label) === index);
  function focusGap(id: string) { const target = document.getElementById(id); target?.scrollIntoView({ behavior: 'smooth', block: 'center' }); target?.querySelector<HTMLElement>('input,select,textarea,button')?.focus(); }
  return <RequiredPlaceholderContext.Provider value={locale==='en'?'Select':'選択してください'}><section className="oracle-simulation-page">
    <div className="page-heading"><div><p className="eyebrow">{tr('読み取り専用・購入判断の参考')}</p><h1>{tr('Oracle Processor / NUP 比較試算')}</h1><p>{tr('単一のオンプレミス物理サーバーについて、確認済み入力だけで両方式を比較します。登録、割当、発注、契約変更は行いません。')}</p></div><div className="button-row"><button className="secondary icon-button" onClick={() => setForm(sample())}><Calculator aria-hidden="true" />{tr('構成例を入力（価格は空欄）')}</button><button className="ghost icon-button" onClick={() => setForm(initial())}><RotateCcw aria-hidden="true" />{tr('入力をクリア')}</button><button className="secondary icon-button" onClick={onRegister}><BookOpen aria-hidden="true" />{tr('共通台帳へ登録')}</button></div></div>
    <VendorContractSummary vendor="oracle" locale={locale} onOpenLicense={onOpenLicense} />
    <div className="warning oracle-disclaimer"><strong>{tr('契約適合保証ではありません。')}</strong> {tr('一般資料に基づくデモ試算です。実注文書、契約、定義書、販売元確認、社内承認を優先してください。')}</div>
    {message && <div className={message.includes('完了') || message.includes('completed') ? 'notice' : 'warning'} role="status">{message}</div>}
    {inputGaps.length > 0 && <div className="warning input-gaps" role="alert"><strong>{tr('試算または最安判断に必要な未入力・未確認項目')}</strong><ul>{inputGaps.map((gap) => <li key={`${gap.id}-${gap.label}`}><button className="link" onClick={() => focusGap(gap.id)}>{gap.label}</button></li>)}</ul></div>}
    <div className="card"><h2>{tr('1. 構成とライセンス条件')}</h2><div className="grid oracle-grid">
      <Input fieldId="oracle-edition" label={tr('Edition')} requirement="quantity" error={errors.edition}><select value={form.edition} onChange={(e) => setForm((old) => ({ ...old, edition: e.target.value as FormState['edition'], factorApplicabilityConfirmed: false, se2McmConfirmed: false, se2ThreadConditionConfirmed: false }))}><option value="EE">Enterprise Edition</option><option value="SE2">Standard Edition 2</option></select></Input>
      <Input fieldId="oracle-environment" label={tr('環境区分')} requirement="quantity" error={errors.environment}><select value={form.environment} onChange={(e) => setForm((old) => ({ ...old, environment: e.target.value, factorApplicabilityConfirmed: false, se2McmConfirmed: false, se2ThreadConditionConfirmed: false }))}><option value="physical">{tr('単一オンプレミス物理サーバー')}</option><option value="virtual">{tr('仮想化（未対応）')}</option><option value="cloud">{tr('クラウド（未対応）')}</option><option value="rac">RAC（{tr('未対応')}）</option><option value="dr">DR（{tr('未対応')}）</option><option value="options">Options / Pack（{tr('未対応')}）</option><option value="restricted">{tr('制限付き契約（未対応）')}</option></select></Input>
      <div className="cpu-topology-field" id="oracle-cpu"><CpuTopologyInput value={form.topology} onChange={(topology) => { setForm((old) => ({ ...old, topology, factorApplicabilityConfirmed: false, se2McmConfirmed: false, se2ThreadConditionConfirmed: false })); setErrors((old) => ({ ...old, physicalCoresByCpu: '' })); }} tr={tr} error={errors.physicalCoresByCpu} /></div>
      {form.edition === 'EE' ? <div className="conditional-fields" id="oracle-factor">
        <Input label={tr('CPUモデル')} requirement="conditional" error={errors.cpuModel}><input value={form.cpuModel} onChange={(e) => setFactor('cpuModel', e.target.value)} /></Input>
        <Input label={tr('コア係数（Core Factor）')} requirement="conditional" error={errors.coreFactor} hint={tr('コア係数（Core Factor）は、物理コア数からProcessorライセンスの必要数を計算するための倍率です。Oracleの係数表と契約条件で確認してください')}><input value={form.coreFactor} onChange={(e) => setFactor('coreFactor', e.target.value)} inputMode="decimal" /></Input>
        <Input label={tr('コア係数の出典')} requirement="conditional"><input value={form.factorSource} onChange={(e) => setFactor('factorSource', e.target.value)} /></Input>
        <Input label={tr('コア係数資料の版')} requirement="conditional"><input value={form.factorVersion} onChange={(e) => setFactor('factorVersion', e.target.value)} /></Input>
        <Input label={tr('コア係数の適用根拠')} requirement="conditional" error={errors.factorEvidence}><textarea value={form.factorEvidence} onChange={(e) => setFactor('factorEvidence', e.target.value)} /></Input>
        <label className="check-row"><input type="checkbox" checked={form.factorApplicabilityConfirmed} onChange={(e) => set('factorApplicabilityConfirmed', e.target.checked)} />{tr('入力したコア係数が、今回のCPUとライセンス契約で使えることを確認しました')}</label>
      </div> : form.edition === 'SE2' ? <div className="conditional-fields" id="oracle-se2">
        <Input label={tr('実装ソケット数')} requirement="conditional" error={errors.installedSockets}><input type="number" min="1" step="1" value={form.installedSockets} onChange={(e) => setForm((old) => ({ ...old, installedSockets: e.target.value, se2McmConfirmed: false }))} /></Input>
        <Input label={tr('最大搭載可能ソケット数')} requirement="conditional" error={errors.maxCapableSockets}><input type="number" min="1" step="1" value={form.maxCapableSockets} onChange={(e) => setForm((old) => ({ ...old, maxCapableSockets: e.target.value, se2McmConfirmed: false }))} /></Input>
        <Input label={tr('インスタンスあたりCPUスレッド数')} requirement="conditional" error={errors.cpuThreadsPerInstance}><input type="number" min="1" step="1" value={form.cpuThreadsPerInstance} onChange={(e) => setForm((old) => ({ ...old, cpuThreadsPerInstance: e.target.value, se2ThreadConditionConfirmed: false }))} /></Input>
        <div><label className="check-row"><input type="checkbox" checked={form.se2McmConfirmed} onChange={(e) => set('se2McmConfirmed', e.target.checked)} />{tr('MCMとソケット数の扱いを確認した')}</label>{errors.se2McmConfirmed && <p className="field-error" role="alert">{errors.se2McmConfirmed}</p>}</div>
        <label className="check-row"><input type="checkbox" checked={form.se2ThreadConditionConfirmed} onChange={(e) => set('se2ThreadConditionConfirmed', e.target.checked)} />{tr('最大16 CPUスレッド条件を確認した')}</label>
      </div> : null}
      <Input label={tr('基準日')} requirement="quantity" error={errors.asOf}><input type="date" value={form.asOf} onChange={(e) => set('asOf', e.target.value)} /></Input>
    </div></div>
    <div className="card oracle-holdings-card"><h2>{tr('2. 方式別の既存保有')}</h2><p className="section-help">{tr('共通台帳のOracle Database保有を根拠として選びます。指標は台帳から推測せず、この試算で明示確認します。')}</p><div className="oracle-holdings-grid">
      {([
        { key: 'processor', title: 'Processor', poolId: form.processorPoolId, selected: selectedProcessorHolding, confirmed: form.processorMetricConfirmed, poolLabel: tr('Processor保有プール'), confirmation: locale==='en'?'I checked the explicit Processor metric and its evidence class; this does not establish contract compliance.':'明示されたProcessor指標と根拠区分を確認した（契約適合の保証ではありません）', onPoolChange: (value: string) => setForm((old) => ({ ...old, processorPoolId: value, processorMetricConfirmed: false })), onConfirmedChange: (value: boolean) => set('processorMetricConfirmed', value) },
        { key: 'nup', title: 'Named User Plus', poolId: form.nupPoolId, selected: selectedNupHolding, confirmed: form.nupMetricConfirmed, poolLabel: tr('NUP保有プール'), confirmation: locale==='en'?'I checked the explicit NUP metric and its evidence class; this does not establish contract compliance.':'明示されたNUP指標と根拠区分を確認した（契約適合の保証ではありません）', onPoolChange: (value: string) => setForm((old) => ({ ...old, nupPoolId: value, nupMetricConfirmed: false })), onConfirmedChange: (value: boolean) => set('nupMetricConfirmed', value) },
      ] as const).map((method) => {
        const selectionError = method.confirmed && !method.poolId ? tr('保有プールを選択してから指標を確認してください。') : '';
        return <section className="oracle-holding-method" key={method.key} aria-labelledby={`oracle-holding-${method.key}-title`}>
          <h3 className="oracle-holding-method-title" id={`oracle-holding-${method.key}-title`}>{method.title}</h3>
          <Input label={method.poolLabel} requirement="ledger">
            <select value={method.poolId} aria-invalid={selectionError ? true : undefined} onChange={(e) => method.onPoolChange(e.target.value)}>
              <option value="">{tr('使用しない／未確認')}</option>
              {oracleHoldings.filter(item=>item.oracleMetric===method.key&&!!item.oracleMetricBasis).map((item) => <option key={item.id} value={item.id}>{item.managementCode} / {item.oracleMetric?.toUpperCase()} / {item.editionPlan ?? '—'} / {item.calculatedLicenses ?? tr('未算定')} / {item.oracleMetricBasis==='demo_fixture'?'DEMO':locale==='en'?'recorded evidence':'契約根拠の記録'}</option>)}
            </select>
          </Input>
          <dl className="oracle-holding-summary">
            <div><dt>{tr('保有数量')}</dt><dd>{method.selected ? (method.selected.calculatedLicenses === null ? tr('未算定（0ではありません）') : fmt(method.selected.calculatedLicenses)) : tr('未選択')}</dd></div>
            <div><dt>{tr('説明')}</dt><dd>{method.selected ? `${method.selected.managementCode} / ${method.selected.productName} / ${method.selected.editionPlan ?? '—'} / ${method.selected.oracleMetric?.toUpperCase() ?? '指標未登録'}` : tr('保有を選択すると管理番号と製品情報を表示します。')}</dd></div>
            <div><dt>{tr('根拠')}</dt><dd>{method.selected?.evidenceReference || tr('未登録')}</dd></div>
            <div><dt>{locale==='en'?'Evidence class':'根拠区分'}</dt><dd>{method.selected?.oracleMetricBasis==='demo_fixture'?'DEMO':method.selected?.oracleMetricBasis==='contract_recorded'?(locale==='en'?'Recorded contract evidence':'契約根拠の記録'):(locale==='en'?'Unconfirmed':'未確認')}</dd></div>
          </dl>
          <label className="check-row"><input type="checkbox" checked={method.confirmed} onChange={(e) => method.onConfirmedChange(e.target.checked)} />{method.confirmation}</label>
          <div className="oracle-holding-feedback" aria-live="polite">{selectionError && <p className="field-error" role="alert">{selectionError}</p>}</div>
        </section>;
      })}
    </div>{oracleHoldings.length === 0 && <div className="warning">{tr('共通台帳にOracle Database保有はありません。既存保有0としてではなく、保有根拠未選択の試算になります。')}</div>}</div>
    <div className="card" id="oracle-price"><h2>{tr('3. NUP対象数と見積条件')}</h2><p className="section-help">{tr('CPUと現在保有だけでは金額の最安方式を断定できません。NUP対象数と同じ条件の実見積を入力してください。')}</p><div className="oracle-nup-input" id="oracle-nup"><Input label={tr('NUP対象利用者・端末数')} requirement="quantity" hint={tr('空欄は未確認。0とは区別します。')} error={errors.nupCount}><input type="number" min="0" step="1" value={form.nupCount} onChange={(e) => set('nupCount', e.target.value)} /></Input></div><p className="section-help">{tr('空欄と確認済み0円を区別します。PDF記載価格を現在価格として自動利用しません。')}</p><div className="oracle-price-grid">
      <PriceFields title="Processor" prefix="processor" form={form} set={setPrice} tr={tr} errors={errors} />
      <PriceFields title="Named User Plus" prefix="nup" form={form} set={setPrice} tr={tr} errors={errors} />
    </div><label className="check-row"><input type="checkbox" checked={form.priceConditionsConfirmed} onChange={(e) => set('priceConditionsConfirmed', e.target.checked)} />{tr('通貨・税区分・比較期間・support条件が比較可能であることを確認した')}</label><div className="inline-action"><button className="primary icon-button" onClick={run} disabled={busy}><Calculator aria-hidden="true" />{busy ? tr('試算中…') : result ? tr('再計算') : tr('比較試算する')}</button></div></div>
    {result && <div className={`simulation-result ${stale ? 'stale' : ''}`}>
      <div className="card simulation-result-heading"><div><p className="eyebrow">{tr('比較結果')}</p><h2><span className={`badge ${result.comparison === 'indeterminate' ? 'needs_review' : 'confirmed'}`}>{tr(comparisonLabel[result.comparison])}</span></h2></div>{stale && <span className="badge needs_review">{tr('入力変更後・要再計算')}</span>}</div>
      {stale && <div className="warning" role="alert">{tr('入力が変更されています。以下は変更前の試算結果です。再計算してください。')}</div>}
      <div className="card oracle-decision"><div><span>{tr('追加購入総額が安い方式')}</span><strong>{tr(comparisonLabel[result.comparison])}</strong><small>{tr('この比較条件内の追加購入費用です。将来の全体最適や契約適合を保証しません。')}</small></div><div><span>Processor</span><strong>{money(result.processor.totalPrice, result.processor.currency)}</strong><small>{tr('不足')}: {fmt(result.processor.additionalRequired)}</small></div><div><span>Named User Plus</span><strong>{money(result.nup.totalPrice, result.nup.currency)}</strong><small>{tr('不足')}: {fmt(result.nup.additionalRequired)}</small></div><div><span>{tr('差額')}</span><strong>{result.priceDifference === null || result.comparisonCurrency === null ? tr('未算定') : `${result.comparisonCurrency} ${result.priceDifference}`}</strong><small>{tr('同額は差額0として表示します。')}</small></div></div>
      {(() => { const missing = [...new Set([...result.comparisonReasons, ...result.processor.holds, ...result.nup.holds])]; return missing.length > 0 && <div className="warning"><strong>{tr('最安判断に不足している情報')}</strong><ul>{missing.map((reason) => <li key={reason}>{reason}</li>)}</ul></div>; })()}
      <div className="oracle-result-grid">{[result.processor, result.nup].map((scenario) => <div className="card" key={scenario.metric}><h2>{scenario.metric === 'processor' ? 'Processor' : 'Named User Plus'}</h2><dl className="oracle-metrics"><dt>{tr('必要数')}</dt><dd>{fmt(scenario.required)}</dd><dt>{tr('適格な未割当保有')}</dt><dd>{fmt(scenario.eligibleUnallocated)}</dd><dt>{tr('追加購入数')}</dt><dd>{fmt(scenario.additionalRequired)}</dd><dt>{tr('見積総額')}</dt><dd>{money(scenario.totalPrice, scenario.currency)}</dd></dl>{scenario.holds.length > 0 && <div className="warning"><ul>{scenario.holds.map((hold) => <li key={hold}>{hold}</li>)}</ul></div>}{scenario.holdings.length > 0 && <div className="oracle-holding-table"><div className="oracle-holding-head"><span>{tr('保有')}</span><span>{tr('既存割当')}</span><span>{tr('利用可能')}</span></div>{scenario.holdings.map((holding) => <div className="oracle-holding" key={holding.id}><button className="link" onClick={() => onOpenLicense(holding.id)}>{holding.managementCode}</button><span>{fmt(holding.quantity)}</span><span>{fmt(holding.activeAllocated)}</span><span>{fmt(holding.eligibleUnallocated)}</span><small>{holding.eligible ? tr('対象') : `${tr('対象外')}: ${holding.reasons.join(locale === 'en' ? ', ' : '、')}`}</small></div>)}</div>}</div>)}</div>
      <div className="card assumptions"><h2>{tr('計算根拠・制約')}</h2><ul><li>{tr('EE Processorは物理コア合計×確認済みFactorを切り上げます。')}</li><li>{tr('EE NUPは確認済みNUP数と25×必要Processor数の大きい方、SE2 NUPは最低10です。')}</li><li>{tr('Processor保有とNUP保有は相互換算せず、既存割当を差し引きます。')}</li><li>{tr('Oracle向け割当作成は未対応です。この画面は台帳を変更しません。')}</li></ul></div>
    </div>}
  </section></RequiredPlaceholderContext.Provider>;
}

function PriceFields({ title, prefix, form, set, tr, errors }: { title: string; prefix: 'processor' | 'nup'; form: FormState; set: <K extends keyof FormState>(key: K, value: FormState[K]) => void; tr: Translate; errors: FieldErrors }) {
  const key = (suffix: string) => `${prefix}${suffix}` as keyof FormState;
  return <fieldset className="price-panel"><legend>{title}</legend>
    <Input label={tr('単価')} requirement="price" error={errors[`${prefix}UnitPrice`]} hint={tr('空欄は未算定。0は確認済み0円。')}><input inputMode="decimal" value={String(form[key('UnitPrice')])} onChange={(e) => set(key('UnitPrice'), e.target.value as never)} /></Input>
    <Input label={tr('追加support額')} requirement="price" error={errors[`${prefix}SupportAmount`]}><input inputMode="decimal" value={String(form[key('Support')])} onChange={(e) => set(key('Support'), e.target.value as never)} /></Input>
    <Input label={tr('通貨')} requirement="price"><input value={String(form[key('Currency')])} onChange={(e) => set(key('Currency'), e.target.value as never)} /></Input>
    <Input label={tr('税区分')} requirement="price"><select value={String(form[key('Tax')])} onChange={(e) => set(key('Tax'), e.target.value as never)}><option value="tax_excluded">{tr('税別')}</option><option value="tax_included">{tr('税込')}</option></select></Input>
    <Input label={tr('比較期間')} requirement="price"><input value={String(form[key('Period')])} onChange={(e) => set(key('Period'), e.target.value as never)} /></Input>
    <Input label={tr('見積有効期限')} requirement="price" error={errors[`${prefix}QuoteExpires`]}><input type="date" value={String(form[key('Expiry')])} onChange={(e) => set(key('Expiry'), e.target.value as never)} /></Input>
  </fieldset>;
}
