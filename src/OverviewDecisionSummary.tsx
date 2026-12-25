import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CircleAlert, CircleDollarSign, Scale, ShoppingCart } from 'lucide-react';
import type { Locale } from './shared/i18n';
import { buildDecisionSummary, decisionPreviewPools, type BalanceResponse, type DecisionPool, type MoneyTotal, type QuantityTotal } from './shared/decision-summary';
import { currentAsOf } from './shared/asOfSnapshot';

const t = (locale: Locale, ja: string, en: string) => locale === 'en' ? en : ja;
const fmt = (value: number, locale: Locale) => new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'ja-JP').format(value);
const poolCount = (count: number, locale: Locale) => locale === 'en' ? `${count} product ${count === 1 ? 'pool' : 'pools'}` : `${count}製品プール`;
const unitLabels: Record<string, [string, string]> = {
  core: ['コア', 'cores'], user: ['ユーザー', 'users'], device: ['端末', 'devices'], server: ['サーバー', 'servers'], other: ['その他', 'other'],
};

function quantityText(values: QuantityTotal[], locale: Locale) {
  return values.length
    ? values.map(value => `${fmt(value.quantity, locale)} ${unitLabels[value.calculationUnit]?.[locale === 'en' ? 1 : 0] ?? value.calculationUnit}`).join(t(locale, '・', ' · '))
    : t(locale, '該当なし', 'None');
}

function moneyText(values: MoneyTotal[], uncalculated: number, locale: Locale) {
  const calculated = values.map(value => value.currency === 'JPY'
    ? t(locale, `${fmt(value.amount, locale)}円`, `JPY ${fmt(value.amount, locale)}`)
    : `${value.currency} ${fmt(value.amount, locale)}`);
  if (uncalculated) calculated.push(t(locale, `未算定 ${fmt(uncalculated, locale)}件`, `${fmt(uncalculated, locale)} uncalculated`));
  return calculated.length ? calculated.join(t(locale, '・', ' · ')) : t(locale, '—（対象なし）', '— (none)');
}

function poolPreview(pools: DecisionPool[], field: 'shortage' | 'calculatedSurplus', locale: Locale) {
  const { visible, remaining } = decisionPreviewPools(pools, field);
  return <div className="decision-pool-preview">
    {visible.length ? visible.map(pool => {
      const name = pool.productName.toLocaleLowerCase().startsWith(pool.manufacturer.toLocaleLowerCase())
        ? pool.productName : `${pool.manufacturer} ${pool.productName}`.trim();
      const conditions = [
        pool.ownerOrganization && `${t(locale, '組織', 'Organization')}: ${pool.ownerOrganization}`,
        pool.productVersion && `${t(locale, '版', 'Version')}: ${pool.productVersion}`,
        pool.allowedEnvironment && `${t(locale, '環境', 'Environment')}: ${pool.allowedEnvironment}`,
      ].filter(Boolean).join(t(locale, '／', ' · '));
      const unit = locale === 'en' && pool[field] === 1
        ? ({ core: 'core', user: 'user', device: 'device', server: 'server', other: 'other' }[pool.calculationUnit] ?? pool.calculationUnit)
        : unitLabels[pool.calculationUnit]?.[locale === 'en' ? 1 : 0] ?? pool.calculationUnit;
      const quantity = `${t(locale, field === 'shortage' ? '不足' : '計算上余剰', field === 'shortage' ? 'Shortage' : 'Calculated surplus')} ${fmt(pool[field]!, locale)} ${unit}`;
      return <div className="decision-pool-preview-row" key={pool.key}>
        <span className="decision-pool-preview-name" title={name}>{name}</span>
        {pool.editionPlan && <span className="decision-pool-preview-plan" title={pool.editionPlan}>{t(locale, 'プラン', 'Plan')}: {pool.editionPlan}</span>}
        {conditions && <span className="decision-pool-preview-conditions" title={conditions}>{conditions}</span>}
        <span className="decision-pool-preview-quantity">{quantity}</span>
      </div>;
    }) : <span className="decision-pool-preview-empty">{t(locale, '対象の製品条件なし', 'No matching product conditions')}</span>}
    {remaining > 0 && <span className="decision-pool-preview-more">{t(locale, `ほか${fmt(remaining, locale)}件 · 詳細を見る`, `${fmt(remaining, locale)} more · View details`)}</span>}
  </div>;
}

