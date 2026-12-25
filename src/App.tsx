import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { determineConversionFactor, type FieldErrors, type LicenseCreateInput, type LicenseRecord } from './shared/license';
import { isSql2025Standard, type AllocationRecord, type ServerMetrics, type ServerRecord } from './shared/assets';
import type { CapacitySimulationResult } from './shared/simulation';
import { buildRenewalEvents, filterRenewalEvents, sortRenewalEvents, todayInTokyo, type RenewalFilter, type RenewalSort } from './shared/renewals';
import type { ContractPeriodSummary, ContractSummaryScope } from './shared/contractSummary';
import { formatJst, formatNumber, htmlLanguage, loadLocale, localizeApiError, localizeFieldErrors, restoreDisplayPhrase, saveLocale, translate, type Locale } from './shared/i18n';
import { AUTH_EVENT, issueForStatus, type AuthIssue } from './authUi';
import { OracleSimulation } from './OracleSimulation';
import { CpuTopologyInput, createCpuTopology, emptyCpuTopology, topologyToCores } from './CpuTopologyInput';
import { Calculator, CalendarClock, Cloud, DatabaseBackup, GanttChart, Laptop, LayoutDashboard, List, Scale, Server, Table2 } from 'lucide-react';
import { RenewalTimeline } from './RenewalTimeline';
import { RenewalContractList } from './RenewalContractList';
import { ContractPeriodCards } from './ContractPeriodCards';
import { AWSInventory } from './AWSInventory';
import { AwsCommitmentTimeline } from './AwsCommitmentTimeline';
import type { AwsCommitment } from './shared/aws';
import { MicrosoftLicenses } from './MicrosoftLicenses';
import { HardwareInventory } from './HardwareInventory';
import { OsSamplePicker } from './OsSamplePicker';
import { holdingSample, type OsSampleKind } from './shared/osSamples';
import { AssetLifecyclePanel } from './AssetLifecyclePanel';
import { AzureLifecycleList } from './AzureLifecycleList';
import { AzureArcSql } from './AzureArcSql';
import { OracleCloud } from './OracleCloud';
import { OverviewHoldings } from './OverviewHoldings';
import { PaginatedList } from './Pagination';
import { ManualConsumptionPanel } from './ManualConsumptionPanel';
import { LicenseBalance } from './LicenseBalance';
import { navigationUrl, readNavigation, type AssetStateFilter, type HardwareKindFilter, type LicenseContractFilter, type View } from './navigation';
import { labelIsRequired, withRequiredControl } from './RequiredControl';

type ApiError = { error?: { code?: string; message?: string; fields?: FieldErrors } };
type ServerWithMetrics = ServerRecord & { metrics: ServerMetrics };
type ServerDetail = ServerWithMetrics & { allocations: Array<AllocationRecord & { license: LicenseRecord | null }> };

const initialForm: LicenseCreateInput = {
  consumptionMode: 'none',
  quantityNormalizationMode: '' as LicenseCreateInput['quantityNormalizationMode'],
  mode: 'draft', manufacturer: '', productName: '', contractType: '' as LicenseCreateInput['contractType'], purchaseQuantity: '' as unknown as number,
  purchaseUnit: '' as LicenseCreateInput['purchaseUnit'], calculationUnit: '' as LicenseCreateInput['calculationUnit'], renewalOption: 'unknown',
  ownerOrganization: '', managerName: '', department: '', recordStatus: 'active',
};

const sampleForm: LicenseCreateInput = {
  mode: 'confirmed', sourceContractNumber: 'DEMO-ORDER-2025-001', manufacturer: 'Microsoft',
  productName: 'SQL Server', productVersion: '2025', editionPlan: 'Standard', contractType: 'perpetual',
  consumptionMode: 'none',
  quantityNormalizationMode: 'product_rule',
  purchaseQuantity: 4, purchaseUnit: '2core_pack', calculationUnit: 'core', vendor: '架空ソフト販売株式会社',
  purchaseDate: '2026-01-15', startDate: '2026-01-15', renewalOption: 'not_applicable',
  ownerOrganization: '架空株式会社 Oshin', allowedEnvironment: 'オンプレミス物理OS環境（デモ条件）',
  evidenceReference: '社内デモ資料 DEMO-SQL-2025-001（URL自動取得なし）', openQuestions: '実契約への適合は別途確認が必要です。',
  managerName: 'デモ利用者', department: '情報システム部', recordStatus: 'active',
};

const officePurchaseSample: LicenseCreateInput = {
  mode:'draft',sourceContractNumber:'',manufacturer:'Microsoft',productName:'Office LTSC Standard 2024',productVersion:'2024',editionPlan:'Standard（ボリュームライセンス想定・要見積確認）',contractType:'perpetual',purchaseQuantity:1,purchaseUnit:'device',calculationUnit:'device',consumptionMode:'manual_hardware',quantityNormalizationMode:'product_rule',vendor:'',purchaseDate:'',startDate:'',renewalOption:'not_applicable',ownerOrganization:'架空株式会社 Oshin',allowedEnvironment:'DEMO業務PC 1台（実契約の利用条件は要確認）',evidenceReference:'',openQuestions:'製品名の入力例のみ。公開定価を仮定せず、実見積・契約・SKUを確認する。Officeスイートと単独アプリを重複登録しない。',managerName:'デモ利用者',department:'情報システム部',recordStatus:'active',
};
const m365UserSample: LicenseCreateInput = {
  mode:'draft',sourceContractNumber:'',manufacturer:'Microsoft',productName:'Microsoft 365 Apps for business',productVersion:'',editionPlan:'月間契約（公式公開価格サンプルと同じプラン）',contractType:'subscription',purchaseQuantity:5,purchaseUnit:'user',calculationUnit:'user',consumptionMode:'none',quantityNormalizationMode:'user_entitlement_1to1',vendor:'',purchaseDate:'',startDate:'',endDate:'',renewalOption:'unknown',nextRenewalDate:'',cancellationDeadline:'',ownerOrganization:'架空株式会社 Oshin',allowedEnvironment:'DEMO組織の5ユーザー保有（実テナント・実ユーザー割当なし）',evidenceReference:'https://www.microsoft.com/ja-jp/microsoft-365/business/microsoft-365-apps-for-business',openQuestions:'製品・プラン例のみ。価格確認日は2026-10-12だが、実契約期間・請求条件・価格有効期間は未確認。保有数を実ユーザー割当数として扱わない。',managerName:'デモ利用者',department:'情報システム部',recordStatus:'active',
};

const unitLabels: Record<string, string> = { '2core_pack': '2コアパック', license: 'ライセンス', user: 'ユーザー', device: '端末', server: 'サーバー', other: 'その他', core: 'コア', processor: 'Processor', nup: 'NUP' };
const statusLabels: Record<string, string> = { needs_review: '要確認', confirmed: '確認済み', active: '有効', ended: '終了', cancelled: '取消' };
const backupTableLabels: Record<string, string> = { licenseHoldings: '保有ライセンス', servers: 'サーバー', serverCpu: 'CPU行', allocations: '割当', licenseChangeHistory: '保有変更履歴', allocationHistory: '割当履歴', serverChangeHistory: 'サーバー履歴', importRuns: '取込履歴' };
const renewalCategoryLabels: Record<string, string> = { overdue: '期限切れ', today: '今日', within7: '1〜7日後', within30: '8〜30日後', within90: '今日〜90日後', within180: '今日〜180日後', within1year: '今日〜1年後', future: '30日超', perpetual: '買い切り', unset: '未設定' };
const renewalOptionLabels: Record<string, string> = { yes: '更新あり', no: '更新なし', unknown: '更新不明', not_applicable: '該当なし' };
const simulationStatusLabels: Record<string, string> = { covered: '充足', shortage: '不足', surplus: '余剰', indeterminate: '未判定' };
Object.assign(backupTableLabels, { awsAccounts: 'AWSアカウント', awsResources: 'AWS資源', awsResourceRelations: 'AWS資源関係', awsCommitments: 'AWS請求契約', awsCommitmentResourceLinks: 'AWS契約・資源リンク', awsPriceLines: 'AWS手動価格明細', awsResourceChangeHistory: 'AWS資源変更履歴', awsCommitmentChangeHistory: 'AWS契約変更履歴' });
Object.assign(backupTableLabels, { microsoftProfiles: 'Microsoft分類プロファイル' });
Object.assign(backupTableLabels, { azureArcSqlRecords: 'Azure Arc SQL 手動台帳' });
Object.assign(backupTableLabels, { hardwareLicenseLinks: '機器・ライセンス関係', hardwareChangeHistory: '機器変更履歴', hardwareLicenseLinkHistory: '機器・ライセンス関係履歴', assetLifecycleEvents: '全資産ライフサイクル履歴' });
Object.assign(backupTableLabels, { oracleCloudSubscriptions: 'Oracle Cloudサブスクリプション', oracleCloudUsageLines: 'Oracle Cloud使用量明細' });
Object.assign(backupTableLabels, { manualConsumptionAllocations: '共通手動消費割当', manualConsumptionHistory: '共通手動消費履歴' });
const recordToForm = (item: LicenseRecord): LicenseCreateInput => ({
  consumptionMode: item.consumptionMode ?? 'none',
  quantityNormalizationMode: item.quantityNormalizationMode ?? 'product_rule',
  oracleMetric: item.oracleMetric,
  oracleMetricBasis: item.oracleMetricBasis,
  mode: item.verificationStatus === 'confirmed' ? 'confirmed' : 'draft', sourceContractNumber: item.sourceContractNumber,
  manufacturer: item.manufacturer, productName: item.productName, productVersion: item.productVersion, editionPlan: item.editionPlan,
  contractType: item.contractType, purchaseQuantity: item.purchaseQuantity, purchaseUnit: item.purchaseUnit,
  calculationUnit: item.calculationUnit, vendor: item.vendor, purchaseDate: item.purchaseDate, startDate: item.startDate,
  endDate: item.endDate, renewalOption: item.renewalOption, nextRenewalDate: item.nextRenewalDate,
  cancellationDeadline: item.cancellationDeadline, ownerOrganization: item.ownerOrganization,
  allowedEnvironment: item.allowedEnvironment, evidenceReference: item.evidenceReference, openQuestions: item.openQuestions,
  managerName: item.managerName, department: item.department, recordStatus: item.recordStatus,
});

function Field({ label, name, error, hint, children }: { label: string; name: string; error?: string; hint?: string; children: React.ReactNode }) {
  const required = labelIsRequired(label) || new Set([
    'manufacturer', 'productName', 'contractType', 'purchaseQuantity', 'purchaseUnit', 'calculationUnit',
    'ownerOrganization', 'managerName', 'department', 'serverName', 'licensePoolId', 'asOf',
    'allocationLicense', 'allocationQuantity', 'backupFile', 'restoreConfirmation', 'simulationPool', 'simulationAsOf',
  ]).has(name);
  return <div className={`field ${required ? 'required-field' : ''}`} data-required={required || undefined}>
    <label htmlFor={name}>{label}{required && !labelIsRequired(label) ? ' *' : ''}</label>{withRequiredControl(children, required, [''], typeof document !== 'undefined' && document.documentElement.lang === 'ja' ? '選択してください' : 'Select')}
    {hint && <p className="hint" id={`${name}-hint`}>{hint}</p>}
    {error && <p className="field-error" id={`${name}-error`} role="alert">{error}</p>}
  </div>;
}

