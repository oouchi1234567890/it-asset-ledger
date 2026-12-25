import { useEffect, useState } from 'react';
import type { AzureArcSqlRecord } from './shared/azure';
import type { Locale } from './shared/i18n';
import { AssetLifecyclePanel } from './AssetLifecyclePanel';

const t = (locale: Locale, ja: string, en: string) => locale === 'en' ? en : ja;

export function AzureLifecycleList({ locale }: { locale: Locale }) {
  const [items, setItems] = useState<AzureArcSqlRecord[]>([]);
  const [message, setMessage] = useState('');
  const load = async () => {
    const response = await fetch('/api/azure/records');
    const data = await response.json() as { items?: AzureArcSqlRecord[]; error?: { message?: string } };
    if (!response.ok) throw new Error(data.error?.message ?? 'Could not load Azure records.');
    setItems(data.items ?? []);
  };
  useEffect(() => { load().catch((error) => setMessage(String((error as Error).message))); }, []);
  return <section className="card azure-lifecycle-card">
    <h2>{t(locale, 'Azure台帳の利用状態・履歴', 'Azure ledger lifecycle and history')}</h2>
    <p className="section-help">{t(locale, 'Arc台帳をinactiveにするだけで、Azure上の停止・切断・削除や契約変更は行いません。Paidは支払い済み状態ではありません。', 'This only marks the Arc ledger record inactive. It does not stop, disconnect, or delete anything in Azure or change a contract. Paid is not a payment status.')}</p>
    {message && <div className="notice" role="status">{message}</div>}
    <div className="lifecycle-asset-list">{items.map((item) => <div className="lifecycle-asset-row" key={item.id}><div><strong>{item.displayName}</strong><small>{item.targetServerName} / {item.activationState}</small></div><AssetLifecyclePanel entityType="azure_arc_sql" entityId={item.id} label={item.displayName} version={item.version} active={item.activationState !== 'inactive'} locale={locale} onChanged={load} /></div>)}</div>
  </section>;
}
