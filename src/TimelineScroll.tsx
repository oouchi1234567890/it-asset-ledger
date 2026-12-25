import { useLayoutEffect, useRef, useState, type ReactNode, type UIEvent } from 'react';

export function TimelineScroll({ children, locale, name }: { children: ReactNode; locale: 'ja' | 'en'; name: string }) {
  const top = useRef<HTMLDivElement>(null);
  const center = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const [contentWidth, setContentWidth] = useState(0);

  useLayoutEffect(() => {
    const grid = center.current?.firstElementChild as HTMLElement | null;
    if (!grid) return;
    const update = () => setContentWidth(grid.scrollWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(grid);
    if (center.current) observer.observe(center.current);
    return () => observer.disconnect();
  }, [children]);

  const sync = (event: UIEvent<HTMLDivElement>) => {
    const source = event.currentTarget;
    for (const target of [top.current, center.current, bottom.current]) {
      if (target && target !== source && Math.abs(target.scrollLeft - source.scrollLeft) > 0.5) target.scrollLeft = source.scrollLeft;
    }
  };
  const label = locale === 'en' ? `${name} period horizontal scroll` : `${name}の期間を横スクロール`;
  return <>
    <div className="timeline-scrollbar" tabIndex={0} role="region" aria-label={`${label}（${locale === 'en' ? 'top' : '上'}）`} ref={top} onScroll={sync}><div style={{ width: contentWidth }} /></div>
    <div className="timeline-scroll timeline-scroll--hide-native" tabIndex={0} role="region" aria-label={label} ref={center} onScroll={sync}>{children}</div>
    <div className="timeline-scrollbar" tabIndex={0} role="region" aria-label={`${label}（${locale === 'en' ? 'bottom' : '下'}）`} ref={bottom} onScroll={sync}><div style={{ width: contentWidth }} /></div>
  </>;
}
