const test=require('node:test');
const assert=require('node:assert/strict');
const Logic=require('./logic');
const Pc=require('./pc-logic');
const Store=require('./storage');
const Data=require('./data-management');
const Edit=require('./license-edit');
const now='2026-07-01T00:00:00.000Z';
function license(mode='reference',id='LIC-1'){
  const user=mode==='reference',unit=user?'ユーザー':'端末';
  return {managementId:id,manufacturer:'Microsoft',productName:user?'Microsoft 365':'Office',edition:'Standard',version:'2024',
    contractType:user?'サブスクリプション':'永続',pcMode:mode,purchaseQuantity:1,calculatedLicenses:1,conversionFactor:1,
    purchaseUnit:unit,calculationUnit:unit,ownerOrganization:'Company',verificationStatus:'確認済み',recordStatus:'有効',
    startDate:'2026-01-01',endDate:user?'2026-12-31':'',purchaseDate:'2026-01-01',environment:'Demo tenant',renewal:'あり',
    evidenceReference:'sample order',manager:'Tester',department:'Test',registeredAt:now,updatedAt:now};
}
const base=(...licenses)=>({...Store.emptyState(),licenses});
const form=(assetCode,software=[],existing=false)=>({date:'2026-07-01',revision:0,existing,
  pc:{assetCode,displayName:'Test machine',ownerOrganization:'Company',environment:'Office'},managerName:'Tester',software});
const entry=(licenseId='',company=false)=>({kind:'Office',name:'Office',licenseId,company});
const store=state=>{
  const map=new Map([[Store.STATE_KEY,JSON.stringify(state)]]);
  return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
};
test('購入だけを保存して後日PCに紐づけても契約は1件のまま、他の資産も変わらない',()=>{
  const original=base(license('reference','LIC-EXISTING'));
  Pc.save(original,form('PC-EXISTING',[entry('LIC-EXISTING',true)]),now);
  const st=store(original);
  const purchase={...license('device','LIC-PURCHASE'),purchaseQuantity:5,calculatedLicenses:5};
  assert.deepEqual(Logic.validate(purchase,'confirmed'),[]);
  Store.mutate(st,draft=>draft.licenses.push(purchase));
  const saved=Store.load(st);
  assert.deepEqual(saved.pcs,original.pcs);
  assert.deepEqual(saved.allocations,original.allocations);
  assert.deepEqual(saved.licenses,[...original.licenses,purchase]);
  assert.equal(Pc.connected(saved,purchase.managementId).length,0);
  const detail=form('PC-NEW');
  Store.mutate(st,draft=>Pc.save(draft,{...detail,revision:saved.revision},now));
  const existing=Store.load(st);
  const request=form('PC-NEW',[entry(purchase.managementId)],true);
  Store.mutate(st,draft=>Pc.save(draft,{...request,revision:existing.revision},now));
  const linked=Store.load(st);
  assert.deepEqual(linked.licenses,saved.licenses);
  assert.deepEqual(Pc.connected(linked,purchase.managementId).map(pc=>pc.assetCode),['PC-NEW']);
  assert.deepEqual(Pc.connected(linked,'LIC-EXISTING'),original.pcs);
  assert.deepEqual(linked.allocations,saved.allocations);
});

