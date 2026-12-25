import { useRef, useState } from 'react';
import type { Locale } from './shared/i18n';
import { useRequiredFieldScope } from './RequiredControl';

export type LifecycleEntityType = 'license' | 'aws_account' | 'aws_resource' | 'aws_commitment' | 'azure_arc_sql';

type LifecycleEvent = {
  id: string;
  lifecycle_status: string;
  effective_date: string;
  reason: string;
  actor_name: string;
  created_at: string;
};

type Props = {
  entityType: LifecycleEntityType;
  entityId: string;
  label: string;
  version: number;
  active: boolean;
  locale: Locale;
  onRetired: () => void | Promise<void>;
};

const t = (locale: Locale, ja: string, en: string) => locale === 'en' ? en : ja;
const todayInTokyo = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());

export function LifecyclePanel({ entityType, entityId, label, version, active, locale, onRetired }: Props) {
  useRequiredFieldScope('.lifecycle-panel', [], ['.lifecycle-confirm input[type="checkbox"]']);
  const [open, setOpen] = useState(false);
  const [events, setEvents] = useState<LifecycleEvent[]>([]);
  const [effectiveDate, setEffectiveDate] = useState(todayInTokyo);
  const [reason, setReason] = useState('');
  const [actorName, setActorName] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);

  const loadHistory = async () => {
    const response = await fetch(`/api/lifecycle/${entityType}/${encodeURIComponent(entityId)}`);
    const data = await response.json() as { items?: LifecycleEvent[]; error?: { message?: string } };
    if (!response.ok) throw new Error(data.error?.message ?? 'Could not load lifecycle history.');
    setEvents(data.items ?? []);
  };

  const show = async () => {
    setOpen(true); setMessage(''); setConfirmed(false);
    try { await loadHistory(); } catch (error) { setMessage(String((error as Error).message)); }
  };
  const close = () => {
    setOpen(false); setMessage('');
    queueMicrotask(() => trigger.current?.focus());
  };
  const retire = async () => {
    if (!effectiveDate || !reason.trim() || !actorName.trim() || !confirmed || busy) {
      setMessage(t(locale, '日付・理由・担当者・確認チェックを入力してください。', 'Enter the date, reason, actor, and confirmation.'));
      return;
    }
    setBusy(true); setMessage('');
    try {
      const response = await fetch(`/api/lifecycle/${entityType}/${encodeURIComponent(entityId)}/retire`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'If-Match': `"${version}"`,
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify({ effectiveDate, reason, actorName }),
      });
      const data = await response.json() as { error?: { message?: string } };
      if (!response.ok) throw new Error(data.error?.message ?? 'Lifecycle update failed.');
      await onRetired();
      await loadHistory();
      setMessage(t(locale, '台帳上の利用終了を記録しました。外部サービスには操作していません。', 'Ledger retirement recorded. No external service was changed.'));
    } catch (error) { setMessage(String((error as Error).message)); }
    finally { setBusy(false); }
  };

  return <>
    <button ref={trigger} type="button" className={active ? 'danger small-button' : 'secondary small-button'} onClick={show}>
      {active ? t(locale, '利用終了・履歴', 'Retire / history') : t(locale, '終了履歴', 'Retirement history')}
    </button>
    {open && <div className="sample-picker-backdrop" role="presentation">
      <section className="sample-picker-panel lifecycle-panel" role="dialog" aria-modal="true" aria-labelledby={`lifecycle-${entityId}`}>
        <div className="sample-picker-heading"><div><p className="eyebrow">Lifecycle</p><h2 id={`lifecycle-${entityId}`}>{label}</h2></div><span className={`badge ${active ? 'confirmed' : 'needs_review'}`}>{active ? t(locale, '利用中', 'Active') : t(locale, '利用終了', 'Retired')}</span></div>
        <div className="warning" role="note"><strong>{t(locale, '台帳上の状態変更だけです。', 'This changes the ledger only.')}</strong> {t(locale, 'AWS・Azureの停止や削除、契約解約、支払い処理は行いません。前払済み、契約終了、機器廃棄は別の事実として扱います。', 'It does not stop or delete AWS/Azure resources, cancel contracts, or process payments. Upfront payment, contract end, and hardware disposal remain separate facts.')}</div>
        {active ? <div className="grid lifecycle-form">
          <label className="field"><span>{t(locale, '利用終了日 *', 'Retirement date *')}</span><input type="date" value={effectiveDate} onChange={(event) => setEffectiveDate(event.target.value)} autoFocus /></label>
          <label className="field"><span>{t(locale, '担当者 *', 'Actor *')}</span><input value={actorName} onChange={(event) => setActorName(event.target.value)} /></label>
          <label className="field lifecycle-reason"><span>{t(locale, '理由 *', 'Reason *')}</span><textarea value={reason} onChange={(event) => setReason(event.target.value)} /></label>
          <label className="check-line lifecycle-confirm"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /><span>{t(locale, 'この資産を現役の保有・不足補填・新規紐付け対象から外すことを確認しました。', 'I confirm this asset will be excluded from active holdings, shortage coverage, and new links.')}</span></label>
        </div> : <div className="warning"><strong>{t(locale, '専用の再開操作は未実装です。', 'A dedicated reopen workflow is not implemented.')}</strong> {t(locale, '誤操作を通常編集で復活させず、履歴を確認して管理者手順で訂正してください。', 'Do not reactivate through ordinary editing; review the history and use an administrator correction procedure.')}</div>}
        {message && <div className="notice" role="status">{message}</div>}
        <div className="lifecycle-history"><h3>{t(locale, '状態変更履歴', 'Lifecycle history')}</h3>{events.length ? <ol>{events.map((event) => <li key={event.id}><strong>{event.effective_date}</strong><span>{event.reason}</span><small>{event.actor_name} / {new Date(event.created_at).toLocaleString(locale === 'en' ? 'en-US' : 'ja-JP', { timeZone: 'Asia/Tokyo' })}</small></li>)}</ol> : <p>{t(locale, '利用終了履歴はありません。', 'No retirement history.')}</p>}</div>
        <div className="actions"><button type="button" className="ghost" onClick={close}>{t(locale, '閉じる', 'Close')}</button>{active && <button type="button" className="danger" onClick={retire} disabled={busy}>{busy ? t(locale, '記録中…', 'Saving…') : t(locale, '利用終了を記録', 'Record retirement')}</button>}</div>
      </section>
    </div>}
  </>;
}
