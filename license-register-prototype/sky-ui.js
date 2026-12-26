// Presentation only. No persistence or changes to the license model.
window.OshinUI = (() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const nav = byId('appNav');
  const more = byId('moreButton');
  const profile = document.querySelector('.profile');
  const menu = byId('menuButton');
  const holdings=byId('holdingsToggle'),links=byId('holdingsLinks');
  function setHoldings(open){
    links.hidden=!open;
    holdings.setAttribute('aria-expanded',String(open));
    if(open)more.setAttribute('aria-expanded','false');
  }
  holdings.addEventListener('click',()=>setHoldings(links.hidden));
  const mobile = matchMedia('(max-width: 900px)');

  function closeMenus() {
    setHoldings(false);
    profile.open = false;
    more.setAttribute('aria-expanded', 'false');
    nav.classList.remove('open');
    menu.setAttribute('aria-expanded', 'false');
  }
  more.addEventListener('click', () => {
    more.setAttribute('aria-expanded', String(more.getAttribute('aria-expanded') !== 'true'));
  });
  document.addEventListener('click', event => {
    if (!holdings.contains(event.target)) setHoldings(false);
    if (!profile.contains(event.target)) profile.open = false;
    if (!more.contains(event.target)) more.setAttribute('aria-expanded', 'false');
    if (!nav.contains(event.target) && !menu.contains(event.target)) {
      nav.classList.remove('open');
      menu.setAttribute('aria-expanded', 'false');
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (!links.hidden) holdings.focus();
    else if (profile.open) profile.querySelector('summary').focus();
    else if (more.getAttribute('aria-expanded') === 'true') more.focus();
    else if (nav.classList.contains('open')) menu.focus();
    closeMenus();
  });
  mobile.addEventListener('change', closeMenus);

  const form = byId('licenseForm');
  const tabs = [...form.querySelectorAll('[role=tab]')];
  const panels = tabs.map(tab => byId(tab.getAttribute('aria-controls')));
  function activate(index, focus = false) {
    tabs.forEach((tab, i) => {
      const active = index === i;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      panels[i].hidden = !active;
    });
    if (focus) tabs[index].focus();
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activate(index));
    tab.addEventListener('keydown', event => {
      const step = {ArrowLeft:index-1, ArrowRight:index+1, Home:0, End:tabs.length-1}[event.key];
      if (step === undefined) return;
      event.preventDefault();
      activate((step + tabs.length) % tabs.length, true);
    });
  });
  activate(0);
  form.addEventListener('reset', () => activate(0));
  function showPanelOf(field) {
    const index = panels.findIndex(panel => panel.contains(field));
    if (index !== -1) activate(index);
  }
  function revealError() {
    const first = form.querySelector('[aria-invalid="true"]');
    if (first) showPanelOf(first);
  }
  byId('errorSummary').addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link) return;
    const field = byId(link.hash.slice(1));
    if (!field || !form.contains(field)) return;
    event.preventDefault();
    showPanelOf(field);
    field.focus();
  });

  const toggle = byId('filterToggle');
  byId('recordsBody').addEventListener('click', event => {
    if (event.target.closest('button') || window.getSelection()?.toString()) return;
    event.target.closest('tr')?.querySelector('.detail-button')?.click();
  });
  const filters = byId('licenseFilters');
  toggle.addEventListener('click', () => {
    filters.hidden = !filters.hidden;
    toggle.setAttribute('aria-expanded', String(!filters.hidden));
  });
  function syncFilters() {
    const count = [...filters.querySelectorAll('select')].filter(input => input.value).length;
    byId('filterCount').textContent = count ? String(count) : '';
    const sort = byId('listSort');
    byId('sortCaption').textContent = sort.selectedIndex === 0 ? '更新日順' : sort.options[sort.selectedIndex].textContent;
  }

  // Vendor marks are local SVG paths. Never use imported fields as SVG or HTML.
  const marks={
 ms:'<path fill="#f35225" d="M0 0h15v15H0z"/><path fill="#7fba00" d="M17 0h15v15H17z"/><path fill="#00a4ef" d="M0 17h15v15H0z"/><path fill="#ffb900" d="M17 17h15v15H17z"/>',
 pdf:'<path d="M7 27C2 27 5 22 16 19 35 13 30 24 23 19 15 13 12 3 16 3 21 3 11 27 7 27Z" stroke="white" stroke-width="2" stroke-linejoin="round" fill="none"/>',
 zoom:'<path fill="#fff" d="M2 9h15c2 0 3 1.4 3 3v11H6c-2.4 0-4-1.4-4-4zm20 5 7-5v14l-7-5z"/>',
 slack:['#36c5f0','#2eb67d','#ecb22e','#e01e5a'].map((c,i)=>`<path transform="rotate(${90*i} 16 16)" fill="${c}" d="M15 4a3.4 3.4 0 1 0-3.4 3.4H15zm0 7.6a3.4 3.4 0 0 0-3.4-3.4H4A3.4 3.4 0 0 0 4 15h7.6a3.4 3.4 0 0 0 3.4-3.4Z"/>`).join(''),
 google:'<path fill="#4285f4" d="M31.2 16.4c0-1.1-.1-2.1-.3-3.1H16v5.9h8.6a7.3 7.3 0 0 1-3.2 4.8v3.9h5.2c3-2.8 4.6-6.8 4.6-11.5Z"/><path fill="#34a853" d="M16 31.5c4.2 0 7.8-1.4 10.6-3.6L21.4 24c-4.9 3.2-12 1.1-14.1-5.1H2.1V23A15.6 15.6 0 0 0 16 31.5Z"/><path fill="#fbbc05" d="M7.3 18.9a9.5 9.5 0 0 1 0-5.8V9H2.1a15.4 15.4 0 0 0 0 14Z"/><path fill="#ea4335" d="M16 .5A15.6 15.6 0 0 0 2.1 9l5.2 4.1C9.4 7 16.9 4.6 22.1 9l4.5-4.3A15.1 15.1 0 0 0 16 .5Z"/>'
}

  function productMark(record) {
    const label = String(record.manufacturer) + ' ' + String(record.productName);
    const match = [
      [/microsoft|マイクロソフト/i,'ms'], [/acrobat|アクロバット/i,'pdf'],
      [/slack/i,'slack'], [/google|グーグル/i,'google'], [/zoom/i,'zoom']
    ].find(([pattern]) => pattern.test(label));
    if (!match) return '<span class="appicon generic" aria-hidden="true"><svg class="icon"><use href="#sky-stack"></use></svg></span>';
    const key = match[1];
    return `<span class="appicon ${key}" aria-hidden="true"><svg viewBox="0 0 32 32">${marks[key]}</svg></span>`;
  }
  return {revealError, syncFilters, productMark};
})();
