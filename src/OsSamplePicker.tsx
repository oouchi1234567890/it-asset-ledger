import { useEffect, useRef, type KeyboardEvent } from 'react';
import type { Locale } from './shared/i18n';
import type { OsSampleKind } from './shared/osSamples';

const tr = (locale: Locale, ja: string, en: string) => locale === 'en' ? en : ja;

export function OsSamplePicker({ locale, context, onApply, onCancel }: {
  locale: Locale;
  context: 'holding' | 'profile';
  onApply: (kind: OsSampleKind) => void;
  onCancel: () => void;
}) {
  const firstButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { firstButton.current?.focus(); }, []);
  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') { event.preventDefault(); onCancel(); }
  };
  const scope = context === 'holding'
    ? tr(locale, '現在の保有登録フォーム', 'the current holding form')
    : tr(locale, '現在のMicrosoft分類フォーム', 'the current Microsoft classification form');
  return <div className="sample-picker" role="dialog" aria-modal="true" aria-labelledby={`${context}-sample-title`} onKeyDown={keyDown}>
    <div className="sample-picker-panel">
      <h2 id={`${context}-sample-title`}>{tr(locale, 'OS・Office分類サンプルを選択', 'Choose an OS or Office classification sample')}</h2>
      <p>{tr(locale, `${scope}の入力中・編集中の内容を置き換えます。保存はしません。`, `This replaces values in ${scope}. Nothing is saved.`)}</p>
      <div className="sample-choice-grid">
        <button ref={firstButton} type="button" className="sample-choice" onClick={() => onApply('windows_client')}>
          <strong>Windows 11 Pro</strong>
          <span>{tr(locale, 'クライアントOS例：端末単位／必要数は未確認', 'Client OS example: per device / requirement unverified')}</span>
        </button>
        <button type="button" className="sample-choice" onClick={() => onApply('windows_server')}>
          <strong>Windows Server 2025 Standard</strong>
          <span>{tr(locale, 'Server OS例：コア単位／最低コア・CAL等は未確認', 'Server OS example: per core / minimum cores and CALs unverified')}</span>
        </button>
        <button type="button" className="sample-choice" onClick={() => onApply('office_365')}>
          <strong>Office 365</strong>
          <span>{tr(locale, 'ユーザーサブスクリプション例／具体的プランは要確認・未入力', 'Per-user subscription example / exact plan remains blank and required')}</span>
        </button>
        <button type="button" className="sample-choice" onClick={() => onApply('office_oem')}>
          <strong>Office OEM</strong>
          <span>{tr(locale, '端末単位OEM例／元端末は未選択・別端末転用不可', 'Per-device OEM example / original device unselected and transfer prohibited')}</span>
        </button>
      </div>
      <div className="warning sample-warning"><strong>{tr(locale, 'ダミー値です。', 'Dummy values only.')}</strong> {tr(locale, '保有数・契約条件・利用権は実契約の内容へ置き換えてください。確認済みや必要数の自動判定にはしません。ライセンスキーは入力しません。', 'Replace holdings, contract terms, and usage rights with the actual contract. The sample does not mark anything verified or determine requirements. Do not enter license keys.')}</div>
      <div className="actions"><button type="button" className="ghost" onClick={onCancel}>{tr(locale, '取消（入力を保持）', 'Cancel and keep input')}</button></div>
    </div>
  </div>;
}
