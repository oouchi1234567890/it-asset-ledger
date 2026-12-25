import { useEffect, useState } from 'react';
import { BadgeCheck, Cloud, List } from 'lucide-react';
import type { Locale } from './shared/i18n';
import {
  todayInJst,
  type ConfirmedExclusionReason,
  type HoldingSummary,
  type HoldingUncertainReason,
  type HoldingUnitTotal,
} from './shared/overview';
import { PaginatedList } from './Pagination';
import { ConsumptionRanking } from './ConsumptionRanking';
import { OverviewDecisionSummary } from './OverviewDecisionSummary';
import { currentAsOf } from './shared/asOfSnapshot';

const t = (locale: Locale, ja: string, en: string) => locale === 'en' ? en : ja;
const units: Record<string, [string, string]> = {
  core: ['コア', 'cores'],
  user: ['ユーザー', 'users'],
  device: ['端末', 'devices'],
  server: ['サーバー', 'servers'],
  other: ['その他（条件を確認）', 'other (check terms)'],
  '2core_pack': ['2コアパック', '2-core pack'],
  license: ['ライセンス', 'licenses'],
  processor: ['Processor', 'Processor'],
  nup: ['NUP', 'NUP'],
};
const reasons: Record<HoldingUncertainReason, [string, string]> = {
  needs_review: ['要確認', 'needs review'],
  quantity_unknown: ['数量未算定', 'quantity uncalculated'],
  contract_type_unknown: ['契約区分不明', 'contract type unknown'],
  start_unknown: ['開始日不明', 'start date unknown'],
  end_unknown: ['終了日不明', 'end date unknown'],
  acquisition_unknown: ['取得日不明', 'acquisition date unknown'],
  lifecycle_unknown: ['終了・取消の有効日不明', 'retirement/cancellation date unknown'],
  quantity_history_incomplete: ['過去数量を復元不能', 'historical quantity unavailable'],
};
const exclusionReasons: Record<ConfirmedExclusionReason,[string,string]> = {
  future_start: ['将来開始', 'future start'],
  expired: ['期限経過', 'expired'],
  lifecycle_inactive: ['基準日時点で終了・取消', 'ended/cancelled at selected date'],
};
const fmt = (value: number, locale: Locale) => new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'ja-JP').format(value);

function unitTotals(summary: HoldingSummary | null): HoldingUnitTotal[] {
  if (!summary) return [];
  if (summary.confirmedByUnit) return summary.confirmedByUnit;
  const totals = new Map<string, HoldingUnitTotal>();
  for (const row of summary.rows) {
    if (!row.subtotal.contracts) continue;
    const current = totals.get(row.calculationUnit) ?? { calculationUnit: row.calculationUnit, contracts: 0, quantity: 0 };
    current.contracts += row.subtotal.contracts;
    current.quantity += row.subtotal.quantity;
    totals.set(row.calculationUnit, current);
  }
  return [...totals.values()].sort((a, b) => a.calculationUnit.localeCompare(b.calculationUnit));
}

function contractUnitTotals(summary: HoldingSummary | null, contractType: 'perpetual' | 'subscription'): HoldingUnitTotal[] {
  if (!summary) return [];
  const direct = contractType === 'perpetual' ? summary.perpetualByUnit : summary.subscriptionByUnit;
  if (direct) return direct;
  const totals = new Map<string, HoldingUnitTotal>();
  for (const row of summary.rows) {
    const breakdown = row[contractType];
    if (!breakdown.contracts) continue;
    const current = totals.get(row.calculationUnit) ?? { calculationUnit: row.calculationUnit, contracts: 0, quantity: 0 };
    current.contracts += breakdown.contracts;
    current.quantity += breakdown.quantity;
    totals.set(row.calculationUnit, current);
  }
  return [...totals.values()].sort((a, b) => a.calculationUnit.localeCompare(b.calculationUnit));
}

