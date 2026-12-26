(function(root,factory){
  const logic=typeof module==='object'&&module.exports?require('./logic.js'):root.LicenseLogic;
  const allocation=typeof module==='object'&&module.exports?require('./allocation-logic.js'):root.AllocationLogic;
  const renewal=typeof module==='object'&&module.exports?require('./renewal-logic.js'):root.RenewalLogic;
  const api=factory(logic,allocation,renewal);
  if(typeof module==='object'&&module.exports)module.exports=api;else root.LicenseEdit=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(Logic,Allocation,Renewal){
  const editableFields=['pcMode','manufacturer','productName','version','edition','contractType','purchaseQuantity','purchaseUnit','calculationUnit','contractNumber','vendor','purchaseDate','startDate','endDate','renewal','nextRenewalDate','cancellationDeadline','ownerOrganization','environment','evidenceReference','unconfirmedNotes','manager','department','recordStatus'];
  const meaningFields=['manufacturer','productName','version','edition','purchaseUnit','calculationUnit','ownerOrganization','environment'];
  const labels={pcMode:'PCへの割当方式',manufacturer:'メーカー',productName:'製品名',version:'バージョン',edition:'エディション / プラン',contractType:'契約区分',purchaseQuantity:'購入数量',purchaseUnit:'購入単位',calculationUnit:'算定単位',contractNumber:'契約 / 注文番号',vendor:'購入先',purchaseDate:'購入日',startDate:'開始日',endDate:'終了日',renewal:'更新',nextRenewalDate:'次回更新日',cancellationDeadline:'解約通知期限',ownerOrganization:'保有組織',environment:'利用可能製品版・環境',evidenceReference:'根拠参照先',unconfirmedNotes:'未確認事項備考',manager:'担当者',department:'部署',recordStatus:'状態',conversionFactor:'換算係数',calculatedLicenses:'保有ライセンス数',verificationStatus:'確認状態',verifiedBy:'確認者',verifiedAt:'確認日時'};
  const enums={contractType:['永続','サブスクリプション','不明'],purchaseUnit:['ライセンス','2コアパック','ユーザー','端末','サーバー','その他'],calculationUnit:['コア','ユーザー','端末','サーバー','その他'],renewal:['','あり','なし','不明','該当なし'],recordStatus:['有効','終了','取消']};
  const clone=value=>JSON.parse(JSON.stringify(value));
  const text=value=>String(value??'').trim();
  const same=(a,b)=>String(a??'')===String(b??'');

  function normalizedInput(current,input){const next={};for(const field of editableFields)next[field]=field==='purchaseQuantity'?Number(input[field]):text(input[field]);next.version=next.version||'不明';next.edition=next.edition||'不明';return {...current,...next};}
  function validateInput(candidate,mode){
    const errors=Logic.validate(candidate,mode==='confirmed'?'confirmed':'draft').slice();
    for(const [field,allowed] of Object.entries(enums))if(!allowed.includes(candidate[field]))errors.push({id:field,message:`${labels[field]}が固定値ではありません。`});
    for(const field of ['purchaseDate','startDate','endDate','nextRenewalDate','cancellationDeadline'])if(candidate[field]&&!Renewal.parseDateOnly(candidate[field]))errors.push({id:field,message:`${labels[field]}が正しい日付ではありません。`});
    return errors;
  }
  function derive(current,input,mode,now){
    const candidate=normalizedInput(current,input);const factor=Logic.factorFor(candidate);candidate.conversionFactor=factor;candidate.calculatedLicenses=factor===null?null:Number(candidate.purchaseQuantity)*factor;
    candidate.verificationStatus=mode==='confirmed'?'確認済み':'要確認';
    const substantive=[...editableFields,'conversionFactor','calculatedLicenses','verificationStatus'].some(field=>!same(current[field],candidate[field]));
    if(mode==='confirmed'&&substantive){candidate.verifiedBy=text(input.verifiedBy)||text(input.manager)||'デモ利用者';candidate.verifiedAt=now;}else if(mode==='confirmed'){candidate.verifiedBy=current.verifiedBy||'';candidate.verifiedAt=current.verifiedAt||'';}else{candidate.verifiedBy='';candidate.verifiedAt='';}
    candidate.managementId=current.managementId;candidate.registeredAt=current.registeredAt||current.updatedAt||now;candidate.updatedAt=now;candidate.registrationMode=current.registrationMode;return candidate;
  }
  function changes(current,candidate){return [...editableFields,'conversionFactor','calculatedLicenses','verificationStatus','verifiedBy','verifiedAt'].filter(field=>!same(current[field],candidate[field])).map(field=>({field,fieldLabel:labels[field]||field,before:String(current[field]??''),after:String(candidate[field]??'')}));}
  function affectedServers(state,current,candidate,today){
    const related=new Set(state.allocations.filter(a=>a.licenseId===current.managementId&&a.status!=='released').map(a=>a.serverId));
    if(!related.size)return [];
    const beforeState=clone(state),afterState=clone(state);afterState.licenses=afterState.licenses.map(item=>item.managementId===current.managementId?candidate:item);
    return state.servers.filter(server=>related.has(server.serverId)).map(server=>{const before=Allocation.metrics(beforeState,server,today),after=Allocation.metrics(afterState,server,today);return {serverId:server.serverId,name:server.name,beforeEffective:before.effectiveAssigned,afterEffective:after.effectiveAssigned,beforeShortfall:before.shortfall,afterShortfall:after.shortfall,eligibilityBefore:Allocation.eligibility(current,server,today),eligibilityAfter:Allocation.eligibility(candidate,server,today)};}).filter(item=>item.beforeEffective!==item.afterEffective||item.beforeShortfall!==item.afterShortfall||item.eligibilityBefore.eligible!==item.eligibilityAfter.eligible);
  }
  function plan(state,licenseId,input,mode='draft',options={}){
    const now=options.now||new Date().toISOString(),today=options.today||Renewal.todayInTokyo(new Date(now));const current=state.licenses.find(item=>item.managementId===licenseId);if(!current)throw new Error('編集対象の保有ライセンスが見つかりません。');
    const candidate=derive(current,input,mode,now),errors=validateInput(candidate,mode);if(errors.length)return {current,candidate,errors,changes:[],affectedServers:[],requiresImpactConfirmation:false,noChange:false};
    const unreleased=Allocation.unreleasedAllocated(state,licenseId),changed=changes(current,candidate),changedNames=new Set(changed.map(item=>item.field));
    const linked=(state.pcs||[]).filter(pc=>pc.software.some(r=>r.licenseId===licenseId));
    if(linked.length){
      const changedIdentity=['pcMode','manufacturer','productName','edition','version','purchaseUnit','calculationUnit','ownerOrganization','contractType'].find(k=>changedNames.has(k));
      if(changedIdentity)errors.push({id:changedIdentity,message:'PCに紐づく契約の製品・単位・保有組織・契約区分・割当方式は変更できません。'});
      if(current.pcMode!=='reference'&&candidate.purchaseQuantity<linked.length)errors.push({id:'purchaseQuantity',message:'割当済みのPC台数（'+linked.length+'）を下回る数量には変更できません。'});
    }
    if(unreleased>0&&meaningFields.some(field=>changedNames.has(field)))errors.push({id:meaningFields.find(field=>changedNames.has(field))||'manufacturer',message:`未解除割当が ${unreleased} あります。製品・版・単位・組織・利用範囲を変える前に割当を解除してください。`});
    if(unreleased>0&&(candidate.calculatedLicenses===null||Number(candidate.calculatedLicenses)<unreleased))errors.push({id:'purchaseQuantity',message:`未解除割当合計 ${unreleased} を下回る保有数へ変更できません。割当を先に解除してください。`});
    const affected=errors.length?[]:affectedServers(state,current,candidate,today);
    const explicitDowngrade=(current.verificationStatus==='確認済み'&&candidate.verificationStatus!=='確認済み')||(current.recordStatus==='有効'&&candidate.recordStatus!=='有効');
    const requiresImpactConfirmation=errors.length===0&&(explicitDowngrade||affected.some(item=>item.beforeEffective>item.afterEffective));
    return {current,candidate,errors,changes:changed,affectedServers:affected,requiresImpactConfirmation,noChange:changed.length===0,unreleasedAllocated:unreleased,today};
  }
  function apply(state,licenseId,input,mode='draft',options={}){
    const result=plan(state,licenseId,input,mode,options);if(result.errors.length){const error=new Error('編集内容を保存できません。');error.code='VALIDATION_ERROR';error.validationErrors=result.errors;throw error;}if(result.requiresImpactConfirmation&&!options.impactConfirmed){const error=new Error('適格性が下がる変更の影響確認が必要です。');error.code='IMPACT_CONFIRMATION_REQUIRED';error.plan=result;throw error;}if(result.noChange)return {...result,saved:false};
    const index=state.licenses.findIndex(item=>item.managementId===licenseId);state.licenses[index]=result.candidate;if(!Array.isArray(state.editHistory))state.editHistory=[];const operation=result.current.verificationStatus!==result.candidate.verificationStatus?'確認状態変更':'ライセンス編集',historyBase=state.editHistory.length;
    result.changes.forEach((change,offset)=>state.editHistory.push({historyId:`EDT-${options.now||result.candidate.updatedAt}-${historyBase+offset+1}`.replace(/[:.]/g,''),licenseId,operation,field:change.field,fieldLabel:change.fieldLabel,before:change.before,after:change.after,changedAt:result.candidate.updatedAt,changedBy:result.candidate.manager||'デモ利用者'}));
    return {...result,saved:true,operation};
  }
  return {editableFields,meaningFields,labels,normalizedInput,validateInput,derive,changes,affectedServers,plan,apply};
});