export function OverviewDecisionSummary({ locale, asOf, onOpen }: { locale: Locale; asOf: string; onOpen: (asOf: string) => void }) {
  const [data, setData] = useState<BalanceResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setData(null);
    setLoading(true);
    setError('');
    fetch(`/api/demands/balance/summary?asOf=${encodeURIComponent(asOf)}`)
      .then(async response => {
        const result = await response.json();
        if (!response.ok) throw new Error('LOAD_FAILED');
        if (active) setData(result as BalanceResponse);
      })
      .catch(() => { if (active) setError(t(locale, '判断サマリーを読み込めませんでした。', 'Could not load the decision summary.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [asOf, locale]);
  const currentData = currentAsOf(data, asOf);
  const summary = useMemo(() => buildDecisionSummary(currentData?.pools ?? []), [currentData]);
  const currentPools = currentData?.pools ?? [];
  const open = () => onOpen(asOf);
  const noPools = currentData && !summary.hasPools;
  return <section className="overview-decision" aria-labelledby="overview-decision-heading">
    <div className="overview-decision-heading">
      <div>
        <p className="eyebrow">License decision</p>
        <h2 id="overview-decision-heading">{t(locale, '不足・余剰と費用', 'Shortage, surplus & cost')}</h2>
        <p>{currentData ? t(locale, `${currentData.period.start}〜${currentData.period.end}（JST・12カ月）の判断サマリー`, `Decision summary for ${currentData.period.start}–${currentData.period.end} (JST, 12 months)`) : t(locale, '選択した基準日から12カ月の判断サマリー', 'Decision summary for 12 months from the selected date')}</p>
      </div>
      <button className="secondary" onClick={open}>{t(locale, '根拠と製品別内訳を確認', 'Review evidence and product details')}<ArrowRight aria-hidden="true" /></button>
    </div>
    {loading && <p className="overview-inline" role="status">{t(locale, '選択日の判断結果を集計中…', 'Calculating the selected date…')}</p>}
    {noPools && <div className="notice overview-inline" role="status"><strong>{t(locale, '比較できる必要数プールがありません。', 'No comparable demand pools are registered.')}</strong> {t(locale, '必要数0ではなく未登録です。', 'Demand is unregistered, not zero.')}</div>}
    <div className="overview-decision-cards" aria-busy={loading}>
      <button className="card overview-decision-card" onClick={open}>
        <ShoppingCart aria-hidden="true" /><span>{t(locale, '追加購入', 'Additional purchase')}</span>
        <strong>{summary.hasPools ? poolCount(summary.short, locale) : '—'}</strong>
        <small>{t(locale, '不足数量', 'Shortage quantity')}: {summary.hasPools ? quantityText(summary.shortageByUnit, locale) : '—'}</small>
        <small>{t(locale, '確認済み価格の税抜購入額', 'Ex-tax purchase amount from confirmed prices')}: {summary.hasPools ? moneyText(summary.purchaseByCurrency, summary.purchaseUncalculated, locale) : '—'}</small>
        {currentData && poolPreview(currentPools, 'shortage', locale)}
      </button>
      <button className="card overview-decision-card" onClick={open}>
        <Scale aria-hidden="true" /><span>{t(locale, '余剰見直し', 'Surplus review')}</span>
        <strong>{summary.hasPools ? poolCount(summary.surplus, locale) : '—'}</strong>
        <small>{t(locale, '計算上余剰', 'Calculated surplus')}: {summary.hasPools ? quantityText(summary.surplusByUnit, locale) : '—'}</small>
        <small>{t(locale, '参考月額（税抜）', 'Reference monthly cost (ex tax)')}: {summary.hasPools ? moneyText(summary.referenceMonthlyByCurrency, summary.referenceMonthlyUncalculated, locale) : '—'}</small>
        {currentData && poolPreview(currentPools, 'calculatedSurplus', locale)}
      </button>
      <button className="card overview-decision-card" onClick={open}>
        <CircleDollarSign aria-hidden="true" /><span>{t(locale, '期間内に回避可能な支出', 'Avoidable spend in period')}</span>
        <strong>{summary.hasPools ? moneyText(summary.avoidableByCurrency, summary.avoidableUncalculated, locale) : '—'}</strong>
        <small>{t(locale, '参考余剰額とは別です。前払・最短減数日・違約金・最低保有数を反映します。', 'Separate from reference surplus cost; reflects prepayment, earliest reduction, fees, and minimum retention.')}</small>
      </button>
      <button className="card overview-decision-card" onClick={open}>
        <CircleAlert aria-hidden="true" /><span>{t(locale, '未判定・次アクション', 'Unresolved & next action')}</span>
        <strong>{summary.hasPools ? poolCount(summary.unknown, locale) : '—'}</strong>
        <small>{summary.short ? t(locale, '購入の根拠を優先確認', 'Review purchase evidence first') : summary.surplus ? t(locale, '減数・再配分条件を確認', 'Review reduction and reallocation terms') : t(locale, '必要数と根拠を登録', 'Register demand and evidence')}</small>
        <small>{t(locale, '未確認・未算定を0として扱いません。', 'Unverified and uncalculated values are not treated as zero.')}</small>
      </button>
    </div>
    {error && <div className="warning overview-inline" role="alert">{error}</div>}
  </section>;
}
