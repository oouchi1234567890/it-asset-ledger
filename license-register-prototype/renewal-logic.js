(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports) module.exports=api;
  else root.RenewalLogic=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const MS_PER_DAY=86400000;
  function parseDateOnly(value){
    const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value||''));if(!match)return null;
    const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);const utc=new Date(Date.UTC(year,month-1,day));
    if(utc.getUTCFullYear()!==year||utc.getUTCMonth()!==month-1||utc.getUTCDate()!==day)return null;
    return {value:`${match[1]}-${match[2]}-${match[3]}`,year,month,day,ordinal:Math.floor(Date.UTC(year,month-1,day)/MS_PER_DAY)};
  }
  function todayInTokyo(now=new Date()){
    const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).reduce((a,p)=>(a[p.type]=p.value,a),{});
    return `${parts.year}-${parts.month}-${parts.day}`;
  }
  function classify(dateValue,todayValue){
    const date=parseDateOnly(dateValue),today=parseDateOnly(todayValue);if(!date||!today)return 'unknown';const days=date.ordinal-today.ordinal;
    if(days<0)return 'overdue';if(days===0)return 'today';if(days<=7)return 'within7';if(days<=30)return 'within30';return 'future';
  }
  const eventDefinitions=[['endDate','利用終了日'],['nextRenewalDate','次回更新日'],['cancellationDeadline','解約通知期限']];
  function extractEvents(licenses,todayValue=todayInTokyo()){
    const events=[];
    for(const license of licenses){
      let datedCount=0;
      for(const [field,label] of eventDefinitions){const raw=String(license[field]||'').trim();if(raw){const parsed=parseDateOnly(raw);events.push({eventId:`${license.managementId}:${field}`,licenseId:license.managementId,field,typeLabel:label,date:parsed?parsed.value:null,rawDate:raw,category:parsed?classify(parsed.value,todayValue):'unknown',product:`${license.productName||''} ${license.version||''} ${license.edition||''}`.trim(),contractType:license.contractType,manager:license.manager||'',renewal:license.renewal||'',invalidDate:!parsed});datedCount++;}}
      if(license.contractType==='サブスクリプション'&&datedCount===0)events.push({eventId:`${license.managementId}:unknown`,licenseId:license.managementId,field:'unknown',typeLabel:'契約日付',date:null,rawDate:'',category:'unknown',product:`${license.productName||''} ${license.version||''} ${license.edition||''}`.trim(),contractType:license.contractType,manager:license.manager||'',renewal:license.renewal||'',invalidDate:false});
    }
    return events.sort((a,b)=>{if(a.date&&b.date)return a.date.localeCompare(b.date)||a.licenseId.localeCompare(b.licenseId)||a.typeLabel.localeCompare(b.typeLabel);if(a.date)return -1;if(b.date)return 1;return a.licenseId.localeCompare(b.licenseId)||a.typeLabel.localeCompare(b.typeLabel);});
  }
  function matchesFilter(event,filter){if(filter==='all')return true;if(filter==='within7')return ['today','within7'].includes(event.category);if(filter==='within30')return ['today','within7','within30'].includes(event.category);return event.category===filter;}
  function summarize(events){const due30=events.filter(e=>['today','within7','within30'].includes(e.category));return {totalEvents:events.length,due30Events:due30.length,due30Contracts:new Set(due30.map(e=>e.licenseId)).size,overdueEvents:events.filter(e=>e.category==='overdue').length,todayEvents:events.filter(e=>e.category==='today').length,unknownEvents:events.filter(e=>e.category==='unknown').length};}
  function validateContractEdit(input){const errors=[];for(const id of ['endDate','nextRenewalDate','cancellationDeadline']){if(input[id]&&!parseDateOnly(input[id]))errors.push({id,message:`${id==='endDate'?'利用終了日':id==='nextRenewalDate'?'次回更新日':'解約通知期限'}が正しい日付ではありません。`});}return errors;}
  const editFields=[['endDate','利用終了日'],['nextRenewalDate','次回更新日'],['renewal','自動更新区分'],['cancellationDeadline','解約通知期限'],['manager','担当者'],['unconfirmedNotes','契約関連備考']];
  function contractChanges(original,input){return editFields.map(([field,label])=>({field,label,before:String(original[field]||''),after:String(input[field]||'')})).filter(change=>change.before!==change.after);}
  function applyContractEdit(state,licenseId,input,changedAt=new Date().toISOString()){
    const errors=validateContractEdit(input);if(errors.length){const error=new Error(errors.map(e=>e.message).join('、'));error.validationErrors=errors;throw error;}
    const license=state.licenses.find(l=>l.managementId===licenseId);if(!license)throw new Error('対象契約が見つかりません。');const changes=contractChanges(license,input);
    for(const change of changes){license[change.field]=change.after;state.contractHistory.push({historyId:`HST-${changedAt.replace(/[-:.TZ]/g,'')}-${state.contractHistory.length+1}`,licenseId,field:change.field,fieldLabel:change.label,before:change.before,after:change.after,changedAt,changedBy:'デモ利用者'});}license.updatedAt=changedAt;return {license,changes};
  }
  return {parseDateOnly,todayInTokyo,classify,extractEvents,matchesFilter,summarize,validateContractEdit,contractChanges,applyContractEdit,eventDefinitions,editFields};
});
