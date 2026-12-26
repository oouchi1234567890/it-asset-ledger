(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports) module.exports=api;
  else root.AssetStore=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const STATE_KEY='oshin-license-prototype-state-v2';
  const LEGACY_KEY='oshin-license-prototype-v1';
  const BACKUP_KEY='oshin-license-prototype-v1-backup';
  const LOCK_NAME='oshin-license-prototype-write';
  const emptyState=()=>({schemaVersion:3,revision:0,licenses:[],servers:[],allocations:[],contractHistory:[],importHistory:[],editHistory:[],updatedAt:null});
  const clone=(value)=>JSON.parse(JSON.stringify(value));
  function normalize(input){
    const state=input&&typeof input==='object'&&!Array.isArray(input)?input:{};
    return {schemaVersion:3,...(state.pcs===undefined?{}:{pcs:state.pcs}),revision:Number.isInteger(state.revision)?state.revision:0,licenses:Array.isArray(state.licenses)?state.licenses:[],servers:Array.isArray(state.servers)?state.servers:[],allocations:Array.isArray(state.allocations)?state.allocations:[],contractHistory:Array.isArray(state.contractHistory)?state.contractHistory:[],importHistory:Array.isArray(state.importHistory)?state.importHistory:[],editHistory:Array.isArray(state.editHistory)?state.editHistory:[],updatedAt:state.updatedAt||null};
  }
  function load(storage){
    const current=storage.getItem(STATE_KEY);
    if(current){try{return normalize(JSON.parse(current));}catch{/* fall through to recovery */}}
    let licenses=[]; const legacy=storage.getItem(LEGACY_KEY);
    if(legacy){
      try{const parsed=JSON.parse(legacy);if(Array.isArray(parsed))licenses=parsed;}catch{/* retain empty recovery */}
      if(!storage.getItem(BACKUP_KEY))storage.setItem(BACKUP_KEY,legacy);
    }
    const migrated={...emptyState(),licenses,updatedAt:new Date().toISOString()};
    storage.setItem(STATE_KEY,JSON.stringify(migrated));
    return clone(migrated);
  }
  function commit(storage,next,expectedRevision){
    const latest=load(storage);
    if(expectedRevision!==undefined&&latest.revision!==expectedRevision){const error=new Error('保存データが別画面で更新されました。再読み込みしてやり直してください。');error.code='REVISION_CONFLICT';throw error;}
    const normalized=normalize(next); normalized.revision=latest.revision+1; normalized.updatedAt=new Date().toISOString();
    storage.setItem(STATE_KEY,JSON.stringify(normalized)); return clone(normalized);
  }
  function mutate(storage,mutator){const current=load(storage);const draft=clone(current);const result=mutator(draft);return {state:commit(storage,draft,current.revision),result};}
  async function exclusive(storage,mutator){
    const run=()=>mutate(storage,mutator);
    if(typeof navigator!=='undefined'&&navigator.locks&&navigator.locks.request)return navigator.locks.request(LOCK_NAME,{mode:'exclusive'},run);
    return run();
  }
  return {STATE_KEY,LEGACY_KEY,BACKUP_KEY,emptyState,normalize,load,commit,mutate,exclusive};
});