export function OverviewHoldings({
  locale,
  onHoldings,
  onPerpetual,
  onSubscriptions,
  onDecision,
}: {
  locale: Locale;
  onHoldings: () => void;
  onPerpetual: () => void;
  onSubscriptions: () => void;
  onDecision: (asOf: string) => void;
}) {
  const initial = () => {
    const value = new URLSearchParams(location.search).get('overviewAsOf');
    return /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') ? value! : todayInJst();
  };
  const [asOf, setAsOf] = useState(initial);
  const [loadedSummary, setLoadedSummary] = useState<HoldingSummary | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [productQuery, setProductQuery] = useState('');
  const [metricFilter, setMetricFilter] = useState('all');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetch(`/api/overview/holdings?asOf=${encodeURIComponent(asOf)}`)
      .then(async response => {
        const data: unknown = await response.json();
        if (!response.ok) {
          const message = typeof data === 'object' && data && 'error' in data
            ? (data as { error?: { message?: string } }).error?.message
            : undefined;
          throw Error(message ?? 'Load failed');
        }
        if (active) setLoadedSummary(data as HoldingSummary);
      })
      .catch(() => {
        if (active) setError(t(locale, '基準日集計を読み込めませんでした。', 'Could not load the as-of holdings summary.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [asOf, locale]);

  const changeDate = (value: string) => {
    if (!value) return;
    setAsOf(value);
    const url = new URL(location.href);
    url.searchParams.set('view', 'overview');
    url.searchParams.set('overviewAsOf', value);
    history.replaceState({}, '', `${url.pathname}${url.search}`);
  };
  const reasonText = (values: Partial<Record<HoldingUncertainReason|ConfirmedExclusionReason, number>>) => Object.entries(values)
    .map(([reason, count]) => `${(reasons as Partial<Record<string,[string,string]>>)[reason]?.[locale === 'en' ? 1 : 0] ?? exclusionReasons[reason as ConfirmedExclusionReason]?.[locale === 'en' ? 1 : 0] ?? reason}: ${fmt(count!, locale)}`)
    .join(t(locale, '、', ', '));
  const summary = currentAsOf(loadedSummary, asOf);
  const totals = unitTotals(summary);
  const perpetualTotals = contractUnitTotals(summary, 'perpetual');
  const subscriptionTotals = contractUnitTotals(summary, 'subscription');
  const normalizedQuery = productQuery.trim().toLocaleLowerCase();
  const visibleRows = summary?.rows.filter(row =>
    (metricFilter === 'all' || row.calculationUnit === metricFilter)
    && (!normalizedQuery || `${row.manufacturer} ${row.productName} ${row.productVersion ?? ''} ${row.editionPlan ?? ''}`.toLocaleLowerCase().includes(normalizedQuery))
  ) ?? [];
  const quantityChips = (values: HoldingUnitTotal[]) => !summary
    ? <span>{loading ? t(locale, '集計中…', 'Calculating…') : t(locale, '集計を取得できません', 'Summary unavailable')}</span>
    : values.length
      ? values.map(total => <span key={total.calculationUnit}><strong>{fmt(total.quantity, locale)}</strong> {units[total.calculationUnit]?.[locale === 'en' ? 1 : 0] ?? total.calculationUnit}</span>)
      : <span>{t(locale, 'ライセンス数: 0（確認済み・基準日有効）', 'License count: 0 (confirmed & active as of date)')}</span>;

  return <section className="overview-page">
    <div className="page-heading"><div>
      <p className="eyebrow">License management</p>
      <h1>{t(locale, 'ライセンス管理', 'License Management')}</h1>
      <p>{t(locale, '保有ライセンスを、全体・買い切り・サブスクリプションの排他的な契約区分で確認します。オンプレミス資産は左メニューから開きます。', 'Review holdings by the mutually exclusive total, perpetual/buyout, and subscription contract categories. On-premises assets remain in the left navigation.')}</p>
    </div></div>

    <div className="entry-grid overview-entry-grid">
      <button className="card entry-card" onClick={onHoldings}>
        <List aria-hidden="true" />
        <span>{t(locale, '保有一覧', 'Holdings')}</span>
        <div className="overview-card-quantities" aria-label={t(locale, '基準日時点の確定保有数量（算定単位別）', 'Confirmed holding quantities as of the selected date, by metric')}>
          {quantityChips(totals)}
        </div>
        <small>{t(locale, `${asOf}（JST）時点・保有ID重複除外・単位別`, `As of ${asOf} JST · deduplicated by holding ID · by metric`)}</small>
      </button>
      <button className="card entry-card" onClick={onPerpetual}>
        <BadgeCheck aria-hidden="true" />
        <span>{t(locale, '買い切りライセンス', 'Perpetual / buyout licenses')}</span>
        <div className="overview-card-quantities" aria-label={t(locale, '基準日時点の買い切り確定保有数量（算定単位別）', 'Confirmed perpetual holding quantities as of the selected date, by metric')}>
          {quantityChips(perpetualTotals)}
        </div>
        <small>{t(locale, '契約区分「永続」の保有一覧を開く', 'Open holdings filtered to perpetual contracts')}</small>
      </button>
      <button className="card entry-card" onClick={onSubscriptions}>
        <Cloud aria-hidden="true" />
        <span>{t(locale, 'サブスクライセンス', 'Subscription licenses')}</span>
        <div className="overview-card-quantities" aria-label={t(locale, '基準日時点のサブスクリプション確定保有数量（算定単位別）', 'Confirmed subscription holding quantities as of the selected date, by metric')}>
          {quantityChips(subscriptionTotals)}
        </div>
<small>{t(locale, '契約・サブスク管理の入口を開く（保有一覧の絞り込みではありません）', 'Open Contracts & Subscriptions (not a filtered holdings list)')}</small>
      </button>
    </div>

    <OverviewDecisionSummary locale={locale} asOf={asOf} onOpen={onDecision} />

    <div className="card overview-asof">
      <div className="overview-asof-heading">
        <div>
          <h2>{t(locale, '基準日時点の保有量', 'Holdings as of a selected date')}</h2>
          <p>{t(locale, '契約件数とライセンス数量を分け、互換条件と算定単位ごとに表示します。', 'Contract counts and license quantities are separated and grouped by compatible terms and metric.')}</p>
        </div>
        <label>
          <span>{t(locale, '基準日（JST）', 'As-of date (JST)')}</span>
          <input type="date" value={asOf} onChange={event => changeDate(event.target.value)} />
          <small>{t(locale, `選択: ${asOf}（JST・日末）`, `Selected: ${asOf} (JST, end of day)`)}</small>
        </label>
      </div>
      {summary?.isFuture && <div className="notice overview-inline"><strong>{t(locale, '将来の予定値です。', 'This is a future planned value.')}</strong> {t(locale, '現在登録されている契約条件だけに基づきます。', 'It is based only on currently registered contract terms.')}</div>}
      {summary && summary.uncertainContracts > 0 && <div className="warning overview-inline" role="status"><strong>{t(locale, '一部は集計できないため、確定値を全体の合計とみなしません。', 'Some records are indeterminate; do not treat the confirmed amount as the complete total.')}</strong><span>{reasonText(summary.uncertainReasons)}</span></div>}
      <div className="overview-totals">
        <div><span>{t(locale, '確定契約件数', 'Confirmed contracts')}</span><strong>{summary ? fmt(summary.confirmedContracts, locale) : '—'}</strong></div>
        <div className="overview-unit-total"><span>{t(locale, '確定保有数量（算定単位別）', 'Confirmed holdings by metric')}</span><div>{summary && totals.length ? totals.map(total => <strong key={total.calculationUnit}>{fmt(total.quantity, locale)} <small>{units[total.calculationUnit]?.[locale === 'en' ? 1 : 0] ?? total.calculationUnit}</small></strong>) : <strong>—</strong>}</div></div>
        <div><span>{t(locale, '算定不能の契約', 'Indeterminate contracts')}</span><strong>{summary ? fmt(summary.uncertainContracts, locale) : '—'}</strong></div>
      </div>
      {summary && <div className="overview-verification-breakdown">
        <section className="overview-breakdown-panel confirmed"><h3>{t(locale,'確認済み・基準日有効','Confirmed & active as of date')}</h3><p>{t(locale,'総計へ含む数量です。算定単位ごとに分け、異単位は合算しません。','These quantities are included in totals. Metrics remain separate and are never combined.')}</p><div className="overview-breakdown-values">{quantityChips(totals)}</div><small>{t(locale,`契約件数: ${fmt(summary.confirmedContracts,locale)}`,`Contracts: ${fmt(summary.confirmedContracts,locale)}`)}</small></section>
        <section className="overview-breakdown-panel unconfirmed"><h3>{t(locale,'未確認の登録数量（総計対象外）','Unverified registered quantities (excluded from totals)')}</h3><p>{t(locale,'算定数量へ換算せず、登録された購入数量と購入単位を表示します。基準日で数量を増減させません。','Shows registered purchase quantities and units without conversion. The quantity is not changed by the selected date.')}</p><div className="overview-breakdown-values">{summary.unconfirmedByPurchaseUnit.length?summary.unconfirmedByPurchaseUnit.map(total=><span key={total.purchaseUnit}><strong>{fmt(total.purchaseQuantity,locale)}</strong> {units[total.purchaseUnit]?.[locale==='en'?1:0]??total.purchaseUnit}</span>):<span>{t(locale,'未確認登録: 0件','Unverified registrations: 0')}</span>}</div><small>{t(locale,`契約件数: ${fmt(summary.unconfirmedContracts,locale)}／登録日付の関係: 期間内 ${fmt(summary.unconfirmedPeriod.inPeriod,locale)}・将来 ${fmt(summary.unconfirmedPeriod.future,locale)}・期限経過 ${fmt(summary.unconfirmedPeriod.expired,locale)}・期間不明 ${fmt(summary.unconfirmedPeriod.dateUnknown,locale)}`,`Contracts: ${fmt(summary.unconfirmedContracts,locale)} · Registered dates: in period ${fmt(summary.unconfirmedPeriod.inPeriod,locale)}, future ${fmt(summary.unconfirmedPeriod.future,locale)}, expired ${fmt(summary.unconfirmedPeriod.expired,locale)}, unknown ${fmt(summary.unconfirmedPeriod.dateUnknown,locale)}`)}</small></section>
        <section className="overview-breakdown-panel excluded"><h3>{t(locale,'確認済み・基準日集計外','Confirmed but excluded at selected date')}</h3><p>{t(locale,'確認済みでも将来開始、期限経過、取得日不明などは現在総計へ含めません。','Confirmed records are excluded from current totals when future, expired, or missing required dates.')}</p><strong>{fmt(summary.confirmedExcludedContracts,locale)} {t(locale,'件','contracts')}</strong><small>{reasonText(summary.confirmedExcludedReasons)}</small></section>
      </div>}
      <p className="overview-exclusion-note">{t(locale, '各算定単位で「保有一覧 = 買い切り + サブスク」です。異なる単位は合算しません。契約区分不明・要確認・数量未算定・必要日付不足は推定せず未確定へ別記します。従量クラウドの資源数・vCPU・使用量・金額も含めません。', 'For each metric, Holdings = Perpetual/buyout + Subscription. Different metrics are never added together. Unknown contract type, unverified records, uncalculated quantity, or missing required dates remain indeterminate rather than being inferred. Metered cloud resources, vCPU, usage, and money are excluded.')}</p>
      {summary && !loading && <ConsumptionRanking locale={locale} summary={summary.consumption} />}
      {error && <div className="warning overview-inline" role="alert">{error}</div>}
      {loading && <p aria-live="polite">{t(locale, '集計中…', 'Calculating…')}</p>}
      {summary && !loading && <div className="overview-list-controls" role="group" aria-label={t(locale, '保有一覧の表示絞り込み', 'Holdings table display filters')}>
        <label><span>{t(locale, '製品名・メーカーで検索', 'Search product or manufacturer')}</span><input type="search" value={productQuery} onChange={event => setProductQuery(event.target.value)} placeholder={t(locale, '製品名・メーカー', 'Product or manufacturer')} /></label>
        <label><span>{t(locale, '算定単位', 'Metric')}</span><select value={metricFilter} onChange={event => setMetricFilter(event.target.value)}><option value="all">{t(locale, 'すべての単位', 'All metrics')}</option>{[...new Set(summary.rows.map(row => row.calculationUnit))].sort().map(unit => <option key={unit} value={unit}>{units[unit]?.[locale === 'en' ? 1 : 0] ?? unit}</option>)}</select></label>
        <span className="overview-list-count" role="status">{t(locale, `表示: ${fmt(visibleRows.length, locale)} / ${fmt(summary.rows.length, locale)} 行`, `Showing ${fmt(visibleRows.length, locale)} of ${fmt(summary.rows.length, locale)} rows`)}</span>
      </div>}
      {summary && !loading && summary.rows.length > 0 && visibleRows.length === 0 && <p className="overview-filter-empty" role="status">{t(locale, '検索・絞り込みに一致する製品はありません。条件を変更してください。', 'No products match these display filters. Change the search or metric.')}</p>}
      {summary && !loading && <PaginatedList items={visibleRows} locale={locale} resetKey={`${asOf}|${normalizedQuery}|${metricFilter}`}>{pageRows =>
        <div className="table-wrap"><table className="overview-holdings-table"><thead><tr>
          <th>{t(locale, '製品・互換条件', 'Product / compatible terms')}</th>
          <th>{t(locale, 'サブスクリプション契約', 'Subscription contracts')}</th>
          <th>{t(locale, '永続契約', 'Perpetual contracts')}</th>
          <th>{t(locale, '小計', 'Subtotal')}</th>
          <th>{t(locale, '割当済み', 'Allocated')}</th>
          <th>{t(locale, '利用可能', 'Available')}</th>
          <th>{t(locale, '算定不能', 'Indeterminate')}</th>
        </tr></thead><tbody>{visibleRows.length ? pageRows.map(row => <tr key={row.key}>
          <td><strong>{row.manufacturer} {row.productName}</strong><small>{[row.productVersion, row.editionPlan].filter(Boolean).join(' / ') || t(locale, '版・プラン未設定', 'Version / plan not set')}</small><small>{t(locale, '算定', 'Metric')}: {units[row.calculationUnit]?.[locale === 'en' ? 1 : 0] ?? row.calculationUnit} / {t(locale, '購入', 'Purchase')}: {units[row.purchaseUnit]?.[locale === 'en' ? 1 : 0] ?? row.purchaseUnit}</small><small>{row.ownerOrganization} / {row.allowedEnvironment || t(locale, '利用条件未設定', 'Use terms not set')}</small></td>
          <td><strong>{fmt(row.subscription.quantity, locale)}</strong><small>{t(locale, '契約', 'contracts')}: {fmt(row.subscription.contracts, locale)}</small></td>
          <td><strong>{fmt(row.perpetual.quantity, locale)}</strong><small>{t(locale, '契約', 'contracts')}: {fmt(row.perpetual.contracts, locale)}</small></td>
          <td><strong>{fmt(row.subtotal.quantity, locale)}</strong><small>{t(locale, '契約', 'contracts')}: {fmt(row.subtotal.contracts, locale)}</small></td>
          <td>{fmt(row.allocated, locale)}</td>
          <td>{fmt(row.available, locale)}</td>
          <td>{row.uncertainContracts ? <><strong>{fmt(row.uncertainContracts, locale)}</strong><small>{reasonText(row.uncertainReasons)}</small></> : '—'}</td>
        </tr>) : <tr><td colSpan={7}>{t(locale, '選択日に確定できる保有はありません。', 'No confirmed holdings are available for the selected date.')}</td></tr>}</tbody></table></div>
      }</PaginatedList>}
      <p className="overview-footnote">{t(locale, '保有量そのものから割当数を差し引いてはいません。「利用可能」だけが保有量−基準日時点の割当です。Microsoft製品プロファイル等の参照台帳は重複計上しません。', 'Total holdings are not reduced by allocations. Only “Available” is holdings minus allocations as of the selected date. Reference ledgers such as Microsoft profiles are not counted again.')}</p>
    </div>
  </section>;
}
