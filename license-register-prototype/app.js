(() => {
  'use strict';
  const STORAGE_KEY = 'oshin-license-prototype-v1';
  const Logic = window.LicenseLogic;
  const Store = window.AssetStore;
  const Allocation = window.AllocationLogic;
  const Renewal = window.RenewalLogic;
  const Simulation = window.SimulationLogic;
  const Data = window.DataManagement;
  const Import = window.CsvImport;
  const Edit = window.LicenseEdit;
  const ListQuery = window.ListQuery;
  const Activity = window.ActivityLog;
  const form = document.querySelector('#licenseForm');
  const $ = (selector) => document.querySelector(selector);
  let isSaving = false;
  let state = Store.load(localStorage);
  let records = state.licenses;
  let simulationBaseRevision = null;
  let pendingRestore = null;
  let restoreInProgress = false;
  let pendingCsvImport = null;
  let csvImportInProgress = false;
  // Keep a new purchase in this tab only while the shared form is used for edits.
  let purchaseDraft = null;
  const purchaseHeading = ['registerPath','registerTitle','registerIntro'].map(id=>[id,document.getElementById(id).textContent]);
  let editingLicenseId = null;
  let editBaseRevision = null;
  let pendingEdit = null;
  let licenseListPage = 1;
  let activityPage = 1;

  function refreshState(){ state=Store.load(localStorage); records=state.licenses; }
  async function updateState(mutator){ const output=await Store.exclusive(localStorage,mutator); state=output.state; records=state.licenses; return output.result; }
  function value(id){ return document.getElementById(id).value.trim(); }
  function setValue(id,val){ document.getElementById(id).value = val ?? ''; }
  function escapeHtml(input=''){ return String(input).replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c])); }
  function displayDate(input){ if(!input) return '—'; const d = new Date(input); return Number.isNaN(d.getTime()) ? input : new Intl.DateTimeFormat('ja-JP',{dateStyle:'medium',timeStyle:input.includes('T')?'short':undefined}).format(d); }
  function generateId(){
    return Logic.generateId(records);
  }

  function getFactor(){
    return Logic.factorFor(formData());
  }
  function updateCalculation(){
    const factor=getFactor(); const quantity=Number(value('purchaseQuantity'));
    setValue('conversionFactor',factor===null?'未確認':String(factor));
    if(factor!==null && Number.isInteger(quantity) && quantity>0){
      $('#calculatedLicenses').textContent=`${quantity*factor} ${value('calculationUnit')}`;
      $('#calculationExplanation').textContent=`${quantity} ${value('purchaseUnit')} × 係数 ${factor} = ${quantity*factor} ${value('calculationUnit')}`;
    } else {
      $('#calculatedLicenses').textContent='未算定';
      $('#calculationExplanation').textContent='換算係数が確認できると算定します。未算定は 0 ではありません。';
    }
  }

  function clearErrors(){
    $('#errorSummary').hidden=true; $('#errorSummary ul').innerHTML='';
    form.querySelectorAll('[aria-invalid=true]').forEach(el=>el.removeAttribute('aria-invalid'));
    form.querySelectorAll('.field-error').forEach(el=>el.textContent='');
  }
  function showErrors(errors){
    clearErrors(); const ul=$('#errorSummary ul');
    errors.forEach(({id,message})=>{
      const field=document.getElementById(id); if(field) field.setAttribute('aria-invalid','true');
      const inline=document.getElementById(`${id}Error`); if(inline) inline.textContent=message;
      const li=document.createElement('li'); li.innerHTML=`<a href="#${id}">${escapeHtml(message)}</a>`; ul.appendChild(li);
    });
    OshinUI.revealError();
    $('#errorSummary').hidden=false; $('#errorSummary').focus();
  }
  function fullFormData(){ return {pcMode:value('pcMode'),manufacturer:value('manufacturer'),productName:value('productName'),version:value('version'),edition:value('edition'),contractType:value('contractType'),purchaseQuantity:value('purchaseQuantity'),purchaseUnit:value('purchaseUnit'),calculationUnit:value('calculationUnit'),contractNumber:value('contractNumber'),vendor:value('vendor'),purchaseDate:value('purchaseDate'),startDate:value('startDate'),endDate:value('endDate'),renewal:value('renewal'),nextRenewalDate:value('nextRenewalDate'),cancellationDeadline:value('cancellationDeadline'),ownerOrganization:value('ownerOrganization'),environment:value('environment'),evidenceReference:value('evidenceReference'),unconfirmedNotes:value('unconfirmedNotes'),manager:value('manager'),department:value('department'),recordStatus:value('recordStatus'),verifiedBy:'デモ利用者'}; }
  function formData(){ const data=fullFormData();return {pcMode:data.pcMode,purchaseDate:data.purchaseDate,manufacturer:data.manufacturer,productName:data.productName,version:data.version,edition:data.edition,contractType:data.contractType,purchaseQuantity:data.purchaseQuantity,purchaseUnit:data.purchaseUnit,calculationUnit:data.calculationUnit,ownerOrganization:data.ownerOrganization,environment:data.environment,evidenceReference:data.evidenceReference,startDate:data.startDate,endDate:data.endDate}; }
  function validate(mode){ return Logic.validate(formData(),mode); }
  function collect(mode){
    const factor=getFactor(); const quantity=Number(value('purchaseQuantity')); const now=new Date().toISOString();
    return {
      ...(value('pcMode')?{pcMode:value('pcMode')}:{}),
      managementId: value('managementId').startsWith('LIC-')?value('managementId'):generateId(),
      manufacturer:value('manufacturer'),productName:value('productName'),version:value('version')||'不明',edition:value('edition')||'不明',contractType:value('contractType'),
      purchaseQuantity:quantity,purchaseUnit:value('purchaseUnit'),conversionFactor:factor,calculatedLicenses:factor===null?null:quantity*factor,calculationUnit:value('calculationUnit'),
      contractNumber:value('contractNumber'),vendor:value('vendor'),purchaseDate:value('purchaseDate'),startDate:value('startDate'),endDate:value('endDate'),renewal:value('renewal'),nextRenewalDate:value('nextRenewalDate'),cancellationDeadline:value('cancellationDeadline'),
      ownerOrganization:value('ownerOrganization'),environment:value('environment'),evidenceReference:value('evidenceReference'),verificationStatus:mode==='confirmed'?'確認済み':'要確認',unconfirmedNotes:value('unconfirmedNotes'),verifiedBy:mode==='confirmed'?'デモ利用者':'',verifiedAt:mode==='confirmed'?now:'',
      manager:'デモ利用者',department:value('department'),registeredAt:now,updatedAt:now,recordStatus:value('recordStatus'),registrationMode:mode==='confirmed'?'正式登録':'仮登録'
    };
  }
  async function save(mode){
    if(editingLicenseId){await requestEditSave(mode);return;}
    if(isSaving) return;
    const errors=validate(mode); if(errors.length){ showErrors(errors); return; }
    isSaving=true; $('#draftButton').disabled=true; $('#confirmButton').disabled=true;
    try{
      const record=await updateState(draft=>{const created=collect(mode);created.managementId=Logic.generateId(draft.licenses);draft.licenses.push(created);return created;});
      resetForm();
      $('#notice').textContent=`${record.managementId} を${mode==='confirmed'?'確認済みとして登録':'仮登録'}しました。`; $('#notice').hidden=false;
      await new Promise(resolve=>setTimeout(resolve,250));
      if(!$('#registerView').hidden)showList();
      $('#notice').hidden=true;
    }catch(error){showErrors([{id:'manufacturer',message:error.message||'保存に失敗しました。再読み込みしてやり直してください。'}]);}
    finally{isSaving=false;$('#draftButton').disabled=false;$('#confirmButton').disabled=false;}
  }

  function hideEditImpact(){pendingEdit=null;$('#editImpactPreview').hidden=true;$('#editImpactConfirm').checked=false;$('#confirmImpactedEdit').disabled=true;}
  function renderEditImpact(plan,pending){
    pendingEdit=pending;const list=$('#editImpactServers');list.innerHTML='';
    if(plan.affectedServers.length){plan.affectedServers.forEach(item=>{const li=document.createElement('li');li.textContent=`${item.name}（${item.serverId}）: 有効割当 ${item.beforeEffective} → ${item.afterEffective}、割当不足 ${item.beforeShortfall} → ${item.afterShortfall}`;list.appendChild(li);});}
    else{const li=document.createElement('li');li.textContent='現在、直接影響する未解除サーバー割当はありません。確認状態または台帳状態を下げる変更です。';list.appendChild(li);}
    $('#editImpactSummary').textContent=`${plan.changes.length}項目を変更します。割当記録そのものは解除・削除・数量変更しません。`;
    $('#editImpactPreview').hidden=false;$('#editImpactConfirm').checked=false;$('#confirmImpactedEdit').disabled=true;$('#editImpactPreview').scrollIntoView({behavior:'smooth',block:'center'});
  }
  function editError(error){if(error.validationErrors)showErrors(error.validationErrors);else showErrors([{id:'manufacturer',message:error.message||'編集内容を保存できませんでした。'}]);}
  async function requestEditSave(mode){
    if(isSaving)return;clearErrors();const latest=Store.load(localStorage);if(latest.revision!==editBaseRevision){showErrors([{id:'managementId',message:'別画面で台帳が更新されました。上書きせず停止しました。一覧から開き直してください。'}]);return;}
    const input=fullFormData(),plan=Edit.plan(latest,editingLicenseId,input,mode);if(plan.errors.length){showErrors(plan.errors);return;}if(plan.noChange){$('#notice').textContent='変更はありません。編集履歴と保存版は追加していません。';$('#notice').hidden=false;return;}
    const pending={licenseId:editingLicenseId,input,mode,revision:editBaseRevision};if(plan.requiresImpactConfirmation){renderEditImpact(plan,pending);return;}await commitLicenseEdit(pending,false);
  }
  async function commitLicenseEdit(pending,impactConfirmed){
    if(isSaving||!pending)return;isSaving=true;$('#draftButton').disabled=true;$('#confirmButton').disabled=true;$('#confirmImpactedEdit').disabled=true;
    try{const result=await updateState(draft=>{if(draft.revision!==pending.revision){const error=new Error('別画面で台帳が更新されました。上書きせず停止しました。');error.code='REVISION_CONFLICT';throw error;}return Edit.apply(draft,pending.licenseId,pending.input,pending.mode,{impactConfirmed});});editBaseRevision=state.revision;hideEditImpact();$('#notice').textContent=`${pending.licenseId} を${pending.mode==='confirmed'?'確認済みとして':'要確認のまま'}保存し、${result.changes.length}件の変更履歴を記録しました。`;$('#notice').hidden=false;setTimeout(()=>showDetail(pending.licenseId),250);
    }catch(error){editError(error);if(error.code==='REVISION_CONFLICT')hideEditImpact();}
    finally{isSaving=false;$('#draftButton').disabled=false;$('#confirmButton').disabled=false;}
  }

  function showView(name){
    document.body.dataset.screen=name;
    const isPc=name.startsWith('pc-');
    $('#pcView').hidden=!isPc;
    $('#holdingsToggle').classList.toggle('active',isPc||['list','register','detail'].includes(name));
    const url=new URL(location.href);
    const isPurchase=name==='register'&&!editingLicenseId;
    const previous=url.searchParams.get('view');
    if(isPc||isPurchase||previous?.startsWith('pc-')||previous==='register'||previous==='new-license'){
      if(isPc||isPurchase)url.searchParams.set('view',name);else url.searchParams.delete('view');
      if(location.protocol!=='file:'&&url.href!==location.href)window.history.replaceState(window.history.state,'',url);
    }
    ['register','list','detail','server','allocation','renewal','simulation','history','data'].forEach(v=>document.getElementById(`${v}View`).hidden=v!==name);
    document.querySelectorAll('.nav-item[data-view]').forEach(item=>{const active=item.dataset.view===(isPurchase?'new-license':['list','detail','register'].includes(name)?'register':name);item.classList.toggle('active',active);if(active)item.setAttribute('aria-current','page');else item.removeAttribute('aria-current');});
    window.scrollTo({top:0,behavior:'smooth'});
  }
  function showList(){ refreshState(); renderList(); showView('list'); }
  function listCriteria(){return {text:value('listSearch'),verification:value('listVerification'),status:value('listStatus'),contractType:value('listContractType'),calculation:value('listCalculation'),sort:value('listSort')};}
  function renderList(){
    const result=ListQuery.query(records,listCriteria(),licenseListPage,50);licenseListPage=result.page;const body=$('#recordsBody'); body.innerHTML='';
    result.items.forEach(r=>{
      const tr=document.createElement('tr');
      const calc=r.calculatedLicenses===null?'未算定':`${escapeHtml(String(r.calculatedLicenses))} ${escapeHtml(r.calculationUnit)}`;
      tr.innerHTML=`
        <td class="product-cell"><div class="product-name">${OshinUI.productMark(r)}
          <div><strong>${escapeHtml(r.productName)}</strong>
          <span>${escapeHtml(r.manufacturer)} / ${escapeHtml(r.version)} / ${escapeHtml(r.edition)}</span></div>
        </div></td>
        <td data-label="管理番号">${escapeHtml(r.managementId)}<small class="record-mode">${escapeHtml(r.registrationMode)}</small></td>
        <td data-label="購入数量">${escapeHtml(String(r.purchaseQuantity))} ${r.purchaseUnit==='2コアパック'?'× ':''}${escapeHtml(r.purchaseUnit)}</td>
        <td data-label="保有数">${calc}</td>
        <td data-label="確認状態"><span class="pill ${r.verificationStatus==='確認済み'?'success':'warning'}">
          <svg class="icon" aria-hidden="true"><use href="#sky-${r.verificationStatus==='確認済み'?'ok':'clock'}"></use></svg>
          ${escapeHtml(r.verificationStatus)}</span></td>
        <td data-label="台帳状態"><span class="record-status ${r.recordStatus==='有効'?'valid':''}">${escapeHtml(r.recordStatus)}</span></td>
        <td><div class="row-actions">
          <button class="text-button edit-license-button" type="button" data-id="${escapeHtml(r.managementId)}">編集</button>
          <button class="detail-button" type="button" data-id="${escapeHtml(r.managementId)}" aria-label="詳細" title="詳細">
            <svg class="icon" aria-hidden="true"><use href="#sky-right"></use></svg>
          </button>
        </div></td>`;
      body.appendChild(tr);
    });
    $('#emptyState').hidden=result.total>0;$('#filteredEmptyState').hidden=!(result.total>0&&result.matched===0);$('#recordsTableWrap').hidden=result.matched===0;
    $('#listMatchCount').textContent=`${result.matched} / ${result.total}件`;$('#listPagination').hidden=result.matched===0||result.pages<=1;$('#listPageLabel').textContent=`${result.page} / ${result.pages}ページ`;$('#listPrevPage').disabled=result.page<=1;$('#listNextPage').disabled=result.page>=result.pages;
    $('#totalCount').textContent=records.length;
    const effective=records.filter(r=>r.verificationStatus==='確認済み'&&r.recordStatus==='有効'&&r.calculatedLicenses!==null).reduce((sum,r)=>sum+r.calculatedLicenses,0);
    $('#effectiveCount').textContent=effective || '—';
    const units=new Set(records.filter(r=>r.verificationStatus==='確認済み'&&r.recordStatus==='有効'&&r.calculatedLicenses!==null).map(r=>r.calculationUnit));
    $('#effectiveUnit').textContent=effective && units.size===1 ? [...units][0] : '';
    OshinUI.syncFilters();
    $('#pendingCount').textContent=records.filter(r=>r.verificationStatus==='要確認').length;
  }
  function clearListFilters(){setValue('listSearch','');setValue('listVerification','');setValue('listStatus','');setValue('listContractType','');setValue('listCalculation','');setValue('listSort','updated-desc');licenseListPage=1;renderList();}
  function activityCriteria(){return {type:value('historyType'),targetId:value('historyTarget'),from:value('historyFrom'),to:value('historyTo')};}
  function renderHistory(){
    refreshState();const all=Activity.build(state),filtered=Activity.filter(all,activityCriteria()),pageSize=100,pages=Math.max(1,Math.ceil(filtered.length/pageSize));activityPage=Math.min(Math.max(activityPage,1),pages);const visible=filtered.slice((activityPage-1)*pageSize,activityPage*pageSize),body=$('#activityBody');body.innerHTML='';
    visible.forEach(item=>{const tr=document.createElement('tr');const time=document.createElement('td');time.textContent=item.label;tr.appendChild(time);const type=document.createElement('td');const pill=document.createElement('span');pill.className='pill neutral';pill.textContent=item.typeLabel;type.appendChild(pill);tr.appendChild(type);const target=document.createElement('td');if(state.licenses.some(license=>license.managementId===item.targetId)){const button=document.createElement('button');button.type='button';button.className='text-button history-target';button.dataset.id=item.targetId;button.textContent=item.targetId;target.appendChild(button);}else target.textContent=item.targetId||'—';tr.appendChild(target);const actor=document.createElement('td');actor.textContent=item.actor||'—';tr.appendChild(actor);const summary=document.createElement('td');const text=document.createElement('span');text.textContent=item.summary||'—';summary.appendChild(text);if(item.details.length){const details=document.createElement('details');details.className='history-detail';const detailSummary=document.createElement('summary');detailSummary.textContent=`詳細 ${item.details.length}件`;details.appendChild(detailSummary);const list=document.createElement('ul');item.details.forEach(change=>{const li=document.createElement('li');li.textContent=`${change.field}: ${change.before||'未入力'} → ${change.after||'未入力'}`;list.appendChild(li);});details.appendChild(list);summary.appendChild(details);}tr.appendChild(summary);body.appendChild(tr);});
    $('#historyMatchCount').textContent=`${filtered.length} / ${all.length}件`;$('#historyTableWrap').hidden=filtered.length===0;$('#activityEmpty').hidden=filtered.length>0;$('#historyPagination').hidden=filtered.length===0||pages<=1;$('#historyPageLabel').textContent=`${activityPage} / ${pages}ページ`;$('#historyPrevPage').disabled=activityPage<=1;$('#historyNextPage').disabled=activityPage>=pages;
  }
  function clearHistoryFilters(){setValue('historyType','');setValue('historyTarget','');setValue('historyFrom','');setValue('historyTo','');activityPage=1;renderHistory();}
  function detailItem(label,val){ return `<div><dt>${label}</dt><dd>${escapeHtml(val||'—')}</dd></div>`; }
  function showDetail(id){
    refreshState();
    const r=records.find(x=>x.managementId===id); if(!r)return;
    const calc=r.calculatedLicenses===null?'未算定（0ではありません）':`${r.calculatedLicenses} ${r.calculationUnit}`;
    const effective=r.verificationStatus==='確認済み'&&r.recordStatus==='有効'&&r.calculatedLicenses!==null?calc:'充当対象外';
    $('#detailContent').innerHTML=`<div class="detail-hero"><div><p class="eyebrow">${escapeHtml(r.managementId)}</p><h2 id="detailTitle">${escapeHtml(r.productName)}</h2><p>${escapeHtml(r.manufacturer)} / ${escapeHtml(r.version)} / ${escapeHtml(r.edition)}</p></div><div class="detail-actions"><div><span class="pill ${r.verificationStatus==='確認済み'?'success':'warning'}">${escapeHtml(r.verificationStatus)}</span> <span class="pill neutral">${escapeHtml(r.recordStatus)}</span></div><button id="editFromDetail" class="button secondary" type="button">このレコードを編集</button></div></div><div class="detail-sections"><article class="detail-card"><h3>数量</h3><dl class="definition-grid">${detailItem('購入数量',`${r.purchaseQuantity} ${r.purchaseUnit}`)}${detailItem('換算係数',r.conversionFactor===null?'未確認':String(r.conversionFactor))}${detailItem('保有ライセンス数',calc)}${detailItem('有効保有数への充当',effective)}</dl></article><article class="detail-card"><h3>購入契約</h3><dl class="definition-grid">${detailItem('契約 / 注文番号',r.contractNumber)}${detailItem('購入先',r.vendor)}${detailItem('期間',`${r.startDate||'—'} ～ ${r.endDate||'—'}`)}${detailItem('更新',r.renewal)}</dl></article><article class="detail-card full"><h3>利用条件と根拠</h3><dl class="definition-grid">${detailItem('保有組織',r.ownerOrganization)}${detailItem('利用可能製品版・環境',r.environment)}${detailItem('根拠参照先',r.evidenceReference)}${detailItem('未確認事項',r.unconfirmedNotes)}${detailItem('確認者',r.verifiedBy)}${detailItem('確認日時',displayDate(r.verifiedAt))}${detailItem('登録日時',displayDate(r.registeredAt||r.updatedAt))}${detailItem('最終更新日時',displayDate(r.updatedAt))}</dl><div class="compliance-note">確認済みはデモ利用者本人が内容を確認した状態であり、契約適合を保証しません。購入契約単位の保有であり、サーバー割当とは別管理です。</div></article></div>`;
    const history=(state.editHistory||[]).filter(item=>item.licenseId===id).slice().reverse();const historyCard=document.createElement('article');historyCard.className='detail-card full detail-history';const heading=document.createElement('h3');heading.textContent='ライセンス編集履歴';historyCard.appendChild(heading);if(!history.length){const empty=document.createElement('p');empty.className='section-copy';empty.textContent='編集履歴はありません。';historyCard.appendChild(empty);}else{const scroll=document.createElement('div');scroll.className='table-scroll';const table=document.createElement('table');table.innerHTML='<thead><tr><th>日時</th><th>操作</th><th>項目</th><th>変更前</th><th>変更後</th><th>操作者</th></tr></thead>';const body=document.createElement('tbody');history.forEach(item=>{const tr=document.createElement('tr');[displayDate(item.changedAt),item.operation,item.fieldLabel,item.before||'未入力',item.after||'未入力',item.changedBy].forEach(value=>{const td=document.createElement('td');td.textContent=value;tr.appendChild(td);});body.appendChild(tr);});table.appendChild(body);scroll.appendChild(table);historyCard.appendChild(scroll);}$('#detailContent .detail-sections').appendChild(historyCard);$('#editFromDetail').addEventListener('click',()=>openEdit(id));
    pcScreen.detail($('#detailContent .detail-sections'),state,r);
    showView('detail');
  }
  function resetForm(){
    editingLicenseId=null;editBaseRevision=null;hideEditImpact();form.reset(); setValue('managementId','仮登録時に自動発行'); setValue('ownerOrganization','サンプル商事株式会社'); setValue('manager','デモ利用者');setValue('department','情報システム部'); setValue('updatedAt','保存時に自動記録'); setValue('verifiedBy',''); setValue('verifiedAt','');$('#manager').readOnly=true;for(const [id,label] of purchaseHeading)document.getElementById(id).textContent=label;$('#sampleButton').hidden=false;$('#pcPresets').hidden=false;$('#draftButton').textContent='仮登録';$('#confirmButton').textContent='確認して登録';clearErrors(); $('#notice').hidden=true; updateCalculation();
  }
  function openPurchase(){
    if(isSaving)return;
    if(editingLicenseId||purchaseDraft){
      resetForm();
      if(purchaseDraft){
        for(const [name,fieldValue] of purchaseDraft.fields){
          const field=form.elements.namedItem(name);
          if(field)field.value=fieldValue;
        }
        document.getElementById(purchaseDraft.tab)?.click();
        purchaseDraft=null;
        updateCalculation();
      }
    }
    showView('register');
  }
  function openEdit(id){
    refreshState();const record=records.find(item=>item.managementId===id);if(!record||isSaving)return;
    if(!editingLicenseId&&!purchaseDraft){
      purchaseDraft={fields:new FormData(form),tab:form.querySelector('[role=tab][aria-selected=true]')?.id};
    }
    resetForm();editingLicenseId=id;editBaseRevision=state.revision;for(const field of Edit.editableFields)if(document.getElementById(field))setValue(field,record[field]);setValue('managementId',record.managementId);setValue('verifiedBy',record.verifiedBy||'');setValue('verifiedAt',displayDate(record.verifiedAt));setValue('updatedAt',displayDate(record.updatedAt));const radio=form.querySelector(`input[name="verificationStatus"][value="${record.verificationStatus}"]`);if(radio)radio.checked=true;$('#manager').readOnly=false;$('#registerPath').textContent='保有・契約　/　契約編集';
    $('#registerTitle').textContent='保有ライセンスを編集・確認';
    $('#registerIntro').textContent='登録済みの契約内容を確認し、必要な項目を更新します。';
    $('#sampleButton').hidden=true;$('#pcPresets').hidden=true;$('#draftButton').textContent='要確認のまま保存';$('#confirmButton').textContent='確認して保存';$('#notice').textContent=`${id} を編集中です。管理番号・登録日時・取込履歴は変更しません。`;$('#notice').hidden=false;updateCalculation();showView('register');
  }
  function fillSample(){
    resetForm(); setValue('manufacturer','Microsoft'); setValue('productName','SQL Server'); setValue('version','2025'); setValue('edition','Standard'); setValue('contractType','永続'); setValue('purchaseQuantity','4'); setValue('purchaseUnit','2コアパック'); setValue('calculationUnit','コア'); setValue('contractNumber','ORD-DEMO-2026-001'); setValue('vendor','架空ソフトウェア販売株式会社'); setValue('purchaseDate','2026-10-01'); setValue('startDate','2026-10-01'); setValue('renewal','該当なし'); setValue('environment','オンプレミス / SQL Server 2025 Standard'); setValue('evidenceReference','架空注文書 ORD-DEMO-2026-001 / 社内デモ資料'); setValue('unconfirmedNotes','本番利用前に契約書と最新の製品条項を確認すること。'); updateCalculation(); $('#notice').textContent='ダミーの SQL Server サンプルを入力しました。'; $('#notice').hidden=false;
  }

  const pcScreen=window.PcScreen({
    getState(){refreshState();return state;}, updateState, showView,showDetail,openPurchase,
    escape:escapeHtml
  });
  $('#pcMode').addEventListener('change',()=>{
    const mode=value('pcMode');if(!mode)return updateCalculation();
    const unit=mode==='reference'?'ユーザー':'端末';
    setValue('purchaseUnit',unit);setValue('calculationUnit',unit);
    if(mode==='reference')setValue('contractType','サブスクリプション');
    else if(mode==='fixed'||!value('contractType')||value('contractType')==='不明')setValue('contractType','永続');
    updateCalculation();
  });
  $('#pcPresets').addEventListener('click',event=>{
    const mode=event.target.closest('[data-preset]')?.dataset.preset;if(!mode)return;
    resetForm();
    const ref=mode==='reference',fixed=mode==='fixed',unit=ref?'ユーザー':'端末',year=Number(Renewal.todayInTokyo().slice(0,4));
    const sample={pcMode:mode,manufacturer:'Microsoft',productName:ref?'Microsoft 365':fixed?'Office Home & Business':'Office LTSC Standard',
      edition:ref?'Apps for business':fixed?'OEM':'Standard',version:ref?'継続更新':'2024',contractType:ref?'サブスクリプション':'永続',
      purchaseUnit:unit,calculationUnit:unit,purchaseQuantity:ref?'25':fixed?'1':'5',purchaseDate:year+'-01-01',startDate:year+'-01-01',endDate:ref?year+'-12-31':'',
      renewal:ref?'あり':'該当なし',environment:ref?'架空テナント・会社一括':'業務用PC',evidenceReference:'架空注文書 PC-DEMO-'+mode,contractNumber:'PC-DEMO-'+mode};
    for(const [k,v] of Object.entries(sample))setValue(k,v);
    updateCalculation();$('#notice').textContent='PC向けの架空契約を入力しました。内容を確認後に「確認して登録」を押してください。';$('#notice').hidden=false;
  });
  form.addEventListener('input',e=>{ if(editingLicenseId&&pendingEdit&&e.target.id!=='editImpactConfirm')hideEditImpact();if(['manufacturer','productName','version','edition','purchaseQuantity','purchaseUnit','calculationUnit','pcMode','contractType'].includes(e.target.id)) updateCalculation(); const inline=document.getElementById(`${e.target.id}Error`); if(inline){inline.textContent='';e.target.removeAttribute('aria-invalid');} });
  document.querySelectorAll('[data-fill]').forEach(btn=>btn.addEventListener('click',()=>{setValue(btn.dataset.fill,btn.dataset.value);updateCalculation();}));
  $('#sampleButton').addEventListener('click',fillSample); $('#draftButton').addEventListener('click',()=>save('draft')); $('#confirmButton').addEventListener('click',()=>save('confirmed'));
  $('#cancelButton').addEventListener('click',()=>$('#cancelDialog').showModal()); $('#keepEditing').addEventListener('click',()=>$('#cancelDialog').close()); $('#discardChanges').addEventListener('click',()=>{$('#cancelDialog').close();resetForm();showList();});
  $('#newButton').addEventListener('click',openPurchase); $('#backToList').addEventListener('click',showList); $('#recordsBody').addEventListener('click',e=>{const detail=e.target.closest('.detail-button'),edit=e.target.closest('.edit-license-button');if(detail)showDetail(detail.dataset.id);if(edit)openEdit(edit.dataset.id);});
  ['listSearch','listVerification','listStatus','listContractType','listCalculation','listSort'].forEach(id=>document.getElementById(id).addEventListener(id==='listSearch'?'input':'change',()=>{licenseListPage=1;renderList();}));$('#clearListFilters').addEventListener('click',clearListFilters);$('#listPrevPage').addEventListener('click',()=>{licenseListPage--;renderList();});$('#listNextPage').addEventListener('click',()=>{licenseListPage++;renderList();});
  ['historyType','historyTarget','historyFrom','historyTo'].forEach(id=>document.getElementById(id).addEventListener(id==='historyTarget'?'input':'change',()=>{activityPage=1;renderHistory();}));$('#clearHistoryFilters').addEventListener('click',clearHistoryFilters);$('#historyPrevPage').addEventListener('click',()=>{activityPage--;renderHistory();});$('#historyNextPage').addEventListener('click',()=>{activityPage++;renderHistory();});$('#activityBody').addEventListener('click',event=>{const button=event.target.closest('.history-target');if(button)showDetail(button.dataset.id);});
  $('#editImpactConfirm').addEventListener('change',()=>{$('#confirmImpactedEdit').disabled=!$('#editImpactConfirm').checked||!pendingEdit;});$('#confirmImpactedEdit').addEventListener('click',()=>commitLicenseEdit(pendingEdit,true));
  $('#clearDemoButton').addEventListener('click',()=>$('#clearDialog').showModal()); $('#keepData').addEventListener('click',()=>$('#clearDialog').close()); $('#confirmClear').addEventListener('click',async()=>{try{await updateState(draft=>{draft.licenses=[];delete draft.pcs;draft.servers=[];draft.allocations=[];draft.contractHistory=[];draft.importHistory=[];draft.editHistory=[];});$('#clearDialog').close();renderList();}catch(error){alert(error.message);}});
  $('#menuButton').addEventListener('click',()=>{const open=$('.sidebar').classList.toggle('open');$('#menuButton').setAttribute('aria-expanded',String(open));});
  document.querySelectorAll('.nav-item[data-view]').forEach(item=>item.addEventListener('click',()=>{const target=item.dataset.view;if(target.startsWith('pc-')){pcScreen.open(target);}else if(target==='new-license'){openPurchase();}else if(target==='register'){showList();}else if(target==='server'){renderServers();showView('server');}else if(target==='allocation'){renderAllocationView();showView('allocation');}else if(target==='renewal'){renderRenewalView();showView('renewal');}else if(target==='simulation'){renderSimulationView();showView('simulation');}else if(target==='history'){renderHistory();showView('history');}else if(target==='data'){renderDataView();showView('data');}$('.sidebar').classList.remove('open');$('#menuButton').setAttribute('aria-expanded','false');}));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('.sidebar').classList.contains('open')){$('.sidebar').classList.remove('open');$('#menuButton').setAttribute('aria-expanded','false');}});

  function serverIdFor({servers,pcs=[]},now=new Date()){
    const day=now.toISOString().slice(0,10).replaceAll('-','');
    const nums=servers.filter(s=>String(s.serverId||'').startsWith(`SRV-${day}-`)).map(s=>Number(s.serverId.split('-').at(-1))||0);
    const used=new Set(pcs.map(pc=>window.PcLogic.norm(pc.assetCode)));
    let serial=Math.max(0,...nums),id;
    do { id=`SRV-${day}-${String(++serial).padStart(3,'0')}`; } while(used.has(window.PcLogic.norm(id)));
    return id;
  }
  function renderCpuFields(values){
    const count=Math.max(1,Math.min(16,Number(value('physicalCpuCount'))||1));const previous=values||[...document.querySelectorAll('.cpu-core-input')].map(i=>i.value);const box=$('#cpuCoreFields');box.innerHTML='<span class="group-label">各CPUの物理コア数 <small>（CPUごとに最低4コアを適用）</small></span>';
    for(let i=0;i<count;i++){const wrap=document.createElement('label');wrap.className='cpu-input';wrap.innerHTML=`CPU ${i+1}<input class="cpu-core-input" type="number" min="1" step="1" value="${escapeHtml(previous[i]||6)}" aria-label="CPU ${i+1} の物理コア数">`;box.appendChild(wrap);}
    const error=document.createElement('span');error.id='cpuCoreFieldsError';error.className='field-error';box.appendChild(error);
  }
  function serverFormData(){return {name:value('serverName'),organization:value('serverOrganization'),physicalCpuCount:Number(value('physicalCpuCount')),coresPerCpu:[...document.querySelectorAll('.cpu-core-input')].map(i=>Number(i.value))};}
  function resetServerForm(){setValue('serverId','保存時に自動発行');setValue('serverName','');setValue('serverOrganization','サンプル商事株式会社');setValue('physicalCpuCount','2');renderCpuFields([6,6]);$('#serverErrorSummary').hidden=true;$('#serverNotice').hidden=true;document.querySelectorAll('#serverForm [aria-invalid=true]').forEach(e=>e.removeAttribute('aria-invalid'));document.querySelectorAll('#serverForm .field-error').forEach(e=>e.textContent='');}
  function showServerErrors(errors){$('#serverErrorSummary ul').innerHTML='';errors.forEach(error=>{const field=document.getElementById(error.id);if(field)field.setAttribute('aria-invalid','true');const inline=document.getElementById(`${error.id}Error`);if(inline)inline.textContent=error.message;const li=document.createElement('li');li.textContent=error.message;$('#serverErrorSummary ul').appendChild(li);});$('#serverErrorSummary').hidden=false;$('#serverErrorSummary').focus();}
  function renderServers(){
    refreshState();const body=$('#serversBody');body.innerHTML='';state.servers.forEach(server=>{const tr=document.createElement('tr');tr.innerHTML=`<td class="product-cell"><strong>${escapeHtml(server.name)}</strong><span>${escapeHtml(server.serverId)}</span></td><td>${server.physicalCpuCount} CPU / ${server.coresPerCpu.map(c=>`${c}コア`).join('、')}</td><td><strong>${Allocation.requiredCores(server)} コア</strong></td><td>${displayDate(server.updatedAt)}</td><td><button class="text-button edit-server" type="button" data-id="${escapeHtml(server.serverId)}">構成変更</button><button class="text-button open-allocation" type="button" data-id="${escapeHtml(server.serverId)}">割当</button></td>`;body.appendChild(tr);});
    $('#serversEmpty').hidden=state.servers.length>0;$('#serverView .table-scroll').hidden=state.servers.length===0;
  }
  async function saveServer(event){
    event.preventDefault();const input=serverFormData();const errors=Allocation.validateServer(input);if(!input.organization)errors.push({id:'serverOrganization',message:'保有組織を入力してください。'});if(errors.length){showServerErrors(errors);return;}
    $('#saveServerButton').disabled=true;
    try{const editing=value('serverId').startsWith('SRV-')?value('serverId'):null;const saved=await updateState(draft=>{const now=new Date().toISOString();if(editing){const current=draft.servers.find(s=>s.serverId===editing);if(!current)throw new Error('サーバーが別画面で変更されました。');Object.assign(current,input,{updatedAt:now});return current;}const created={serverId:serverIdFor(draft),...input,product:'SQL Server',version:'2025',edition:'Standard',environment:'オンプレミス物理OS',createdAt:now,updatedAt:now};draft.servers.push(created);return created;});$('#serverNotice').textContent=`${saved.serverId} を保存し、必要数を ${Allocation.requiredCores(saved)} コアとして計算しました。`;$('#serverNotice').hidden=false;setValue('serverId',saved.serverId);renderServers();}
    catch(error){showServerErrors([{id:'serverName',message:error.message||'保存に失敗しました。'}]);}finally{$('#saveServerButton').disabled=false;}
  }
  function editServer(id){refreshState();const server=state.servers.find(s=>s.serverId===id);if(!server)return;setValue('serverId',server.serverId);setValue('serverName',server.name);setValue('serverOrganization',server.organization);setValue('physicalCpuCount',String(server.physicalCpuCount));renderCpuFields(server.coresPerCpu);$('#serverNotice').textContent='構成を修正して保存すると、必要数と不足数を再計算します。既存割当は削除しません。';$('#serverNotice').hidden=false;window.scrollTo({top:0,behavior:'smooth'});}

  function selectedServer(){return state.servers.find(s=>s.serverId===value('allocationServer'));}
  function renderServerSelect(preferred){
    const select=$('#allocationServer');const current=preferred||select.value;select.innerHTML='<option value="">サーバーを選択してください</option>';state.servers.forEach(s=>{const option=document.createElement('option');option.value=s.serverId;option.textContent=`${s.name}（必要 ${Allocation.requiredCores(s)} コア）`;select.appendChild(option);});if(state.servers.some(s=>s.serverId===current))select.value=current;
  }
  function renderAllocationView(preferred){refreshState();renderServerSelect(preferred);renderAllocationDashboard();}
  function renderAllocationDashboard(){
    refreshState();const server=selectedServer();$('#allocationDashboard').hidden=!server;$('#selectServerEmpty').hidden=Boolean(server);if(!server)return;
    const metrics=Allocation.metrics(state,server);$('#metricRequired').textContent=`${metrics.required} コア`;$('#metricAssigned').textContent=`${metrics.effectiveAssigned} コア`;$('#metricShortfall').textContent=`${metrics.shortfall} コア`;$('#metricAvailable').textContent=`${metrics.available} コア`;$('#metricPurchase').textContent=`${metrics.additionalPurchase} コア`;$('#metricPackHint').textContent=metrics.additionalPurchase?`購入換算の目安：${Math.ceil(metrics.additionalPurchase/2)} × 2コアパック`:'確認済み分では追加購入なし';$('#metricPurchaseLabel').textContent=metrics.hasUnconfirmedRelated?'確認済み分での暫定不足':'追加購入必要';$('#provisionalWarning').hidden=!metrics.hasUnconfirmedRelated;
    const licenseSelect=$('#allocationLicense');const previous=licenseSelect.value;licenseSelect.innerHTML='<option value="">選択してください</option>';state.licenses.forEach(license=>{const check=Allocation.eligibility(license,server);const remaining=Allocation.remainingForLicense(state,license);if(check.eligible&&remaining>0){const option=document.createElement('option');option.value=license.managementId;option.textContent=`${license.managementId} / 未割当 ${remaining} コア（${license.purchaseQuantity} ${license.purchaseUnit}保有）`;licenseSelect.appendChild(option);}});if([...licenseSelect.options].some(o=>o.value===previous))licenseSelect.value=previous;
    const body=$('#allocationsBody');body.innerHTML='';const rows=state.allocations.filter(a=>a.serverId===server.serverId).slice().reverse();rows.forEach(allocation=>{const license=state.licenses.find(l=>l.managementId===allocation.licenseId);const status=Allocation.allocationStatus(state,allocation,server);const tr=document.createElement('tr');tr.innerHTML=`<td class="product-cell"><strong>${escapeHtml(allocation.licenseId)}</strong><span>${escapeHtml(license?`${license.productName} ${license.version} ${license.edition}`:'保有レコードなし')}</span></td><td>${allocation.quantity} コア</td><td><span class="pill ${status.code==='effective'?'success':status.code==='released'?'neutral':'warning'}">${escapeHtml(status.label)}</span></td><td>${displayDate(allocation.createdAt)}</td><td>${allocation.status==='released'?'—':`<button class="text-button danger release-allocation" type="button" data-id="${escapeHtml(allocation.allocationId)}">解除</button>`}</td>`;body.appendChild(tr);});$('#allocationsEmpty').hidden=rows.length>0;$('#allocationDashboard .table-scroll').hidden=rows.length===0;
  }
  async function saveAllocation(event){
    event.preventDefault();const serverId=value('allocationServer'),licenseId=value('allocationLicense'),quantity=Number(value('allocationQuantity'));if(!serverId||!licenseId||!Number.isInteger(quantity)||quantity<1){$('#allocationQuantityError').textContent='保有契約を選び、割当数を1以上の整数で入力してください。';return;}
    $('#allocateButton').disabled=true;try{const allocation=await updateState(draft=>Allocation.allocate(draft,{serverId,licenseId,quantity}));$('#allocationNotice').textContent=`${quantity} コアを割り当てました（${allocation.allocationId}）。`;$('#allocationNotice').hidden=false;setValue('allocationQuantity','');renderAllocationView(serverId);}catch(error){$('#allocationQuantityError').textContent=error.message;$('#allocationQuantity').focus();}finally{$('#allocateButton').disabled=false;}
  }
  async function releaseAllocation(id){
    const serverId=value('allocationServer');try{await updateState(draft=>Allocation.release(draft,id));$('#allocationNotice').textContent='割当を解除しました。履歴は解除済みとして保持します。';$('#allocationNotice').hidden=false;renderAllocationView(serverId);}catch(error){$('#allocationNotice').textContent=error.message;$('#allocationNotice').hidden=false;}
  }
  async function addSampleScenario(){
    $('#sampleScenarioButton').disabled=true;try{const result=await updateState(draft=>{const now=new Date().toISOString();const licenseId=Logic.generateId(draft.licenses);const serverId=serverIdFor(draft);draft.licenses.push({managementId:licenseId,manufacturer:'Microsoft',productName:'SQL Server',version:'2025',edition:'Standard',contractType:'永続',purchaseQuantity:4,purchaseUnit:'2コアパック',conversionFactor:2,calculatedLicenses:8,calculationUnit:'コア',contractNumber:'ORD-DEMO-'+Date.now(),vendor:'架空ソフトウェア販売株式会社',purchaseDate:now.slice(0,10),startDate:now.slice(0,10),endDate:'',renewal:'該当なし',nextRenewalDate:'',cancellationDeadline:'',ownerOrganization:'サンプル商事株式会社',environment:'オンプレミス物理OS / SQL Server 2025 Standard',evidenceReference:'サンプル操作で追加した架空注文書',verificationStatus:'確認済み',unconfirmedNotes:'デモ専用',verifiedBy:'デモ利用者',verifiedAt:now,manager:'デモ利用者',department:'情報システム部',updatedAt:now,recordStatus:'有効',registrationMode:'正式登録'});draft.servers.push({serverId,name:`SQL-DEMO-${draft.servers.length+1}`,organization:'サンプル商事株式会社',physicalCpuCount:2,coresPerCpu:[6,6],product:'SQL Server',version:'2025',edition:'Standard',environment:'オンプレミス物理OS',createdAt:now,updatedAt:now});Allocation.allocate(draft,{serverId,licenseId,quantity:8},now.slice(0,10));return {serverId,licenseId};});renderAllocationView(result.serverId);$('#allocationNotice').textContent='既存データを変更せず、必要12コア・割当8コア・不足4コアの架空例を追加しました。';$('#allocationNotice').hidden=false;}
    catch(error){$('#allocationNotice').textContent=error.message;$('#allocationNotice').hidden=false;}finally{$('#sampleScenarioButton').disabled=false;}
  }

  function renderSimulationCoreFields(values){
    const count=Math.max(1,Math.min(16,Number(value('simulationCpuCount'))||1));const previous=values||[...document.querySelectorAll('.simulation-core-input')].map(input=>input.value);const box=$('#simulationCoreFields');box.innerHTML='<span class="group-label">変更後の各CPU物理コア数 <small>（CPUごとに最低4コア、上限512コアで入力検証）</small></span>';
    for(let i=0;i<count;i++){const label=document.createElement('label');label.className='cpu-input';label.innerHTML=`CPU ${i+1}<input class="simulation-core-input" type="number" min="1" max="512" step="1" value="${escapeHtml(previous[i]||6)}" aria-label="変更後CPU ${i+1} の物理コア数">`;box.appendChild(label);}const error=document.createElement('span');error.id='simulationCoreFieldsError';error.className='field-error';box.appendChild(error);
  }
  function populateSimulationServers(preferred){
    const select=$('#simulationServer');const keep=preferred||select.value;select.innerHTML='<option value="">選択してください</option>';state.servers.forEach(server=>{const option=document.createElement('option');option.value=server.serverId;option.textContent=`${server.name}（${server.physicalCpuCount}CPU / 必要${Allocation.requiredCores(server)}コア）`;select.appendChild(option);});if(state.servers.some(server=>server.serverId===keep))select.value=keep;else if(state.servers.length)select.value=state.servers[0].serverId;
  }
  function simulationInput(){return {mode:value('simulationMode'),serverId:value('simulationServer'),name:value('simulationName'),organization:value('simulationOrganization'),physicalCpuCount:Number(value('simulationCpuCount')),coresPerCpu:[...document.querySelectorAll('.simulation-core-input')].map(input=>Number(input.value))};}
  function syncSimulationMode(){const isNew=value('simulationMode')==='new';$('#simulationExistingField').hidden=isNew;$('#simulationNewNameField').hidden=!isNew;$('#simulationOrganizationField').hidden=!isNew;if(!isNew)loadSimulationServer();else{setValue('simulationCpuCount','2');renderSimulationCoreFields([6,6]);}}
  function loadSimulationServer(){const server=state.servers.find(item=>item.serverId===value('simulationServer'));if(!server)return;setValue('simulationCpuCount',String(server.physicalCpuCount));renderSimulationCoreFields(server.coresPerCpu);setValue('simulationOrganization',server.organization);}
  function clearSimulationMessages(){ $('#simulationErrors').hidden=true;$('#simulationErrors ul').innerHTML='';document.querySelectorAll('#simulationForm [aria-invalid=true]').forEach(el=>el.removeAttribute('aria-invalid'));document.querySelectorAll('#simulationForm .field-error').forEach(el=>el.textContent=''); }
  function resetSimulation(){clearSimulationMessages();$('#simulationResult').hidden=true;$('#simulationNotice').hidden=true;if(value('simulationMode')==='existing')loadSimulationServer();else{setValue('simulationName','増設候補サーバー');setValue('simulationOrganization','サンプル商事株式会社');setValue('simulationCpuCount','2');renderSimulationCoreFields([6,6]);}simulationBaseRevision=state.revision;}
  function renderSimulationView(){refreshState();populateSimulationServers();simulationBaseRevision=state.revision;syncSimulationMode();clearSimulationMessages();$('#simulationResult').hidden=true;$('#simulationNotice').hidden=true;}
  function showSimulationErrors(errors){clearSimulationMessages();const ul=$('#simulationErrors ul');errors.forEach(error=>{const field=document.getElementById(error.id);if(field)field.setAttribute('aria-invalid','true');const inline=document.getElementById(`${error.id}Error`);if(inline)inline.textContent=error.message;const li=document.createElement('li');li.textContent=error.message;ul.appendChild(li);});$('#simulationErrors').hidden=false;$('#simulationErrors').focus();}
  function formatPurchase(cores,packs){return `${cores} コア${cores?`（2コアパック × ${packs}）`:'（追加購入目安なし）'}`;}
  function runSimulation(event,{fromStorageEvent=false}={}){
    if(event)event.preventDefault();const input=simulationInput(),beforeRevision=simulationBaseRevision;refreshState();if(input.mode==='existing'&&!state.servers.some(server=>server.serverId===input.serverId)){showSimulationErrors([{id:'simulationServer',message:'比較元サーバーが別画面で変更されました。選び直してください。'}]);populateSimulationServers();return;}if(beforeRevision!==null&&beforeRevision!==state.revision){$('#simulationNotice').textContent='別タブまたは別画面で台帳が更新されたため、最新の割当・未割当状態から再評価しました。';$('#simulationNotice').hidden=false;}simulationBaseRevision=state.revision;
    try{const result=Simulation.evaluate(state,input,Renewal.todayInTokyo());clearSimulationMessages();$('#currentConfigTitle').textContent=result.baseServer?`${result.baseServer.name} / ${result.baseServer.coresPerCpu.join('・')}コア`:'現状なし（新規追加）';$('#proposedConfigTitle').textContent=`${result.candidate.name} / ${result.candidate.coresPerCpu.join('・')}コア`;$('#simCurrentRequired').textContent=`${result.current.required} コア`;$('#simCurrentAssigned').textContent=`${result.current.effectiveAssigned} コア`;$('#simCurrentAvailable').textContent=`${result.current.available} コア`;$('#simCurrentPurchase').textContent=formatPurchase(result.current.purchase,result.current.purchasePacks);$('#simProposedRequired').textContent=`${result.proposed.required} コア`;$('#simIncrease').textContent=`${result.increase>=0?'+':''}${result.increase} コア`;$('#simProposedAssigned').textContent=`${result.proposed.effectiveAssigned} コア`;$('#simProposedPurchase').textContent=formatPurchase(result.proposed.purchase,result.proposed.purchasePacks);$('#simulationProvisional').hidden=!result.hasUnconfirmedRelated;
      const trace=$('#simulationTrace');trace.innerHTML='';const steps=[`評価基準日：${result.evaluationDate}（Asia/Tokyo、現状と変更後で共通）`,...result.candidate.coresPerCpu.map((cores,index)=>`変更後 CPU ${index+1}：max（${cores}, 4）= ${Math.max(cores,4)} コア`),`変更後必要数：${result.candidate.coresPerCpu.map(cores=>Math.max(cores,4)).join(' + ')} = ${result.proposed.required} コア`,`対象サーバーの既存有効割当：${result.proposed.effectiveAssigned} コア（新規追加は0）`,`他サーバーの使用・予約分を除いた全体未割当：${result.proposed.available} コア`,`変更後購入目安：max（${result.proposed.required} - ${result.proposed.effectiveAssigned} - ${result.proposed.available}, 0）= ${result.proposed.purchase} コア`];steps.forEach(text=>{const li=document.createElement('li');li.textContent=text;trace.appendChild(li);});$('#simulationResult').hidden=false;if(!fromStorageEvent)$('#simulationResult').scrollIntoView({behavior:'smooth',block:'start'});
    }catch(error){showSimulationErrors(error.validationErrors||[{id:'simulationServer',message:error.message}]);$('#simulationResult').hidden=true;}
  }
  function fillSimulationSample(){
    refreshState();const candidate=state.servers.find(server=>server.physicalCpuCount===2&&server.coresPerCpu.length===2&&server.coresPerCpu.every(core=>Number(core)===6))||state.servers[0];if(candidate){setValue('simulationMode','existing');syncSimulationMode();populateSimulationServers(candidate.serverId);setValue('simulationCpuCount','2');renderSimulationCoreFields([8,8]);$('#simulationNotice').textContent='保存済みサーバーを比較元に、変更後2CPU×8コアを仮入力しました。台帳は変更していません。';}else{setValue('simulationMode','new');syncSimulationMode();setValue('simulationName','増設候補デモ');setValue('simulationCpuCount','2');renderSimulationCoreFields([8,8]);$('#simulationNotice').textContent='保存済みサーバーがないため、新規1台（2CPU×8コア）の仮入力にしました。12→16の比較には先に2CPU×6コアのサーバーを登録してください。';}$('#simulationNotice').hidden=false;$('#simulationResult').hidden=true;simulationBaseRevision=state.revision;
  }

  function clearDataMessages(){ $('#dataErrors').hidden=true;$('#dataErrors ul').innerHTML=''; }
  function showDataError(message){clearDataMessages();const li=document.createElement('li');li.textContent=message;$('#dataErrors ul').appendChild(li);$('#dataErrors').hidden=false;$('#dataErrors').focus();}
  function renderDataView(){refreshState();clearDataMessages();$('#dataNotice').hidden=true;pendingRestore=null;$('#restorePreview').hidden=true;$('#restoreConfirmCheck').checked=false;$('#executeRestoreButton').disabled=true;setValue('restoreFileInput','');$('#restoreFileName').textContent='未選択';cancelCsvImport(false);}
  function downloadLocal(content,type,filename){const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download=filename;document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),0);}
  function exportDateStamp(){return Renewal.todayInTokyo().replaceAll('-','');}
  function exportCsv(kind){refreshState();const today=Renewal.todayInTokyo();const configs={licenses:{name:`保有ライセンス_${exportDateStamp()}.csv`,content:Data.exportLicenses(state)},servers:{name:`サーバー不足_${exportDateStamp()}.csv`,content:Data.exportServers(state,today)},allocations:{name:`割当履歴_${exportDateStamp()}.csv`,content:Data.exportAllocations(state,today)},renewals:{name:`契約期限_${exportDateStamp()}.csv`,content:Data.exportRenewals(state,today)}};const selected=configs[kind];downloadLocal(selected.content,'text/csv;charset=utf-8',selected.name);$('#dataNotice').textContent=`${selected.name} をローカルへ出力しました。CSVは帳票用で、完全バックアップではありません。`;$('#dataNotice').hidden=false;}
  function downloadImportTemplate(){const filename='保有ライセンス取込テンプレート.csv';downloadLocal(Import.templateCsv(),'text/csv;charset=utf-8',filename);$('#dataNotice').textContent=`${filename} をダウンロードしました。2件のSQL例と未知製品の未算定例を含む架空データです。`;$('#dataNotice').hidden=false;}
  function appendPreviewCell(row,text){const td=document.createElement('td');td.textContent=text;row.appendChild(td);}
  function renderImportPreview(analysis){
    $('#importTotalCount').textContent=analysis.totalRows;$('#importAddCount').textContent=analysis.addCount;$('#importSkipCount').textContent=analysis.skipCount;$('#importErrorCount').textContent=analysis.errorCount;$('#importPreviewMessage').textContent=analysis.errorCount?`エラーが ${analysis.errorCount} 行あるため、全件取込できません。`:`${analysis.addCount} 件を新規ID・要確認で追加し、完全重複 ${analysis.skipCount} 件をスキップする候補です。`;
    const body=$('#importPreviewBody');body.innerHTML='';for(const item of analysis.rows){const tr=document.createElement('tr');const values=item.values||{};appendPreviewCell(tr,String(item.line));appendPreviewCell(tr,`${values.manufacturer||'—'} / ${values.productName||'—'}`);appendPreviewCell(tr,`${values.version||'—'} / ${values.edition||'—'}`);appendPreviewCell(tr,`${values.purchaseQuantity||'—'} ${values.purchaseUnit||''}`);appendPreviewCell(tr,item.license?(item.license.calculatedLicenses===null?'未算定':`${item.license.calculatedLicenses} ${item.license.calculationUnit}`):'—');const status=document.createElement('td');const pill=document.createElement('span');pill.className=`pill ${item.action==='error'?'warning':item.action==='skip'?'neutral':'success'}`;pill.textContent=item.action==='error'?'エラー':item.action==='skip'?'重複スキップ':'追加・要確認';status.appendChild(pill);tr.appendChild(status);appendPreviewCell(tr,[...item.errors,...item.warnings].join(' / ')||'—');body.appendChild(tr);}$('#confirmCsvImport').disabled=!analysis.canImport;$('#importPreview').hidden=false;
  }
  async function selectImportFile(event){
    pendingCsvImport=null;$('#importPreview').hidden=true;clearDataMessages();const file=event.target.files&&event.target.files[0];if(!file){$('#importFileName').textContent='未選択';return;}$('#importFileName').textContent=file.name;if(file.size>Import.MAX_FILE_BYTES){showDataError(`CSVがサイズ上限 ${Import.MAX_FILE_BYTES} バイトを超えています。`);return;}try{const bytes=new Uint8Array(await file.arrayBuffer());const text=Import.decodeUtf8(bytes);refreshState();const analysis=Import.analyze(text,state,file.name);pendingCsvImport={text,fileName:file.name,analysis,revision:state.revision};renderImportPreview(analysis);}catch(error){showDataError(error.message);}
  }
  function cancelCsvImport(showNotice=true){pendingCsvImport=null;$('#importPreview').hidden=true;$('#confirmCsvImport').disabled=true;if(document.getElementById('importCsvInput'))setValue('importCsvInput','');if(document.getElementById('importFileName'))$('#importFileName').textContent='未選択';if(showNotice){$('#dataNotice').textContent='CSV取込をキャンセルしました。台帳は変更していません。';$('#dataNotice').hidden=false;}}
  async function confirmCsvImport(){
    if(csvImportInProgress||!pendingCsvImport||!pendingCsvImport.analysis.canImport)return;csvImportInProgress=true;$('#confirmCsvImport').disabled=true;const preview=pendingCsvImport;try{refreshState();if(state.revision!==preview.revision){pendingCsvImport=null;$('#importPreview').hidden=true;throw new Error('プレビュー後に別画面で台帳が更新されました。CSVを選び直して再プレビューしてください。');}const result=await updateState(draft=>{const latest=Import.analyze(preview.text,draft,preview.fileName);if(!latest.canImport||latest.errorCount)throw new Error('保存直前の再検証に失敗しました。');return Import.commit(draft,latest);});pendingCsvImport=null;$('#importPreview').hidden=true;setValue('importCsvInput','');$('#importFileName').textContent='未選択';$('#dataNotice').textContent=`${result.added.length} 件を新規管理ID・要確認で追加し、完全重複 ${result.skippedCount} 件をスキップしました。`;$('#dataNotice').hidden=false;clearDataMessages();}catch(error){showDataError(error.message);if(pendingCsvImport)$('#confirmCsvImport').disabled=!pendingCsvImport.analysis.canImport;}finally{csvImportInProgress=false;}
  }
  function downloadBackup(){refreshState();const filename=`IT資産台帳_完全バックアップ_${exportDateStamp()}.json`;downloadLocal(Data.backupJson(state),'application/json;charset=utf-8',filename);$('#dataNotice').textContent=`${filename} をローカルへ出力しました。復元前まで安全な場所に保管してください。`;$('#dataNotice').hidden=false;}
  function signed(value){return `${value>=0?'+':''}${value}`;}
  function showRestorePreview(backup,sourceLabel){
    refreshState();const preview=Data.previewRestore(state,backup);pendingRestore={backup,revision:state.revision,sourceLabel};$('#restoreSourceLabel').textContent=`${sourceLabel} / 出力日時 ${displayDate(backup.exportedAt)} / schema ${backup.dataSchemaVersion}`;const fields=[['restoreLicensesDiff','licenses'],['restoreServersDiff','servers'],['restoreAllocationsDiff','allocations'],['restoreHistoryDiff','history']];for(const [id,key] of fields)document.getElementById(id).textContent=`${preview.before[key]} → ${preview.after[key]}（${signed(preview.diff[key])}）`;const warnings=$('#restoreWarnings');warnings.innerHTML='';const items=[...preview.warnings,'復元を実行すると現在の台帳全体を置換します。','実行直前の現在状態を専用退避へ保存します。'];items.forEach(text=>{const li=document.createElement('li');li.textContent=text;warnings.appendChild(li);});$('#restoreConfirmCheck').checked=false;$('#executeRestoreButton').disabled=true;$('#restorePreview').hidden=false;clearDataMessages();
  }
  async function selectRestoreFile(event){
    pendingRestore=null;$('#restorePreview').hidden=true;clearDataMessages();const file=event.target.files&&event.target.files[0];if(!file){$('#restoreFileName').textContent='未選択';return;}$('#restoreFileName').textContent=file.name;if(file.size>Data.MAX_BACKUP_BYTES){showDataError(`ファイルが上限 ${Data.MAX_BACKUP_BYTES} バイトを超えています。`);return;}try{const text=await file.text();const backup=Data.parseBackup(text);showRestorePreview(backup,`選択ファイル: ${file.name}`);}catch(error){showDataError(error.message);}
  }
  function previewUndo(){try{const backup=Data.readUndo(localStorage);if(!backup){showDataError('直前復元の専用退避はまだありません。');return;}showRestorePreview(backup,'直前復元の専用退避');}catch(error){showDataError(`直前退避を読み取れません: ${error.message}`);}}
  function toggleRestoreConfirmation(){ $('#executeRestoreButton').disabled=!$('#restoreConfirmCheck').checked||!pendingRestore; }
  function cancelRestore(){pendingRestore=null;$('#restorePreview').hidden=true;$('#restoreConfirmCheck').checked=false;$('#executeRestoreButton').disabled=true;$('#dataNotice').textContent='復元をキャンセルしました。現在の台帳は変更していません。';$('#dataNotice').hidden=false;}
  function executeRestore(){
    if(restoreInProgress||!pendingRestore||!$('#restoreConfirmCheck').checked)return;restoreInProgress=true;$('#executeRestoreButton').disabled=true;try{const restored=Data.restore(localStorage,pendingRestore.backup,pendingRestore.revision);state=restored;records=state.licenses;pendingRestore=null;$('#restorePreview').hidden=true;$('#restoreConfirmCheck').checked=false;$('#dataNotice').textContent='台帳全体を復元しました。復元直前の状態は「直前退避をプレビュー」から戻せます。';$('#dataNotice').hidden=false;clearDataMessages();}catch(error){showDataError(error.message);if(error.code==='REVISION_CONFLICT'){pendingRestore=null;$('#restorePreview').hidden=true;}else $('#executeRestoreButton').disabled=false;}finally{restoreInProgress=false;}
  }

  const renewalCategoryLabels={overdue:'期限超過',today:'本日',within7:'7日以内',within30:'30日以内',future:'31日以降',unknown:'日付未確認'};
  const renewalCategoryPills={overdue:'warning',today:'warning',within7:'warning',within30:'neutral',future:'neutral',unknown:'warning'};
  function renderRenewalView(){
    refreshState();const today=Renewal.todayInTokyo();const events=Renewal.extractEvents(state.licenses,today);const summary=Renewal.summarize(events);const filter=value('renewalFilter')||'all';
    $('#due30Events').textContent=summary.due30Events;$('#due30Contracts').textContent=`対象契約 ${summary.due30Contracts}件（イベント数と別）`;$('#overdueEvents').textContent=summary.overdueEvents;$('#unknownDateEvents').textContent=summary.unknownEvents;
    const filterLabels={all:'すべて',overdue:'期限超過',today:'本日',within7:'7日以内',within30:'30日以内',unknown:'日付未確認'};for(const option of $('#renewalFilter').options){const count=events.filter(e=>Renewal.matchesFilter(e,option.value)).length;option.textContent=`${filterLabels[option.value]}（${count}）`;}
    const filtered=events.filter(e=>Renewal.matchesFilter(e,filter));$('#renewalFilteredCount').textContent=`${filtered.length}イベント`;
    const body=$('#renewalEventsBody');body.innerHTML='';filtered.forEach(event=>{const license=state.licenses.find(l=>l.managementId===event.licenseId);const tr=document.createElement('tr');tr.innerHTML=`<td><strong>${escapeHtml(event.date||'未確認')}</strong>${event.invalidDate?`<br><small>不正値: ${escapeHtml(event.rawDate)}</small>`:''}</td><td>${escapeHtml(event.typeLabel)}</td><td class="product-cell"><strong>${escapeHtml(event.licenseId)}</strong><span>${escapeHtml(event.product)} / ${escapeHtml(event.contractType||'—')}</span></td><td>${escapeHtml(event.renewal||'—')}</td><td>${escapeHtml(event.manager||'—')}</td><td><span class="pill ${renewalCategoryPills[event.category]}">${escapeHtml(renewalCategoryLabels[event.category])}</span></td><td><button class="text-button edit-contract" type="button" data-id="${escapeHtml(event.licenseId)}">契約情報を編集</button></td>`;body.appendChild(tr);});
    $('#renewalEmpty').hidden=filtered.length>0;$('#renewalView > .table-card .table-scroll').hidden=filtered.length===0;renderContractHistory();
  }
  function renderContractHistory(){const body=$('#contractHistoryBody');body.innerHTML='';const history=(state.contractHistory||[]).slice().reverse();history.forEach(item=>{const tr=document.createElement('tr');tr.innerHTML=`<td>${displayDate(item.changedAt)}</td><td>${escapeHtml(item.licenseId)}</td><td>${escapeHtml(item.fieldLabel)}</td><td>${escapeHtml(item.before||'未入力')}</td><td>${escapeHtml(item.after||'未入力')}</td>`;body.appendChild(tr);});$('#historyEmpty').hidden=history.length>0;$('#renewalView .history-card .table-scroll').hidden=history.length===0;}
  function openContractEdit(licenseId){
    refreshState();const license=state.licenses.find(l=>l.managementId===licenseId);if(!license)return;setValue('contractEditId',license.managementId);$('#contractEditTarget').textContent=`${license.managementId} / ${license.productName} ${license.version} ${license.edition}`;setValue('editEndDate',license.endDate||'');setValue('editNextRenewalDate',license.nextRenewalDate||'');setValue('editRenewal',license.renewal||'');setValue('editCancellationDeadline',license.cancellationDeadline||'');setValue('editManager',license.manager||'');setValue('editContractNotes',license.unconfirmedNotes||'');$('#contractEditErrors').hidden=true;$('#contractEditPanel').hidden=false;$('#contractEditPanel').scrollIntoView({behavior:'smooth',block:'start'});
  }
  function closeContractEdit(){ $('#contractEditPanel').hidden=true;$('#contractEditForm').reset();setValue('contractEditId','');$('#contractEditErrors').hidden=true; }
  function contractEditInput(){return {endDate:value('editEndDate'),nextRenewalDate:value('editNextRenewalDate'),renewal:value('editRenewal'),cancellationDeadline:value('editCancellationDeadline'),manager:value('editManager'),unconfirmedNotes:value('editContractNotes')};}
  function showContractErrors(errors){const ul=$('#contractEditErrors ul');ul.innerHTML='';errors.forEach(e=>{const li=document.createElement('li');li.textContent=e.message;ul.appendChild(li);});$('#contractEditErrors').hidden=false;$('#contractEditErrors').focus();}
  async function saveContractEdit(event){
    event.preventDefault();const licenseId=value('contractEditId'),input=contractEditInput(),errors=Renewal.validateContractEdit(input);if(errors.length){showContractErrors(errors);return;}$('#saveContractEdit').disabled=true;
    try{const result=await updateState(draft=>{const before=draft.servers.map(server=>({serverId:server.serverId,name:server.name,effective:Allocation.metrics(draft,server).effectiveAssigned}));const edit=Renewal.applyContractEdit(draft,licenseId,input);const after=draft.servers.map(server=>({serverId:server.serverId,name:server.name,effective:Allocation.metrics(draft,server).effectiveAssigned}));const impacts=after.map(item=>{const old=before.find(x=>x.serverId===item.serverId);return old&&old.effective!==item.effective?`${item.name}: 有効割当 ${old.effective}→${item.effective}コア`:null;}).filter(Boolean);return {changes:edit.changes,impacts};});
      const impactText=result.impacts.length?` 割当再計算: ${result.impacts.join('、')}。`:' 有効割当数への変化はありません。';$('#renewalNotice').textContent=result.changes.length?`${result.changes.length}項目を保存し、変更履歴を追加しました。${impactText}`:'変更はありませんでした。';$('#renewalNotice').hidden=false;closeContractEdit();renderRenewalView();
    }catch(error){showContractErrors(error.validationErrors||[{message:error.message||'保存に失敗しました。'}]);}finally{$('#saveContractEdit').disabled=false;}
  }
  async function addRenewalSample(){
    $('#sampleRenewalButton').disabled=true;try{const created=await updateState(draft=>{const now=new Date().toISOString();const id=Logic.generateId(draft.licenses);draft.licenses.push({managementId:id,manufacturer:'架空クラウド株式会社',productName:'架空業務サブスクリプション',version:'2026',edition:'Business',contractType:'サブスクリプション',purchaseQuantity:25,purchaseUnit:'ユーザー',conversionFactor:null,calculatedLicenses:null,calculationUnit:'ユーザー',contractNumber:`SUB-DEMO-${Date.now()}`,vendor:'架空クラウド販売株式会社',purchaseDate:'',startDate:'',endDate:'2026-12-31',renewal:'あり',nextRenewalDate:'2026-12-15',cancellationDeadline:'2026-11-30',ownerOrganization:'サンプル商事株式会社',environment:'架空SaaSデモ',evidenceReference:'更新確認画面用の架空データ',verificationStatus:'要確認',unconfirmedNotes:'契約書未確認のため要確認を維持',verifiedBy:'',verifiedAt:'',manager:'デモ利用者',department:'情報システム部',updatedAt:now,recordStatus:'有効',registrationMode:'仮登録'});return id;});$('#renewalNotice').textContent=`${created} を更新確認用の架空サブスクリプションとして追加しました。既存契約は変更していません。`;$('#renewalNotice').hidden=false;renderRenewalView();}
    catch(error){$('#renewalNotice').textContent=error.message;$('#renewalNotice').hidden=false;}finally{$('#sampleRenewalButton').disabled=false;}
  }

  $('#physicalCpuCount').addEventListener('input',()=>renderCpuFields());$('#sampleServerButton').addEventListener('click',()=>{resetServerForm();setValue('serverName','SQL-DEMO-PHYSICAL');setValue('physicalCpuCount','2');renderCpuFields([6,6]);});$('#resetServerButton').addEventListener('click',resetServerForm);$('#serverForm').addEventListener('submit',saveServer);
  $('#serversBody').addEventListener('click',event=>{const edit=event.target.closest('.edit-server');const open=event.target.closest('.open-allocation');if(edit)editServer(edit.dataset.id);if(open){renderAllocationView(open.dataset.id);showView('allocation');}});
  $('#allocationServer').addEventListener('change',renderAllocationDashboard);$('#allocationForm').addEventListener('submit',saveAllocation);$('#allocationsBody').addEventListener('click',event=>{const button=event.target.closest('.release-allocation');if(button)releaseAllocation(button.dataset.id);});$('#sampleScenarioButton').addEventListener('click',addSampleScenario);
  $('#renewalFilter').addEventListener('change',renderRenewalView);$('#renewalEventsBody').addEventListener('click',event=>{const button=event.target.closest('.edit-contract');if(button)openEdit(button.dataset.id);});$('#cancelContractEdit').addEventListener('click',closeContractEdit);$('#contractEditForm').addEventListener('submit',saveContractEdit);$('#sampleRenewalButton').addEventListener('click',addRenewalSample);
  $('#simulationMode').addEventListener('change',()=>{syncSimulationMode();$('#simulationResult').hidden=true;});$('#simulationServer').addEventListener('change',()=>{loadSimulationServer();$('#simulationResult').hidden=true;});$('#simulationCpuCount').addEventListener('input',()=>{renderSimulationCoreFields();$('#simulationResult').hidden=true;});$('#simulationForm').addEventListener('submit',runSimulation);$('#resetSimulationButton').addEventListener('click',resetSimulation);$('#cancelSimulationButton').addEventListener('click',()=>{resetSimulation();$('#simulationNotice').textContent='仮入力を破棄しました。保存済み台帳への変更はありません。';$('#simulationNotice').hidden=false;});$('#simulationSampleButton').addEventListener('click',fillSimulationSample);
  $('#exportLicensesCsv').addEventListener('click',()=>exportCsv('licenses'));$('#exportServersCsv').addEventListener('click',()=>exportCsv('servers'));$('#exportAllocationsCsv').addEventListener('click',()=>exportCsv('allocations'));$('#exportRenewalsCsv').addEventListener('click',()=>exportCsv('renewals'));$('#downloadImportTemplate').addEventListener('click',downloadImportTemplate);$('#importCsvInput').addEventListener('change',selectImportFile);$('#cancelCsvImport').addEventListener('click',()=>cancelCsvImport(true));$('#confirmCsvImport').addEventListener('click',confirmCsvImport);$('#downloadBackupButton').addEventListener('click',downloadBackup);$('#restoreFileInput').addEventListener('change',selectRestoreFile);$('#previewUndoButton').addEventListener('click',previewUndo);$('#restoreConfirmCheck').addEventListener('change',toggleRestoreConfirmation);$('#cancelRestoreButton').addEventListener('click',cancelRestore);$('#executeRestoreButton').addEventListener('click',executeRestore);
  window.addEventListener('storage',event=>{if(event.key===Store.STATE_KEY){refreshState();if(editingLicenseId){hideEditImpact();$('#notice').textContent='別タブで台帳が更新されました。この編集は上書き保存できません。一覧から開き直してください。';$('#notice').hidden=false;}if(!$('#listView').hidden)renderList();if(!$('#serverView').hidden)renderServers();if(!$('#allocationView').hidden)renderAllocationView(value('allocationServer'));if(!$('#renewalView').hidden)renderRenewalView();if(!$('#historyView').hidden)renderHistory();if(!$('#simulationView').hidden){if(!$('#simulationResult').hidden)runSimulation(null,{fromStorageEvent:true});else{populateSimulationServers(value('simulationServer'));$('#simulationNotice').textContent='別タブで台帳が更新されました。比較実行時に最新状態で評価します。';$('#simulationNotice').hidden=false;}}if(!$('#dataView').hidden&&(pendingRestore||pendingCsvImport)){pendingRestore=null;pendingCsvImport=null;$('#restorePreview').hidden=true;$('#importPreview').hidden=true;$('#dataNotice').textContent='別タブで台帳が更新されたため、復元・CSV取込プレビューを破棄しました。ファイルを選び直してください。';$('#dataNotice').hidden=false;}}});
  renderCpuFields([6,6]);
  updateCalculation();
  const entry=new URLSearchParams(location.search).get('view');
  if(['pc-register','pc-software','pc-list'].includes(entry))pcScreen.open(entry);
  else if(entry==='register'||entry==='new-license')openPurchase();
})();
