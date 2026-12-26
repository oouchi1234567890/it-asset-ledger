(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports) module.exports=api;
  else root.AllocationLogic=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const norm=(value)=>String(value||'').toLowerCase().replace(/\s/g,'');
  const sameSqlProduct=(license)=>['microsoft','マイクロソフト'].includes(norm(license.manufacturer))&&norm(license.productName)==='sqlserver'&&norm(license.version)==='2025'&&['standard','スタンダード'].includes(norm(license.edition));
  function requiredCores(server){return (server.coresPerCpu||[]).reduce((sum,cores)=>sum+Math.max(Number(cores)||0,4),0);}
  function eligibility(license,server,today=new Date().toISOString().slice(0,10)){
    const reasons=[];
    if(!sameSqlProduct(license))reasons.push('対象製品・版が異なります');
    if(license.calculationUnit!=='コア')reasons.push('算定単位がコアではありません');
    if(license.purchaseUnit!=='2コアパック'||license.conversionFactor!==2||license.calculatedLicenses===null)reasons.push('換算が確認済みではありません');
    if(license.ownerOrganization!==server.organization)reasons.push('保有組織が異なります');
    if(!String(license.environment||'').includes('オンプレミス'))reasons.push('利用範囲がオンプレミスと確認できません');
    if(license.verificationStatus!=='確認済み')reasons.push('利用条件が要確認です');
    if(license.recordStatus!=='有効')reasons.push(`台帳状態が${license.recordStatus||'不明'}です`);
    if(license.startDate&&license.startDate>today)reasons.push('利用開始前です');
    if(license.endDate&&license.endDate<today)reasons.push('期限切れです');
    return {eligible:reasons.length===0,reasons};
  }
  function unreleasedAllocated(state,licenseId){return state.allocations.filter(a=>a.licenseId===licenseId&&a.status!=='released').reduce((sum,a)=>sum+Number(a.quantity||0),0);}
  function remainingForLicense(state,license){return Math.max(Number(license.calculatedLicenses||0)-unreleasedAllocated(state,license.managementId),0);}
  function potentiallyRelated(license,server){return sameSqlProduct(license)&&license.ownerOrganization===server.organization;}
  function metrics(state,server,today){
    const required=requiredCores(server);
    const serverAllocations=state.allocations.filter(a=>a.serverId===server.serverId&&a.status!=='released');
    let effectiveAssigned=0;
    serverAllocations.forEach(allocation=>{const license=state.licenses.find(l=>l.managementId===allocation.licenseId);if(license&&eligibility(license,server,today).eligible)effectiveAssigned+=Number(allocation.quantity||0);});
    const applicable=state.licenses.filter(l=>eligibility(l,server,today).eligible);
    const available=applicable.reduce((sum,l)=>sum+remainingForLicense(state,l),0);
    const shortfall=Math.max(required-effectiveAssigned,0);
    const additionalPurchase=Math.max(shortfall-available,0);
    const hasUnconfirmedRelated=state.licenses.some(l=>potentiallyRelated(l,server)&&!eligibility(l,server,today).eligible);
    return {required,effectiveAssigned,shortfall,available,additionalPurchase,hasUnconfirmedRelated};
  }
  function allocationStatus(state,allocation,server,today){
    if(allocation.status==='released')return {code:'released',label:'解除済み'};
    const license=state.licenses.find(l=>l.managementId===allocation.licenseId);
    if(!license)return {code:'invalid',label:'権利不明'};
    const check=eligibility(license,server,today);
    return check.eligible?{code:'effective',label:'有効'}:{code:'invalid',label:`失効・対象外（${check.reasons[0]}）`};
  }
  function validateServer(input){
    const errors=[]; if(!String(input.name||'').trim())errors.push({id:'serverName',message:'サーバー名を入力してください。'});
    const count=Number(input.physicalCpuCount);if(!Number.isInteger(count)||count<1||count>16)errors.push({id:'physicalCpuCount',message:'物理CPU数は1〜16の整数で入力してください。'});
    if(!Array.isArray(input.coresPerCpu)||input.coresPerCpu.length!==count||input.coresPerCpu.some(c=>!Number.isInteger(Number(c))||Number(c)<1))errors.push({id:'cpuCoreFields',message:'各CPUの物理コア数を1以上の整数で入力してください。'});
    return errors;
  }
  function allocate(state,{serverId,licenseId,quantity},today){
    const server=state.servers.find(s=>s.serverId===serverId);const license=state.licenses.find(l=>l.managementId===licenseId);const amount=Number(quantity);
    if(!server)throw new Error('割当先サーバーが見つかりません。');if(!license)throw new Error('保有ライセンスが見つかりません。');
    const check=eligibility(license,server,today);if(!check.eligible)throw new Error(`この権利は充当できません：${check.reasons.join('、')}`);
    if(!Number.isInteger(amount)||amount<1)throw new Error('割当数は1以上の整数で入力してください。');
    const remaining=remainingForLicense(state,license);if(amount>remaining)throw new Error(`割当可能数を超えています。現在の未割当は ${remaining} コアです。`);
    const now=new Date().toISOString();const allocation={allocationId:`ALC-${now.replace(/[-:.TZ]/g,'')}-${Math.random().toString(36).slice(2,7).toUpperCase()}`,serverId,licenseId,quantity:amount,status:'active',createdAt:now,releasedAt:null};state.allocations.push(allocation);return allocation;
  }
  function release(state,allocationId){const item=state.allocations.find(a=>a.allocationId===allocationId);if(!item)throw new Error('割当記録が見つかりません。');if(item.status==='released')throw new Error('この割当はすでに解除済みです。');item.status='released';item.releasedAt=new Date().toISOString();return item;}
  return {sameSqlProduct,requiredCores,eligibility,unreleasedAllocated,remainingForLicense,potentiallyRelated,metrics,allocationStatus,validateServer,allocate,release};
});
