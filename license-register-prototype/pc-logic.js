(function(root,factory){
  const common=typeof module==='object'&&module.exports;
  const api=factory(common?require('./renewal-logic.js'):root.RenewalLogic,common?require('./logic.js'):root.LicenseLogic);
  if(common)module.exports=api;else root.PcLogic=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(Renewal,Logic){
  'use strict';
  const modes={device:'端末単位',fixed:'OEM・端末固定',reference:'ユーザー単位・参照のみ'};
  const kinds=['Office','Windows','その他'];
  const clean=v=>typeof v==='string'?v.trim():'';
  const norm=v=>clean(v).normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
  function check(ok,message){if(!ok)throw new Error(message);}
  function kindOf(l){
    const product=norm(l.productName);
    if(/office|オフィス|(?:microsoft|m)\s*365/.test(product))return 'Office';
    return /windows/.test(product)?'Windows':'その他';
  }
  const rows=state=>state.pcs||[];
  const connected=(state,id)=>rows(state).filter(pc=>pc.software.some(s=>s.licenseId===id));
  function supports(l){
    return !!l&&Object.hasOwn(modes,l.pcMode)&&Logic.factorFor(l)===1&&l.conversionFactor===1&&
      Number.isSafeInteger(l.purchaseQuantity)&&l.purchaseQuantity>0&&l.calculatedLicenses===l.purchaseQuantity;
  }
  function candidates(state,pc,date=Renewal.todayInTokyo()){
    return state.licenses.filter(l=>{
      if(!supports(l)||l.verificationStatus!=='確認済み'||l.recordStatus!=='有効'||!clean(l.evidenceReference)||
        !clean(l.environment)||!clean(l.ownerOrganization)||!l.purchaseDate||l.purchaseDate>date||
        (l.startDate&&l.startDate>date)||(l.endDate&&l.endDate<date)||
        (l.contractType==='サブスクリプション'&&(!l.startDate||!l.endDate))||
        [l.purchaseDate,l.startDate,l.endDate].some(d=>d&&!Renewal.parseDateOnly(d)))return false;
      const linked=connected(state,l.managementId);
      if(linked.some(x=>norm(x.assetCode)===norm(pc.assetCode)))return false;
      return l.pcMode==='reference'||(clean(pc.ownerOrganization)===clean(l.ownerOrganization)&&linked.length<l.calculatedLicenses);
    });
  }
  const allows=(l,r)=>r.company?l.contractType==='サブスクリプション':kindOf(l)===r.kind;
  function validateState(state){
    const counts=new Map(),codes=new Set();
    check(state.pcs===undefined||Array.isArray(state.pcs),'PC一覧の形式が不正です。');
    const validTime=s=>typeof s==='string'&&Number.isFinite(Date.parse(s));
    for(const l of state.licenses){
      if(l.pcMode)check(supports(l),'PC契約の算定単位・数量が不正です。');
    }
    for(const pc of rows(state)){
      check(pc&&['assetCode','displayName','ownerOrganization','environment','managerName'].every(k=>clean(pc[k]))&&
        Array.isArray(pc.software)&&validTime(pc.createdAt)&&validTime(pc.updatedAt),'PCの登録情報が不正です。');
      check(!codes.has(norm(pc.assetCode))&&!state.servers.some(s=>norm(s.serverId)===norm(pc.assetCode)),'資産コードが重複しています。');
      codes.add(norm(pc.assetCode));
      const seen=new Set(),pending=new Set();
      for(const r of pc.software){
        check(r&&kinds.includes(r.kind)&&clean(r.name)&&typeof r.licenseId==='string'&&typeof r.company==='boolean'&&
          clean(r.addedBy)&&validTime(r.addedAt),'PCのソフト情報が不正です。');
        if(!r.licenseId){
          check(!r.company&&r.mode==='pending'&&!pending.has(norm(r.name)),'未照合ソフトが重複しているか入力が不正です。');
          pending.add(norm(r.name));continue;
        }
        const l=state.licenses.find(x=>x.managementId===r.licenseId);
        check(supports(l)&&l.pcMode===r.mode&&allows(l,r)&&validTime(r.matchedAt)&&clean(r.matchedBy),'PCが参照する契約・割当方式を確認してください。');
        check(!seen.has(r.licenseId),'同じ契約を1台のPCに重複して紐づけることはできません。');
        seen.add(r.licenseId);
        if(r.mode!=='reference'){
          const used=(counts.get(r.licenseId)||0)+1;
          check(clean(l.ownerOrganization)===clean(pc.ownerOrganization)&&used<=l.calculatedLicenses,'保有組織または端末の割当可能数を確認してください。');
          counts.set(r.licenseId,used);
        }
      }
    }
  }
  function save(state,input,now=new Date().toISOString()){
    check(input.revision===state.revision,'別の画面で台帳が更新されました。PC画面を開き直してください。');
    const today=Renewal.todayInTokyo(new Date(now));
    check(input.date===today,'日付が変わりました。契約の有効期間を再確認してください。');
    const actor=clean(input.managerName);
    check(actor&&actor.length<=120,'担当者を入力してください。');
    const current=rows(state).find(x=>norm(x.assetCode)===norm(input.pc.assetCode));
    check(input.existing?!!current:!current,input.existing?'登録済みPCを選択してください。':'この資産コードは登録済みです。登録済みPCにソフトを追加してください。');
    const pc=current?{...current,software:current.software.slice()}:{assetCode:clean(input.pc.assetCode),displayName:clean(input.pc.displayName),
      ownerOrganization:clean(input.pc.ownerOrganization),environment:clean(input.pc.environment),createdAt:now,managerName:actor,software:[]};
    check(pc.assetCode&&pc.assetCode.length<=80&&pc.displayName&&pc.ownerOrganization&&pc.environment,'PCの必須項目を入力してください。');
    check(Array.isArray(input.software)&&(!current||input.software.length),'追加するソフトか紐づける契約を選んでください。');
    const options=candidates(state,pc,today);
    for(const item of input.software){
      const name=clean(item.name),licenseId=clean(item.licenseId),company=item.company===true;
      check(name&&name.length<=160&&kinds.includes(item.kind),'ソフト名を160文字以内で入力してください。');
      const l=options.find(x=>x.managementId===licenseId);
      check((!licenseId&&!company)||(l&&allows(l,item)),'この契約は選択できません。状態、期間、空き数、組織を確認してください。');
      const match=l?{mode:l.pcMode,licenseId,matchedBy:actor,matchedAt:now,company}:{mode:'pending',licenseId:'',company:false};
      if(item.index!==undefined){
        const old=pc.software[item.index];
        check(Number.isInteger(item.index)&&old&&!old.licenseId&&l&&name===old.name&&item.kind===old.kind,'未照合ソフトと契約を再確認してください。');
        pc.software[item.index]={...old,...match};
      }else pc.software.push({name,kind:item.kind,addedBy:actor,addedAt:now,...match});
    }
    pc.updatedAt=now;
    const pcs=current?rows(state).map(x=>x===current?pc:x):[pc,...rows(state)];
    validateState({...state,pcs});
    state.pcs=pcs;
    return pc;
  }
  return {modes,kinds,norm,kindOf,connected,candidates,allows,save,validateState};
});
