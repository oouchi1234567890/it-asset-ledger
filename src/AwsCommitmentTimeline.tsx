import type { CSSProperties } from 'react';
import type { AwsCommitment } from './shared/aws';
import type { LicenseRecord } from './shared/license';
import { buildTimeline } from './shared/timeline';
import { PaginationControls, usePagination } from './Pagination';
import { TimelineScroll } from './TimelineScroll';

export function AwsCommitmentTimeline({ items, today, months, locale, onOpen }: { items: AwsCommitment[]; today: string; months: number; locale: 'ja'|'en'; onOpen: () => void }) {
  const sorted = [...items].sort((a,b)=>a.managementCode.localeCompare(b.managementCode,'en') || a.id.localeCompare(b.id,'en'));
  const pagination = usePagination(sorted);
  const pageItems = pagination.items;
  const projected: LicenseRecord[] = pageItems.map((item) => ({
    id:item.id,managementCode:item.managementCode,manufacturer:'AWS',productName:item.displayName,productVersion:'',editionPlan:item.commitmentType,
    contractType:item.commitmentType==='on_demand'?'perpetual':'subscription',purchaseQuantity:1,purchaseUnit:'other',conversionFactor:null,calculatedLicenses:null,calculationUnit:'other',
    renewalOption:'unknown',ownerOrganization:'AWS manual ledger',verificationStatus:item.verificationStatus,verifiedBy:null,verifiedAt:null,managerName:item.managerName,department:'',recordStatus:item.recordStatus,
    startDate:item.startDate||undefined,endDate:item.endDate||undefined,nextRenewalDate:item.reviewDate||undefined,cancellationDeadline:undefined,createdAt:item.createdAt,updatedAt:item.updatedAt,version:item.version,
  }));
  const model=buildTimeline(projected,new Set(pageItems.map(x=>x.id)),today,months);
  const ja=locale==='ja';
  return <div className="timeline-card card aws-contract-timeline"><h2>AWS {ja?'請求契約期間（ライセンス契約とは別管理）':'billing commitment periods (separate from license contracts)'}</h2><p className="section-help">{ja?'On-Demandは終了日なしが正常です。RI/SPの終了でEC2資源を停止扱いにせず、Capacity Reservationは割引契約とみなしません。':'No end date is normal for On-Demand. RI/SP expiry never marks EC2 stopped, and Capacity Reservation is not treated as a discount.'}</p><PaginationControls locale={locale} total={sorted.length} {...pagination}/><TimelineScroll locale={locale} name={ja?'AWS請求契約':'AWS billing commitments'}><div className="timeline-grid" style={{'--timeline-months':months} as CSSProperties}><div className="timeline-label timeline-corner">AWS {ja?'請求契約':'commitment'}</div><div className="timeline-chart timeline-months">{model.months.map(m=><span key={m.key} style={{left:`${m.left}%`,width:`${m.width}%`}}>{m.label}</span>)}</div>{model.rows.map(row=>{const source=pageItems.find(x=>x.id===row.licenseId)!;return <div className="timeline-row-pair" key={row.licenseId}><div className="timeline-label"><button className="link" onClick={onOpen}>{row.managementCode}</button><small>{source.displayName} / {source.commitmentType}</small>{source.commitmentType==='on_demand'&&!source.endDate&&<em>{ja?'終了日なし（正常）':'No end date (normal)'}</em>}</div><div className="timeline-chart timeline-track">{model.months.map(m=><span className="timeline-month-line" key={m.key} style={{left:`${m.left}%`}}/>)}{model.todayPosition!==null&&<span className="timeline-today" style={{left:`${model.todayPosition}%`}}><b>{ja?'今日':'Today'}</b></span>}{row.bar&&<span className="timeline-bar" style={{left:`${row.bar.left}%`,width:`${Math.max(row.bar.width,.45)}%`}}/>}{row.markers.filter(m=>m.kind!=='cancellation').map(m=><span key={`${m.kind}-${m.date}`} className={`timeline-marker marker-${m.kind}`} style={{left:`${m.position}%`}} title={`${m.kind==='end'?(ja?'終了':'End'):(ja?'見直し':'Review')}: ${m.date}`} tabIndex={0}><i/></span>)}</div></div>})}{model.rows.length===0&&<><div className="timeline-label">{ja?'未登録':'None'}</div><div className="timeline-chart timeline-empty">{ja?'AWS請求契約は未登録です。':'No AWS billing commitments registered.'}</div></>}</div></TimelineScroll><PaginationControls locale={locale} total={sorted.length} {...pagination}/></div>;
}
