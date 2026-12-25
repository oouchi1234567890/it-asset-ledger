import type { Locale } from './shared/i18n';
import type { ContractSummaryRow, ContractSummaryScope } from './shared/contractSummary';
import { PaginatedList } from './Pagination';

const units: Record<string, [string, string]> = {
  core: ['コア', 'cores'], user: ['ユーザー', 'users'], device: ['端末', 'devices'], server: ['サーバー', 'servers'], other: ['その他', 'other'],
  license: ['ライセンス', 'licenses'], '2core_pack': ['2コアパック', '2-core packs'],
  processor: ['Processor', 'Processor'], nup: ['NUP', 'NUP'],
};
const label = (unit: string, locale: Locale) => units[unit]?.[locale === 'en' ? 1 : 0] ?? unit;
const format = (value: number, locale: Locale) => new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'ja-JP').format(value);

export function RenewalContractList({ rows, scope, locale, onOpen, onBack }: {
  rows: ContractSummaryRow[];
  scope: ContractSummaryScope;
  locale: Locale;
  onOpen: (licenseId: string) => void;
  onBack: () => void;
}) {
  const en = locale === 'en';
  const title = scope === 'future' ? (en ? 'Holdings from today onward' : '今日以降の保有対象') : (en ? 'All registered contracts' : '全登録契約');
  const state = (value: string) => value === 'active' ? (en ? 'Active ledger record' : '台帳上有効') : value === 'cancelled' ? (en ? 'Cancelled' : '取消') : (en ? 'Ended' : '終了');
  const decision = (row: ContractSummaryRow) => ({
    confirmed: row.license.calculatedLicenses === null ? (en ? 'Confirmed period; quantity uncalculated' : '確認済み期間・数量未算定') : (en ? 'Confirmed period and quantity' : '確認済み期間・数量'),
    needs_review: en ? 'Unverified candidate' : '要確認候補',
    indeterminate: en ? 'Period indeterminate' : '期間判定不能',
    excluded: en ? 'Outside future scope' : '今日以降の対象外',
  })[row.futureStatus];
  return <section className="renewal-contract-list" aria-label={title}>
    <div className="renewal-contract-list-heading"><div><h3>{title}</h3><p>{en
      ? 'One row per holding ID. Future-starting registered quantities are not all usable simultaneously today; unverified quantities remain outside confirmed totals.'
      : '保有IDごとに1行です。将来開始分を含む登録数量は今日同時に使える数ではありません。要確認数量は確認済み総計へ含めません。'}</p></div><button type="button" className="secondary" onClick={onBack}>{en ? 'Back to deadline details' : '期限明細に戻る'}</button></div>
    <PaginatedList items={rows} locale={locale} resetKey={scope}>{pageRows => <div className="card table-wrap"><table className="renewal-contract-table"><thead><tr><th>{en ? 'Contract' : '契約'}</th><th>{en ? 'Product' : '製品'}</th><th>{en ? 'Ledger status' : '台帳状態'}</th><th>{en ? 'Rights period' : '権利期間'}</th><th>{en ? 'License quantity' : 'ライセンス数'}</th><th>{en ? 'Assessment' : '判定'}</th><th>{en ? 'Action' : '操作'}</th></tr></thead><tbody>{pageRows.length === 0
      ? <tr><td colSpan={7}>{scope === 'future' ? (en ? 'No confirmed future holdings or unverified candidates.' : '今日以降の確認済み保有・要確認候補はありません。') : (en ? 'No registered contracts.' : '登録契約はありません。')}</td></tr>
      : pageRows.map(row => {
        const item = row.license, start = item.startDate || (item.contractType === 'perpetual' ? item.purchaseDate : '');
        return <tr key={item.id}><td><button type="button" className="link" onClick={() => onOpen(item.id)}>{item.managementCode}</button></td><td>{item.manufacturer} {item.productName}<small>{item.productVersion} {item.editionPlan}</small></td><td>{state(item.recordStatus)}</td><td>{start || (en ? 'Start unknown' : '開始不明')}<small>{item.endDate || (item.contractType === 'perpetual' ? (en ? 'No end recorded (perpetual)' : '終了日未設定（買い切り）') : (en ? 'End unknown' : '終了不明'))}</small></td><td>{item.verificationStatus === 'confirmed' && item.calculatedLicenses !== null ? <>{format(item.calculatedLicenses, locale)} {label(item.oracleMetric ?? item.calculationUnit, locale)}<small>{item.oracleMetric ? (en ? 'DEMO-verified metric; not contract compliance' : 'DEMO確認指標・契約適合保証なし') : (en ? 'Confirmed normalized' : '確認済み算定数量')}</small></> : <>{en ? 'Uncalculated' : '未算定'}<small>{format(item.purchaseQuantity, locale)} {label(item.purchaseUnit, locale)} {en ? '(original purchase)' : '（元購入数量）'}</small></>}</td><td><span className={`badge ${row.futureStatus === 'confirmed' ? 'confirmed' : 'needs_review'}`}>{decision(row)}</span></td><td><button type="button" className="secondary small-button" onClick={() => onOpen(item.id)}>{en ? 'Details' : '詳細'}</button></td></tr>;
      })}</tbody></table></div>}</PaginatedList>
  </section>;
}
