(function(root,factory){
  const allocation=typeof module==='object'&&module.exports?require('./allocation-logic.js'):root.AllocationLogic;
  const api=factory(allocation);
  if(typeof module==='object'&&module.exports)module.exports=api;else root.SimulationLogic=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(Allocation){
  function validateDraft(input){
    const errors=[];const count=Number(input.physicalCpuCount);
    if(!Number.isInteger(count)||count<1||count>16)errors.push({id:'simulationCpuCount',message:'物理CPU数は1〜16の整数で入力してください。'});
    if(!Array.isArray(input.coresPerCpu)||input.coresPerCpu.length!==count||input.coresPerCpu.some(value=>!Number.isInteger(Number(value))||Number(value)<1||Number(value)>512))errors.push({id:'simulationCoreFields',message:'各CPUの物理コア数は1〜512の整数で入力してください。'});
    return errors;
  }
  function evaluate(state,input,today){
    const errors=validateDraft(input);if(errors.length){const error=new Error(errors.map(e=>e.message).join('、'));error.validationErrors=errors;throw error;}
    const existing=input.mode==='existing'?state.servers.find(server=>server.serverId===input.serverId):null;
    if(input.mode==='existing'&&!existing)throw new Error('比較元サーバーが見つかりません。台帳を再読み込みしてください。');
    const candidate={serverId:existing?existing.serverId:'SIM-UNSAVED',name:existing?existing.name:(input.name||'未保存の新規サーバー'),organization:existing?existing.organization:input.organization,physicalCpuCount:Number(input.physicalCpuCount),coresPerCpu:input.coresPerCpu.map(Number),product:'SQL Server',version:'2025',edition:'Standard',environment:'オンプレミス物理OS'};
    if(!candidate.organization)throw new Error('保有組織を入力してください。');
    const current=existing?Allocation.metrics(state,existing,today):{required:0,effectiveAssigned:0,available:Allocation.metrics(state,candidate,today).available,hasUnconfirmedRelated:Allocation.metrics(state,candidate,today).hasUnconfirmedRelated};
    const proposedRequired=Allocation.requiredCores(candidate);const assigned=existing?current.effectiveAssigned:0;const available=current.available;
    const currentPurchase=Math.max(current.required-current.effectiveAssigned-current.available,0);const proposedShortfall=Math.max(proposedRequired-assigned,0);const proposedPurchase=Math.max(proposedShortfall-available,0);
    return {mode:input.mode,baseServer:existing||null,candidate,current:{required:current.required,effectiveAssigned:current.effectiveAssigned,available:current.available,purchase:currentPurchase,purchasePacks:Math.ceil(currentPurchase/2)},proposed:{required:proposedRequired,effectiveAssigned:assigned,available,shortfall:proposedShortfall,purchase:proposedPurchase,purchasePacks:Math.ceil(proposedPurchase/2)},increase:proposedRequired-current.required,hasUnconfirmedRelated:current.hasUnconfirmedRelated,evaluationDate:today};
  }
  return {validateDraft,evaluate};
});
