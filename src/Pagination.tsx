import{useEffect,useMemo,useState}from'react';
import type{Locale}from'./shared/i18n';

export const pageSizes=[10,50,100]as const;
export type PageSize=(typeof pageSizes)[number];

export function paginationWindow(total:number,pageSize:number,requestedPage:number){
  const pageCount=Math.max(1,Math.ceil(total/pageSize));
  const page=Math.min(Math.max(0,requestedPage),pageCount-1);
  const start=total===0?0:page*pageSize;
  const end=Math.min(total,start+pageSize);
  return{page,pageCount,start,end,rangeStart:total===0?0:start+1,rangeEnd:end,canPrevious:page>0,canNext:page<pageCount-1};
}

export function usePagination<T>(items:T[],resetKey=''){
  const[pageSize,setPageSizeState]=useState<PageSize>(10),[page,setPage]=useState(0);
  const window=useMemo(()=>paginationWindow(items.length,pageSize,page),[items.length,pageSize,page]);
  useEffect(()=>setPage(0),[resetKey]);
  useEffect(()=>{if(page!==window.page)setPage(window.page)},[page,window.page]);
  const setPageSize=(value:PageSize)=>{setPageSizeState(value);setPage(0)};
  return{...window,pageSize,setPageSize,setPage,items:items.slice(window.start,window.end)};
}

export function PaginationControls({locale,total,page,pageCount,pageSize,rangeStart,rangeEnd,canPrevious,canNext,setPage,setPageSize}:{locale:Locale;total:number;page:number;pageCount:number;pageSize:PageSize;rangeStart:number;rangeEnd:number;canPrevious:boolean;canNext:boolean;setPage:(page:number)=>void;setPageSize:(size:PageSize)=>void}){
  const en=locale==='en',count=new Intl.NumberFormat(en?'en-US':'ja-JP');
  return <div className="pagination" aria-label={en?'List pagination':'一覧ページ操作'}><label><span>{en?'Rows per page':'表示件数'}</span><select value={pageSize} onChange={event=>setPageSize(Number(event.target.value)as PageSize)}>{pageSizes.map(size=><option key={size} value={size}>{count.format(size)}{en?' rows':'件'}</option>)}</select></label><div className="pagination-range" aria-live="polite"><strong>{count.format(rangeStart)}–{count.format(rangeEnd)}</strong><span> / {count.format(total)}{en?' rows':'件'}</span><small>{en?`Page ${page+1} of ${pageCount}`:`${page+1} / ${pageCount}ページ`}</small></div><div className="pagination-buttons"><button className="secondary small-button" disabled={!canPrevious} onClick={()=>setPage(0)} aria-label={en?'First page':'先頭ページ'}>{en?'First':'先頭'}</button><button className="secondary small-button" disabled={!canPrevious} onClick={()=>setPage(page-1)}>{en?`Previous ${pageSize}`:`前の${pageSize}件`}</button><button className="secondary small-button" disabled={!canNext} onClick={()=>setPage(page+1)}>{en?`Next ${pageSize}`:`次の${pageSize}件`}</button><button className="secondary small-button" disabled={!canNext} onClick={()=>setPage(pageCount-1)} aria-label={en?'Last page':'最終ページ'}>{en?'Last':'末尾'}</button></div></div>;
}

export function PaginatedList<T>({items,locale,resetKey,children}:{items:T[];locale:Locale;resetKey?:string;children:(pageItems:T[])=>React.ReactNode}){
  const pagination=usePagination(items,resetKey);
  return <><PaginationControls locale={locale} total={items.length} {...pagination}/>{children(pagination.items)}<PaginationControls locale={locale} total={items.length} {...pagination}/></>;
}
