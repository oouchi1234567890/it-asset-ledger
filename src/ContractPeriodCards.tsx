import type { Locale } from './shared/i18n';
import type { ContractPeriodSummary, ContractQuantitySummary, ContractSummaryScope, UnitQuantity } from './shared/contractSummary';

const unitLabels: Record<string, [string, string]> = {
  core: ['コア', 'cores'], user: ['ユーザー', 'users'], device: ['端末', 'devices'], server: ['サーバー', 'servers'], other: ['その他', 'other'],
  license: ['ライセンス', 'licenses'], '2core_pack': ['2コアパック', '2-core packs'],
  processor: ['Processor', 'Processor'], nup: ['NUP', 'NUP'],
};
const format = (value: number, locale: Locale) => new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'ja-JP').format(value);
const unitText = (unit: string, locale: Locale) => unitLabels[unit]?.[locale === 'en' ? 1 : 0] ?? unit;
function quantityLine(values: UnitQuantity[], locale: Locale) {
  if (!values.length) return <span>{locale === 'en' ? 'No calculated quantity' : '算定数量なし'}</span>;
  return values.map(row => <span key={row.unit}>{format(row.quantity, locale)} {unitText(row.unit, locale)}</span>);
}

function SummaryCard({ scope, summary, selected, locale, onSelect }: {
  scope: ContractSummaryScope;
  summary: ContractQuantitySummary & { indeterminateContracts?: number };
  selected: boolean;
  locale: Locale;
  onSelect: (scope: ContractSummaryScope) => void;
}) {
  const en = locale === 'en', future = scope === 'future';
  return <button type="button" className={`card renewal-summary-card contract-period-card ${selected ? 'selected' : ''}`} aria-pressed={selected} onClick={() => onSelect(scope)}>
    <span>{future ? (en ? 'Holdings from today onward' : '今日以降の保有対象') : (en ? 'All registered contracts' : '全登録契約')}</span>
    <strong>{format(summary.contracts, locale)} {en ? 'contracts' : '契約'}</strong>
    <small>{future ? (en ? 'Includes future starts; not simultaneously available today' : '将来開始を含む登録量。今日同時に使える保有数ではありません') : (en ? 'All recorded history, including ended/cancelled contracts' : '終了・取消済みを含む登録履歴の全件')}</small>
    <div className="contract-period-breakdown"><span>{en ? `Confirmed: ${format(summary.confirmedContracts, locale)} contracts` : `確認済み: ${format(summary.confirmedContracts, locale)}契約`}</span><div>{quantityLine(summary.confirmedByUnit, locale)}</div></div>
    <div className="contract-period-breakdown"><span>{future ? (en ? `Unverified candidates: ${format(summary.unconfirmedContracts, locale)} contracts` : `要確認候補: ${format(summary.unconfirmedContracts, locale)}契約`) : (en ? `Unverified: ${format(summary.unconfirmedContracts, locale)} contracts` : `要確認: ${format(summary.unconfirmedContracts, locale)}契約`)}</span><div>{quantityLine(summary.unconfirmedByPurchaseUnit, locale)}</div><small>{en ? 'Original purchase quantity; excluded from confirmed totals' : '元の購入数量・単位。確認済み総計には含めません'}</small></div>
    <small>{en ? `Confirmed quantity unknown: ${format(summary.confirmedQuantityUnknown, locale)}` : `確認済み数量未算定: ${format(summary.confirmedQuantityUnknown, locale)}件`}{future && <> · {en ? `Period indeterminate: ${format(summary.indeterminateContracts ?? 0, locale)}` : `期間判定不能: ${format(summary.indeterminateContracts ?? 0, locale)}件`}</>}</small>
  </button>;
}

export function ContractPeriodCards({ summary, loading, error, scope, locale, onSelect }: {
  summary: ContractPeriodSummary | null;
  loading: boolean;
  error: boolean;
  scope: ContractSummaryScope | null;
  locale: Locale;
  onSelect: (scope: ContractSummaryScope) => void;
}) {
  const en = locale === 'en';
  return <div className="contract-period-panel">
    <p className="summary-caption">{en
      ? 'Counts use one holding ID per contract. Confirmed license quantities stay separate by unit; unverified purchase quantities are shown separately. “From today onward” includes future starts when recorded rights and lifecycle overlap a date on or after today (JST), without a one-year limit.'
      : '契約件数は保有IDごとに1件。確認済みライセンス数は算定単位別、要確認は元の購入数量・単位で別表示。「今日以降」は契約期間と利用状態がJSTの今日以降に重なる将来開始分も含み、1年の上限はありません。'}</p>
    {summary ? <div className="renewal-contract-summary"><SummaryCard scope="allRegistered" summary={summary.all} selected={scope === 'allRegistered'} locale={locale} onSelect={onSelect} /><SummaryCard scope="future" summary={summary.future} selected={scope === 'future'} locale={locale} onSelect={onSelect} /></div>
      : <div className="card" role={error ? 'alert' : 'status'}>{error ? (en ? 'Could not load contract totals. Unknown is not zero.' : '契約集計を取得できませんでした。不明は0ではありません。') : loading ? (en ? 'Loading contract totals…' : '契約件数を読み込み中…') : (en ? 'Contract totals unavailable.' : '契約集計は利用できません。')}</div>}
  </div>;
}
