import { useEffect, useState } from 'react';
import type { Locale } from './shared/i18n';
import type { ContractPeriodSummary, ContractSummaryScope, ContractVendorScope } from './shared/contractSummary';
import { todayInTokyo } from './shared/renewals';
import { ContractPeriodCards } from './ContractPeriodCards';
import { RenewalContractList } from './RenewalContractList';

export function VendorContractSummary({ vendor, locale, onOpenLicense }: {
  vendor: Exclude<ContractVendorScope, 'all'>;
  locale: Locale;
  onOpenLicense: (id: string) => void;
}) {
  const [today, setToday] = useState(todayInTokyo);
  const [summary, setSummary] = useState<ContractPeriodSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [scope, setScope] = useState<ContractSummaryScope | null>(null);
  useEffect(() => {
    const refresh = () => setToday(todayInTokyo());
    window.addEventListener('focus', refresh);
    const timer = window.setInterval(refresh, 60000);
    return () => { window.removeEventListener('focus', refresh); window.clearInterval(timer); };
  }, []);
  useEffect(() => {
    let active = true;
    setLoading(true); setError(false); setSummary(null);
    fetch(`/api/renewals/contracts-summary?asOf=${encodeURIComponent(today)}&vendor=${vendor}`)
      .then(async response => { if (!response.ok) throw Error('summary'); return response.json() as Promise<ContractPeriodSummary>; })
      .then(data => { if (active) { if (data.asOf !== today) throw Error('date'); setSummary(data); } })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [today, vendor]);
  const usable = !loading && !error && summary?.asOf === today ? summary : null;
  const rows = scope === 'allRegistered' ? usable?.rows : usable?.rows.filter(row => row.futureStatus === 'confirmed' || row.futureStatus === 'needs_review');
  return <section className="vendor-contract-summary" aria-label={locale === 'en' ? `${vendor} contract and license totals` : `${vendor === 'microsoft' ? 'Microsoft' : 'Oracle'}契約・ライセンス数`}>
    <h2>{vendor === 'microsoft' ? 'Microsoft' : 'Oracle'} {locale === 'en' ? 'contracts and license quantities' : '契約・ライセンス数'}</h2>
    <p className="summary-caption">{locale === 'en' ? `Software license holdings only; ${vendor === 'microsoft' ? 'SQL Server is included' : 'Oracle Cloud assets are separate'}. Reference date ${today} JST. These are not the classification counts or a license compliance guarantee.` : `ソフトウェアライセンスの${vendor === 'microsoft' ? 'Microsoft保有（SQL Serverを含む）' : 'Oracle保有（Oracle Cloud資産は別台帳）'}のみ。基準日 ${today} JST。分類件数・契約適合保証とは別です。`}</p>
    {vendor === 'oracle' && <p className="summary-caption">{locale === 'en' ? 'Explicit Processor/NUP records are separated by metric, with DEMO and contract-recorded provenance retained. Legacy “other” is never inferred. Self-verification is not contract compliance, and 0 registered here does not establish 0 rights outside this ledger.' : '明示登録したProcessor/NUPの数量を指標別に表示し、架空DEMOと契約根拠の区分を保持します。既存の「その他」は推測分類しません。入力者の確認は契約適合保証ではなく、登録0件も台帳外の権利0を意味しません。'}</p>}
    <ContractPeriodCards summary={usable} loading={loading} error={error} scope={scope} locale={locale} onSelect={setScope} />
    {scope && rows && <RenewalContractList rows={rows} scope={scope} locale={locale} onOpen={onOpenLicense} onBack={() => setScope(null)} />}
  </section>;
}
