// Local-only PC flow. All changes use the same revision-checked store as the license form.
'use strict';
window.PcScreen=function({getState,updateState,showView,showDetail,openPurchase,escape:E}){
  const P=window.PcLogic,root=document.getElementById('pcView'),today=()=>window.RenewalLogic.todayInTokyo();
  const find=s=>root.querySelector(s);
  const icon=id=>'<svg aria-hidden="true" class="icon"><use href="#sky-'+id+'"></use></svg>';
  const button=(action,label,type='secondary',attrs='')=>`<button type="button" class="button ${type}" data-pc-action="${action}" ${attrs}>${label}</button>`;
  const go=(id,label)=>button('detail',E(label),'pc-link','data-license="'+E(id)+'"');
  const label=l=>[l.managementId,l.manufacturer,l.productName,l.version,l.edition].filter(v=>v&&v!=='不明').join(' · ');
  const fields={assetCode:'資産コード',displayName:'機器名',ownerOrganization:'保有組織',environment:'利用環境',managerName:'担当者'};
  const prompts={assetCode:'例　PC-001',displayName:'例　営業部ノート01',ownerOrganization:'会社・部門',environment:'例　東京本社',managerName:'登録を担当する方の氏名'};
  const modes={reference:'参照のみ・追加割当なし',fixed:'1台分を固定・移管不可',device:'端末1台分を割当',pending:'未照合・割当なし'};
  const coll='<div class="collage" aria-hidden="true"><i class="racks"></i><i class="tree"></i><i class="portrait"></i></div>';
  const heading=(title,sub,actions='')=>`<div class="page-heading"><div><p class="eyebrow">保有・契約　/　PC・ソフトの登録</p><h2 id="pcTitle">${title}</h2><p>${sub}</p>${actions}</div>${coll}</div>`;
  let state,existing,step,pc,manager,date,rows,selected,query,busy=false,view;
  const devices=()=>state.pcs||[];
  const getLicense=id=>state.licenses.find(l=>l.managementId===id);
  const changed=()=>rows.filter(r=>r.index===undefined||r.licenseId);
  const pcName=p=>[p.assetCode,p.displayName,p.ownerOrganization].join(' · ');
  const pendingCount=p=>p.software.filter(s=>!s.licenseId).length;
  const deviceInfo=()=>`<div class="pc-device">${icon('stack')}<div><strong>${E(pc.assetCode)}　${E(pc.displayName)}</strong>
    <small>${E([pc.ownerOrganization,pc.environment,manager].filter(Boolean).join(' / '))}</small></div></div>`;
  function open(name,code=''){
    if(busy)return;
    view=name;state=getState();date=today();step=1;query='';rows=[];manager='';
    existing=name==='pc-software';selected=code;
    pc=existing?devices().find(p=>p.assetCode===code):{assetCode:'',displayName:'',ownerOrganization:'',environment:''};
    showView(name);render();
  }
  function detail(parent,data,l){
    if(!l.pcMode)return;
    const pcs=P.connected(data,l.managementId);
    const article=document.createElement('article');article.className='detail-card full pc-contract';
    article.innerHTML=`<div class="pc-title"><h3>紐づいているPC（${pcs.length}台）</h3>${button('existing','登録済みPCにソフトを追加')}</div>
      <p>${E(P.modes[l.pcMode])}　${l.pcMode==='reference'?'PC台数をユーザー割当に加算しません。':'割当 '+pcs.length+' / '+E(l.calculatedLicenses)+' 台'}</p>`+
      pcs.map(p=>{const link=p.software.find(x=>x.licenseId===l.managementId);
        return `<div class="pc-contract-line"><strong>${E(pcName(p))}</strong><span class="pc-tag">${link.company?'会社一括 / ':''}${modes[link.mode]}</span></div>`;
      }).join('');
    article.querySelector('button').addEventListener('click',()=>open('pc-software'));parent.appendChild(article);
  }
  function inventory(){
    return heading('PC一覧','PCごとにソフト、保有契約、未照合の項目を確認できます。')+
      `<div class="pc-sheet"><div class="pc-title"><h3>登録済みPC　${devices().length}台</h3>
      <div class="pc-add">${button('existing','登録済みPCにソフトを追加')}${button('new',icon('plus')+'PC追加','primary')}</div></div>
      <label class="pc-filter">PC・ソフトを検索<input type="search" id="pcFilter" placeholder="資産コード、機器名、組織、製品名、管理番号"></label>
      <div id="pcResults">${inventoryRows()}</div></div>`;
  }
  function inventoryRows(){
    return devices().filter(item=>P.norm([pcName(item),...item.software.map(r=>r.name+' '+(r.licenseId?label(getLicense(r.licenseId)):'未照合'))].join(' ')).includes(P.norm(query))).map(p=>
      `<article class="pc-entry"><div class="pc-title"><div><h3>${E(p.assetCode)}　${E(p.displayName)}</h3>
      <small>${E(p.ownerOrganization)} / ${E(p.environment)} / ${E(p.managerName)}</small></div>
      ${button('existing','ソフトを追加・照合','secondary','data-code="'+E(p.assetCode)+'"')}</div>
      <div class="pc-review">${p.software.map(r=>{
        const license=getLicense(r.licenseId);
        return `<div><div><strong>${E(r.name)}</strong>${license?go(license.managementId,label(license)):''}
         <small>${E(window.RenewalLogic.todayInTokyo(new Date(r.matchedAt||r.addedAt)))}　${E(r.matchedBy||r.addedBy)}</small></div>
         <span class="pc-tag">${r.company?'会社一括 / ':''}${modes[r.mode]}</span></div>`;
      }).join('')||'<small>ソフト未登録</small>'}</div></article>`).join('')||'<p class="pc-hint">'+(query?'該当するPCはありません。':'まだPCがありません。「PC追加」から追加してください。')+'</p>';
  }
  function options(){
    const matches=devices().filter(p=>P.norm(pcName(p)).includes(P.norm(query)));
    return '<option value="">PCを選択（'+matches.length+'）</option>'+matches.map(p=>`<option value="${E(p.assetCode)}" ${p.assetCode===selected?'selected':''}>${E(pcName(p))}${pendingCount(p)?' · 未照合 '+pendingCount(p):''}</option>`).join('');
  }
  function first(){
    const orgs=new Set([...devices(),...state.licenses].map(p=>p.ownerOrganization).filter(Boolean));
    return `<div class="pc-title"><h3>${existing?'登録済みPCを選択':'PCの情報'}</h3>
      ${existing?'':button('sample','PCサンプル入力')}</div>
      <div class="pc-fields">${existing?`<label>資産コード・機器名で検索<input type="search" id="pcSearch" value="${E(query)}" placeholder="例　PC-001"></label>
      <label>登録済みPC *<select id="pcPick" required>${options()}</select></label>
      ${pc?`<div class="pc-wide">${deviceInfo()}<div class="pc-hint">登録済みのソフト　${pc.software.map(r=>E(r.name)+(r.licenseId?'':'（未照合）')).join(' / ')||'なし'}</div></div>`:''}`:''}
      ${Object.keys(fields).filter(k=>!existing||k==='managerName').map(k=>`<label>${fields[k]} *
      <input data-attr="${k}" maxlength="${k==='assetCode'?80:120}" ${k==='ownerOrganization'?'list="pcOrganizations"':''} required value="${E(k==='managerName'?manager:pc[k])}" placeholder="${E(prompts[k])}"></label>`).join('')}
      <datalist id="pcOrganizations">${[...orgs].map(s=>'<option value="'+E(s)+'"></option>').join('')}</datalist></div>
      ${existing&&!devices().length?'<p class="pc-hint">まだPCがありません。まず「PC追加」を選んでください。</p>':''}`;
  }
  function item(r,i,available){
    const list=available.filter(l=>P.allows(l,r)),chosen=getLicense(r.licenseId);
    return `<div class="pc-row"><div class="pc-row-head"><strong>${i+1}　${r.company?'会社一括のサブスクリプション':r.kind}</strong>
      ${r.index!==undefined?'<span class="pc-tag">未照合からの紐づけ</span>':button('remove','外す','secondary','data-row="'+i+'"')}</div>
      <div class="pc-fields">${r.company?'':`<label>ソフト名 *<input data-name="${i}" required maxlength="160" value="${E(r.name)}" ${r.index!==undefined?'readonly':''} placeholder="例　Acrobat Pro"></label>`}
      <label class="${r.company?'pc-wide':''}">保有契約${r.company?' *':''}
      <select data-holding="${i}" ${r.company?'required':''}><option value="">${r.company?'会社で支払う契約を選択':'未照合・契約を後で確認'}</option>
      ${list.map(l=>`<option value="${E(l.managementId)}" ${r.licenseId===l.managementId?'selected':''} ${rows.some(x=>x!==r&&x.licenseId===l.managementId)?'disabled':''}>
       ${E(label(l))} / ${E(l.ownerOrganization)} / ${E(P.modes[l.pcMode])}${l.pcMode==='reference'?'':' · 残り '+(l.calculatedLicenses-P.connected(state,l.managementId).length)}</option>`).join('')}</select></label></div>
      ${chosen?`<div class="pc-choice"><strong>${E(label(chosen))}</strong><small>${E(chosen.ownerOrganization)} / ${modes[chosen.pcMode]}</small></div>`:
      !list.length?'<p class="section-help">候補がありません。契約の登録状況、保有組織、有効期間、空き数をご確認ください。</p>':''}</div>`;
  }
  function second(){
    const available=P.candidates(state,pc,date);
    return `<h3>ソフトの選択</h3>${deviceInfo()}<div class="pc-add">${[...P.kinds,'会社一括のサブスクリプション'].map((name,i)=>button('add',icon('plus')+name,'secondary','data-kind="'+i+'"')).join('')}</div>
      <p class="section-help">インストール済みのソフトを追加し、保有契約を選択してください。契約が不明な場合はソフト名だけで「未照合」として残せます。</p>
      ${rows.map((r,i)=>item(r,i,available)).join('')}
      <details class="pc-rules" ${!available.length?'open':''}><summary>PC向けの契約が見つからない場合</summary>
        <p>「保有・契約」→「ソフトウェアライセンス購入」のサンプルから、架空の契約を入力できます。数量タブでPCへの割当方式を指定し、確認して登録してください。会社一括の契約は1件だけ登録します。</p>
        <p>入力中のPCはソフト名を未照合で保存し、後から「登録済みPCにソフトを追加」で紐づけられます。</p></details>`;
  }
  function review(){
    return `<h3>${step===3?'登録内容の確認':'登録が完了しました'}</h3>${deviceInfo()}<div class="pc-review">
      ${changed().map(r=>{
        const l=getLicense(r.licenseId);
        return `<div><div><strong>${E(r.name)}</strong>
          ${l?(step===4?go(l.managementId,label(l)):'<small>'+E(label(l))+'</small>')+'<small>契約の保有組織　'+E(l.ownerOrganization)+'</small>':''}</div>
          <span class="pc-tag">${r.company?'会社一括 / ':''}${modes[l?.pcMode||'pending']}</span></div>`;
      }).join('')||'<p>PCのみ登録</p>'}</div>`;
  }
  function guidance(){
    if(step===1)return '';
    const held=rows.map(r=>getLicense(r.licenseId)).filter(Boolean);
    return (held.some(l=>l.pcMode==='fixed')?'<p class="pc-hint">OEMはこのPCに固定され、他のPCへ移せません。</p>':'')+
      (held.some(l=>l.contractType==='サブスクリプション')||rows.some(r=>r.company)?'<p class="pc-hint">購入と支払いは元の契約で管理します。PCを追加しても契約や費用は複製されません。ユーザー単位の契約は参照のみです。</p>':'')+
      (step>2&&rows.some(r=>!r.licenseId)?'<p class="pc-hint">未照合のソフトは割当数に含まれません。後から契約を紐づけられます。</p>':'');
  }
  function render(){
    if(view==='pc-list'){root.innerHTML=inventory();return;}
    const title=existing?'登録済みPCにソフトを追加':'PC追加';
    const sub=existing?'PCを選んでソフトを追加し、未照合の契約も紐づけられます。':'PCを1台登録します。OfficeやWindowsを一緒に登録することもできます。';
    const action=step===1?'ソフトを選ぶ':step===2?!rows.length&&!existing?'PCのみで進む':'確認に進む':'この内容で登録';
    const actions=step===1?'<div class="pc-entry-actions">'+
      button('purchase',icon('receipt')+'ソフトウェアライセンス購入')+
      button(existing?'new':'existing',existing?icon('pc')+'PC追加':icon('alloc')+'登録済みPCにソフトを追加')+'</div>':'';
    root.innerHTML=heading(title,sub,actions)+
      (step<4?'<ol class="pc-steps">'+['PCの情報','ソフトの選択','登録内容の確認'].map((t,i)=>`<li ${step===i+1?'aria-current="step"':''} class="${step>i?'is-on':''}"><span>${step>i+1?'✓':i+1}</span>${t}</li>`).join('')+'</ol>':'')+
      `<form class="pc-sheet" id="pcForm">${step===1?first():step===2?second():review()}${guidance()}
      <div id="pcError" class="error-summary" role="alert" hidden></div>
      <div class="pc-actions">${step===4?button('list','PC一覧を開く')+button(existing?'existing':'new',existing?'別のPCに追加':'次のPCを登録','primary'):
        (step===1?button('list','PC一覧'):button('back','戻る'))+
        `<button class="button primary" type="submit" ${existing&&((step===1&&!pc)||(step===2&&!changed().length))?'disabled':''}>${action}</button>`}</div></form>`;
  }
  function move(n){
    step=n;render();window.scrollTo({top:0,behavior:'instant'});
  }
  root.addEventListener('input',e=>{
    const el=e.target;
    if(el.id==='pcFilter'){query=el.value;find('#pcResults').innerHTML=inventoryRows();return;}
    if(el.id==='pcSearch'){
      query=el.value;selected='';pc=null;rows=[];
      find('#pcPick').innerHTML=options();find('button[type=submit]').disabled=true;
      find('.pc-fields .pc-wide')?.remove();return;
    }
    const key=el.dataset.attr;
    if(key==='managerName')manager=el.value;
    else if(key)pc[key]=el.value;
    if(el.dataset.name!==undefined)rows[Number(el.dataset.name)].name=el.value;
    if(find('#pcError'))find('#pcError').hidden=true;
  });
  root.addEventListener('change',e=>{
    const el=e.target;
    if(el.id==='pcPick'){
      selected=el.value;pc=devices().find(p=>p.assetCode===selected);rows=[];render();return;
    }
    if(el.dataset.holding!==undefined){
      const r=rows[Number(el.dataset.holding)];r.licenseId=el.value;
      if(r.company){
        const contract=getLicense(el.value);
        r.name=contract?.productName?.slice(0,160)||'';
        r.kind=contract?P.kindOf(contract):'その他';
      }
      render();find('select[data-holding="'+el.dataset.holding+'"]').focus({preventScroll:true});
    }
  });
  root.addEventListener('click',e=>{
    const el=e.target.closest('[data-pc-action]');
    if(!el||busy)return;
    switch(el.dataset.pcAction){
      case 'detail':showDetail(el.dataset.license);break;
      case 'existing':open('pc-software',el.dataset.code);break;
      case 'purchase':openPurchase();break;
      case 'new':open('pc-register');break;
      case 'list':open('pc-list');break;
      case 'back':move(step-1);break;
      case 'sample':{
        let i=1;while(devices().some(p=>P.norm(p.assetCode)==='pc-demo-'+i))i++;
        pc={assetCode:'PC-DEMO-'+i,displayName:'営業部ノート '+i,ownerOrganization:'サンプル商事株式会社',environment:'東京本社'};manager='デモ利用者';render();break;
      }
      case 'remove':rows.splice(Number(el.dataset.row),1);render();break;
      case 'add':{
        const n=Number(el.dataset.kind),kind=P.kinds[n]||'その他';
        rows.push({kind,name:n<2?kind:'',company:n===3,licenseId:''});
        render();find('[data-holding="'+(rows.length-1)+'"]').closest('.pc-row').scrollIntoView({block:'nearest'});break;
      }
    }
  });
  root.addEventListener('submit',async e=>{
    e.preventDefault();if(busy||step===4)return;
    const error=find('#pcError');
    try{
      if(step===1){
        if(!manager.trim()||!pc||Object.keys(prompts).filter(k=>k!=='managerName').some(k=>!pc[k].trim()))throw Error('必須項目を入力してください。');
        if(!existing&&devices().some(p=>P.norm(pc.assetCode)===P.norm(p.assetCode)))throw Error('登録済みの資産コードです。「登録済みPCにソフトを追加」から選択してください。');
        if(existing&&!rows.length)rows=pc.software.map((r,index)=>({...r,index})).filter(r=>!r.licenseId);
        const eligible=P.candidates(state,pc,date);
        for(const r of rows)if(r.licenseId&&!eligible.some(l=>l.managementId===r.licenseId))r.licenseId='';
        move(2);return;
      }
      const request={existing,pc,managerName:manager,date,revision:state.revision,software:changed()};
      if(step===2){P.save({...state},request);move(3);return;}
      busy=true;
      const form=find('#pcForm');form.querySelectorAll('button').forEach(b=>b.disabled=true);
      await updateState(draft=>P.save(draft,request));
      if(!root.hidden)move(4);
    }catch(cause){
      error.textContent=cause.message||'保存できませんでした。';error.hidden=false;
      error.scrollIntoView({block:'nearest'});
      if(busy)find('#pcForm').querySelectorAll('button').forEach(b=>b.disabled=false);
    }finally{busy=false}
  });
  return {open,detail};
};