test('PC向けの明示設定だけ同一単位を1対1に換算し、不明製品は従来どおり未算定',()=>{
  for(const mode of ['reference','fixed','device']){
    const l=license(mode);assert.equal(Logic.factorFor(l),1);assert.deepEqual(Logic.validate(l,'confirmed'),[]);
    assert.equal(Logic.factorFor({...l,pcMode:''}),null);
    assert.equal(Logic.factorFor({...l,calculationUnit:'コア'}),null);
  }
});
test('会社一括のユーザー契約を複数PCで参照しても保有数・サーバー割当を変更しない',()=>{
  const state=base(license()),before=structuredClone(state.licenses);
  for(const code of ['PC-1','PC-2']){
    const input=form(code,[entry('LIC-1',true)]);input.pc.ownerOrganization='営業部';
    Pc.save(state,input,now);
  }
  assert.equal(Pc.connected(state,'LIC-1').length,2);
  assert.ok(state.pcs.every(p=>p.software[0].mode==='reference'&&p.software[0].company));
  assert.deepEqual(state.licenses,before);assert.deepEqual(state.allocations,[]);
  assert.throws(()=>Pc.save(state,form('PC-1',[entry('LIC-1',true)],true),now));
});
test('端末単位と固定契約は上限を守り失敗時はPCを残さない',()=>{
  for(const mode of ['device','fixed']){
    const state=base(license(mode));
    Pc.save(state,form('PC-1',[entry('LIC-1')]),now);
    assert.throws(()=>Pc.save(state,form('PC-2',[entry(),entry('LIC-1')]),now));
    assert.equal(state.pcs.length,1);assert.equal(state.pcs[0].software[0].mode,mode);
    const edited=Edit.plan(state,'LIC-1',{...state.licenses[0],pcMode:mode==='device'?'fixed':'device'},'confirmed',{now});
    assert.ok(edited.errors.some(e=>e.id==='pcMode'));
  }
});
test('未照合のまま保存し、登録済みPCから後で照合、他のソフトも追加できる',()=>{
  const state=base(license('device'));
  Pc.save(state,form('PC-1',[entry()]),now);
  assert.equal(state.pcs[0].software[0].mode,'pending');
  assert.throws(()=>Pc.save(state,form('PC-1',[entry()],true),now));
  Pc.save(state,form('PC-1',[{...entry('LIC-1'),index:0},{kind:'その他',name:'PDF Tool',licenseId:''}],true),now);
  assert.deepEqual(state.pcs[0].software.map(r=>r.mode),['device','pending']);
  assert.throws(()=>Pc.save(state,form('PC-1',[{...entry('LIC-1'),index:0}],true),now));
});
test('期限・組織・誤った対象・二重登録・他画面更新を検出',()=>{
  for(const patch of [{endDate:'2026-06-30'},{startDate:'2026-07-02'},{verificationStatus:'要確認'},{recordStatus:'終了'},{evidenceReference:''}]){
    assert.throws(()=>Pc.save(base({...license(),...patch}),form('A',[entry('LIC-1')]),now));
  }
  assert.throws(()=>Pc.save(base({...license('device'),ownerOrganization:'Other'}),form('A',[entry('LIC-1')]),now));
  assert.throws(()=>Pc.save(base(license('device')),form('A',[entry('LIC-1',true)]),now));
  const state=base();Pc.save(state,form('PC-A'),now);
  assert.throws(()=>Pc.save(state,form('ｐｃ-a'),now));
  assert.throws(()=>Pc.save(state,{...form('PC-B'),revision:12},now));
});
test('旧状態を読込時に変更せず、通常保存・完全バックアップ・復元にPCと紐づけを保持',()=>{
  const st=store(base(license())),old=st.getItem(Store.STATE_KEY);
  Store.load(st);assert.equal(st.getItem(Store.STATE_KEY),old);
  const state=Store.mutate(st,s=>Pc.save(s,form('PC-A',[entry('LIC-1',true)]),now)).state;
  const backup=Data.parseBackup(Data.backupJson(state));
  assert.deepEqual(backup.state.pcs,state.pcs);
  const modified=Store.mutate(st,s=>{s.licenses.push(license('device','LIC-2'))}).state;
  assert.deepEqual(modified.pcs,state.pcs);
  Data.restore(st,backup,modified.revision);assert.deepEqual(Store.load(st).pcs,state.pcs);
  const broken=structuredClone(backup);broken.state.pcs[0].software[0].licenseId='X';
  assert.throws(()=>Data.parseBackup(JSON.stringify(broken)));
  assert.ok(Data.previewRestore(state,Data.createBackup(base())).warnings.some(w=>w.includes('PC')));
});
