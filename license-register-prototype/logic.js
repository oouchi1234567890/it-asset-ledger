(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports) module.exports=api;
  else root.LicenseLogic=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const labels={manufacturer:'メーカー',productName:'製品名',contractType:'契約区分',purchaseQuantity:'購入数量',purchaseUnit:'購入単位',calculationUnit:'算定単位',ownerOrganization:'保有組織',environment:'利用可能製品版・環境',evidenceReference:'根拠参照先'};
  const draftRequired=['manufacturer','productName','contractType','purchaseQuantity','purchaseUnit','calculationUnit','ownerOrganization'];
  const confirmedRequired=[...draftRequired,'environment','evidenceReference'];
  const normalized=(input)=>String(input||'').toLowerCase().replace(/\s/g,'');

  function factorFor(data){
    // Opt in to one purchased unit per PC or user. Existing unclassified holdings keep their original rules.
    if(data.pcMode){
      if(data.purchaseUnit!==data.calculationUnit)return null;
      if(data.pcMode==='reference')return data.contractType==='サブスクリプション'&&data.purchaseUnit==='ユーザー'?1:null;
      if(data.pcMode==='fixed')return data.contractType==='永続'&&data.purchaseUnit==='端末'?1:null;
      if(data.pcMode==='device'&&['永続','サブスクリプション'].includes(data.contractType)&&data.purchaseUnit==='端末')return 1;
      return null;
    }
    const sqlMaker=['microsoft','マイクロソフト'].includes(normalized(data.manufacturer));
    return sqlMaker&&normalized(data.productName)==='sqlserver'&&normalized(data.version)==='2025'&&['standard','スタンダード'].includes(normalized(data.edition))&&data.purchaseUnit==='2コアパック'&&data.calculationUnit==='コア'?2:null;
  }
  function calculate(data){
    const factor=factorFor(data); const quantity=Number(data.purchaseQuantity);
    return factor!==null&&Number.isInteger(quantity)&&quantity>0?quantity*factor:null;
  }
  function validate(data,mode){
    const errors=[]; const required=mode==='confirmed'?confirmedRequired:draftRequired;
    required.forEach(id=>{if(!String(data[id]??'').trim())errors.push({id,message:`${labels[id]}を入力してください。`});});
    const q=Number(data.purchaseQuantity);
    if(String(data.purchaseQuantity??'').trim()&&(!Number.isInteger(q)||q<=0))errors.push({id:'purchaseQuantity',message:'購入数量は1以上の整数で入力してください。'});
    if(data.startDate&&data.endDate&&data.startDate>data.endDate)errors.push({id:'endDate',message:'終了日は開始日以降の日付にしてください。'});
    if(data.pcMode){
      if(factorFor(data)!==1)errors.push({id:'pcMode',message:'契約区分と単位を確認してください。OEMは永続・端末、ユーザー単位はサブスクリプション・ユーザーで登録します。'});
      if(!Number.isSafeInteger(q)||q>1000000000)errors.push({id:'purchaseQuantity',message:'購入数量は10億以下の整数にしてください。'});
      if(mode==='confirmed'){
        if(!data.purchaseDate)errors.push({id:'purchaseDate',message:'PC向け契約の購入日を入力してください。'});
        if(data.contractType==='サブスクリプション'&&(!data.startDate||!data.endDate))errors.push({id:'endDate',message:'サブスクリプションの開始日と終了日を入力してください。'});
      }
    }else if(mode==='confirmed'&&factorFor(data)===null)errors.push({id:'purchaseUnit',message:'確認済みの換算設定がありません。仮登録して換算条件を確認してください。'});
    return errors;
  }
  function generateId(records,now=new Date()){
    const day=now.toISOString().slice(0,10).replaceAll('-','');
    const existing=records.filter(r=>String(r.managementId||'').startsWith(`LIC-${day}-`)).map(r=>Number(r.managementId.split('-').at(-1))||0);
    return `LIC-${day}-${String(Math.max(0,...existing)+1).padStart(3,'0')}`;
  }
  return {factorFor,calculate,validate,generateId};
});
