import { useEffect, useState } from 'react';
import { CalendarDays, Cloud, CircleAlert, ReceiptText } from 'lucide-react';
import type { Locale } from './shared/i18n';
import { todayInJst } from './shared/overview';
import { currentAsOf } from './shared/asOfSnapshot';
import { buildCloudSummary, type CloudAmount, type CloudProvider, type CloudSummarySource } from './shared/cloud-summary';

const t = (locale: Locale, ja: string, en: string) => locale === 'en' ? en : ja;
const n = (value: number, locale: Locale) => new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'ja-JP').format(value);
const providerName: Record<CloudProvider, string> = { aws: 'AWS', azure: 'Azure Arc SQL', oracle: 'Oracle Cloud' };
const reasonLabels: Record<string, [string, string]> = {
  inactive_account: ['終了アカウント', 'Ended accounts'], inactive_resource: ['終了・停止資源', 'Ended/inactive resources'],
  inactive_contract: ['終了・取消契約', 'Ended/cancelled contracts'], inactive_parent: ['対象外の親台帳', 'Inactive parent records'],
  future_resource: ['将来開始資源', 'Future resources'], retired_resource: ['退役済み資源', 'Retired resources'],
  future_contract: ['将来開始契約', 'Future contracts'], expired_contract: ['満了契約', 'Expired contracts'],
  resource_period_unknown: ['資源の開始日不明', 'Resource start date unknown'], contract_period_unknown: ['契約の開始日不明', 'Contract start date unknown'],
  inactive_or_unmatched_price_line: ['対象外の価格明細', 'Excluded price lines'], inactive_or_unmatched_usage_line: ['対象外の使用量明細', 'Excluded usage lines'],
  unverified_price_parent: ['未確認の価格対象', 'Unverified priced resources'], price_line_uncalculated: ['価格明細未算定', 'Uncalculated price lines'],
  account_without_estimate: ['概算のないアカウント', 'Accounts without estimates'], resource_without_estimate: ['概算のない資源', 'Resources without estimates'],
  unverified_contract: ['未確認契約', 'Unverified contracts'], monthly_equivalent_unknown: ['月額換算未算定', 'Monthly equivalent uncalculated'],
  upfront_schedule_unknown: ['前払計上月・額未確認', 'Upfront month/amount unknown'], not_arc_sql: ['対象外のAzure種別', 'Other Azure kinds'],
  unverified_resource: ['未確認資源', 'Unverified resources'], azure_estimate_uncalculated: ['Arc概算未算定', 'Arc estimate uncalculated'],
  usage_line_uncalculated: ['使用量明細未算定', 'Usage line uncalculated'], contract_without_estimate: ['概算のない契約', 'Contracts without estimates'],
  payment_amount_unscheduled: ['支払期日の内訳未確認', 'Payment-due breakdown unknown'],
};
const taxLabel = (basis: string, locale: Locale) => basis === 'tax_excluded' ? t(locale, '税抜', 'ex tax') : basis === 'tax_included' ? t(locale, '税込', 'incl tax') : t(locale, '税区分未確認', 'tax basis unknown');
const moneyList = (values: CloudAmount[], locale: Locale) => values.length
  ? values.map(item => `${item.currency} ${item.amount}（${taxLabel(item.taxBasis, locale)}）`).join(t(locale, '／', ' · '))
  : '—';

async function loadSource(provider: CloudProvider, signal: AbortSignal): Promise<CloudSummarySource> {
  const paths = provider === 'aws'
    ? ['/api/aws/accounts', '/api/aws/resources', '/api/aws/commitments', '/api/aws/price-lines']
    : provider === 'azure' ? ['/api/azure/records'] : ['/api/oracle-cloud/subscriptions', '/api/oracle-cloud/usage-lines'];
  const values = await Promise.all(paths.map(async path => {
    const response = await fetch(path, { signal });
    if (!response.ok) throw Error('LOAD_FAILED');
    const data: unknown = await response.json();
    if (!data || typeof data !== 'object' || !('items' in data) || !Array.isArray(data.items)) throw Error('INVALID_RESPONSE');
    return data.items;
  }));
  if (provider === 'aws') return { provider, accounts: values[0], resources: values[1], commitments: values[2], priceLines: values[3] };
  if (provider === 'azure') return { provider, records: values[0] };
  return { provider, subscriptions: values[0], usageLines: values[1] };
}