export function App() {
  const [locale, setLocale] = useState<Locale>(() => loadLocale(typeof window === 'undefined' ? undefined : window.localStorage));
  const [authIssue, setAuthIssue] = useState<AuthIssue | null>(null);
  const [sessionMode, setSessionMode] = useState<'demo' | 'admin' | null>(null);
  const [sessionCheckPending, setSessionCheckPending] = useState(false);
  const sessionCheckSequence = useRef(0);
  const authIssueGeneration = useRef(0);
  const [view, setView] = useState<View>(() => typeof window === 'undefined' ? 'overview' : readNavigation(window.location.search).view);
  const [hardwareKindFilter, setHardwareKindFilter] = useState<HardwareKindFilter>(() => typeof window === 'undefined' ? 'all' : readNavigation(window.location.search).hardwareKind);
  const [assetStateFilter, setAssetStateFilter] = useState<AssetStateFilter>(() => typeof window === 'undefined' ? 'active' : readNavigation(window.location.search).assetState);
  const [licenseContractFilter, setLicenseContractFilter] = useState<LicenseContractFilter>(() => typeof window === 'undefined' ? 'all' : readNavigation(window.location.search).licenseContract);
  const [licenseSearch, setLicenseSearch] = useState('');
  const [form, setForm] = useState<LicenseCreateInput>(initialForm);
  const [items, setItems] = useState<LicenseRecord[]>([]);
  const [awsCommitments, setAwsCommitments] = useState<AwsCommitment[]>([]);
  const [servers, setServers] = useState<ServerWithMetrics[]>([]);
  const [selected, setSelected] = useState<LicenseRecord | null>(null);
  const [selectedServer, setSelectedServer] = useState<ServerDetail | null>(null);
  const [serverForm, setServerForm] = useState({ serverName: '', ownerOrganization: '', environment: '', topology: emptyCpuTopology(), managerName: '' });
  const [allocationForm, setAllocationForm] = useState<{licenseId:string;quantity:number|'';managerName:string}>({ licenseId: '', quantity: '', managerName: '' });
  const [simulationForm, setSimulationForm] = useState(() => ({ licensePoolId: '', topology: emptyCpuTopology(), asOf: todayInTokyo() }));
  const [simulationResult, setSimulationResult] = useState<CapacitySimulationResult | null>(null);
  const [simulationFingerprint, setSimulationFingerprint] = useState('');
  const [impact, setImpact] = useState<Array<{ serverName: string; after: { reasons: string[] } }> | null>(null);
  const [restorePreview, setRestorePreview] = useState<null | { previewId: string; expiresAt: string; baseRevision: number; backupCreatedAt: string; currentCounts: Record<string, number>; incomingCounts: Record<string, number>; impact: Record<string, number>; confirmationText: string; sourceSchemaVersion?: number; mergeMode:'empty_database_recovery'|'additive_merge'; addCounts:Record<string,number>; skipCounts:Record<string,number>; conflicts:Array<{table:string;id:string;code:string;message:string}>; executable:boolean; legacyBackupWillClearAwsData?: boolean; awsRemovalConfirmationText?: string | null; legacyBackupWillClearMicrosoftData?: boolean; microsoftRemovalConfirmationText?: string|null; legacyBackupWillClearAzureData?:boolean; azureRemovalConfirmationText?:string|null; legacyBackupWillClearHardwareData?:boolean; warning?: string | null }>(null);
  const [restoreConfirmation, setRestoreConfirmation] = useState('');
  const [restoreActor, setRestoreActor] = useState('');
  const restoreSubmitting = useRef(false);
  const [awsRemovalConfirmation, setAwsRemovalConfirmation] = useState('');
  const [microsoftRemovalConfirmation, setMicrosoftRemovalConfirmation] = useState('');
  const [azureRemovalConfirmation, setAzureRemovalConfirmation] = useState('');
  const [restoreResult, setRestoreResult] = useState<null | { operationId: string; preRestoreBackupId: string; appliedRevision: number }>(null);
  const [renewalFilter, setRenewalFilter] = useState<RenewalFilter>('all');
  const [renewalContractScope, setRenewalContractScope] = useState<ContractSummaryScope | null>(null);
  const [loadedContractSummary, setLoadedContractSummary] = useState<ContractPeriodSummary | null>(null);
  const [contractSummaryLoading, setContractSummaryLoading] = useState(false);
  const [contractSummaryError, setContractSummaryError] = useState(false);
  const [renewalSort, setRenewalSort] = useState<RenewalSort>('dateAsc');
  const [renewalDisplay, setRenewalDisplay] = useState<'table' | 'timeline'>(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('display') === 'timeline' ? 'timeline' : 'table');
  const [timelineMonths, setTimelineMonths] = useState(24);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [osSampleOpen, setOsSampleOpen] = useState(false);
  const osSampleTrigger = useRef<HTMLButtonElement>(null);
  const idempotencyKey = useRef(crypto.randomUUID());
  const restoreIdempotencyKey = useRef(crypto.randomUUID());
  const restoreFileInput = useRef<HTMLInputElement>(null);
  const tr = (key: string, values?: Record<string, string | number>) => translate(locale, key, values);
  const apiMessage = (data: ApiError, fallbackKey: string) => localizeApiError(locale, data.error?.code, data.error?.message, tr(fallbackKey));
  const setApiErrors = (fields: FieldErrors | undefined) => setErrors(localizeFieldErrors(locale, fields));
  const fmtDateTime = (value: string | null | undefined) => formatJst(value, locale);
  const fmtCount = (value: number) => formatNumber(value, locale);

  const factor = useMemo(() => determineConversionFactor(form), [form]);
  const calculated = factor === null ? null : form.purchaseQuantity * factor;
  const simulationOptions = useMemo(() => items.filter((item) => item.recordStatus === 'active' && isSql2025Standard(item)), [items]);
  const simulationAnchor = simulationOptions.find((item) => item.id === simulationForm.licensePoolId) ?? null;
  const currentSimulationFingerprint = JSON.stringify(simulationForm);
  const simulationStale = !!simulationResult && simulationFingerprint !== currentSimulationFingerprint;
  const [renewalToday, setRenewalToday] = useState(() => todayInTokyo());
  useEffect(() => {
    if (view !== 'renewals') return;
    const refreshToday = () => setRenewalToday(todayInTokyo());
    refreshToday();
    const timer = window.setInterval(refreshToday, 60_000);
    return () => window.clearInterval(timer);
  }, [view]);
  const renewalEvents = useMemo(() => buildRenewalEvents(items, renewalToday), [items, renewalToday]);
  useEffect(() => {
    if (view !== 'renewals') return;
    let active = true;
    setContractSummaryLoading(true);
    setContractSummaryError(false);
    fetch(`/api/renewals/contracts-summary?asOf=${encodeURIComponent(renewalToday)}`)
      .then(async response => { if (!response.ok) throw Error('Contract summary failed'); return response.json() as Promise<ContractPeriodSummary>; })
      .then(data => { if (active && data.asOf === renewalToday) setLoadedContractSummary(data); else if (active) throw Error('Contract summary date mismatch'); })
      .catch(() => { if (active) setContractSummaryError(true); })
      .finally(() => { if (active) setContractSummaryLoading(false); });
    return () => { active = false; };
  }, [view, renewalToday]);
  const contractSummary = !contractSummaryLoading && !contractSummaryError && loadedContractSummary?.asOf === renewalToday ? loadedContractSummary : null;
  const visibleRenewalEvents = useMemo(() => sortRenewalEvents(filterRenewalEvents(renewalEvents, renewalFilter, renewalToday), renewalSort), [renewalEvents, renewalFilter, renewalSort, renewalToday]);
  const visibleLicenseItems = useMemo(() => {
    const query = licenseSearch.trim().toLocaleLowerCase();
    return items.filter(item =>
      (assetStateFilter === 'all' || (assetStateFilter === 'active' ? item.recordStatus === 'active' : item.recordStatus !== 'active'))
      && (licenseContractFilter === 'all' || item.contractType === licenseContractFilter)
      && (!query || `${item.managementCode} ${item.manufacturer} ${item.productName} ${item.productVersion ?? ''} ${item.editionPlan ?? ''}`.toLocaleLowerCase().includes(query))
    );
  }, [items, assetStateFilter, licenseContractFilter, licenseSearch]);
  const displayRestoreConfirmation = restorePreview ? restoreDisplayPhrase(locale, restorePreview.confirmationText) : '';
  const set = (key: keyof LicenseCreateInput, value: string | number) => {
    setForm((old) => ({ ...old, [key]: value }));
    setErrors((old) => ({ ...old, [key]: '' }));
  };
  const closeOsSample = () => {
    setOsSampleOpen(false);
    queueMicrotask(() => osSampleTrigger.current?.focus());
  };
  const applyOsSample = (kind: OsSampleKind) => {
    setForm(holdingSample(kind));
    setErrors({});
    setMessage(tr(kind === 'windows_client' ? 'Windows 11 Proのダミー入力を反映しました。保存はしていません。' : 'Windows Serverのダミー入力を反映しました。保存はしていません。'));
    setOsSampleOpen(false);
    queueMicrotask(() => document.getElementById('manufacturer')?.focus());
  };

  async function loadList() {
    const response = await fetch('/api/licenses');
    if (!response.ok) throw new Error('一覧を取得できませんでした。');
    const data = await response.json() as { items: LicenseRecord[] };
    setItems(data.items);
  }
  async function loadAwsCommitments() {
    const response = await fetch('/api/aws/commitments');
    if (response.ok) setAwsCommitments(((await response.json()) as { items: AwsCommitment[] }).items);
  }
  async function loadServers() {
    const response = await fetch('/api/servers');
    if (!response.ok) throw new Error('サーバー一覧を取得できませんでした。');
    const data = await response.json() as { items: ServerWithMetrics[] };
    setServers(data.items);
  }
  function navigate(nextView: View, options: { hardwareKind?: HardwareKindFilter; assetState?: AssetStateFilter; licenseContract?: LicenseContractFilter; oracleCloudTab?: 'subscriptions' | 'resources' | 'usage'; balanceAsOf?: string } = {}) {
    const nextKind = options.hardwareKind ?? hardwareKindFilter;
    const nextState = options.assetState ?? assetStateFilter;
    setHardwareKindFilter(nextKind);
    setAssetStateFilter(nextState);
    const nextContract = options.licenseContract ?? licenseContractFilter;
    setLicenseContractFilter(nextContract);
    setView(nextView);
    const nextUrl = navigationUrl(nextView, { hardwareKind: nextKind, assetState: nextState, licenseContract: nextContract, oracleCloudTab: options.oracleCloudTab, balanceAsOf: options.balanceAsOf });
    if (`${window.location.pathname}${window.location.search}` !== `${window.location.pathname}${nextUrl}`) window.history.pushState({}, '', nextUrl);
  }
  useEffect(() => { document.documentElement.lang = htmlLanguage(locale); saveLocale(locale, window.localStorage); setRestoreConfirmation(''); }, [locale]);
  const checkSession = useCallback(async () => {
    const sequence = ++sessionCheckSequence.current;
    const generation = authIssueGeneration.current;
    setSessionCheckPending(true);
    try {
      const response = await fetch('/api/session');
      if (sequence !== sessionCheckSequence.current) return;
      if (!response.ok) { setAuthIssue(issueForStatus(response.status) ?? 'unavailable'); return; }
      const data = await response.json() as { mode?: 'demo' | 'admin' };
      if (sequence !== sessionCheckSequence.current || generation !== authIssueGeneration.current) return;
      if (data.mode === 'demo' || data.mode === 'admin') { setSessionMode(data.mode); setAuthIssue(null); }
      else setAuthIssue('unavailable');
    } catch { if (sequence === sessionCheckSequence.current) setAuthIssue('unavailable'); }
    finally { if (sequence === sessionCheckSequence.current) setSessionCheckPending(false); }
  }, []);
  useEffect(() => {
    const onIssue = (event: Event) => { authIssueGeneration.current += 1; setAuthIssue((event as CustomEvent<AuthIssue>).detail); };
    window.addEventListener(AUTH_EVENT, onIssue);
    window.addEventListener('focus', checkSession);
    void checkSession();
    return () => { window.removeEventListener(AUTH_EVENT, onIssue); window.removeEventListener('focus', checkSession); };
  }, [checkSession]);
  useEffect(() => {
    const onPopState = () => {
      const next = readNavigation(window.location.search);
      setView(next.view); setHardwareKindFilter(next.hardwareKind); setAssetStateFilter(next.assetState); setLicenseContractFilter(next.licenseContract);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  useEffect(() => { loadAwsCommitments().catch(() => {}); }, []);
  useEffect(() => { if (view === 'renewals') loadAwsCommitments().catch(() => {}); }, [view]);
  useEffect(() => { Promise.all([loadList(), loadServers()]).catch(() => setMessage(tr('一覧の読み込みに失敗しました。'))); }, []);

  async function submit(mode: 'draft' | 'confirmed') {
    if (busy) return;
    setBusy(true); setMessage(''); setErrors({});
    try {
      const response = await fetch('/api/licenses', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey.current },
        body: JSON.stringify({ ...form, mode }),
      });
      const data = await response.json() as ApiError & { item?: LicenseRecord; duplicateSuppressed?: boolean };
      if (!response.ok || !data.item) {
        setApiErrors(data.error?.fields);
        setMessage(apiMessage(data, '保存に失敗しました。'));
        queueMicrotask(() => {
          const first = document.querySelector<HTMLElement>('[aria-invalid="true"]');
          first?.focus();
        });
        return;
      }
      setSelected(data.item);
      setMessage(`${tr(mode === 'draft' ? '{code} を仮登録しました。' : '{code} を確認登録しました。', { code: data.item.managementCode })}${data.duplicateSuppressed ? tr('（二重送信は抑止されました）') : ''}`);
      idempotencyKey.current = crypto.randomUUID();
      await loadList();
      setView('detail');
    } catch {
      setMessage(tr('ローカルAPIへ接続できません。入力内容は画面に保持されています。'));
    } finally { setBusy(false); }
  }

  async function openDetail(id: string) {
    setMessage('');
    const response = await fetch(`/api/licenses/${encodeURIComponent(id)}`);
    if (!response.ok) { setMessage(tr('詳細を取得できませんでした。')); return; }
    const data = await response.json() as { item: LicenseRecord };
    setSelected(data.item); setView('detail');
  }

  function openEdit(item: LicenseRecord) {
    setSelected(item); setForm(recordToForm(item)); setImpact(null); setErrors({}); setView('edit');
  }

  async function submitEdit(impactConfirmed = false) {
    if (!selected || busy) return;
    setBusy(true); setMessage(''); setErrors({});
    try {
      const response = await fetch(`/api/licenses/${encodeURIComponent(selected.id)}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', 'If-Match': `"${selected.version}"` },
        body: JSON.stringify({ ...form, impactConfirmed }),
      });
      const data = await response.json() as ApiError & { item?: LicenseRecord; impact?: Array<{ serverName: string; after: { reasons: string[] } }> };
      if (response.status === 409 && data.impact) { setImpact(data.impact); setMessage(apiMessage(data, '影響確認が必要です。')); return; }
      if (!response.ok || !data.item) { setApiErrors(data.error?.fields); setMessage(apiMessage(data, '更新に失敗しました。')); return; }
      setSelected(data.item); setImpact(null); setMessage(tr('{code} を更新しました。', { code: data.item.managementCode }));
      await Promise.all([loadList(), loadServers()]); setView('detail');
    } catch { setMessage(tr('ローカルAPIへ接続できません。入力内容は保持されています。')); }
    finally { setBusy(false); }
  }

  async function createServer() {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const coresPerCpu = topologyToCores(serverForm.topology);
      const response = await fetch('/api/servers', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() }, body: JSON.stringify({ ...serverForm, coresPerCpu, topology: undefined }) });
      const data = await response.json() as ApiError & { item?: ServerRecord };
      if (!response.ok || !data.item) { setMessage(apiMessage(data, 'サーバー登録に失敗しました。')); return; }
      setMessage(tr('{code} を登録しました。', { code: data.item.managementCode })); setServerForm({ serverName: '', ownerOrganization: '', environment: '', topology: emptyCpuTopology(), managerName: 'デモ利用者' }); await loadServers();
    } catch { setMessage(tr('サーバー登録APIへ接続できません。')); } finally { setBusy(false); }
  }

  async function openServer(id: string) {
    const response = await fetch(`/api/servers/${encodeURIComponent(id)}`);
    if (!response.ok) { setMessage(tr('サーバー詳細を取得できませんでした。')); return; }
    const data = await response.json() as { item: ServerDetail };
    setSelectedServer(data.item); setView('serverDetail');
  }

  async function allocateLicense() {
    if (!selectedServer || busy || !allocationForm.licenseId || allocationForm.quantity==='' || allocationForm.quantity<1 || !allocationForm.managerName.trim()) return;
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/allocations', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() }, body: JSON.stringify({ serverId: selectedServer.id, licenseId: allocationForm.licenseId, quantity: allocationForm.quantity, managerName: allocationForm.managerName }) });
      const data = await response.json() as ApiError;
      if (!response.ok) { setMessage(apiMessage(data, '割当に失敗しました。')); return; }
      setMessage(tr('保有契約単位の割当を保存しました。')); await Promise.all([loadServers(), loadList()]); await openServer(selectedServer.id);
    } catch { setMessage(tr('割当APIへ接続できません。')); } finally { setBusy(false); }
  }

  async function releaseAllocation(allocation: AllocationRecord) {
    if (!selectedServer || busy || !allocationForm.managerName.trim()) return;
    setBusy(true); setMessage('');
    try {
      const response = await fetch(`/api/allocations/${encodeURIComponent(allocation.id)}/release`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'If-Match': `"${allocation.version}"` }, body: JSON.stringify({ managerName: allocationForm.managerName }) });
      const data = await response.json() as ApiError;
      if (!response.ok) { setMessage(apiMessage(data, '解除に失敗しました。')); return; }
      setMessage(tr('割当を解除し、履歴を保存しました。')); await Promise.all([loadServers(), loadList()]); await openServer(selectedServer.id);
    } catch { setMessage(tr('解除APIへ接続できません。')); } finally { setBusy(false); }
  }

  function setSimulationField(key: 'licensePoolId' | 'asOf', value: string) {
    setSimulationForm((old) => ({ ...old, [key]: value }));
    setErrors((old) => ({ ...old, [key]: '' }));
  }

  function fillServerSample() {
    setServerForm({ serverName:'DEMO-SRV-001', ownerOrganization:'Demo Oshin', environment:locale==='en'?'On-premises physical (fictional)':'オンプレミス物理（架空）', topology:createCpuTopology(1,6), managerName:'デモ利用者' });
  }

  function fillSimulationSample() {
    setSimulationForm((current) => ({ licensePoolId: current.licensePoolId, topology: createCpuTopology(2, 6), asOf: todayInTokyo() }));
    setErrors({}); setMessage('');
  }

  async function runSimulation() {
    if (busy) return;
    setBusy(true); setMessage(''); setErrors({});
    const requestFingerprint = currentSimulationFingerprint;
    try {
      const coresPerCpu = topologyToCores(simulationForm.topology);
      const response = await fetch('/api/simulations/server-capacity', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licensePoolId: simulationForm.licensePoolId, coresPerCpu, asOf: simulationForm.asOf }),
      });
      const data = await response.json() as ApiError & { result?: CapacitySimulationResult; readOnly?: boolean };
      if (!response.ok || !data.result || data.readOnly !== true) {
        setApiErrors(data.error?.fields); setMessage(apiMessage(data, '試算に失敗しました。')); return;
      }
      setSimulationResult(data.result); setSimulationFingerprint(requestFingerprint);
      setMessage(tr('試算に成功しました。データは変更していません。'));
    } catch { setMessage(tr('試算APIへ接続できません。データは変更していません。')); }
    finally { setBusy(false); }
  }

  async function downloadUrl(url: string, fallbackName: string) {
    const response = await fetch(url);
    if (!response.ok) { const data = await response.json() as ApiError; setMessage(apiMessage(data, 'ダウンロードに失敗しました。')); return; }
    const blob = await response.blob(), href = URL.createObjectURL(blob), anchor = document.createElement('a');
    const disposition = response.headers.get('content-disposition') ?? '';
    anchor.href = href; anchor.download = disposition.match(/filename="([^"]+)"/)?.[1] ?? fallbackName; document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(href);
  }

  async function previewBackupFile(file: File | undefined) {
    if (!file) return;
    setMessage(''); setRestorePreview(null); setRestoreResult(null); setRestoreConfirmation(''); setAwsRemovalConfirmation(''); setMicrosoftRemovalConfirmation(''); setAzureRemovalConfirmation(''); restoreIdempotencyKey.current=crypto.randomUUID();
    if (file.size > 2_000_000) { setMessage(tr('バックアップは2,000,000バイト以下にしてください。')); return; }
    try {
      const value = JSON.parse(await file.text());
      const response = await fetch('/api/backups/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });
      const data = await response.json() as ApiError & NonNullable<typeof restorePreview>;
      if (!response.ok) { const localizedFields = localizeFieldErrors(locale, data.error?.fields); setMessage(localizedFields.backup ?? apiMessage(data, 'バックアップを検証できません。')); return; }
      setRestorePreview(data); setMessage(tr('検証が完了しました。まだ復元していません。件数と影響を確認してください。'));
    } catch { setMessage(tr('JSONファイルを読み取れません。')); }
  }

  async function executeRestore() {
    if (!restorePreview || busy || restoreSubmitting.current || !restorePreview.executable || restoreConfirmation !== displayRestoreConfirmation || !restoreActor.trim()) return;
    restoreSubmitting.current = true;
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/backups/restore', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': restoreIdempotencyKey.current }, body: JSON.stringify({ previewId: restorePreview.previewId, actorName: restoreActor, confirmation: restoreConfirmation }) });
      const data = await response.json() as ApiError & { operationId?: string; preRestoreBackupId?: string; appliedRevision?: number };
      if (!response.ok || !data.operationId || !data.preRestoreBackupId || !data.appliedRevision) { setMessage(apiMessage(data, '復元に失敗しました。')); return; }
      setRestoreResult({ operationId: data.operationId, preRestoreBackupId: data.preRestoreBackupId, appliedRevision: data.appliedRevision });
      setRestorePreview(null); setRestoreConfirmation(''); restoreIdempotencyKey.current=crypto.randomUUID(); await Promise.all([loadList(), loadServers(), loadAwsCommitments()]); setMessage(tr('復元しました。復元直前バックアップをダウンロードできます。'));
    } catch { setMessage(tr('復元APIへ接続できません。元データは変更されていません。')); } finally { restoreSubmitting.current = false; setBusy(false); }
  }

  async function executeLegacyExtensionClearingRestore() {
    if (!restorePreview || !restoreActor.trim() || (!restorePreview.legacyBackupWillClearAwsData&&!restorePreview.legacyBackupWillClearMicrosoftData&&!restorePreview.legacyBackupWillClearAzureData) || restoreConfirmation !== displayRestoreConfirmation || (restorePreview.legacyBackupWillClearAwsData&&awsRemovalConfirmation !== 'CLEAR AWS DATA') || (restorePreview.legacyBackupWillClearMicrosoftData&&microsoftRemovalConfirmation!=='CLEAR MICROSOFT DATA') || (restorePreview.legacyBackupWillClearAzureData&&azureRemovalConfirmation!=='CLEAR AZURE DATA') || busy) return;
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/backups/restore', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() }, body: JSON.stringify({ previewId: restorePreview.previewId, actorName: restoreActor, confirmation: restoreConfirmation, confirmAwsDataRemoval: awsRemovalConfirmation, confirmMicrosoftDataRemoval:microsoftRemovalConfirmation, confirmAzureDataRemoval:azureRemovalConfirmation }) });
      const data = await response.json() as ApiError & { operationId?: string; preRestoreBackupId?: string; appliedRevision?: number };
      if (!response.ok || !data.operationId || !data.preRestoreBackupId || !data.appliedRevision) { setMessage(apiMessage(data, 'Restore failed.')); return; }
      setRestoreResult({ operationId: data.operationId, preRestoreBackupId: data.preRestoreBackupId, appliedRevision: data.appliedRevision });
      setRestorePreview(null); setRestoreConfirmation(''); setAwsRemovalConfirmation(''); setMicrosoftRemovalConfirmation(''); await Promise.all([loadList(), loadServers(), loadAwsCommitments()]); setMessage(locale === 'en' ? 'Restore completed. Save the pre-restore backup.' : '復元しました。復元前バックアップを保存してください。');
    } catch { setMessage(locale === 'en' ? 'Could not connect to the restore API. Data was not changed.' : '復元APIへ接続できませんでした。データは変更されていません。'); } finally { setBusy(false); }
  }

  function cancel() {
    setForm(initialForm); setErrors({}); setMessage(tr('入力を取り消しました。保存はしていません。'));
    idempotencyKey.current = crypto.randomUUID();
  }

  const navActive = {
    overview: view === 'overview', aws: view === 'aws', azure: view === 'azure', oracleCloud: view === 'oracle-cloud',
    servers: (view === 'hardware' && hardwareKindFilter === 'server') || ['servers','serverDetail'].includes(view),
    pc: view === 'hardware' && hardwareKindFilter === 'pc', allLicenses: ['list','detail','edit','register'].includes(view),
    microsoft: view === 'microsoft', oracle: view === 'oracle', contracts: ['contracts','renewals'].includes(view),
    estimates: ['estimates','simulation'].includes(view), balance: view === 'balance', data: view === 'data',
  };
  const currentPage = (active: boolean): 'page' | undefined => active ? 'page' : undefined;

  return <>
    {authIssue && <div className="auth-blocked"><div className="auth-card" role="alert">
      <h1>{locale === 'en' ? 'Access to the ledger is unavailable' : '台帳へのアクセスを確認できません'}</h1>
      <p>{authIssue === 'expired' ? (locale === 'en' ? 'Your session has expired. Sign in again in another tab, then return here.' : 'セッションの期限が切れました。別タブで再ログインし、このタブへ戻ってください。') : authIssue === 'forbidden' ? (locale === 'en' ? 'This account is not authorized for the ledger.' : 'このアカウントには台帳の権限がありません。') : (locale === 'en' ? 'Authentication is not configured or temporarily unavailable.' : '認証設定が未完了、または一時的に利用できません。')}</p>
      <p>{locale === 'en' ? 'Unsaved entries remain in this tab only. Do not reload or close it; they will be lost.' : '未保存の入力はこのタブのメモリ内だけに残っています。再読み込みやタブを閉じると失われます。'}</p>
      {authIssue === 'expired' && <button className="secondary" onClick={() => window.open(window.location.href, '_blank', 'noopener,noreferrer')}>{locale === 'en' ? 'Open sign-in in another tab' : '別タブで再ログインを開く'}</button>}
      <button className="primary" disabled={sessionCheckPending} onClick={() => void checkSession()}>{locale === 'en' ? 'Check session and resume' : '認証を再確認して再開'}</button>
      <label htmlFor="blockedLocale">{locale === 'en' ? 'Language' : '表示言語'}</label><select id="blockedLocale" value={locale} onChange={e => setLocale(e.target.value as Locale)}><option value="ja">日本語</option><option value="en">English</option></select>
    </div></div>}
    <div className="shell" style={authIssue ? { display: 'none' } : undefined} aria-hidden={authIssue ? true : undefined}>
    <aside className="sidebar" aria-label={tr('メインナビゲーション')}>
      <div className="brand"><span className="brand-mark">IT</span><span>{locale === 'en' ? 'IT Asset Ledger' : 'IT資産管理台帳'}<small>D1 local preview</small></span></div>
      <nav>
        <button className={navActive.overview ? 'active' : ''} aria-current={currentPage(navActive.overview)} onClick={() => navigate('overview')}><LayoutDashboard aria-hidden="true" />{locale === 'en' ? 'License Management' : 'ライセンス管理'}</button>
        <div className="nav-group" role="group" aria-labelledby="nav-cloud-assets"><span id="nav-cloud-assets">{locale === 'en' ? 'Cloud assets' : 'クラウド資産'}</span>
          <button className={navActive.aws ? 'active' : ''} aria-current={currentPage(navActive.aws)} onClick={() => navigate('aws')}><Cloud aria-hidden="true" />AWS</button>
          <button className={navActive.azure ? 'active' : ''} aria-current={currentPage(navActive.azure)} onClick={() => navigate('azure')}><Cloud aria-hidden="true" />Azure</button>
          <button className={navActive.oracleCloud ? 'active' : ''} aria-current={currentPage(navActive.oracleCloud)} onClick={() => navigate('oracle-cloud')}><Cloud aria-hidden="true" />Oracle Cloud</button>
        </div>
        <div className="nav-group" role="group" aria-labelledby="nav-on-premises-assets"><span id="nav-on-premises-assets">{locale === 'en' ? 'On-premises Assets' : 'オンプレミス資産'}</span>
          <button className={navActive.servers ? 'active' : ''} aria-current={currentPage(navActive.servers)} onClick={() => navigate('hardware',{hardwareKind:'server'})}><Server aria-hidden="true" />{locale === 'en' ? 'Servers' : 'サーバー'}</button>
          <button className={navActive.pc ? 'active' : ''} aria-current={currentPage(navActive.pc)} onClick={() => navigate('hardware',{hardwareKind:'pc'})}><Laptop aria-hidden="true" />{locale === 'en' ? 'Business devices (PC)' : '業務端末（PC）'}</button>
        </div>
        <div className="nav-group" role="group" aria-labelledby="nav-software-licenses"><span id="nav-software-licenses">{locale === 'en' ? 'Software licenses' : 'ソフトウェアライセンス'}</span>
          <button className={navActive.allLicenses ? 'active nav-all-licenses' : 'nav-all-licenses'} aria-current={currentPage(navActive.allLicenses)} onClick={() => { loadList().catch(() => {}); navigate('list'); }}><List aria-hidden="true" />{locale === 'en' ? 'All Licenses' : 'すべてのライセンス'}</button>
          <div className="nav-subgroup-label">{locale === 'en' ? 'Product-specific views' : '製品別表示'}</div>
          <button className={navActive.microsoft ? 'active' : ''} aria-current={currentPage(navActive.microsoft)} onClick={() => navigate('microsoft')}><Table2 aria-hidden="true" />Microsoft</button>
          <button className={navActive.oracle ? 'active' : ''} aria-current={currentPage(navActive.oracle)} onClick={() => navigate('oracle')}><Scale aria-hidden="true" />Oracle</button>
        </div>
        <button className={navActive.contracts ? 'active' : ''} aria-current={currentPage(navActive.contracts)} onClick={() => navigate('contracts')}><CalendarClock aria-hidden="true" />{locale === 'en' ? 'Contracts & Subscriptions' : '契約・サブスク管理'}</button>
        <button className={navActive.estimates ? 'active' : ''} aria-current={currentPage(navActive.estimates)} onClick={() => navigate('estimates')}><Calculator aria-hidden="true" />{locale === 'en' ? 'Estimates & comparisons' : '試算・比較'}</button>
        <button className={navActive.balance ? 'active' : ''} aria-current={currentPage(navActive.balance)} onClick={() => navigate('balance')}><Scale aria-hidden="true" />{locale === 'en' ? 'Shortage & surplus' : '不足・余剰'}</button>
        <button className={navActive.data ? 'active' : ''} aria-current={currentPage(navActive.data)} onClick={() => navigate('data')}><DatabaseBackup aria-hidden="true" />{locale === 'en' ? 'Backup & Restore' : 'バックアップ・復元'}</button>
      </nav>
      <div className="sidebar-note">{tr('購入契約単位の保有と、サーバーへの割当は別管理です。')}</div>
    </aside>
    <main>
      <header className="topbar"><div><strong>{tr('IT資産管理台帳')}</strong><span>{sessionMode === 'admin' ? (locale === 'en' ? 'Access-protected ledger' : 'Access保護の台帳') : tr('ダミーデータ専用')}</span></div><div className="topbar-actions"><label htmlFor="localeSelect">{tr('表示言語')}</label><select id="localeSelect" value={locale} onChange={e => setLocale(e.target.value as Locale)}><option value="ja">日本語</option><option value="en">English</option></select><div className="user-chip">{sessionMode === 'admin' ? (locale === 'en' ? 'Administrator' : '管理者') : tr('デモ利用者')}</div>{sessionMode === 'admin' && <button className="secondary" onClick={() => { if (window.confirm(locale === 'en' ? 'Log out? Unsaved entries in this tab will be lost.' : 'ログアウトしますか？このタブの未保存入力は失われます。')) window.location.assign('/cdn-cgi/access/logout'); }}>{locale === 'en' ? 'Log out' : 'ログアウト'}</button>}</div></header>
      {sessionMode !== 'admin' && <div className="warning" role="note"><strong>{tr('ローカル試作・実データ投入禁止')}</strong> {tr('認証なし／外部公開なし。保存先はこのPCのローカルD1です。')}</div>}
      {message && <div className="notice" role="status">{message}</div>}
      {(restorePreview?.legacyBackupWillClearAwsData||restorePreview?.legacyBackupWillClearMicrosoftData) && <div className="warning legacy-aws-warning" role="alert"><strong>{locale === 'en' ? 'This older backup would remove current extension records.' : 'この旧バックアップは現在の拡張台帳記録を削除します。'}</strong><p>{locale === 'en' ? 'Execution is blocked by the no-deletion policy. Use the preview only; no confirmation phrase can override this block.' : '削除なし方針により実行はブロックされています。影響プレビューだけを利用でき、確認語を入力しても解除できません。'}</p></div>}

      {restorePreview?.legacyBackupWillClearAzureData && <div className="warning" role="alert"><strong>{locale==='en'?'This older backup would remove Azure Arc SQL records.':'この旧バックアップはAzure Arc SQL記録を削除します。'}</strong><p>{locale==='en'?'Execution is blocked by the no-deletion policy.':'削除なし方針により実行はブロックされています。'}</p></div>}
      {restorePreview?.legacyBackupWillClearHardwareData && <div className="warning" role="alert"><strong>{locale==='en'?'This older backup lacks hardware links, disposal state, or history.':'この旧バックアップには機器関係・廃棄状態・履歴がありません。'}</strong><p>{locale==='en'?'Execution is blocked; preview does not change current assets.':'実行はブロックされ、プレビューで現在の資産は変更されません。'}</p></div>}
      {view === 'contracts' && <section><div className="page-heading"><div><p className="eyebrow">Subscription assets</p><h1>{locale === 'en' ? 'Subscription assets' : 'サブスク資産'}</h1><p>{locale === 'en' ? 'A cross-ledger entry point to existing contract and deadline views.' : 'クラウド資産とライセンスにある既存の契約・期限表示へ移るための入口です。'}</p></div></div><div className="warning">{locale === 'en' ? 'This page does not yet provide a complete cross-ledger aggregate.' : 'この画面自体は完全な横断集計を提供していません。'}</div><div className="entry-grid contracts-entry-grid"><button className="card entry-card" onClick={() => navigate('renewals')}><CalendarClock aria-hidden="true" /><strong>{locale === 'en' ? 'License deadline list' : 'ライセンス期限一覧'}</strong><small>{locale === 'en' ? 'Existing end, renewal, and cancellation dates' : '既存の終了日・更新日・解約通知期限'}</small></button><button className="card entry-card" onClick={() => navigate('aws')}><Cloud aria-hidden="true" /><strong>AWS</strong><small>{locale === 'en' ? 'Settings, resources, and commitments' : '設定・資源・コミットメント'}</small></button><button className="card entry-card" onClick={() => navigate('azure')}><Cloud aria-hidden="true" /><strong>Azure</strong><small>{locale === 'en' ? 'Settings and managed-resource list' : '設定・管理対象一覧'}</small></button><button className="card entry-card" onClick={() => navigate('oracle-cloud',{oracleCloudTab:'resources'})}><Cloud aria-hidden="true" /><strong>Oracle Cloud</strong><small>{locale === 'en' ? 'Settings and device/resource list' : '設定・機器／資源一覧'}</small></button><button className="card entry-card" onClick={() => navigate('microsoft')}><Table2 aria-hidden="true" /><strong>Microsoft</strong><small>{locale === 'en' ? 'Existing product and contract references' : '既存製品・契約参照'}</small></button></div></section>}
      {view === 'estimates' && <section><div className="page-heading"><div><p className="eyebrow">Estimates & comparisons</p><h1>{locale === 'en' ? 'Estimates & comparisons' : '試算・比較'}</h1><p>{locale === 'en' ? 'Choose an existing estimator. No new calculation engine is added here.' : '既存の試算先を選ぶ入口です。新しい計算エンジンは追加していません。'}</p></div></div><div className="entry-grid"><button className="card entry-card" onClick={() => navigate('simulation')}><Calculator aria-hidden="true" /><strong>Microsoft SQL Server</strong><small>{locale === 'en' ? 'Existing physical-core estimator' : '既存の物理コア試算'}</small></button><button className="card entry-card" onClick={() => navigate('oracle')}><Scale aria-hidden="true" /><strong>Oracle Processor / NUP</strong><small>{locale === 'en' ? 'Existing comparison screen' : '既存の比較画面'}</small></button><button className="card entry-card" onClick={() => navigate('aws')}><Cloud aria-hidden="true" /><strong>AWS</strong><small>{locale === 'en' ? 'Existing manual price estimates' : '既存の手動価格試算'}</small></button></div></section>}
      {view === 'aws' && <AWSInventory locale={locale} />}
      {view === 'azure' && <section className="azure-view"><AzureArcSql locale={locale} /><AzureLifecycleList locale={locale} /></section>}
      {view === 'oracle-cloud' && <OracleCloud locale={locale} />}
      {view === 'hardware' && <HardwareInventory locale={locale} kindFilter={hardwareKindFilter} stateFilter={assetStateFilter} onKindFilterChange={value=>navigate('hardware',{hardwareKind:value})} onStateFilterChange={value=>navigate('hardware',{assetState:value})} onOpenLicense={openDetail} onOpenAllLicenses={()=>navigate('list')} />}

      {view === 'register' && <form onSubmit={(e: FormEvent) => e.preventDefault()} noValidate>
        <div className="page-heading"><div><p className="eyebrow">{tr('保有・契約')}</p><h1>{tr('保有ライセンス登録')}</h1><p>{tr('契約上の保有権利を登録します。サーバーへの割当はこの画面では行いません。')}</p></div><div className="button-row"><button ref={osSampleTrigger} type="button" className="primary" aria-haspopup="dialog" aria-expanded={osSampleOpen} onClick={() => setOsSampleOpen(true)}>{tr('OS・Officeサンプル入力')}</button><button type="button" className="secondary" onClick={() => { setForm(sampleForm); setErrors({}); setMessage(tr('SQL Serverのダミー入力を反映しました。')); }}>{tr('SQL Serverサンプル')}</button><button type="button" className="secondary" onClick={()=>{setForm(officePurchaseSample);setErrors({});setMessage(locale==='en'?'Filled an Office LTSC Standard 2024 configuration example; price and quote remain blank. Nothing was saved.':'Office LTSC Standard 2024の構成例を反映しました。価格・見積は空欄で、保存はしていません。')}}>{locale==='en'?'Office LTSC configuration':'Office LTSC構成例'}</button><button type="button" className="secondary" onClick={()=>{setForm(m365UserSample);setErrors({});setMessage(locale==='en'?'Filled a Microsoft 365 Apps for business monthly-plan example. Nothing was saved.':'Microsoft 365 Apps for business（月間契約）の例を反映しました。保存はしていません。')}}>{locale==='en'?'Apps for business example':'Apps for business例'}</button></div></div>
        <div className="warning" role="note"><strong>{locale==='en'?'Register the purchased contract before assignments.':'機器・実ユーザーがなくても購入保有を登録できます。'}</strong> {locale==='en'?'Do not register both an Office suite and its included Excel, Word, or PowerPoint as separate purchases. Register separate application rows only when the order evidence shows separate SKUs. Purchased users are not consumed users.':'Officeスイートと内包されるExcel・Word・PowerPointを二重登録しません。注文証憑に別SKUがある場合だけ個別アプリを別件登録します。購入ユーザー数は消費・割当済みユーザー数ではありません。'}</div>
        {osSampleOpen && <OsSamplePicker locale={locale} context="holding" onApply={applyOsSample} onCancel={closeOsSample} />}

        <section className="card"><h2>{tr('基本情報')}</h2><div className="grid">
          <Field label={tr('管理番号')} name="managementCode" hint={tr('保存時にサーバーが自動発行し、変更しません。')}><input id="managementCode" value={tr('保存時に自動発行')} disabled /></Field>
          <Field label={tr('正式契約／注文番号（任意）')} name="sourceContractNumber"><input id="sourceContractNumber" value={form.sourceContractNumber ?? ''} onChange={e => set('sourceContractNumber', e.target.value)} /></Field>
          <Field label={tr('メーカー *')} name="manufacturer" error={errors.manufacturer}><input id="manufacturer" aria-invalid={!!errors.manufacturer} value={form.manufacturer} onChange={e => set('manufacturer', e.target.value)} /></Field>
          <Field label={tr('製品名 *')} name="productName" error={errors.productName}><input id="productName" aria-invalid={!!errors.productName} value={form.productName} onChange={e => set('productName', e.target.value)} /></Field>
          <Field label={tr('バージョン')} name="productVersion" hint={tr('不明の場合は空欄にできます。')}><input id="productVersion" value={form.productVersion ?? ''} onChange={e => set('productVersion', e.target.value)} /></Field>
          <Field label={tr('エディション／プラン')} name="editionPlan" error={errors.editionPlan} hint={tr('不明・該当なしの場合は空欄にできます。')}><input id="editionPlan" aria-invalid={!!errors.editionPlan} value={form.editionPlan ?? ''} onChange={e => set('editionPlan', e.target.value)} /></Field>
          <Field label={tr('契約区分 *')} name="contractType" error={errors.contractType}><select id="contractType" value={form.contractType} onChange={e => set('contractType', e.target.value)}><option value="perpetual">{tr('永続')}</option><option value="subscription">{tr('サブスクリプション')}</option><option value="unknown">{tr('不明')}</option></select></Field>
        </div></section>

        <section className="card"><h2>{tr('数量')}</h2><div className="grid">
          <Field label={tr('購入数量 *')} name="purchaseQuantity" error={errors.purchaseQuantity}><input id="purchaseQuantity" type="number" min="1" step="1" aria-invalid={!!errors.purchaseQuantity} value={form.purchaseQuantity} onChange={e => set('purchaseQuantity', Number(e.target.value))} /></Field>
          <Field label={tr('購入単位 *')} name="purchaseUnit" error={errors.purchaseUnit}><select id="purchaseUnit" aria-invalid={!!errors.purchaseUnit} value={form.purchaseUnit} onChange={e => set('purchaseUnit', e.target.value)}><option value="">{locale==='en'?'Select purchase unit':'購入単位を選択'}</option>{['2core_pack','license','user','device','server','other'].map(key => <option key={key} value={key}>{tr(unitLabels[key])}</option>)}</select></Field>
          <Field label={tr('算定単位 *')} name="calculationUnit" error={errors.calculationUnit}><select id="calculationUnit" aria-invalid={!!errors.calculationUnit} value={form.calculationUnit} onChange={e => set('calculationUnit', e.target.value)}><option value="">{locale==='en'?'Select calculation unit':'算定単位を選択'}</option>{['core','user','device','server','other'].map(key => <option key={key} value={key}>{tr(unitLabels[key])}</option>)}</select></Field>
          <Field label={locale==='en'?'Quantity basis *':'数量換算根拠 *'} name="quantityNormalizationMode" error={errors.quantityNormalizationMode} hint={locale==='en'?'Oracle metric quantities are copied from the selected metric in the supporting record, not converted from CPUs, cores, OCPUs, or generic users.':'Oracle指標は根拠に記載された単位の数量を転記します。CPU・コア・OCPU・一般ユーザーから換算しません。'}><select id="quantityNormalizationMode" aria-invalid={!!errors.quantityNormalizationMode} value={form.quantityNormalizationMode??''} onChange={e=>set('quantityNormalizationMode',e.target.value)}><option value="">{locale==='en'?'Select basis':'根拠を選択'}</option><option value="product_rule">{locale==='en'?'Product rule / recorded metric':'製品設定／記録した指標'}</option><option value="user_entitlement_1to1">{locale==='en'?'Evidence-backed generic user 1:1':'一般ユーザー数の根拠付き1:1'}</option></select></Field>
          {(form.manufacturer.trim().toLowerCase()==='oracle'||form.oracleMetric||form.oracleMetricBasis) && <><Field label={locale==='en'?'Oracle metric *':'Oracle指標 *'} name="oracleMetric" error={errors.oracleMetric}><select id="oracleMetric" aria-invalid={!!errors.oracleMetric} value={form.oracleMetric??''} onChange={e=>set('oracleMetric',e.target.value)}><option value="">{locale==='en'?'Select explicitly':'明示選択してください'}</option><option value="processor">Processor</option><option value="nup">NUP (Named User Plus)</option></select></Field><Field label={locale==='en'?'Oracle metric evidence class *':'Oracle指標の根拠区分 *'} name="oracleMetricBasis" error={errors.oracleMetricBasis} hint={locale==='en'?'A recorded contract is still a self-checked entry, not a compliance guarantee. Drafts may leave this unselected.':'契約根拠の記録も入力者の自己確認で、適合保証ではありません。仮登録では未選択可。'}><select id="oracleMetricBasis" aria-invalid={!!errors.oracleMetricBasis} value={form.oracleMetricBasis??''} onChange={e=>set('oracleMetricBasis',e.target.value)}><option value="">{locale==='en'?'Select explicitly':'明示選択してください'}</option><option value="demo_fixture">{locale==='en'?'Fictional DEMO fixture':'架空DEMOの入力'}</option><option value="contract_recorded">{locale==='en'?'Quantity recorded from contract evidence':'契約根拠に記載された権利数量'}</option></select></Field></>}
        </div><div className="calculation"><div><span>{tr('換算係数')}</span><strong>{factor ?? tr('未確認')}</strong></div><div><span>{tr('保有ライセンス数')}</span><strong>{calculated === null ? tr('未算定') : fmtCount(calculated)}</strong><small>{calculated === null ? tr('0ではありません。確認済み設定がないため計算しません。') : `${tr('算定単位 *').replace(' *','')}: ${tr(unitLabels[form.oracleMetricBasis&&form.oracleMetric?form.oracleMetric:form.calculationUnit])}`}</small></div><p>{tr('購入単位と算定単位は別々に保存します。')}</p></div></section>

        <section className="card"><h2>{tr('購入・契約')}</h2><div className="grid">
          <Field label={tr('購入先')} name="vendor"><input id="vendor" value={form.vendor ?? ''} onChange={e => set('vendor', e.target.value)} /></Field>
          {([['purchaseDate','購入日'],['startDate','開始日'],['endDate','終了日'],['nextRenewalDate','次回更新日'],['cancellationDeadline','解約通知期限']] as const).map(([name,label]) => <Field key={name} label={tr(label)} name={name} error={errors[name]}><input id={name} type="date" aria-invalid={!!errors[name]} value={form[name] ?? ''} onChange={e => set(name, e.target.value)} /></Field>)}
          <Field label={tr('更新')} name="renewalOption"><select id="renewalOption" value={form.renewalOption} onChange={e => set('renewalOption', e.target.value)}><option value="yes">{tr('あり')}</option><option value="no">{tr('なし')}</option><option value="unknown">{tr('不明')}</option><option value="not_applicable">{tr('該当なし')}</option></select></Field>
        </div></section>

        <section className="card"><h2>{tr('利用条件・管理')}</h2><div className="grid">
          <Field label={tr('保有組織 *')} name="ownerOrganization" error={errors.ownerOrganization}><input id="ownerOrganization" aria-invalid={!!errors.ownerOrganization} value={form.ownerOrganization} onChange={e => set('ownerOrganization', e.target.value)} /></Field>
          <Field label={tr('利用可能製品版・環境')} name="allowedEnvironment" error={errors.allowedEnvironment}><input id="allowedEnvironment" aria-invalid={!!errors.allowedEnvironment} value={form.allowedEnvironment ?? ''} onChange={e => set('allowedEnvironment', e.target.value)} /></Field>
          <Field label={tr('根拠参照先')} name="evidenceReference" error={errors.evidenceReference} hint={tr('文字列として保存するだけで、URLを自動取得しません。')}><input id="evidenceReference" aria-invalid={!!errors.evidenceReference} value={form.evidenceReference ?? ''} onChange={e => set('evidenceReference', e.target.value)} /></Field>
          <Field label={tr('未確認事項備考')} name="openQuestions"><textarea id="openQuestions" value={form.openQuestions ?? ''} onChange={e => set('openQuestions', e.target.value)} /></Field>
          <Field label={tr('担当者 *')} name="managerName" error={errors.managerName}><input id="managerName" value={form.managerName} onChange={e => set('managerName', e.target.value)} /></Field>
          <Field label={tr('部署 *')} name="department" error={errors.department}><input id="department" value={form.department} onChange={e => set('department', e.target.value)} /></Field>
          <Field label={tr('状態')} name="recordStatus"><select id="recordStatus" value={form.recordStatus} onChange={e => set('recordStatus', e.target.value)}><option value="active">{tr('有効')}</option><option value="ended">{tr('終了')}</option><option value="cancelled">{tr('取消')}</option></select></Field>
        </div></section>
        <div className="confirmation-note">{tr('「確認して登録」は、デモ利用者本人が入力項目を確認した状態です。契約適合・法的適合を保証しません。要確認の保有は、将来の有効保有数へ自動充当しません。')}</div>
        <div className="actions"><button type="button" className="ghost" onClick={cancel} disabled={busy}>{tr('キャンセル')}</button><button type="button" className="secondary" onClick={() => submit('draft')} disabled={busy}>{busy ? tr('保存中…') : tr('仮登録')}</button><button type="button" className="primary" onClick={() => submit('confirmed')} disabled={busy}>{busy ? tr('保存中…') : tr('確認して登録')}</button></div>
        <section className="card"><h2>{locale==='en'?'Consumption assignment':'消費割当方式'}</h2><div className="grid"><Field label={locale==='en'?'Assignment mode':'割当方式'} name="consumptionMode" error={errors.consumptionMode}><select id="consumptionMode" value={form.consumptionMode} onChange={e=>set('consumptionMode',e.target.value)}><option value="none">{locale==='en'?'Not enabled / specialized':'対象外・専用方式'}</option><option value="manual_hardware">{locale==='en'?'Manual hardware assignment (same-unit 1:1)':'機器への手動割当（同一単位1:1）'}</option></select></Field></div><p className="section-help">{locale==='en'?'Manual assignment requires matching device/device or server/server units and verified evidence. Verification records the operator review; it is not a contract-compliance guarantee.':'手動割当は端末/端末またはサーバー/サーバーの同一単位と確認済み根拠が必要です。確認済みは入力者による確認記録であり、契約適合を保証しません。'}</p></section>
      </form>}

      {view === 'list' && <section><div className="page-heading"><div><p className="eyebrow">{locale === 'en' ? 'Software licenses / complete ledger' : 'ソフトウェアライセンス／全件台帳'}</p><h1>{locale === 'en' ? 'All Licenses' : 'すべてのライセンス'}</h1><p>{locale === 'en' ? 'The complete holdings ledger, including Microsoft and Oracle. Use the product-specific views for additional classification and estimates.' : 'MicrosoftやOracleを含む保有ライセンスの全件台帳です。製品固有の分類や試算は製品別表示から確認できます。'}</p><p>{locale==='en'?'Oracle Processor and NUP are distinct recorded metrics; open a record to check whether its quantity is fictional DEMO or contract-evidence-recorded. Neither is an automatic compliance determination.':'Oracle ProcessorとNUPは別指標です。詳細で架空DEMOか契約根拠に記録された数量かを確認できます。どちらも契約適合の自動判定ではありません。'}</p></div><button className="primary" onClick={() => navigate('register')}>{tr('新規登録')}</button></div>
        <div className="card asset-list-controls"><label className="license-search-field"><span>{locale === 'en' ? 'Search product or manufacturer' : '製品名・メーカーで検索'}</span><input type="search" value={licenseSearch} onChange={event=>setLicenseSearch(event.target.value)} placeholder={locale === 'en' ? 'Product, manufacturer, or ID' : '製品名・メーカー・管理番号'} /></label><label><span>{locale === 'en' ? 'State' : '状態'}</span><select value={assetStateFilter} onChange={event=>navigate('list',{assetState:event.target.value as AssetStateFilter})}><option value="active">{locale === 'en' ? 'In use' : '利用中'}</option><option value="inactive">{locale === 'en' ? 'Ended / cancelled' : '廃棄・終了済み'}</option><option value="all">{locale === 'en' ? 'All' : 'すべて'}</option></select></label><label><span>{locale === 'en' ? 'Contract type' : '契約区分'}</span><select value={licenseContractFilter} onChange={event=>navigate('list',{licenseContract:event.target.value as LicenseContractFilter})}><option value="all">{locale === 'en' ? 'All contract types' : 'すべての契約区分'}</option><option value="perpetual">{locale === 'en' ? 'Perpetual / buyout' : '買い切り（永続）'}</option><option value="subscription">{locale === 'en' ? 'Subscription' : 'サブスクリプション'}</option></select></label></div>
        <PaginatedList items={visibleLicenseItems} locale={locale} resetKey={`${assetStateFilter}|${licenseContractFilter}|${licenseSearch}`}>{pageLicenseItems=><div className="card table-wrap"><table><thead><tr><th>{tr('管理番号')}</th><th>{tr('製品')}</th><th>{tr('購入')}</th><th>{tr('保有（算定）')}</th><th>{tr('確認')}</th><th>{tr('状態')}</th><th>{tr('更新日時（JST）')}</th></tr></thead><tbody>{pageLicenseItems.length === 0 ? <tr><td colSpan={7}>{locale === 'en' ? 'No licenses match the current filters.' : '現在のフィルターに一致するライセンスはありません。'}</td></tr> : pageLicenseItems.map(item => <tr key={item.id}><td><button className="link" onClick={() => openDetail(item.id)}>{item.managementCode}</button></td><td>{item.manufacturer} {item.productName}<small>{item.productVersion} {item.editionPlan}</small></td><td>{fmtCount(item.purchaseQuantity)} {tr(unitLabels[item.purchaseUnit])}</td><td>{item.calculatedLicenses === null ? tr('未算定') : fmtCount(item.calculatedLicenses)} {item.calculatedLicenses !== null && tr(unitLabels[item.oracleMetric??item.calculationUnit])}</td><td><span className={`badge ${item.verificationStatus}`}>{tr(statusLabels[item.verificationStatus])}</span></td><td>{tr(statusLabels[item.recordStatus])}</td><td>{fmtDateTime(item.updatedAt)}</td></tr>)}</tbody></table></div>}</PaginatedList>
      </section>}

      {view === 'renewals' && <section><div className="renewal-heading"><div className="renewal-heading-parent"><h1>{locale === 'en' ? 'Contracts & Subscriptions' : '契約・サブスク管理'}</h1><a href="?view=contracts" onClick={event => { if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); navigate('contracts'); }}>{locale === 'en' ? 'Back to Contracts & Subscriptions' : '契約・サブスク管理へ戻る'}</a></div><div className="renewal-heading-child"><div><h2>{locale === 'en' ? 'Contract deadline list' : '契約期限一覧'}</h2><p>{locale === 'en' ? `Reference date ${renewalToday} (Asia/Tokyo). Contract end, renewal, and cancellation deadlines are shown separately.` : `基準日 ${renewalToday}（Asia/Tokyo）。契約終了日・次回更新日・解約通知期限を別々に表示します。`}</p></div><div className="segmented" role="group" aria-label={tr('表示形式')}><button className={renewalDisplay === 'table' ? 'active' : ''} onClick={() => setRenewalDisplay('table')}><Table2 aria-hidden="true" />{tr('一覧')}</button><button className={renewalDisplay === 'timeline' ? 'active' : ''} onClick={() => { setRenewalContractScope(null); setRenewalDisplay('timeline'); }}><GanttChart aria-hidden="true" />{tr('タイムライン')}</button></div></div></div>
        <ContractPeriodCards summary={contractSummary} loading={contractSummaryLoading} error={contractSummaryError} scope={renewalContractScope} locale={locale} onSelect={scope => { setRenewalContractScope(scope); setRenewalDisplay('table'); }} />
        <p className="summary-caption">{tr('期限イベント件数です。同じ契約でも3種類の期限を別件として数え、累積条件同士の件数は重複します。')}</p>
        <div className="renewal-summary">{(['overdue','today','within7','within30','within90','within180','within1year','perpetual','unset'] as const).map(filter => <button key={filter} className={`card renewal-summary-card ${renewalContractScope === null && renewalFilter === filter ? 'selected' : ''}`} aria-pressed={renewalContractScope === null && renewalFilter === filter} onClick={() => { setRenewalContractScope(null); setRenewalFilter(filter); }}><span>{tr(renewalCategoryLabels[filter])}</span><strong>{fmtCount(filterRenewalEvents(renewalEvents, filter, renewalToday).length)}</strong></button>)}</div>
        {renewalContractScope !== null && contractSummary && <RenewalContractList rows={renewalContractScope === 'allRegistered' ? contractSummary.rows : contractSummary.rows.filter(row => row.futureStatus === 'confirmed' || row.futureStatus === 'needs_review')} scope={renewalContractScope} locale={locale} onOpen={openDetail} onBack={() => setRenewalContractScope(null)} />}
        {renewalContractScope === null && <div className="card renewal-controls"><Field label={tr('期限区分')} name="renewalFilter"><select id="renewalFilter" value={renewalFilter} onChange={e => setRenewalFilter(e.target.value as RenewalFilter)}><option value="all">{tr('すべての期限イベント')}</option><option value="overdue">{tr('期限切れ')}</option><option value="today">{tr('今日')}</option><option value="within7">{tr('1〜7日後（排他的区分）')}</option><option value="within30">{tr('8〜30日後（排他的区分）')}</option><option value="within90">{tr('今日〜90日後（累積・両端含む）')}</option><option value="within180">{tr('今日〜180日後（累積・両端含む）')}</option><option value="within1year">{tr('今日〜翌年同日（累積・両端含む）')}</option><option value="future">{tr('30日超（排他的区分）')}</option><option value="perpetual">{tr('買い切り（永続契約・日付なし）')}</option><option value="unset">{tr('未設定')}</option></select></Field><Field label={tr('並べ替え')} name="renewalSort"><select id="renewalSort" value={renewalSort} onChange={e => setRenewalSort(e.target.value as RenewalSort)}><option value="dateAsc">{tr('期限が近い順')}</option><option value="dateDesc">{tr('期限が遠い順')}</option><option value="management">{tr('管理番号順')}</option></select></Field>{renewalDisplay === 'timeline' && <Field label={tr('表示期間')} name="timelineMonths"><select id="timelineMonths" value={timelineMonths} onChange={e => setTimelineMonths(Number(e.target.value))}><option value={12}>{tr('12カ月')}</option><option value={24}>{tr('24カ月')}</option><option value={36}>{tr('36カ月')}</option></select></Field>}<button className="ghost" onClick={() => { setRenewalFilter('all'); setRenewalSort('dateAsc'); }}>{tr('条件をクリア')}</button></div>}
        {renewalContractScope === null && <div className="warning"><strong>{tr('「未設定」は期限なしの確定ではありません。')}</strong> {tr('明示的な永続契約の日付なし項目だけを「買い切り」と表示します。買い切りでも登録済みの日付は期限イベントとして表示します。')}</div>}
        {renewalContractScope === null && renewalDisplay === 'table' && <PaginatedList items={visibleRenewalEvents} locale={locale} resetKey={`${renewalFilter}|${renewalSort}`}>{pageRenewalEvents=><div className="card table-wrap"><table className="renewal-deadline-table"><colgroup><col className="renewal-col-type"/><col className="renewal-col-date"/><col className="renewal-col-contract"/><col className="renewal-col-product"/><col className="renewal-col-manager"/><col className="renewal-col-actions"/></colgroup><thead><tr><th>{tr('期限区分')}</th><th>{tr('日付')}</th><th>{tr('契約')}</th><th>{tr('製品')}</th><th>{tr('担当・更新')}</th><th>{tr('操作')}</th></tr></thead><tbody>{pageRenewalEvents.length === 0 ? <tr><td colSpan={6}>{tr('条件に一致する期限情報はありません。')}</td></tr> : pageRenewalEvents.map(event => { const item = items.find(candidate => candidate.id === event.licenseId); return <tr key={event.eventId}><td>{tr(event.typeLabel)}<small><span className={`badge renewal-${event.category}`}>{tr(renewalCategoryLabels[event.category])}</span></small></td><td>{event.date ?? tr(event.category === 'perpetual' ? '買い切り' : '未設定')}{event.date === null && <small>{tr(event.category === 'perpetual' ? '契約区分: 永続／この期限項目は適用なし' : '期限なしとは確定していません')}</small>}</td><td><button className="link" onClick={() => openDetail(event.licenseId)}>{event.managementCode}</button></td><td>{event.productLabel}</td><td>{event.managerName}<small>{tr(renewalOptionLabels[event.renewalOption])}</small></td><td><div className="row-actions"><button className="secondary small-button" onClick={() => openDetail(event.licenseId)}>{tr('詳細')}</button>{item && <button className="secondary small-button" onClick={() => openEdit(item)}>{tr('編集')}</button>}</div></td></tr>; })}</tbody></table></div>}</PaginatedList>}
        {renewalContractScope === null && renewalDisplay === 'timeline' && <AwsCommitmentTimeline items={awsCommitments} today={renewalToday} months={timelineMonths} locale={locale} onOpen={() => navigate('aws')} />}
        {renewalContractScope === null && renewalDisplay === 'timeline' && <RenewalTimeline items={items} visibleEvents={visibleRenewalEvents} today={renewalToday} months={timelineMonths} tr={tr} locale={locale} resetKey={`${renewalFilter}|${renewalSort}`} onOpen={openDetail} />}
      </section>}

      {view === 'edit' && selected && <section><div className="page-heading"><div><p className="eyebrow">{tr('保有・契約')}</p><h1>{locale === 'en' ? `Edit ${selected.managementCode}` : `${selected.managementCode} を編集`}</h1><p>{locale === 'en' ? `Updating from version ${selected.version}; conflicts are never overwritten.` : `version ${selected.version} を基準に更新します。競合時は上書きしません。`}</p></div><button className="secondary" onClick={() => { setImpact(null); setView('detail'); }}>{tr('編集をキャンセル')}</button></div>
        <div className="card"><h2>{tr('製品・数量・適用条件')}</h2><div className="grid">
          <Field label={tr('メーカー *')} name="editManufacturer" error={errors.manufacturer}><input id="editManufacturer" aria-invalid={!!errors.manufacturer} value={form.manufacturer} onChange={e => set('manufacturer', e.target.value)} /></Field>
          <Field label={tr('製品名 *')} name="editProductName" error={errors.productName}><input id="editProductName" aria-invalid={!!errors.productName} value={form.productName} onChange={e => set('productName', e.target.value)} /></Field>
          <Field label={tr('バージョン')} name="editVersion"><input id="editVersion" value={form.productVersion ?? ''} onChange={e => set('productVersion', e.target.value)} /></Field>
          <Field label={tr('エディション／プラン')} name="editEdition" error={errors.editionPlan}><input id="editEdition" aria-invalid={!!errors.editionPlan} value={form.editionPlan ?? ''} onChange={e => set('editionPlan', e.target.value)} /></Field>
          <Field label={tr('契約区分 *').replace(' *','')} name="editContractType"><select id="editContractType" value={form.contractType} onChange={e=>set('contractType',e.target.value)}><option value="perpetual">{tr('永続')}</option><option value="subscription">{tr('サブスクリプション')}</option><option value="unknown">{tr('不明')}</option></select></Field>
          <Field label={tr('購入数量 *')} name="editQuantity" error={errors.purchaseQuantity}><input id="editQuantity" type="number" min="1" step="1" aria-invalid={!!errors.purchaseQuantity} value={form.purchaseQuantity} onChange={e => set('purchaseQuantity', Number(e.target.value))} /></Field>
          <Field label={tr('購入単位 *').replace(' *','')} name="editPurchaseUnit" error={errors.purchaseUnit}><select id="editPurchaseUnit" value={form.purchaseUnit} onChange={e => set('purchaseUnit', e.target.value)}>{['2core_pack','license','user','device','server','other'].map(key => <option key={key} value={key}>{tr(unitLabels[key])}</option>)}</select></Field>
          <Field label={tr('算定単位 *').replace(' *','')} name="editCalculationUnit"><select id="editCalculationUnit" value={form.calculationUnit} onChange={e => set('calculationUnit', e.target.value)}>{['core','user','device','server','other'].map(key => <option key={key} value={key}>{tr(unitLabels[key])}</option>)}</select></Field>
          <Field label={locale==='en'?'Quantity normalization evidence':'数量換算根拠'} name="editQuantityNormalization" error={errors.quantityNormalizationMode}><select id="editQuantityNormalization" value={form.quantityNormalizationMode??'product_rule'} onChange={e=>set('quantityNormalizationMode',e.target.value)}><option value="product_rule">{locale==='en'?'Verified product rule / unverified':'確認済み製品設定／未確認'}</option><option value="user_entitlement_1to1">{locale==='en'?'Evidence-backed user-to-user 1:1 holding':'証憑上のユーザー数を1:1保有として確認'}</option></select></Field>
          {(form.manufacturer.trim().toLowerCase()==='oracle'||form.oracleMetric||form.oracleMetricBasis) && <><Field label={locale==='en'?'Oracle metric *':'Oracle指標 *'} name="editOracleMetric" error={errors.oracleMetric}><select id="editOracleMetric" aria-invalid={!!errors.oracleMetric} disabled={selected.oracleMetricBasis==='demo_fixture'} value={form.oracleMetric??''} onChange={e=>set('oracleMetric',e.target.value)}><option value="">{locale==='en'?'Select explicitly':'明示選択してください'}</option><option value="processor">Processor</option><option value="nup">NUP (Named User Plus)</option></select></Field><Field label={locale==='en'?'Oracle metric evidence class *':'Oracle指標の根拠区分 *'} name="editOracleMetricBasis" error={errors.oracleMetricBasis} hint={selected.oracleMetricBasis?locale==='en'?'Evidence class is immutable after registration. DEMO cannot become a contract record.':'登録後の根拠区分は変更できません。DEMOを契約記録には変換できません。':locale==='en'?'Select explicitly; self-checked, not a contract-compliance guarantee.':'明示選択してください。入力者による確認であり契約適合保証ではありません。'}><select id="editOracleMetricBasis" aria-invalid={!!errors.oracleMetricBasis} disabled={!!selected.oracleMetricBasis} value={form.oracleMetricBasis??''} onChange={e=>set('oracleMetricBasis',e.target.value)}><option value="">{locale==='en'?'Select explicitly':'明示選択してください'}</option><option value="demo_fixture">{locale==='en'?'Fictional DEMO fixture':'架空DEMOの投入値'}</option><option value="contract_recorded">{locale==='en'?'Quantity recorded from contract evidence':'契約根拠に記載された数量'}</option></select></Field></>}
          <Field label={locale==='en'?'Assignment mode':'割当方式'} name="editConsumptionMode" error={errors.consumptionMode}><select id="editConsumptionMode" value={form.consumptionMode} onChange={e=>set('consumptionMode',e.target.value)}><option value="none">{locale==='en'?'Not enabled / specialized':'対象外・専用方式'}</option><option value="manual_hardware">{locale==='en'?'Manual hardware assignment (same-unit 1:1)':'機器への手動割当（同一単位1:1）'}</option></select></Field>
          <Field label={tr('確認状態')} name="editMode"><select id="editMode" value={form.mode} onChange={e => set('mode', e.target.value)}><option value="draft">{tr('要確認')}</option><option value="confirmed">{tr('確認済み')}</option></select></Field>
          <Field label={tr('保有組織')} name="editOwner" error={errors.ownerOrganization}><input id="editOwner" value={form.ownerOrganization} onChange={e => set('ownerOrganization', e.target.value)} /></Field>
          <Field label={tr('利用可能製品版・環境')} name="editEnvironment" error={errors.allowedEnvironment}><input id="editEnvironment" aria-invalid={!!errors.allowedEnvironment} value={form.allowedEnvironment ?? ''} onChange={e => set('allowedEnvironment', e.target.value)} /></Field>
          <Field label={tr('根拠参照先')} name="editEvidence" error={errors.evidenceReference}><input id="editEvidence" aria-invalid={!!errors.evidenceReference} value={form.evidenceReference ?? ''} onChange={e => set('evidenceReference', e.target.value)} /></Field>
          <Field label={tr('状態')} name="editStatus"><select id="editStatus" value={form.recordStatus} onChange={e => set('recordStatus', e.target.value)}><option value="active">{tr('有効')}</option><option value="ended">{tr('終了')}</option><option value="cancelled">{tr('取消')}</option></select></Field>
          <Field label={tr('開始日')} name="editStart" error={errors.startDate}><input id="editStart" type="date" value={form.startDate ?? ''} onChange={e => set('startDate', e.target.value)} /></Field>
          <Field label={tr('終了日')} name="editEnd" error={errors.endDate}><input id="editEnd" type="date" value={form.endDate ?? ''} onChange={e => set('endDate', e.target.value)} /></Field>
          <Field label={tr('購入日')} name="editPurchaseDate" error={errors.purchaseDate}><input id="editPurchaseDate" type="date" value={form.purchaseDate??''} onChange={e=>set('purchaseDate',e.target.value)}/></Field>
        </div><div className="calculation"><div><span>{tr('換算係数')}</span><strong>{factor ?? tr('未確認')}</strong></div><div><span>{tr('更新後の保有数')}</span><strong>{calculated === null ? tr('未算定') : fmtCount(calculated)}</strong></div></div></div>
        <div className="card"><h2>{tr('契約更新情報')}</h2><p className="section-help">{tr('未設定は「期限なし」の確定ではありません。根拠資料を確認して入力してください。')}</p><div className="grid">
          <Field label={tr('正式契約／注文番号')} name="editSourceContract"><input id="editSourceContract" value={form.sourceContractNumber ?? ''} onChange={e => set('sourceContractNumber', e.target.value)} /></Field>
          <Field label={tr('購入先')} name="editVendor"><input id="editVendor" value={form.vendor ?? ''} onChange={e => set('vendor', e.target.value)} /></Field>
          <Field label={tr('更新')} name="editRenewalOption"><select id="editRenewalOption" value={form.renewalOption} onChange={e => set('renewalOption', e.target.value)}><option value="yes">{tr('あり')}</option><option value="no">{tr('なし')}</option><option value="unknown">{tr('不明')}</option><option value="not_applicable">{tr('該当なし')}</option></select></Field>
          <Field label={tr('次回更新日')} name="editNextRenewal" error={errors.nextRenewalDate}><input id="editNextRenewal" type="date" value={form.nextRenewalDate ?? ''} onChange={e => set('nextRenewalDate', e.target.value)} /></Field>
          <Field label={tr('解約通知期限')} name="editCancellationDeadline" error={errors.cancellationDeadline}><input id="editCancellationDeadline" type="date" value={form.cancellationDeadline ?? ''} onChange={e => set('cancellationDeadline', e.target.value)} /></Field>
          <Field label={tr('未確認事項備考')} name="editOpenQuestions"><textarea id="editOpenQuestions" value={form.openQuestions ?? ''} onChange={e => set('openQuestions', e.target.value)} /></Field>
        </div></div>
        {impact && <div className="impact-panel" role="alert"><h2>{locale==='en'?'Confirm the effect of this change':'変更の影響を確認'}</h2><p>{impact.length ? tr('この変更後、次のサーバーで充当対象外になります。データは削除せず、割当履歴を保持します。') : locale==='en'?'The recorded Oracle metric or quantity will change. Review the contract evidence and separate summaries before updating. This does not verify license compliance.':'記録されたOracle指標または数量が変わります。契約根拠と指標別集計を確認してから更新してください。契約適合を保証するものではありません。'}</p>{impact.length>0&&<ul>{impact.map((item) => <li key={item.serverName}><strong>{item.serverName}</strong>: {item.after.reasons.map(reason => tr(reason)).join(locale === 'en' ? ', ' : '、') || (locale === 'en' ? 'Verification status will be reduced.' : '確認状態が低下します')}</li>)}</ul>}<button className="danger" onClick={() => submitEdit(true)} disabled={busy}>{tr('影響を確認して更新')}</button></div>}
        <div className="actions"><button className="ghost" onClick={() => setView('detail')}>{tr('キャンセル')}</button><button className="primary" onClick={() => submitEdit(false)} disabled={busy}>{busy ? tr('更新中…') : tr('更新内容を確認')}</button></div>
      </section>}

      {view === 'servers' && <section><div className="page-heading"><div><p className="eyebrow">{tr('サーバー・割当')}</p><h1>{tr('サーバーと不足判定')}</h1><p>{tr('物理CPU構成を登録し、保有契約とは別に割当を管理します。')}</p></div></div>
        <div className="card"><div className="form-card-heading"><h2>{tr('サーバー登録')}</h2><button type="button" className="secondary" onClick={fillServerSample}>{locale === 'en' ? 'Fill server sample' : 'サーバーサンプル入力'}</button></div><p className="section-help">{locale === 'en' ? 'New entries start blank. The sample only fills fictional values and does not save.' : '新規フォームは空欄から開始します。サンプルは架空値を入力するだけで保存しません。'}</p><div className="grid"><Field label={tr('サーバー名 *')} name="serverName"><input id="serverName" value={serverForm.serverName} onChange={e => setServerForm(old => ({ ...old, serverName: e.target.value }))} /></Field><Field label={tr('組織 *')} name="serverOrg"><input id="serverOrg" value={serverForm.ownerOrganization} onChange={e => setServerForm(old => ({ ...old, ownerOrganization: e.target.value }))} /></Field><Field label={tr('環境 *')} name="serverEnvironment"><input id="serverEnvironment" value={serverForm.environment} onChange={e => setServerForm(old => ({ ...old, environment: e.target.value }))} /></Field></div><CpuTopologyInput value={serverForm.topology} onChange={(topology) => setServerForm((old) => ({ ...old, topology }))} tr={tr} maxCores={1024} /><div className="inline-action"><button className="primary" onClick={createServer} disabled={busy}>{tr('サーバー登録')}</button></div></div>
        <PaginatedList items={servers} locale={locale} resetKey={'servers'}>{pageServers=><div className="card table-wrap"><table><thead><tr><th>{tr('管理番号')}</th><th>{tr('サーバー')}</th><th>{tr('CPU構成')}</th><th>{tr('必要')}</th><th>{tr('有効割当')}</th><th>{tr('割当不足')}</th><th>{tr('利用可能未割当')}</th><th>{tr('追加購入')}</th></tr></thead><tbody>{pageServers.length === 0 ? <tr><td colSpan={8}>{tr('サーバーはまだありません。')}</td></tr> : pageServers.map(server => <tr key={server.id}><td><button className="link" onClick={() => openServer(server.id)}>{server.managementCode}</button></td><td>{server.serverName}<small>{server.ownerOrganization}</small></td><td>{server.coresPerCpu.join(' + ')} {tr('コア')}</td><td>{fmtCount(server.metrics.required)}</td><td>{fmtCount(server.metrics.effectiveAssigned)}</td><td>{fmtCount(server.metrics.allocationShortfall)}</td><td>{fmtCount(server.metrics.applicableUnallocated)}</td><td>{fmtCount(server.metrics.provisionalAdditionalPurchase)}{!server.metrics.additionalPurchaseDefinitive && <small>{tr('暫定値・未確認保有あり')}</small>}</td></tr>)}</tbody></table></div>}</PaginatedList>
      </section>}

      {view === 'serverDetail' && selectedServer && <section><div className="page-heading"><div><p className="eyebrow">{tr('サーバー・割当')}</p><h1>{selectedServer.serverName}</h1><p>{selectedServer.managementCode} / CPU {selectedServer.coresPerCpu.join(' + ')} {tr('コア')}</p></div><button className="secondary" onClick={() => setView('servers')}>{tr('一覧へ戻る')}</button></div>
        <div className="metric-grid">{([['必要',selectedServer.metrics.required],['有効割当',selectedServer.metrics.effectiveAssigned],['割当不足',selectedServer.metrics.allocationShortfall],['利用可能未割当',selectedServer.metrics.applicableUnallocated],['暫定追加購入',selectedServer.metrics.provisionalAdditionalPurchase]] as const).map(([label,value]) => <div className="card summary-card" key={label}><span>{tr(label)}</span><strong>{fmtCount(value)}</strong><small>{tr('算定単位 *').replace(' *','')}: {tr('コア')}</small></div>)}</div>
        {!selectedServer.metrics.additionalPurchaseDefinitive && <div className="warning"><strong>{tr('追加購入必要は確定できません。')}</strong> {tr('関連する未確認保有があります。条件確認後に再計算してください。')}</div>}
        <div className="card"><h2>{tr('保有契約を割当')}</h2><p className="section-help">{locale==='en'?'Allocation and license holding edits are separate. Open a management code below to review or edit the holding; Release changes only this allocation.':'割当と保有契約の編集は別操作です。下の管理番号から保有詳細を開いて確認・編集できます。「解除」はこの割当だけを変更します。'}</p><div className="grid"><Field label={tr('保有ライセンス')} name="allocationLicense"><select id="allocationLicense" value={allocationForm.licenseId} onChange={e => setAllocationForm(old => ({ ...old, licenseId: e.target.value }))}><option value="">{tr('選択してください')}</option>{items.map(item => <option key={item.id} value={item.id}>{item.managementCode} — {item.productName} ({tr('保有（算定）')}: {item.calculatedLicenses === null ? tr('未算定') : fmtCount(item.calculatedLicenses)})</option>)}</select></Field><Field label={tr('割当数')} name="allocationQuantity"><input id="allocationQuantity" type="number" min="1" step="1" value={allocationForm.quantity} placeholder="1" onChange={e => setAllocationForm(old => ({ ...old, quantity: e.target.value===''?'':Number(e.target.value) }))} /></Field><Field label={tr('担当者 *')} name="allocationManager"><input value={allocationForm.managerName} placeholder={locale==='en'?'e.g. operator name':'例: 担当者名'} onChange={e=>setAllocationForm(old=>({...old,managerName:e.target.value}))}/></Field></div><div className="inline-action"><button className="primary" onClick={allocateLicense} disabled={busy||!allocationForm.licenseId||allocationForm.quantity===''||!allocationForm.managerName.trim()}>{tr('割当を保存')}</button></div></div>
        <div className="card table-wrap"><table><thead><tr><th>{tr('保有契約')}</th><th>{tr('数量')}</th><th>{tr('状態')}</th><th>{tr('登録日時（JST）')}</th><th>{tr('操作')}</th></tr></thead><tbody>{selectedServer.allocations.length === 0 ? <tr><td colSpan={5}>{tr('割当はまだありません。')}</td></tr> : selectedServer.allocations.map(allocation => <tr key={allocation.id}><td><button className="link holding-detail-link" onClick={()=>openDetail(allocation.licenseId)}>{allocation.license?.managementCode ?? allocation.licenseId}</button><small>{allocation.license?.productName}</small></td><td>{fmtCount(allocation.allocatedQuantity)} {tr('コア')}</td><td>{tr(allocation.status === 'active' ? '有効' : allocation.status === 'released' ? '解除済み' : '失効')}</td><td>{fmtDateTime(allocation.createdAt)}</td><td>{allocation.status === 'active' ? <button className="secondary small-button" onClick={() => releaseAllocation(allocation)} disabled={busy}>{tr('解除')}</button> : '—'}</td></tr>)}</tbody></table></div>
      </section>}

      {view === 'data' && <section><div className="page-heading"><div><p className="eyebrow">{tr('データ管理')}</p><h1>{locale === 'en' ? 'Backup & Restore' : 'バックアップ・復元'}</h1><p>{tr('DB版専用のJSONです。旧localStorage試作のファイルは自動移行しません。')}</p></div></div>
        <div className="card"><h2>{tr('バックアップを書き出す')}</h2><p className="section-help">{locale === 'en' ? 'Includes holdings, servers, CPUs, allocations, and change history. Do not use real data in this unauthenticated local prototype.' : '保有、サーバー、CPU、割当、変更履歴を含みます。認証のないローカル試作なので、実データは使用しないでください。'}</p><button className="primary" onClick={() => downloadUrl('/api/backups/export', 'oshin-d1-backup.json')}>{tr('JSONをダウンロード')}</button></div>
        <div className="card"><h2>{tr('バックアップを検証')}</h2><p className="section-help">{locale === 'en' ? 'Selecting a file does not restore it. The API validates format, schema, checksum, references, quantities, history, and merge conflicts. Maximum 2,000,000 bytes.' : '選択しただけでは復元しません。最大2,000,000バイト。形式、スキーマ版、チェックサム、参照、数量、履歴、マージ競合をAPIで検証します。'}</p><Field label={tr('DB版JSONファイル')} name="backupFile"><input ref={restoreFileInput} id="backupFile" type="file" accept="application/json,.json" onChange={e => previewBackupFile(e.target.files?.[0])} /></Field><Field label={locale==='en'?'Restore actor *':'復元担当者 *'} name="restoreActor"><input value={restoreActor} placeholder={locale==='en'?'e.g. operator name':'例: 担当者名'} onChange={e=>setRestoreActor(e.target.value)}/></Field></div>
        {restorePreview && <div className="card preview-card"><h2>{locale==='en'?'Non-destructive merge preview':'非破壊マージ復元プレビュー'}</h2><div className="detail-grid"><div><span>{locale==='en'?'Mode':'方式'}</span><strong>{restorePreview.mergeMode==='empty_database_recovery'?(locale==='en'?'Empty database recovery':'空DB完全復旧'):(locale==='en'?'Additive merge':'既存台帳への追加マージ')}</strong></div><div><span>Schema</span><strong>v{restorePreview.sourceSchemaVersion}</strong></div><div><span>{tr('基準リビジョン')}</span><strong>{fmtCount(restorePreview.baseRevision)}</strong></div><div><span>{tr('プレビュー有効期限')}</span><strong>{fmtDateTime(restorePreview.expiresAt)}</strong></div></div><div className="table-wrap"><table><thead><tr><th>{tr('区分')}</th><th>{tr('現在')}</th><th>{locale==='en'?'In backup':'バックアップ内'}</th><th>{locale==='en'?'Add':'追加'}</th><th>{locale==='en'?'Skip identical':'同一スキップ'}</th></tr></thead><tbody>{Object.keys(restorePreview.currentCounts).map(key => <tr key={key}><td>{tr(backupTableLabels[key] ?? key)}</td><td>{fmtCount(restorePreview.currentCounts[key])}</td><td>{fmtCount(restorePreview.incomingCounts[key])}</td><td>{fmtCount(restorePreview.addCounts[key]??0)}</td><td>{fmtCount(restorePreview.skipCounts[key]??0)}</td></tr>)}</tbody></table></div>{restorePreview.conflicts.length>0?<div className="warning" role="alert"><strong>{locale==='en'?'Execution blocked by merge conflicts.':'マージ競合のため実行できません。'}</strong><ul>{restorePreview.conflicts.slice(0,20).map((conflict,index)=><li key={`${conflict.table}-${conflict.id}-${index}`}><code>{conflict.code}</code> {conflict.table} / {conflict.id}: {conflict.message}</li>)}</ul></div>:<><div className="notice" role="status"><strong>{locale==='en'?'Add-only restore is available.':'追加型の復元を実行できます。'}</strong> {locale==='en'?'Existing rows and history are not updated or deleted. A pre-restore backup is saved first.':'既存行と履歴は更新・削除しません。実行直前バックアップを先に保存します。'}</div><Field label={locale==='en'?`Type “${displayRestoreConfirmation}” to execute`:`「${displayRestoreConfirmation}」と入力して実行`} name="restoreConfirmation"><input autoFocus id="restoreConfirmation" value={restoreConfirmation} onChange={event=>setRestoreConfirmation(event.target.value)} /></Field><div className="actions"><button className="ghost" onClick={()=>{setRestorePreview(null);setRestoreConfirmation('');queueMicrotask(()=>restoreFileInput.current?.focus());}}>{locale==='en'?'Cancel':'取消'}</button><button className="primary" disabled={busy||restoreConfirmation!==displayRestoreConfirmation} onClick={executeRestore}>{busy?(locale==='en'?'Merging…':'マージ中…'):(locale==='en'?'Run add-only restore':'追加型復元を実行')}</button></div></>}</div>}
        {restoreResult && <div className="notice restore-result"><strong>{tr('復元完了')}</strong><span>{tr('適用リビジョン')}: {fmtCount(restoreResult.appliedRevision)}</span><button className="secondary" onClick={() => downloadUrl(`/api/backups/pre-restore/${restoreResult.preRestoreBackupId}`, 'oshin-before-restore.json')}>{tr('復元直前バックアップを保存')}</button></div>}
      </section>}

      {view === 'detail' && selected && <section><div className="page-heading"><div><p className="eyebrow">{tr('登録結果・詳細')}</p><h1>{selected.managementCode}</h1><p>{selected.manufacturer} {selected.productName} {selected.productVersion} {selected.editionPlan}</p></div><div className="button-row"><button className="secondary" onClick={() => setView('list')}>{tr('一覧へ戻る')}</button><button className="primary" onClick={() => openEdit(selected)}>{tr('編集')}</button></div></div>
        <div className="detail-grid"><div className="card summary-card"><span>{tr('購入数量')}</span><strong>{fmtCount(selected.purchaseQuantity)}</strong><small>{tr(unitLabels[selected.purchaseUnit])}</small></div><div className="card summary-card"><span>{tr('保有ライセンス数')}</span><strong>{selected.calculatedLicenses === null ? tr('未算定') : fmtCount(selected.calculatedLicenses)}</strong><small>{selected.calculatedLicenses === null ? tr('未知換算（0ではありません）') : `${tr('算定単位 *').replace(' *','')}: ${tr(unitLabels[selected.oracleMetricBasis&&selected.oracleMetric?selected.oracleMetric:selected.calculationUnit])}`}</small></div><div className="card summary-card"><span>{tr('確認状態')}</span><strong className={`badge ${selected.verificationStatus}`}>{tr(statusLabels[selected.verificationStatus])}</strong><small>{selected.verificationStatus === 'confirmed' ? `${selected.verifiedBy} / ${fmtDateTime(selected.verifiedAt)}` : tr('有効保有数へは充当しません')}</small></div></div>
        {(selected.oracleMetric||selected.oracleMetricBasis)&&<div className="card"><h2>{locale==='en'?'Oracle metric and evidence class':'Oracle指標と根拠区分'}</h2><p>{selected.oracleMetric==='processor'?'Processor':selected.oracleMetric==='nup'?'NUP (Named User Plus)':locale==='en'?'Unconfirmed':'未確認'} / {selected.oracleMetricBasis==='demo_fixture'?(locale==='en'?'Fictional DEMO fixture':'架空DEMO'):selected.oracleMetricBasis==='contract_recorded'?(locale==='en'?'Quantity recorded from contract evidence':'契約根拠に記載された数量'):(locale==='en'?'Basis unconfirmed':'根拠区分未確認')}</p><p>{locale==='en'?'A self-checked record does not establish contract compliance. CPU, cores, OCPUs and generic users are not converted into Oracle entitlements.':'入力者の確認は契約適合を保証しません。CPU・コア・OCPU・一般ユーザーからOracle権利数量へ換算しません。'}</p></div>}
        <div className="card details"><h2>{tr('保存内容')}</h2><dl><dt>{tr('内部ID')}</dt><dd>{selected.id}</dd><dt>{tr('正式契約／注文番号')}</dt><dd>{selected.sourceContractNumber ?? tr('未登録')}</dd><dt>{tr('購入単位／算定単位')}</dt><dd>{tr(unitLabels[selected.purchaseUnit])} / {tr(unitLabels[selected.calculationUnit])}</dd><dt>{tr('換算係数')}</dt><dd>{selected.conversionFactor ?? tr('未確認')}</dd><dt>{tr('契約終了日')}</dt><dd>{selected.endDate ?? tr(selected.contractType === 'perpetual' ? '買い切り' : '未設定')}</dd><dt>{tr('次回更新日')}</dt><dd>{selected.nextRenewalDate ?? tr(selected.contractType === 'perpetual' ? '買い切り' : '未設定')}</dd><dt>{tr('解約通知期限')}</dt><dd>{selected.cancellationDeadline ?? tr(selected.contractType === 'perpetual' ? '買い切り' : '未設定')}</dd><dt>{tr('更新')}</dt><dd>{tr(renewalOptionLabels[selected.renewalOption])}</dd><dt>{tr('保有組織')}</dt><dd>{selected.ownerOrganization}</dd><dt>{tr('利用可能製品版・環境')}</dt><dd>{selected.allowedEnvironment ?? tr('未確認')}</dd><dt>{tr('根拠参照先')}</dt><dd>{selected.evidenceReference ?? tr('未登録')}</dd><dt>{tr('担当')}</dt><dd>{selected.department} / {selected.managerName}</dd><dt>{tr('登録日時（JST）')}</dt><dd>{fmtDateTime(selected.createdAt)}</dd><dt>{tr('更新日時（JST）')}</dt><dd>{fmtDateTime(selected.updatedAt)}</dd><dt>{tr('バージョン')}</dt><dd>{fmtCount(selected.version)}</dd></dl></div>
      </section>}
      {view === 'oracle' && <OracleSimulation items={items} tr={tr} locale={locale} onRegister={() => setView('register')} onOpenLicense={openDetail} />}
      {view === 'microsoft' && <MicrosoftLicenses locale={locale} onOpenLicense={openDetail} onOpenSql={() => { loadList().catch(() => {}); navigate('simulation'); }} onOpenAzure={() => navigate('azure')} />}
      {view === 'simulation' && <section><div className="page-heading"><div><p className="eyebrow">{tr('読み取り専用試算')}</p><h1>{tr('Microsoft SQL Server 増設試算')}</h1><p>{tr('既存の保有契約を1件選び、その契約と製品・版・組織・利用範囲・期間が一致する権利だけで試算します。登録・割当・購入は実行しません。')}</p></div><button className="secondary" onClick={fillSimulationSample}>{tr('試算例を入力')}</button></div>
        <div className="notice simulation-scope"><strong>{tr('対象: Microsoft SQL Server 2025 Standard / オンプレミス物理サーバー / コア方式')}</strong></div>
        <div className="card"><div className="grid simulation-inputs">
          <Field label={tr('保有プール基準 *')} name="simulationPool" error={errors.licensePoolId}><select id="simulationPool" aria-invalid={!!errors.licensePoolId} value={simulationForm.licensePoolId} onChange={e => setSimulationField('licensePoolId', e.target.value)}><option value="">{tr('SQL Server 2025 Standardの保有契約を選択')}</option>{simulationOptions.map(item => <option key={item.id} value={item.id}>{item.managementCode} / {item.sourceContractNumber ?? tr('未登録')} / {item.ownerOrganization}</option>)}</select></Field>
          <Field label={tr('基準日 *')} name="simulationAsOf" error={errors.asOf}><input id="simulationAsOf" type="date" aria-invalid={!!errors.asOf} value={simulationForm.asOf} onChange={e => setSimulationField('asOf', e.target.value)} /></Field>
        </div><CpuTopologyInput value={simulationForm.topology} onChange={(topology) => { setSimulationForm((old) => ({ ...old, topology })); setErrors((old) => ({ ...old, coresPerCpu: '' })); }} tr={tr} error={errors.coresPerCpu} maxCores={1024} />{simulationOptions.length === 0 && <div className="warning">{tr('試算に利用できるSQL Server 2025 Standardの保有契約がありません。')}</div>}
        {simulationAnchor && <div className="simulation-pool"><strong>{tr('選択中のプール')}</strong><span>{simulationAnchor.manufacturer} {simulationAnchor.productName} {simulationAnchor.productVersion} {simulationAnchor.editionPlan}</span><span>{tr('契約番号')}: {simulationAnchor.sourceContractNumber ?? tr('未登録')}</span><span>{tr('保有組織')}: {simulationAnchor.ownerOrganization}</span><span>{tr('利用範囲')}: {simulationAnchor.allowedEnvironment ?? tr('未確認')}</span></div>}
        <div className="inline-action"><button className="primary" onClick={runSimulation} disabled={busy || simulationOptions.length === 0}>{busy ? tr('試算中…') : simulationResult ? tr('再計算') : tr('試算する')}</button></div></div>

        {simulationResult && <div className={`simulation-result ${simulationStale ? 'stale' : ''}`}>
          <div className="card simulation-result-heading"><div><p className="eyebrow">{tr('試算結果')}</p><h2><span className={`badge simulation-${simulationResult.status}`}>{tr(simulationStatusLabels[simulationResult.status])}</span></h2></div>{simulationStale && <span className="badge needs_review">{tr('入力変更後・要再計算')}</span>}</div>
          {simulationStale && <div className="warning" role="alert">{tr('入力が変更されています。以下は変更前の試算結果です。再計算してください。')}</div>}
          {!simulationResult.definitive && <div className="warning" role="alert"><strong>{tr('未確認情報があるため確定できません。')}</strong> {tr('表示中の購入不足数は暫定値です。未確認事項を確認してから再計算してください。')}</div>}
          <div className="metric-grid simulation-metrics">{([
            ['必要コア数', simulationResult.requiredCores], ['保有で賄える数', simulationResult.coveredByExistingCores],
            ['購入不足コア数', simulationResult.purchaseShortfallCores], ['必要2コアパック数', simulationResult.purchaseTwoCorePacks],
            ['試算後の余剰', simulationResult.surplusCores],
          ] as const).map(([label, value]) => <div className="card summary-card" key={label}><span>{tr(label)}</span><strong>{fmtCount(value)}</strong><small>{tr(label === '必要2コアパック数' ? '2コアパック' : 'コア')}</small></div>)}</div>
          <div className="card table-wrap"><h2>{tr('プール内保有の内訳')}</h2><table><thead><tr><th>{tr('管理番号')}</th><th>{tr('契約番号')}</th><th>{tr('算定保有')}</th><th>{tr('既存割当')}</th><th>{tr('試算利用可能')}</th><th>{tr('適格性')}</th></tr></thead><tbody>{simulationResult.holdings.map(item => <tr key={item.id}><td>{item.managementCode}</td><td>{item.sourceContractNumber ?? tr('未登録')}</td><td>{item.calculatedLicenses === null ? tr('未算定') : fmtCount(item.calculatedLicenses)}</td><td>{fmtCount(item.activeAllocated)}</td><td>{fmtCount(item.eligibleUnallocated)}</td><td><span className={`badge ${item.eligible ? 'confirmed' : 'needs_review'}`}>{tr(item.eligible ? '対象' : '対象外')}</span>{!item.eligible && <small>{item.reasons.map(reason => tr(reason)).join(locale === 'en' ? ', ' : '、')}</small>}</td></tr>)}</tbody></table></div>
          <div className="card assumptions"><h2>{tr('計算根拠・前提')}</h2><ul><li>{tr('各CPUに最低4コアを適用し、CPUごとの値を合計します。')}</li><li>{tr('購入不足コア数を2で割り、小数はパック単位で切り上げます。')}</li><li>{tr('契約番号がない保有は、選択した1レコードだけをプールとして扱います。')}</li><li>{tr('すべてのサーバーに対する有効な既存割当を差し引き、同じ保有を重複利用しません。')}</li><li><strong>{tr('この試算はデモ上の数量確認であり、契約適合性や法的な購入必要数を保証しません。')}</strong></li></ul></div>
        </div>}
      </section>}
      {view === 'detail' && selected && <section className="card lifecycle-card"><div className="lifecycle-card-heading"><div><h2>{locale === 'en' ? 'Lifecycle status and history' : '利用状態・履歴'}</h2><p className="section-help">{locale === 'en' ? 'Retirement changes this local ledger only. It does not cancel a contract or dispose hardware.' : '利用終了はこのローカル台帳だけの状態変更です。契約解約や機器廃棄とは別です。'}</p></div><AssetLifecyclePanel entityType="license" entityId={selected.id} label={selected.managementCode} version={selected.version} active={selected.recordStatus === 'active'} locale={locale} onChanged={async () => { await loadList(); await openDetail(selected.id); }} /></div></section>}
      {view === 'overview' && <OverviewHoldings locale={locale} onHoldings={()=>navigate('list',{licenseContract:'all'})} onPerpetual={()=>navigate('list',{licenseContract:'perpetual'})} onSubscriptions={()=>navigate('contracts')} onDecision={(asOf)=>navigate('balance',{balanceAsOf:asOf})} />}
      {view === 'balance' && <LicenseBalance locale={locale} />}
      {view === 'detail' && selected && <section className="manual-consumption-shell"><ManualConsumptionPanel license={selected} locale={locale}/></section>} 
    </main>
    </div>
  </>;
}

