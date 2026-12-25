import type { LicenseRecord } from './shared/license';
import type { RenewalEvent } from './shared/renewals';
import { buildTimeline, selectTimelineLicenses } from './shared/timeline';
import { PaginationControls, usePagination } from './Pagination';
import { TimelineScroll } from './TimelineScroll';

const markerLabels: Record<string, string> = { end: '契約終了', renewal: '次回更新', cancellation: '解約通知期限' };

export function RenewalTimeline({ items, visibleEvents, today, months, tr, locale, resetKey, onOpen }: { items: LicenseRecord[]; visibleEvents: RenewalEvent[]; today: string; months: number; tr: (key: string) => string; locale: 'ja' | 'en'; resetKey: string; onOpen: (id: string) => void }) {
  const visibleLicenses = selectTimelineLicenses(items, visibleEvents);
  const pagination = usePagination(visibleLicenses, resetKey);
  const model = buildTimeline(pagination.items, new Set(pagination.items.map(item => item.id)), today, months);
  return <div className="timeline-card card">
    <div className="timeline-legend" aria-label={tr('タイムライン凡例')}><span><i className="legend-bar" />{tr('契約期間（開始日〜終了日・終了日を含む）')}</span><span><i className="legend-marker marker-end" />{tr('契約終了')}</span><span><i className="legend-marker marker-renewal" />{tr('次回更新')}</span><span><i className="legend-marker marker-cancellation" />{tr('解約通知期限')}</span><span><i className="legend-today" />{tr('今日')}</span></div>
    <p className="section-help">{locale === 'en' ? 'Pagination counts distinct license contracts after filtering; the summary and table count deadline events.' : 'このページ操作は絞込後の保有契約を重複なく数えます。上の集計と一覧は期限イベント件数です。'}</p>
    <p className="section-help">{tr('表示範囲')}: {model.start} — {model.end}。{tr('範囲外の期限は左右端に矢印付きで表示します。開始日または終了日がない契約は期間バーを描きません。')}</p>
    <PaginationControls locale={locale} total={visibleLicenses.length} {...pagination} />
    <TimelineScroll locale={locale} name={locale === 'en' ? 'License deadlines' : 'ライセンス契約期限'}>
      <div className="timeline-grid" style={{ '--timeline-months': months } as React.CSSProperties}>
        <div className="timeline-label timeline-corner">{tr('契約')}</div>
        <div className="timeline-chart timeline-months">{model.months.map((month) => <span key={month.key} style={{ left: `${month.left}%`, width: `${month.width}%` }}>{month.label}</span>)}</div>
        {model.rows.map((row) => <div className="timeline-row-pair" key={row.licenseId}>
          <div className="timeline-label"><button className="link" onClick={() => onOpen(row.licenseId)}>{row.managementCode}</button><small>{row.productLabel}</small>{row.perpetual && row.missingEnd && <em>{tr('買い切り（終了日なし・無限期間として描画しません）')}</em>}{(row.missingStart || row.missingEnd) && !row.perpetual && <em>{tr('開始日または終了日が未設定')}</em>}</div>
          <div className="timeline-chart timeline-track">
            {model.months.map((month) => <span className="timeline-month-line" key={month.key} style={{ left: `${month.left}%` }} />)}
            {model.todayPosition !== null && <span className="timeline-today" style={{ left: `${model.todayPosition}%` }}><b>{tr('今日')}</b></span>}
            {row.bar && <span className={`timeline-bar ${row.bar.clippedStart ? 'clipped-start' : ''} ${row.bar.clippedEnd ? 'clipped-end' : ''}`} style={{ left: `${row.bar.left}%`, width: `${Math.max(row.bar.width, .45)}%` }} aria-label={`${tr('契約期間')} ${row.bar.clippedStart ? tr('表示範囲より前から') : ''} ${row.bar.clippedEnd ? tr('表示範囲より後まで') : ''}`} />}
            {row.markers.map((marker) => <span key={`${marker.kind}-${marker.date}`} className={`timeline-marker marker-${marker.kind} outside-${marker.outside ?? 'none'}`} style={{ left: `${marker.position}%` }} title={`${tr(markerLabels[marker.kind])}: ${marker.date}`} aria-label={`${tr(markerLabels[marker.kind])}: ${marker.date}${marker.outside ? ` (${tr(marker.outside === 'before' ? '表示範囲より前' : '表示範囲より後')})` : ''}`} tabIndex={0}><i />{marker.outside && <b>{marker.outside === 'before' ? '‹' : '›'}</b>}</span>)}
          </div>
        </div>)}
        {model.rows.length === 0 && <><div className="timeline-label">{tr('該当なし')}</div><div className="timeline-chart timeline-empty">{tr('現在のフィルターに一致する契約はありません。')}</div></>}
      </div>
    </TimelineScroll>
    <PaginationControls locale={locale} total={visibleLicenses.length} {...pagination} />
    <p className="timeline-alternative">{tr('キーボード操作や日付の正確な確認には「一覧」表示を利用できます。')}</p>
  </div>;
}