export function CloudAssetSummary({ provider, locale, refreshKey = '' }: { provider: CloudProvider; locale: Locale; refreshKey?: string }) {
  const [asOf, setAsOf] = useState(todayInJst);
  const [loaded, setLoaded] = useState<{ asOf: string; source: CloudSummarySource } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoaded(null);
    setLoading(true);
    setError(false);
    loadSource(provider, controller.signal)
      .then(source => { if (active) setLoaded({ asOf, source }); })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [provider, asOf, refreshKey]);
  const source = currentAsOf(loaded, asOf)?.source;
  const summary = source ? buildCloudSummary(source, asOf) : null;
  const month = asOf.slice(0, 7);
  const metric = (label: string, value: number | null) => <div className="cloud-summary-metric"><span>{label}</span><strong>{value === null ? '—' : n(value, locale)}</strong></div>;
  return <section className="cloud-summary" aria-labelledby={`cloud-summary-${provider}`}>
    <div className="cloud-summary-heading">
      <div><p className="eyebrow">Cloud asset snapshot</p><h2 id={`cloud-summary-${provider}`}>{t(locale, `${providerName[provider]} 資産状況`, `${providerName[provider]} asset snapshot`)}</h2><p>{t(locale, 'ローカル手動台帳・実請求データ未取得', 'Local manual ledger; actual invoices not retrieved')}</p></div>
      <label><span>{t(locale, '基準日（JST）', 'As-of date (JST)')}</span><input type="date" value={asOf} onChange={event => { if (event.target.value) setAsOf(event.target.value); }} /></label>
    </div>
    <p className="cloud-summary-period"><CalendarDays aria-hidden="true" />{t(locale, `対象年月 ${month}（基準日 ${asOf}）`, `Target month ${month} (as of ${asOf})`)}</p>
    {loading && <p role="status" className="cloud-summary-state">{t(locale, '選択日のクラウド状況を集計中…', 'Loading the selected cloud snapshot…')}</p>}
    {error && <p role="alert" className="warning cloud-summary-state">{t(locale, 'クラウド状況を取得できません。旧日の数値は表示していません。', 'Could not load the cloud snapshot. Previous-date values are hidden.')}</p>}
    {summary && <>
      <div className="cloud-summary-cards">
        <article className="card cloud-summary-card"><Cloud aria-hidden="true" /><h3>{t(locale, '管理対象の登録件数', 'Managed records')}</h3>
          {provider === 'aws' && <>{metric(t(locale, 'AWSアカウント表示枠（現在有効）', 'AWS account records (currently active)'), summary.accountCount)}{metric(t(locale, '資源（選択日時点）', 'Resources (selected date)'), summary.resourceCount)}{metric(t(locale, '請求契約記録（選択日時点）', 'Billing commitment records (selected date)'), summary.contractCount)}</>}
          {provider === 'azure' && <>{metric(t(locale, 'Arc対応SQL資源（現在有効）', 'Arc-enabled SQL records (currently active)'), summary.resourceCount)}{metric(t(locale, 'テナント参照（異なり数）', 'Tenant references (distinct)'), summary.tenantReferenceCount)}{metric(t(locale, 'サブスクリプション参照（異なり数）', 'Subscription references (distinct)'), summary.subscriptionReferenceCount)}<small>{t(locale, '全Azure資産・実テナント数ではありません。', 'Not all Azure assets or verified tenant counts.')}</small></>}
          {provider === 'oracle' && <>{metric(t(locale, '有効な登録サブスクリプション', 'Active registered subscriptions'), summary.contractCount)}{metric(t(locale, '参考概算の算定済み明細', 'Calculated reference lines'), summary.usageLineCount)}<small>{t(locale, 'tenancy・個別資源数は未管理です。', 'Tenancy and individual resources are not tracked.')}</small></>}
        </article>
        <article className="card cloud-summary-card"><ReceiptText aria-hidden="true" /><h3>{t(locale, `${month} の請求`, `Billing for ${month}`)}</h3><strong>{t(locale, '確定請求額：未取得', 'Final invoice amount: unavailable')}</strong>
          {provider === 'aws'
            ? <><p>{t(locale, '登録済み前払予定（実請求とは別）', 'Registered upfront schedule (not an invoice)')}: {summary.scheduledUpfrontCount ? moneyList(summary.scheduledUpfront, locale) : t(locale, '予定登録なし・0円確定ではありません', 'No scheduled entry; not a confirmed zero')}</p><small>{t(locale, '月額換算（比較用・請求額ではない）', 'Monthly equivalent (comparison only, not billed)')}: {moneyList(summary.monthlyEquivalent, locale)}</small></>
            : <><p>{t(locale, '月別の請求予定額：未算定', 'Monthly scheduled charge: uncalculated')}</p><small>{provider === 'azure' ? t(locale, '請求・前払データはこのArc台帳にありません。', 'Billing and upfront payments are not recorded in this Arc ledger.') : t(locale, '契約総額や支払期日から月別請求額を推測しません。', 'Contract totals and due dates do not establish a monthly billed amount.')}</small></>}
        </article>
        <article className="card cloud-summary-card"><CircleAlert aria-hidden="true" /><h3>{t(locale, '登録明細の参考概算', 'Reference estimate from saved lines')}</h3><strong>{moneyList(summary.referenceAmounts, locale)}</strong>
          <p>{t(locale, `算定済み ${n(summary.referenceLineCount, locale)}明細`, `${n(summary.referenceLineCount, locale)} calculated lines`)}</p>
          <small>{t(locale, '730時間等の登録前提であり、選択月の実使用・実請求ではありません。契約総額や前払と合算しません。', 'Saved assumptions (including 730 hours), not actual usage or billed amount for the selected month. Not added to contract totals or upfront charges.')}</small>
        </article>
      </div>
      <div className="cloud-summary-footnote">
        <strong>{t(locale, '未算定・集計外', 'Uncalculated & excluded')}</strong>
        {summary.reasons.length || summary.excluded.length
          ? <p>{[...summary.reasons, ...summary.excluded].map(item => `${reasonLabels[item.code]?.[locale === 'en' ? 1 : 0] ?? item.code} ${n(item.count, locale)}`).join(t(locale, '／', ' · '))}</p>
          : <p>{t(locale, '登録済み対象の数値不足はありません。ただし実請求・対象月実績は未取得です。', 'No missing values among registered records; actual invoices and monthly usage remain unavailable.')}</p>}
        <small>{t(locale, '現在の台帳状態を使う参考スナップショットです。過去状態の復元ではありません。通貨・税区分を混ぜず、未確認条件を0としません。', 'A snapshot using current ledger status, not a historical reconstruction. Currencies and tax bases stay separate; unknown conditions are not zero.')}</small>
      </div>
    </>}
  </section>;
}
