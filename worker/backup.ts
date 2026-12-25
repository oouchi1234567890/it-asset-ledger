import { Hono, type Context } from 'hono';

type Bindings = { DB: D1Database };
type Variables = { requestId: string };
type BackupContext = Context<{ Bindings: Bindings; Variables: Variables }>;
type Row = Record<string, unknown>;

const FORMAT = 'oshin-it-assets-d1-backup';
const SCHEMA_VERSION = 19;
const ORACLE_DEMAND_PREVIOUS_SCHEMA_VERSION = 18;
const BASIS_PREVIOUS_SCHEMA_VERSION = 17;
const METRIC_PREVIOUS_SCHEMA_VERSION = 16;
const REUSE_PREVIOUS_SCHEMA_VERSION = 15;
const COST_PREVIOUS_SCHEMA_VERSION = 14;
const DEMAND_PREVIOUS_SCHEMA_VERSION = 13;
const USER_ENTITLEMENT_PREVIOUS_SCHEMA_VERSION = 12;
const DEVICE_LOCK_PREVIOUS_SCHEMA_VERSION = 11;
const MANUAL_CONSUMPTION_PREVIOUS_SCHEMA_VERSION = 10;
const ORACLE_CLOUD_PREVIOUS_SCHEMA_VERSION = 9;
const PC_STATUS_PREVIOUS_SCHEMA_VERSION = 8;
const LIFECYCLE_PREVIOUS_SCHEMA_VERSION = 7;
const HARDWARE_PREVIOUS_SCHEMA_VERSION = 6;
const PREVIOUS_SCHEMA_VERSION = 5;
const OLDER_SCHEMA_VERSION = 4;
const EARLIER_SCHEMA_VERSION = 3;
const ANCIENT_SCHEMA_VERSION = 2;
const LEGACY_SCHEMA_VERSION = 1;
const MAX_BYTES = 2_000_000;
const MAX_ROWS_PER_TABLE = 2_000;
const CONFIRMATION = 'ローカル復元を実行';
const EN_CONFIRMATION = 'RUN LOCAL RESTORE';

const tables = {
  licenseHoldings: { table: 'license_holdings', columns: ['id','management_code','idempotency_key','source_contract_number','manufacturer','product_name','product_version','edition_plan','contract_type','purchase_quantity','purchase_unit','conversion_factor','calculated_licenses','calculation_unit','consumption_mode','quantity_normalization_mode','vendor','purchase_date','start_date','end_date','renewal_option','next_renewal_date','cancellation_deadline','owner_organization','allowed_environment','evidence_reference','verification_status','open_questions','verified_by','verified_at','manager_name','department','record_status','created_at','updated_at','version','last_changed_by','oracle_metric','oracle_metric_basis'] },
  servers: { table: 'servers', columns: ['id','management_code','server_name','owner_organization','environment','created_at','updated_at','version','idempotency_key','record_status','asset_code','hardware_kind','is_disposed','disposed_date','disposal_reason','disposed_by','last_changed_by','usage_status','status_effective_date','status_reason','status_changed_by'] },
  serverCpu: { table: 'server_cpu', columns: ['id','server_id','socket_index','physical_cores'] },
  allocations: { table: 'allocations', columns: ['id','license_id','server_id','allocated_quantity','status','created_at','updated_at','version','idempotency_key','released_at','created_by','released_by'] },
  licenseChangeHistory: { table: 'license_change_history', columns: ['id','license_id','operation','changed_fields_json','actor_name','occurred_at'] },
  allocationHistory: { table: 'allocation_history', columns: ['id','allocation_id','operation','snapshot_json','actor_name','occurred_at'] },
  serverChangeHistory: { table: 'server_change_history', columns: ['id','server_id','operation','snapshot_json','actor_name','occurred_at'] },
  importRuns: { table: 'import_runs', columns: ['id','source_type','status','summary_json','created_by','created_at'] },
  awsAccounts: { table: 'aws_accounts', columns: ['id','management_code','display_id','display_name','iam_signin_url','owner_organization','environment','notes','record_status','manager_name','idempotency_key','created_at','updated_at','version'] },
  awsResources: { table: 'aws_resources', columns: ['id','management_code','account_id','service','resource_type','resource_name','provider_resource_id','arn','region','availability_zone','lifecycle_state','owner_organization','environment','tags_json','attributes_json','vcpu_count','start_date','retirement_date','verified_date','verification_status','evidence_reference','notes','record_status','manager_name','idempotency_key','created_at','updated_at','version'] },
  awsResourceRelations: { table: 'aws_resource_relations', columns: ['id','from_resource_id','to_resource_id','relation_type','notes','created_by','created_at','idempotency_key'] },
  awsCommitments: { table: 'aws_commitments', columns: ['id','management_code','account_id','commitment_type','display_name','quantity','quantity_unit','region','availability_zone','operating_system','tenancy','offering_class','payment_option','savings_plan_kind','instance_family','hourly_commitment_usd','term_years','cost_currency','cost_tax_basis','upfront_amount','remaining_contract_amount','upfront_charge_date','upfront_payment_due_date','upfront_payment_status','upfront_paid_date','upfront_invoice_reference','start_date','end_date','review_date','evidence_reference','verification_status','notes','record_status','manager_name','idempotency_key','created_at','updated_at','version'] },
  awsCommitmentResourceLinks: { table: 'aws_commitment_resource_links', columns: ['id','commitment_id','resource_id','link_status','notes','created_by','created_at','idempotency_key'] },
  awsPriceLines: { table: 'aws_price_lines', columns: ['id','account_id','resource_id','commitment_id','description','quantity','unit','unit_price','currency','price_url','verified_date','period_label','notes','created_by','created_at','idempotency_key','tax_basis','assumption_text','price_region'] },
  awsResourceChangeHistory: { table: 'aws_resource_change_history', columns: ['id','resource_id','operation','snapshot_json','actor_name','occurred_at'] },
  awsCommitmentChangeHistory: { table: 'aws_commitment_change_history', columns: ['id','commitment_id','operation','snapshot_json','actor_name','occurred_at'] },
  microsoftProfiles: { table: 'microsoft_license_profiles', columns: ['id','license_id','product_category','product_family','license_model','assignment_scope','microsoft_365_plan','transfer_restriction','software_assurance','virtualization_rights','requirement_quantity','requirement_unit','requirement_status','cal_dependency','dependency_notes','condition_notes','manager_name','idempotency_key','created_at','updated_at','version'] },
  azureArcSqlRecords: { table: 'azure_arc_sql_records', columns: ['id','display_name','resource_kind','tenant_reference','subscription_reference','resource_group','azure_resource_reference','target_server_name','edition','deployment_scope','arc_license_type','entitlement_basis','linked_license_id','sa_start_date','sa_end_date','activation_state','billing_quantity','billing_unit','unit_price','currency','estimated_hours','estimate_amount','estimate_conditions','evidence_reference','verification_status','notes','manager_name','idempotency_key','created_at','updated_at','version'] },
  hardwareLicenseLinks: { table: 'hardware_license_links', columns: ['id','hardware_id','license_id','relation_type','allocated_quantity','acquisition_type','transfer_condition','status','notes','retirement_reason','retired_at','created_by','released_by','idempotency_key','created_at','updated_at','version'] },
  hardwareChangeHistory: { table: 'hardware_change_history', columns: ['id','hardware_id','operation','snapshot_json','actor_name','occurred_at'] },
  hardwareLicenseLinkHistory: { table: 'hardware_license_link_history', columns: ['id','link_id','operation','snapshot_json','actor_name','occurred_at'] },
  assetLifecycleEvents: { table: 'asset_lifecycle_events', columns: ['id','entity_type','entity_id','lifecycle_status','effective_date','reason','actor_name','idempotency_key','created_at','event_type','previous_status','next_status','corrected_event_id'] },
  oracleCloudSubscriptions: { table: 'oracle_cloud_subscriptions', columns: ['id','management_code','subscription_reference','display_name','service_category','contract_model','license_model','subscription_status','start_date','end_date','commitment_period','billing_frequency','renewal_method','next_payment_due_date','contract_currency','contract_total','muc_primary_reference','on_prem_license_reference','evidence_reference','verification_status','notes','manager_name','idempotency_key','created_at','updated_at','version'] },
  oracleCloudUsageLines: { table: 'oracle_cloud_usage_lines', columns: ['id','subscription_id','line_name','service_name','usage_quantity','usage_unit','unit_price','currency','tax_basis','price_region','period_label','price_url','price_checked_date','assumption_text','evidence_reference','notes','created_by','idempotency_key','created_at'] },
  manualConsumptionAllocations: { table: 'manual_consumption_allocations', columns: ['id','license_id','hardware_id','allocated_quantity','status','effective_date','ended_date','end_reason','notes','created_by','ended_by','idempotency_key','end_idempotency_key','created_at','updated_at','version'] },
  manualConsumptionHistory: { table: 'manual_consumption_history', columns: ['id','allocation_id','operation','snapshot_json','actor_name','occurred_at'] },
  licenseDeviceBindings: { table: 'license_device_bindings', columns: ['id','license_id','hardware_id','bound_quantity','fixed_reason','first_source_type','first_source_id','created_by','created_at','updated_at','version'] },
  licenseDeviceBindingHistory: { table: 'license_device_binding_history', columns: ['id','binding_id','operation','snapshot_json','actor_name','occurred_at'] },
  licenseDemands: { table: 'license_demands', columns: ['id','management_code','demand_name','manufacturer','product_name','product_version','edition_plan','owner_organization','allowed_environment','calculation_unit','required_quantity','start_date','end_date','evidence_reference','verification_status','notes','manager_name','record_status','idempotency_key','created_at','updated_at','version','oracle_metric','oracle_metric_basis'] },
  licenseDemandHistory: { table: 'license_demand_history', columns: ['id','demand_id','operation','snapshot_json','actor_name','occurred_at'] },
  licenseCostTerms: { table: 'license_cost_terms', columns: ['id','management_code','manufacturer','product_name','product_version','edition_plan','owner_organization','allowed_environment','calculation_unit','currency','price_unit','pack_size','minimum_purchase_quantity','initial_price_ex_tax','recurring_price_ex_tax','recurring_period','tax_rate_bps','valid_from','valid_to','source_type','evidence_reference','verification_status','notes','manager_name','record_status','idempotency_key','created_at','updated_at','version'] },
  licenseContractConstraints: { table: 'license_contract_constraints', columns: ['id','cost_term_id','reduction_timing','earliest_reduction_date','cancellation_deadline','minimum_retained_quantity','complex_pricing','prepaid_through_date','early_termination_fee_ex_tax','verification_status','notes','created_at','updated_at','version'] },
  licensePaymentEvents: { table: 'license_payment_events', columns: ['id','cost_term_id','event_type','payment_date','coverage_start','coverage_end','amount_ex_tax','tax_rate_bps','evidence_reference','notes','created_by','idempotency_key','created_at'] },
  licenseCostHistory: { table: 'license_cost_history', columns: ['id','cost_term_id','operation','snapshot_json','actor_name','occurred_at'] },
  licenseReuseAssessments: { table: 'license_reuse_assessments', columns: ['id','management_code','license_id','assessed_quantity','decision','destination_scope','release_requirement','concurrent_limit','waiting_period_days','earliest_reuse_date','evidence_reference','evidence_valid_from','evidence_valid_to','verification_status','notes','manager_name','record_status','idempotency_key','created_at','updated_at','version'] },
  licenseReuseAssessmentHistory: { table: 'license_reuse_assessment_history', columns: ['id','assessment_id','operation','snapshot_json','actor_name','occurred_at'] },
} as const;
const legacyKeys = ['licenseHoldings','servers','serverCpu','allocations','licenseChangeHistory','allocationHistory','serverChangeHistory','importRuns'] as const;

type DataKey = keyof typeof tables;
type BackupData = { [K in DataKey]: Row[] };
interface BackupDocument {
  format: typeof FORMAT;
  schemaVersion: typeof SCHEMA_VERSION;
  createdAt: string;
  source: 'local-d1';
  dataRevision: number;
  checksum: string;
  data: BackupData;
}

function apiError(c: BackupContext, status: number, code: string, message: string, fields?: Record<string, string>) {
  return c.json({ error: { code, message, ...(fields ? { fields } : {}) }, requestId: c.get('requestId') }, status as 400);
}

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function checksumSource(data: Record<string, Row[]>, schemaVersion = SCHEMA_VERSION): string {
  return JSON.stringify({ format: FORMAT, schemaVersion, data });
}

async function readBackup(db: D1Database): Promise<BackupDocument> {
  const definitions = Object.entries(tables) as [DataKey, (typeof tables)[DataKey]][];
  const [stateResult, ...tableResults] = await db.batch([
    db.prepare('SELECT data_revision FROM system_state WHERE id=1'),
    ...definitions.map(([, definition]) => db.prepare(`SELECT ${definition.columns.join(',')} FROM ${definition.table} ORDER BY ${definition.columns[0]}`)),
  ]);
  const data = {} as BackupData;
  definitions.forEach(([key], index) => { data[key] = tableResults[index].results as Row[]; });
  const revision = Number((stateResult.results[0] as Row | undefined)?.data_revision ?? 1);
  return {
    format: FORMAT, schemaVersion: SCHEMA_VERSION, createdAt: new Date().toISOString(), source: 'local-d1',
    dataRevision: revision, checksum: await sha256(checksumSource(data)), data,
  };
}

const isText = (value: unknown) => typeof value === 'string' && value.length > 0;
const isNullableText = (value: unknown) => value === null || typeof value === 'string';
const isPositiveInt = (value: unknown) => Number.isSafeInteger(value) && Number(value) > 0;
const dateFields = ['purchase_date','start_date','end_date','next_renewal_date','cancellation_deadline'] as const;
function isDateOnly(value: unknown): boolean {
  if (value === null) return true;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}
function isTimestamp(value: unknown): boolean { return typeof value === 'string' && Number.isFinite(Date.parse(value)); }
function parsesJson(value: unknown): boolean { if (typeof value !== 'string') return false; try { JSON.parse(value); return true; } catch { return false; } }
function addError(errors: string[], path: string, message: string) { if (errors.length < 100) errors.push(`${path}: ${message}`); }

function reconstructDeviceBindings(data: Record<string,Row[]>): {bindings:Row[];history:Row[];errors:string[]} {
  const errors:string[]=[],byKey=new Map<string,{licenseId:string;hardwareId:string;quantity:number;reason:string;sourceType:string;sourceId:string;actor:string;at:string}>();
  const add=(licenseId:string,hardwareId:string,quantity:number,reason:string,sourceType:string,sourceId:string,actor:string,at:string)=>{const key=`${licenseId}\u0000${hardwareId}`,old=byKey.get(key);if(!Number.isSafeInteger(quantity)||quantity<=0){errors.push(`deviceBinding:${licenseId}:${hardwareId}: Positive integer quantity required.`);return}if(!old||quantity>old.quantity)byKey.set(key,{licenseId,hardwareId,quantity,reason,sourceType,sourceId,actor,at})};
  for(const row of data.hardwareLicenseLinks??[]){const fixed=['oem','preinstalled'].includes(String(row.acquisition_type))||row.transfer_condition==='prohibited';if(!fixed)continue;if(row.relation_type!=='consumption'){errors.push(`hardwareLicenseLink:${row.id}: Fixed OEM/preinstalled reference needs manual review before restore.`);continue}add(String(row.license_id),String(row.hardware_id),Number(row.allocated_quantity),row.acquisition_type==='oem'?'oem':row.acquisition_type==='preinstalled'?'preinstalled':'transfer_prohibited','hardware_link',String(row.id),String(row.created_by),String(row.created_at));}
  const oemLicenses=new Set((data.microsoftProfiles??[]).filter(row=>row.transfer_restriction==='oem_bound').map(row=>String(row.license_id)));
  for(const row of data.manualConsumptionAllocations??[])if(oemLicenses.has(String(row.license_id)))add(String(row.license_id),String(row.hardware_id),Number(row.allocated_quantity),'oem_bound_profile','manual_consumption',String(row.id),String(row.created_by),String(row.created_at));
  const holdings=new Map((data.licenseHoldings??[]).map(row=>[String(row.id),row]));for(const licenseId of new Set([...byKey.values()].map(row=>row.licenseId))){const holding=holdings.get(licenseId),sum=[...byKey.values()].filter(row=>row.licenseId===licenseId).reduce((n,row)=>n+row.quantity,0);if(!holding||holding.calculated_licenses===null||holding.calculation_unit!=='device'||sum>Number(holding.calculated_licenses))errors.push(`deviceBinding:${licenseId}: Historical fixed-device quantities conflict with the holding; manual review required.`)}
  const bindings=[...byKey.values()].map((row,index)=>({id:`legacy-device-binding-${index+1}`,license_id:row.licenseId,hardware_id:row.hardwareId,bound_quantity:row.quantity,fixed_reason:row.reason,first_source_type:row.sourceType,first_source_id:row.sourceId,created_by:row.actor,created_at:row.at,updated_at:row.at,version:1}));
  const history=bindings.map((row,index)=>({id:`legacy-device-binding-history-${index+1}`,binding_id:row.id,operation:'bind',snapshot_json:JSON.stringify({licenseId:row.license_id,hardwareId:row.hardware_id,boundQuantity:row.bound_quantity,fixedReason:row.fixed_reason,sourceType:row.first_source_type,sourceId:row.first_source_id,version:1}),actor_name:row.created_by,occurred_at:row.created_at}));return{bindings,history,errors};
}

async function validateBackupV2Document(value: unknown): Promise<{ document?: BackupDocument; errors: string[] }> {
  const errors: string[] = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { errors: ['root: JSONオブジェクトではありません。'] };
  const doc = value as Partial<BackupDocument> & Row;
  const rootKeys = ['format','schemaVersion','createdAt','source','dataRevision','checksum','data'];
  const unknownRoot = Object.keys(doc).filter((key) => !rootKeys.includes(key));
  if (unknownRoot.length) addError(errors, 'root', `未知の項目があります: ${unknownRoot.join(', ')}`);
  if (doc.format !== FORMAT) addError(errors, 'format', 'DB版バックアップ形式ではありません。旧試作形式は自動移行しません。');
  if (doc.schemaVersion !== SCHEMA_VERSION) addError(errors, 'schemaVersion', `対応版は${SCHEMA_VERSION}です。`);
  if (!isTimestamp(doc.createdAt)) addError(errors, 'createdAt', '正しいISO日時ではありません。');
  if (doc.source !== 'local-d1') addError(errors, 'source', 'local-d1ではありません。');
  if (!isPositiveInt(doc.dataRevision)) addError(errors, 'dataRevision', '1以上の整数ではありません。');
  if (!isText(doc.checksum) || !/^[0-9a-f]{64}$/.test(String(doc.checksum))) addError(errors, 'checksum', 'SHA-256形式ではありません。');
  if (!doc.data || typeof doc.data !== 'object' || Array.isArray(doc.data)) return { errors: [...errors, 'data: オブジェクトではありません。'] };
  const data = doc.data as BackupData;
  const expectedKeys = Object.keys(tables);
  const unknownTables = Object.keys(data).filter((key) => !expectedKeys.includes(key));
  if (unknownTables.length) addError(errors, 'data', `未知のテーブルがあります: ${unknownTables.join(', ')}`);
  for (const [key, definition] of Object.entries(tables) as [DataKey, (typeof tables)[DataKey]][]) {
    const rows = data[key];
    if (!Array.isArray(rows)) { addError(errors, `data.${key}`, '配列ではありません。'); continue; }
    if (rows.length > MAX_ROWS_PER_TABLE) addError(errors, `data.${key}`, `${MAX_ROWS_PER_TABLE}件を超えています。`);
    const ids = new Set<string>();
    rows.forEach((row, index) => {
      const path = `data.${key}[${index}]`;
      if (!row || typeof row !== 'object' || Array.isArray(row)) { addError(errors, path, 'オブジェクトではありません。'); return; }
      const keys = Object.keys(row).sort(), columns = [...definition.columns].sort();
      if (keys.join('|') !== columns.join('|')) addError(errors, path, '項目構成がスキーマと一致しません。');
      if (!isText(row.id)) addError(errors, `${path}.id`, 'IDがありません。');
      else if (ids.has(String(row.id))) addError(errors, `${path}.id`, '同一テーブル内で重複しています。'); else ids.add(String(row.id));
    });
  }
  if (errors.length) return { errors };

  const licenses = data.licenseHoldings, servers = data.servers, cpus = data.serverCpu, allocations = data.allocations;
  const licenseIds = new Set(licenses.map((row) => String(row.id))), serverIds = new Set(servers.map((row) => String(row.id))), allocationIds = new Set(allocations.map((row) => String(row.id)));
  const uniqueValues = (rows: Row[], field: string, path: string) => {
    const seen = new Set<string>(); rows.forEach((row, index) => { const value = row[field]; if (value === null) return; const key = String(value); if (!key || seen.has(key)) addError(errors, `${path}[${index}].${field}`, '空または重複しています。'); else seen.add(key); });
  };
  uniqueValues(licenses, 'management_code', 'data.licenseHoldings'); uniqueValues(licenses, 'idempotency_key', 'data.licenseHoldings');
  uniqueValues(servers, 'management_code', 'data.servers'); uniqueValues(servers, 'idempotency_key', 'data.servers'); uniqueValues(allocations, 'idempotency_key', 'data.allocations');
  licenses.forEach((row, index) => {
    const path = `data.licenseHoldings[${index}]`;
    if (!isText(row.manufacturer) || !isText(row.product_name) || !isText(row.owner_organization) || !isText(row.manager_name) || !isText(row.department)) addError(errors, path, '必須文字列が不足しています。');
    if (!['perpetual','subscription','unknown'].includes(String(row.contract_type))) addError(errors, `${path}.contract_type`, '固定値が不正です。');
    if (!['2core_pack','license','user','device','server','other'].includes(String(row.purchase_unit))) addError(errors, `${path}.purchase_unit`, '固定値が不正です。');
    if (!['core','user','device','server','other'].includes(String(row.calculation_unit))) addError(errors, `${path}.calculation_unit`, '固定値が不正です。');
    if (!['needs_review','confirmed'].includes(String(row.verification_status)) || !['active','ended','cancelled'].includes(String(row.record_status))) addError(errors, path, '状態が不正です。');
    if (!isPositiveInt(row.purchase_quantity) || !isPositiveInt(row.version)) addError(errors, path, '数量またはversionが不正です。');
    const factor = row.conversion_factor, calculated = row.calculated_licenses;
    if (!((factor === null && calculated === null) || (isPositiveInt(factor) && calculated === Number(row.purchase_quantity) * Number(factor)))) addError(errors, path, '換算係数と保有数が整合しません。');
    dateFields.forEach((field) => { if (!isDateOnly(row[field])) addError(errors, `${path}.${field}`, '日付が不正です。'); });
    if (row.start_date && row.end_date && String(row.end_date) < String(row.start_date)) addError(errors, `${path}.end_date`, '開始日より前です。');
    if (!isTimestamp(row.created_at) || !isTimestamp(row.updated_at)) addError(errors, path, '登録更新日時が不正です。');
  });
  servers.forEach((row, index) => { const path=`data.servers[${index}]`; if (!isText(row.server_name)||!isText(row.asset_code)||!['server','pc'].includes(String(row.hardware_kind))||!isText(row.owner_organization)||!isText(row.environment)||!isPositiveInt(row.version)||!['active','ended','cancelled'].includes(String(row.record_status))||![0,1].includes(Number(row.is_disposed))||!['in_use','returned','disposed'].includes(String(row.usage_status))||!isTimestamp(row.created_at)||!isTimestamp(row.updated_at)) addError(errors,path,'機器資産項目が不正です。');if(Number(row.is_disposed)===1&&(!isDateOnly(row.disposed_date)||row.disposed_date===null||!isText(row.disposal_reason)||row.record_status!=='ended'||row.usage_status!=='disposed'))addError(errors,path,'論理廃棄の状態・日付・理由が不正です。');if(Number(row.is_disposed)===0&&(row.disposed_date!==null||row.disposal_reason!==null||row.disposed_by!==null||row.usage_status==='disposed'))addError(errors,path,'未廃棄機器に廃棄情報があります。');if(row.usage_status==='returned'&&(row.hardware_kind!=='pc'||!isDateOnly(row.status_effective_date)||row.status_effective_date===null||!isText(row.status_reason)||!isText(row.status_changed_by)))addError(errors,path,'PC返却状態の変更日・理由・担当者が不正です。'); });
  licenses.forEach((row,index)=>{
    const path=`data.licenseHoldings[${index}]`;
    if(!['none','manual_hardware'].includes(String(row.consumption_mode)))addError(errors,`${path}.consumption_mode`,'Consumption mode is invalid.');
    if(!['product_rule','user_entitlement_1to1'].includes(String(row.quantity_normalization_mode)))addError(errors,`${path}.quantity_normalization_mode`,'Quantity normalization mode is invalid.');
    if(row.quantity_normalization_mode==='user_entitlement_1to1'&&(row.purchase_unit!=='user'||row.calculation_unit!=='user'||row.consumption_mode==='manual_hardware'||Number(row.conversion_factor)!==1))addError(errors,path,'User entitlement 1:1 fields are inconsistent.');
    const metric=row.oracle_metric,basis=row.oracle_metric_basis;
    if(metric!==null&&!['processor','nup'].includes(String(metric)))addError(errors,`${path}.oracle_metric`,'Oracle metric is invalid.');
    if(basis!==null&&!['demo_fixture','contract_recorded'].includes(String(basis)))addError(errors,`${path}.oracle_metric_basis`,'Oracle metric basis is invalid.');
    if((metric===null)!==(basis===null))addError(errors,path,'Oracle metric and basis must both be recorded or both unknown.');
    if(basis!==null){
      if(String(row.manufacturer).trim().toLowerCase()!=='oracle'||row.purchase_unit!=='license'||row.calculation_unit!=='other'||row.consumption_mode!=='none'||row.quantity_normalization_mode!=='product_rule'||Number(row.conversion_factor)!==1)addError(errors,path,'Oracle metric fields are inconsistent.');
      const demoEvidence=/DEMO|デモ|架空/i.test(String(row.evidence_reference??''));
      const demoNumber=/DEMO|デモ|架空/i.test(String(row.source_contract_number??''));
      if(basis==='demo_fixture'&&!demoEvidence)addError(errors,path,'Oracle DEMO basis requires a DEMO evidence reference.');
      if(basis==='contract_recorded'&&(demoEvidence||demoNumber))addError(errors,path,'Oracle contract evidence cannot be DEMO evidence.');
      if(basis==='contract_recorded'&&row.verification_status==='confirmed'&&(!String(row.evidence_reference??'').trim()||!String(row.edition_plan??'').trim()||!row.start_date||(row.contract_type==='subscription'&&!row.end_date)||row.contract_type==='unknown'))addError(errors,path,'Confirmed Oracle contract-recorded fields are incomplete.');
    }
  });
  const manualAllocationIds=new Set(data.manualConsumptionAllocations.map(row=>String(row.id)));
  data.manualConsumptionAllocations.forEach((row,index)=>{const path=`data.manualConsumptionAllocations[${index}]`;if(!licenseIds.has(String(row.license_id)))addError(errors,`${path}.license_id`,'Referenced holding is missing.');if(!serverIds.has(String(row.hardware_id)))addError(errors,`${path}.hardware_id`,'Referenced hardware is missing.');if(!isPositiveInt(row.allocated_quantity)||!isPositiveInt(row.version)||!['active','released','retired'].includes(String(row.status))||!isDateOnly(row.effective_date)||row.effective_date===null||!isTimestamp(row.created_at)||!isTimestamp(row.updated_at))addError(errors,path,'Manual consumption fields are invalid.');if(row.status==='active'&&(row.ended_date!==null||row.end_reason!==null||row.ended_by!==null||row.end_idempotency_key!==null))addError(errors,path,'Active manual consumption has end fields.');if(row.status!=='active'&&(!isDateOnly(row.ended_date)||row.ended_date===null||!isText(row.end_reason)||!isText(row.ended_by)))addError(errors,path,'Ended manual consumption lacks end fields.');});
  data.manualConsumptionHistory.forEach((row,index)=>{const path=`data.manualConsumptionHistory[${index}]`;if(!manualAllocationIds.has(String(row.allocation_id)))addError(errors,`${path}.allocation_id`,'Referenced manual allocation is missing.');if(!['allocate','release','retire'].includes(String(row.operation))||!parsesJson(row.snapshot_json)||!isTimestamp(row.occurred_at))addError(errors,path,'Manual consumption history is invalid.');});
  const bindingIds=new Set(data.licenseDeviceBindings.map(row=>String(row.id))),bindingKeys=new Set<string>();
  data.licenseDeviceBindings.forEach((row,index)=>{const path=`data.licenseDeviceBindings[${index}]`,key=`${row.license_id}:${row.hardware_id}`;if(!licenseIds.has(String(row.license_id)))addError(errors,`${path}.license_id`,'Referenced holding is missing.');if(!serverIds.has(String(row.hardware_id)))addError(errors,`${path}.hardware_id`,'Referenced hardware is missing.');if(bindingKeys.has(key))addError(errors,path,'Duplicate holding and hardware binding.');bindingKeys.add(key);if(!isPositiveInt(row.bound_quantity)||!isPositiveInt(row.version)||!['oem','preinstalled','transfer_prohibited','oem_bound_profile'].includes(String(row.fixed_reason))||!['hardware_link','manual_consumption'].includes(String(row.first_source_type))||!isTimestamp(row.created_at)||!isTimestamp(row.updated_at))addError(errors,path,'Device binding fields are invalid.');});
  data.licenseDeviceBindingHistory.forEach((row,index)=>{const path=`data.licenseDeviceBindingHistory[${index}]`;if(!bindingIds.has(String(row.binding_id)))addError(errors,`${path}.binding_id`,'Referenced device binding is missing.');if(!['bind','expand'].includes(String(row.operation))||!parsesJson(row.snapshot_json)||!isTimestamp(row.occurred_at))addError(errors,path,'Device binding history is invalid.');});
  const demandIds=new Set(data.licenseDemands.map(row=>String(row.id)));uniqueValues(data.licenseDemands,'management_code','data.licenseDemands');uniqueValues(data.licenseDemands,'idempotency_key','data.licenseDemands');
  data.licenseDemands.forEach((row,index)=>{const path=`data.licenseDemands[${index}]`;if(!isText(row.demand_name)||!isText(row.manufacturer)||!isText(row.product_name)||!isText(row.owner_organization)||!['core','user','device','server','other'].includes(String(row.calculation_unit))||!['needs_review','confirmed'].includes(String(row.verification_status))||!['active','ended','cancelled'].includes(String(row.record_status))||!isText(row.manager_name)||!isPositiveInt(row.version)||!isTimestamp(row.created_at)||!isTimestamp(row.updated_at))addError(errors,path,'Demand fields are invalid.');if(row.required_quantity!==null&&(!Number.isSafeInteger(row.required_quantity)||Number(row.required_quantity)<0))addError(errors,`${path}.required_quantity`,'Demand quantity must be zero or a positive integer.');if(!isDateOnly(row.start_date)||!isDateOnly(row.end_date)||row.start_date&&row.end_date&&String(row.end_date)<String(row.start_date))addError(errors,path,'Demand dates are invalid.');if(row.verification_status==='confirmed'&&(row.required_quantity===null||row.start_date===null||row.end_date===null||!isText(row.allowed_environment)||!isText(row.evidence_reference)))addError(errors,path,'Confirmed demand requires quantity, period, environment, and evidence.');});
  data.licenseDemands.forEach((row,index)=>{const path=`data.licenseDemands[${index}]`,metric=row.oracle_metric,basis=row.oracle_metric_basis,isOracle=String(row.manufacturer).trim().toLowerCase()==='oracle',demoEvidence=/DEMO|デモ|架空/i.test(String(row.evidence_reference??''));if(metric!==null&&!['processor','nup'].includes(String(metric)))addError(errors,`${path}.oracle_metric`,'Oracle demand metric is invalid.');if(basis!==null&&!['demo_fixture','contract_recorded'].includes(String(basis)))addError(errors,`${path}.oracle_metric_basis`,'Oracle demand basis is invalid.');if((metric===null)!==(basis===null))addError(errors,path,'Oracle demand metric and basis must be paired.');if(metric!==null&&(!isOracle||row.calculation_unit!=='other'))addError(errors,path,'Oracle demand metric requires Oracle and other unit.');if(isOracle&&row.verification_status==='confirmed'&&(metric===null||basis===null||!isText(row.product_version)||!isText(row.edition_plan)))addError(errors,path,'Confirmed Oracle demand requires metric, basis, version, and edition.');if(basis==='demo_fixture'&&!demoEvidence)addError(errors,path,'DEMO demand requires explicit DEMO evidence.');if(basis==='contract_recorded'&&demoEvidence)addError(errors,path,'Contract basis cannot use DEMO evidence.');});
  data.licenseDemandHistory.forEach((row,index)=>{const path=`data.licenseDemandHistory[${index}]`;if(!demandIds.has(String(row.demand_id)))addError(errors,`${path}.demand_id`,'Referenced demand is missing.');if(!['create','update'].includes(String(row.operation))||!parsesJson(row.snapshot_json)||!isText(row.actor_name)||!isTimestamp(row.occurred_at))addError(errors,path,'Demand history is invalid.');});
  const reuseIds=new Set(data.licenseReuseAssessments.map(row=>String(row.id)));
  uniqueValues(data.licenseReuseAssessments,'management_code','data.licenseReuseAssessments');
  uniqueValues(data.licenseReuseAssessments,'license_id','data.licenseReuseAssessments');
  uniqueValues(data.licenseReuseAssessments,'idempotency_key','data.licenseReuseAssessments');
  data.licenseReuseAssessments.forEach((row,index)=>{const path=`data.licenseReuseAssessments[${index}]`,license=licenses.find(value=>value.id===row.license_id);if(!license)addError(errors,`${path}.license_id`,'Referenced holding is missing.');if(!isPositiveInt(row.assessed_quantity)||!isPositiveInt(row.version)||!['allowed','prohibited','conditional','unknown'].includes(String(row.decision))||row.destination_scope!=='same_pool'||!['release_required','concurrent_allowed','concurrent_limited','unknown'].includes(String(row.release_requirement))||!['needs_review','confirmed'].includes(String(row.verification_status))||!['active','ended','cancelled'].includes(String(row.record_status))||!isText(row.manager_name)||!isTimestamp(row.created_at)||!isTimestamp(row.updated_at))addError(errors,path,'Reuse assessment fields are invalid.');if(license&&(!['device','server'].includes(String(license.calculation_unit))||license.calculated_licenses===null||Number(row.assessed_quantity)>Number(license.calculated_licenses)))addError(errors,path,'Assessed quantity exceeds an eligible holding.');for(const field of['earliest_reuse_date','evidence_valid_from','evidence_valid_to'])if(!isDateOnly(row[field]))addError(errors,`${path}.${field}`,'Date is invalid.');if(row.evidence_valid_from&&row.evidence_valid_to&&String(row.evidence_valid_to)<String(row.evidence_valid_from))addError(errors,path,'Evidence period is invalid.');if(row.waiting_period_days!==null&&(!Number.isSafeInteger(row.waiting_period_days)||Number(row.waiting_period_days)<0))addError(errors,path,'Waiting days are invalid.');if((row.release_requirement==='concurrent_limited'&&!isPositiveInt(row.concurrent_limit))||(row.release_requirement!=='concurrent_limited'&&row.concurrent_limit!==null))addError(errors,path,'Concurrent limit is invalid.');if(row.verification_status==='confirmed'&&(row.decision==='unknown'||!isText(row.evidence_reference)||row.evidence_valid_from===null||row.evidence_valid_to===null||(row.decision!=='prohibited'&&(row.release_requirement==='unknown'||row.waiting_period_days===null||(Number(row.waiting_period_days)>0&&row.earliest_reuse_date===null)))||(row.decision==='conditional'&&!isText(row.notes))))addError(errors,path,'Confirmed reuse assessment is incomplete.');});
  data.licenseReuseAssessmentHistory.forEach((row,index)=>{const path=`data.licenseReuseAssessmentHistory[${index}]`;if(!reuseIds.has(String(row.assessment_id)))addError(errors,`${path}.assessment_id`,'Referenced assessment is missing.');if(!['create','update'].includes(String(row.operation))||!parsesJson(row.snapshot_json)||!isText(row.actor_name)||!isTimestamp(row.occurred_at))addError(errors,path,'Assessment history is invalid.');});
  for(const license of licenses){const total=data.licenseDeviceBindings.filter(row=>row.license_id===license.id).reduce((sum,row)=>sum+Number(row.bound_quantity),0);if(total&&(license.calculation_unit!=='device'||license.calculated_licenses===null||total>Number(license.calculated_licenses)))addError(errors,`license:${license.id}`,'Permanent device bindings conflict with the holding quantity or unit.');}
  const sockets = new Set<string>();
  cpus.forEach((row, index) => { const path=`data.serverCpu[${index}]`; const key=`${row.server_id}:${row.socket_index}`; if (!serverIds.has(String(row.server_id))) addError(errors,`${path}.server_id`,'参照先がありません。'); if (!isPositiveInt(row.socket_index)||!isPositiveInt(row.physical_cores)) addError(errors,path,'CPU数値が不正です。'); if(sockets.has(key))addError(errors,path,'ソケット番号が重複しています。');sockets.add(key); });
  allocations.forEach((row,index)=>{const path=`data.allocations[${index}]`;if(!licenseIds.has(String(row.license_id)))addError(errors,`${path}.license_id`,'参照先がありません。');if(!serverIds.has(String(row.server_id)))addError(errors,`${path}.server_id`,'参照先がありません。');if(!isPositiveInt(row.allocated_quantity)||!isPositiveInt(row.version)||!['active','released','expired'].includes(String(row.status))||!isTimestamp(row.created_at)||!isTimestamp(row.updated_at))addError(errors,path,'割当項目が不正です。');});
  for (const license of licenses) { const total=allocations.filter((row)=>row.license_id===license.id&&row.status==='active').reduce((sum,row)=>sum+Number(row.allocated_quantity),0); if(license.calculated_licenses===null&&total>0)addError(errors,`license:${license.id}`,'未算定保有に有効割当があります。');else if(total>Number(license.calculated_licenses??0))addError(errors,`license:${license.id}`,'有効割当が保有数を超えています。'); }
  data.licenseChangeHistory.forEach((row,index)=>{if(!licenseIds.has(String(row.license_id)))addError(errors,`data.licenseChangeHistory[${index}].license_id`,'参照先がありません。');if(!parsesJson(row.changed_fields_json)||!isTimestamp(row.occurred_at))addError(errors,`data.licenseChangeHistory[${index}]`,'履歴JSONまたは日時が不正です。');});
  data.allocationHistory.forEach((row,index)=>{if(!allocationIds.has(String(row.allocation_id)))addError(errors,`data.allocationHistory[${index}].allocation_id`,'参照先がありません。');if(!parsesJson(row.snapshot_json)||!isTimestamp(row.occurred_at))addError(errors,`data.allocationHistory[${index}]`,'履歴JSONまたは日時が不正です。');});
  data.serverChangeHistory.forEach((row,index)=>{if(!serverIds.has(String(row.server_id)))addError(errors,`data.serverChangeHistory[${index}].server_id`,'参照先がありません。');if(!parsesJson(row.snapshot_json)||!isTimestamp(row.occurred_at))addError(errors,`data.serverChangeHistory[${index}]`,'履歴JSONまたは日時が不正です。');});
  data.importRuns.forEach((row,index)=>{if(!parsesJson(row.summary_json)||!isTimestamp(row.created_at))addError(errors,`data.importRuns[${index}]`,'取込履歴JSONまたは日時が不正です。');});
  const oracleCloudIds=new Set(data.oracleCloudSubscriptions.map(row=>String(row.id)));
  uniqueValues(data.oracleCloudSubscriptions,'management_code','data.oracleCloudSubscriptions');uniqueValues(data.oracleCloudSubscriptions,'idempotency_key','data.oracleCloudSubscriptions');uniqueValues(data.oracleCloudUsageLines,'idempotency_key','data.oracleCloudUsageLines');
  data.oracleCloudSubscriptions.forEach((row,index)=>{const path=`data.oracleCloudSubscriptions[${index}]`;if(!isText(row.display_name)||!['infrastructure','applications','mixed','unknown'].includes(String(row.service_category))||!['payg','annual_universal_credits','monthly_universal_credits','non_metered','muc','other','unknown'].includes(String(row.contract_model))||!['byol','license_included','service_specific_mixed','not_applicable','unknown'].includes(String(row.license_model))||!['planned','active','ended','cancelled','unknown'].includes(String(row.subscription_status))||!['monthly','annual','other','unknown'].includes(String(row.billing_frequency))||!['automatic','manual','none','unknown'].includes(String(row.renewal_method))||!['needs_review','confirmed'].includes(String(row.verification_status))||!isText(row.manager_name)||!isPositiveInt(row.version)||!isTimestamp(row.created_at)||!isTimestamp(row.updated_at))addError(errors,path,'Oracle Cloud契約項目が不正です。');for(const field of['start_date','end_date','next_payment_due_date'])if(!isDateOnly(row[field]))addError(errors,`${path}.${field}`,'日付が不正です。');if(row.start_date&&row.end_date&&String(row.end_date)<String(row.start_date))addError(errors,`${path}.end_date`,'開始日より前です。');if(row.contract_total!==null&&!/^\d+(?:\.\d+)?$/.test(String(row.contract_total)))addError(errors,`${path}.contract_total`,'金額が不正です。');if(row.verification_status==='confirmed'&&!isText(row.evidence_reference))addError(errors,`${path}.evidence_reference`,'確認済みに根拠がありません。');});
  data.oracleCloudUsageLines.forEach((row,index)=>{const path=`data.oracleCloudUsageLines[${index}]`;if(!oracleCloudIds.has(String(row.subscription_id)))addError(errors,`${path}.subscription_id`,'参照先契約がありません。');if(!isText(row.line_name)||!isText(row.service_name)||!['ocpu_hour','ecpu_hour','vcpu_hour','gb_month','request','other'].includes(String(row.usage_unit))||!['tax_excluded','tax_included','unknown'].includes(String(row.tax_basis))||!isText(row.created_by)||!isTimestamp(row.created_at))addError(errors,path,'Oracle Cloud使用量項目が不正です。');for(const field of['usage_quantity','unit_price'])if(row[field]!==null&&!/^\d+(?:\.\d+)?$/.test(String(row[field])))addError(errors,`${path}.${field}`,'数値が不正です。');if(!isDateOnly(row.price_checked_date))addError(errors,`${path}.price_checked_date`,'日付が不正です。');});
  const hardwareLinkIds=new Set(data.hardwareLicenseLinks.map(row=>String(row.id)));
  data.hardwareLicenseLinks.forEach((row,index)=>{const path=`data.hardwareLicenseLinks[${index}]`;if(!serverIds.has(String(row.hardware_id)))addError(errors,`${path}.hardware_id`,'参照先機器がありません。');if(!licenseIds.has(String(row.license_id)))addError(errors,`${path}.license_id`,'参照先保有がありません。');if(!['reference','consumption'].includes(String(row.relation_type))||!['active','retired','released'].includes(String(row.status))||!['oem','preinstalled','dsp','retail','volume','subscription','other','unknown'].includes(String(row.acquisition_type))||!['prohibited','conditional','allowed','unknown'].includes(String(row.transfer_condition)))addError(errors,path,'機器・ライセンス関係の区分が不正です。');if(row.relation_type==='reference'&&row.allocated_quantity!==null)addError(errors,path,'参照関係に消費数量があります。');if(row.relation_type==='consumption'&&!isPositiveInt(row.allocated_quantity))addError(errors,path,'消費数量が不正です。');});
  data.hardwareChangeHistory.forEach((row,index)=>{if(!serverIds.has(String(row.hardware_id)))addError(errors,`data.hardwareChangeHistory[${index}].hardware_id`,'参照先機器がありません。');if(!parsesJson(row.snapshot_json)||!isTimestamp(row.occurred_at))addError(errors,`data.hardwareChangeHistory[${index}]`,'履歴JSONまたは日時が不正です。');});
  data.hardwareLicenseLinkHistory.forEach((row,index)=>{if(!hardwareLinkIds.has(String(row.link_id)))addError(errors,`data.hardwareLicenseLinkHistory[${index}].link_id`,'参照先関係がありません。');if(!parsesJson(row.snapshot_json)||!isTimestamp(row.occurred_at))addError(errors,`data.hardwareLicenseLinkHistory[${index}]`,'履歴JSONまたは日時が不正です。');});
  const lifecycleTargets:Record<string,Set<string>>={license:licenseIds,hardware:serverIds,aws_account:new Set(data.awsAccounts.map(row=>String(row.id))),aws_resource:new Set(data.awsResources.map(row=>String(row.id))),aws_commitment:new Set(data.awsCommitments.map(row=>String(row.id))),azure_arc_sql:new Set(data.azureArcSqlRecords.map(row=>String(row.id))),oracle_cloud_subscription:new Set(data.oracleCloudSubscriptions.map(row=>String(row.id)))};
  const lifecycleEventIds=new Set(data.assetLifecycleEvents.map(row=>String(row.id)));
  data.assetLifecycleEvents.forEach((row,index)=>{const path=`data.assetLifecycleEvents[${index}]`;if(!['retire','reopen','correction'].includes(String(row.event_type))||!isText(row.previous_status)||!isText(row.next_status))addError(errors,path,'Lifecycle transition fields are invalid.');if(row.corrected_event_id!==null&&!lifecycleEventIds.has(String(row.corrected_event_id)))addError(errors,`${path}.corrected_event_id`,'Corrected lifecycle event does not exist.');});
  data.assetLifecycleEvents.forEach((row,index)=>{const path=`data.assetLifecycleEvents[${index}]`,targets=lifecycleTargets[String(row.entity_type)];if(!targets||!targets.has(String(row.entity_id)))addError(errors,`${path}.entity_id`,'参照先資産がありません。');if(!['ended','cancelled','disposed','inactive'].includes(String(row.lifecycle_status))||!isDateOnly(row.effective_date)||!isText(row.reason)||!isText(row.actor_name)||!isTimestamp(row.created_at))addError(errors,path,'ライフサイクル履歴が不正です。');});
  if (errors.length) return { errors };
  const expectedChecksum = await sha256(checksumSource(data));
  if (doc.checksum !== expectedChecksum) addError(errors, 'checksum', '内容と一致しません。ファイルが変更または破損しています。');
  return errors.length ? { errors } : { document: doc as unknown as BackupDocument, errors };
}

async function validateBackup(value: unknown): Promise<{ document?: BackupDocument; errors: string[]; sourceSchemaVersion?: number }> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { errors: ['root: JSON object required.'] };
  const source = value as Row;
  const sourceVersion = Number(source.schemaVersion);
  if (sourceVersion === SCHEMA_VERSION) return { ...(await validateBackupV2Document(value)), sourceSchemaVersion: SCHEMA_VERSION };
  if ([ORACLE_DEMAND_PREVIOUS_SCHEMA_VERSION,BASIS_PREVIOUS_SCHEMA_VERSION,METRIC_PREVIOUS_SCHEMA_VERSION,REUSE_PREVIOUS_SCHEMA_VERSION,COST_PREVIOUS_SCHEMA_VERSION,DEMAND_PREVIOUS_SCHEMA_VERSION,USER_ENTITLEMENT_PREVIOUS_SCHEMA_VERSION,DEVICE_LOCK_PREVIOUS_SCHEMA_VERSION,MANUAL_CONSUMPTION_PREVIOUS_SCHEMA_VERSION,ORACLE_CLOUD_PREVIOUS_SCHEMA_VERSION,PC_STATUS_PREVIOUS_SCHEMA_VERSION,LIFECYCLE_PREVIOUS_SCHEMA_VERSION,HARDWARE_PREVIOUS_SCHEMA_VERSION,PREVIOUS_SCHEMA_VERSION,OLDER_SCHEMA_VERSION,EARLIER_SCHEMA_VERSION,ANCIENT_SCHEMA_VERSION].includes(sourceVersion)) {
    if (source.format !== FORMAT || source.source !== 'local-d1' || !source.data || typeof source.data !== 'object' || Array.isArray(source.data)) return { errors: [`root: Schema version ${sourceVersion} backup header is invalid.`], sourceSchemaVersion: sourceVersion };
    const previousData = source.data as Record<string, Row[]>;
    const hardwareKeys=['hardwareLicenseLinks','hardwareChangeHistory','hardwareLicenseLinkHistory','assetLifecycleEvents'];
    const oracleCloudKeys=['oracleCloudSubscriptions','oracleCloudUsageLines'];
    const manualConsumptionKeys=['manualConsumptionAllocations','manualConsumptionHistory'];
    const bindingKeys=['licenseDeviceBindings','licenseDeviceBindingHistory'];
    const demandKeys=['licenseDemands','licenseDemandHistory'];
    const costKeys=['licenseCostTerms','licenseContractConstraints','licensePaymentEvents','licenseCostHistory'];
    const reuseKeys=['licenseReuseAssessments','licenseReuseAssessmentHistory'];
    const keys = Object.keys(previousData).sort(), expected = Object.keys(tables).filter(key=>(sourceVersion>REUSE_PREVIOUS_SCHEMA_VERSION||!reuseKeys.includes(key))&&(sourceVersion>COST_PREVIOUS_SCHEMA_VERSION||!costKeys.includes(key))&&(sourceVersion>DEMAND_PREVIOUS_SCHEMA_VERSION||!demandKeys.includes(key))&&(sourceVersion>DEVICE_LOCK_PREVIOUS_SCHEMA_VERSION||!bindingKeys.includes(key))&&(sourceVersion>MANUAL_CONSUMPTION_PREVIOUS_SCHEMA_VERSION||!manualConsumptionKeys.includes(key))&&(sourceVersion>ORACLE_CLOUD_PREVIOUS_SCHEMA_VERSION||!oracleCloudKeys.includes(key))&&(sourceVersion>=LIFECYCLE_PREVIOUS_SCHEMA_VERSION||!hardwareKeys.includes(key))&&(sourceVersion>=HARDWARE_PREVIOUS_SCHEMA_VERSION||key!=='azureArcSqlRecords')&&(sourceVersion>=PREVIOUS_SCHEMA_VERSION||key!=='microsoftProfiles')).sort();
    const comparisonKeys=keys.filter(key=>(sourceVersion>REUSE_PREVIOUS_SCHEMA_VERSION||!reuseKeys.includes(key))&&(sourceVersion>COST_PREVIOUS_SCHEMA_VERSION||!costKeys.includes(key)));
    if(sourceVersion<=REUSE_PREVIOUS_SCHEMA_VERSION&&reuseKeys.some(key=>key in previousData&&(!Array.isArray(previousData[key])||previousData[key].length>0)))return{errors:[`data: Schema version ${sourceVersion} may only carry empty forward-compatible reuse tables.`],sourceSchemaVersion:sourceVersion};
    if(sourceVersion<=COST_PREVIOUS_SCHEMA_VERSION&&costKeys.some(key=>key in previousData&&(!Array.isArray(previousData[key])||previousData[key].length>0)))return{errors:[`data: Schema version ${sourceVersion} may only carry empty forward-compatible cost tables.`],sourceSchemaVersion:sourceVersion};
    if (comparisonKeys.join('|') !== expected.join('|')) return { errors: [`data: Schema version ${sourceVersion} backup tables do not match.`], sourceSchemaVersion: sourceVersion };
    const expectedChecksum = await sha256(checksumSource(previousData, sourceVersion));
    if (source.checksum !== expectedChecksum) return { errors: [`checksum: Schema version ${sourceVersion} backup content does not match its SHA-256 checksum.`], sourceSchemaVersion: sourceVersion };
    if (!Array.isArray(previousData.awsAccounts)) return { errors: ['data.awsAccounts: Array required.'], sourceSchemaVersion: sourceVersion };
    if (!Array.isArray(previousData.awsCommitments)) return { errors: ['data.awsCommitments: Array required.'], sourceSchemaVersion: sourceVersion };
    const previousCommitmentColumns = (sourceVersion<=EARLIER_SCHEMA_VERSION?tables.awsCommitments.columns.filter((column) => !['cost_currency','cost_tax_basis','upfront_amount','remaining_contract_amount','upfront_charge_date','upfront_payment_due_date','upfront_payment_status','upfront_paid_date','upfront_invoice_reference'].includes(column)):tables.awsCommitments.columns).slice().sort();
    for (const [index,row] of previousData.awsCommitments.entries()) {
      if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).sort().join('|') !== previousCommitmentColumns.join('|')) return { errors: [`data.awsCommitments[${index}]: Schema version ${sourceVersion} commitment columns do not match.`], sourceSchemaVersion: sourceVersion };
    }
    if (sourceVersion === ANCIENT_SCHEMA_VERSION) {
      const oldAccountColumns = tables.awsAccounts.columns.filter((column) => column !== 'iam_signin_url').sort();
      for (const [index,row] of previousData.awsAccounts.entries()) {
        if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).sort().join('|') !== oldAccountColumns.join('|')) return { errors: [`data.awsAccounts[${index}]: Schema version 2 account columns do not match.`], sourceSchemaVersion: sourceVersion };
      }
    }
    const emptyCostFields = { cost_currency:null,cost_tax_basis:null,upfront_amount:null,remaining_contract_amount:null,upfront_charge_date:null,upfront_payment_due_date:null,upfront_payment_status:null,upfront_paid_date:null,upfront_invoice_reference:null };
    const legacyHardwareServers=sourceVersion>=LIFECYCLE_PREVIOUS_SCHEMA_VERSION?previousData.servers:previousData.servers.map(row=>({...row,asset_code:row.management_code,hardware_kind:'server',is_disposed:0,disposed_date:null,disposal_reason:null,disposed_by:null,last_changed_by:'legacy_restore_preview'}));
    const normalizedServers=legacyHardwareServers.map(row=>({...row,usage_status:Number(row.is_disposed)===1?'disposed':'in_use',status_effective_date:Number(row.is_disposed)===1?row.disposed_date:null,status_reason:Number(row.is_disposed)===1?row.disposal_reason:null,status_changed_by:Number(row.is_disposed)===1?row.disposed_by:null}));
    const normalizedLifecycle=sourceVersion===LIFECYCLE_PREVIOUS_SCHEMA_VERSION?previousData.assetLifecycleEvents.map(row=>({...row,event_type:'retire',previous_status:'active',next_status:row.lifecycle_status,corrected_event_id:null})):sourceVersion>LIFECYCLE_PREVIOUS_SCHEMA_VERSION?previousData.assetLifecycleEvents:[];
    const reconstructed=sourceVersion<=DEVICE_LOCK_PREVIOUS_SCHEMA_VERSION?reconstructDeviceBindings(previousData):{bindings:previousData.licenseDeviceBindings,history:previousData.licenseDeviceBindingHistory,errors:[]};
    if(reconstructed.errors.length)return{errors:reconstructed.errors,sourceSchemaVersion:sourceVersion};
    const normalizedLicenses=previousData.licenseHoldings.map(row=>({...row,...(sourceVersion<=MANUAL_CONSUMPTION_PREVIOUS_SCHEMA_VERSION?{consumption_mode:'none'}:{}),...(sourceVersion<=USER_ENTITLEMENT_PREVIOUS_SCHEMA_VERSION?{quantity_normalization_mode:'product_rule'}:{}),oracle_metric:sourceVersion<=METRIC_PREVIOUS_SCHEMA_VERSION?null:row.oracle_metric,oracle_metric_basis:sourceVersion>=ORACLE_DEMAND_PREVIOUS_SCHEMA_VERSION?row.oracle_metric_basis:sourceVersion===BASIS_PREVIOUS_SCHEMA_VERSION&&row.oracle_metric!==null?'demo_fixture':null}));
    const normalizedData = { ...previousData, ...(sourceVersion<=REUSE_PREVIOUS_SCHEMA_VERSION?{licenseReuseAssessments:[],licenseReuseAssessmentHistory:[]}:{}), ...(sourceVersion<=COST_PREVIOUS_SCHEMA_VERSION?{licenseCostTerms:[],licenseContractConstraints:[],licensePaymentEvents:[],licenseCostHistory:[]}:{}), ...(sourceVersion<=DEMAND_PREVIOUS_SCHEMA_VERSION?{licenseDemands:[],licenseDemandHistory:[]}:sourceVersion<=ORACLE_DEMAND_PREVIOUS_SCHEMA_VERSION?{licenseDemands:(previousData.licenseDemands??[]).map(row=>({...row,oracle_metric:null,oracle_metric_basis:null,verification_status:String(row.manufacturer).trim().toLowerCase()==='oracle'&&row.verification_status==='confirmed'?'needs_review':row.verification_status}))}:{}), licenseHoldings:normalizedLicenses, licenseDeviceBindings:reconstructed.bindings,licenseDeviceBindingHistory:reconstructed.history, ...(sourceVersion<=MANUAL_CONSUMPTION_PREVIOUS_SCHEMA_VERSION?{manualConsumptionAllocations:[],manualConsumptionHistory:[]}:{}), ...(sourceVersion<=ORACLE_CLOUD_PREVIOUS_SCHEMA_VERSION?{oracleCloudSubscriptions:[],oracleCloudUsageLines:[]}:{}), ...(sourceVersion<PREVIOUS_SCHEMA_VERSION?{microsoftProfiles:[]}:{}), ...(sourceVersion<HARDWARE_PREVIOUS_SCHEMA_VERSION?{azureArcSqlRecords:[]}:{}), ...(sourceVersion<LIFECYCLE_PREVIOUS_SCHEMA_VERSION?{hardwareLicenseLinks:[],hardwareChangeHistory:[],hardwareLicenseLinkHistory:[]}:{}),assetLifecycleEvents:normalizedLifecycle,servers:normalizedServers, awsAccounts: previousData.awsAccounts.map((row) => sourceVersion===ANCIENT_SCHEMA_VERSION?{...row,iam_signin_url:null}:row), awsCommitments: previousData.awsCommitments.map((row)=>sourceVersion<=EARLIER_SCHEMA_VERSION?({...row,...emptyCostFields}):row) } as unknown as BackupData;
    const normalized: BackupDocument = { format: FORMAT, schemaVersion: SCHEMA_VERSION, createdAt: String(source.createdAt), source: 'local-d1', dataRevision: Number(source.dataRevision), checksum: await sha256(checksumSource(normalizedData)), data: normalizedData };
    const result = await validateBackupV2Document(normalized);
    return { ...result, sourceSchemaVersion: sourceVersion };
  }
  if (sourceVersion !== LEGACY_SCHEMA_VERSION) return { errors: [`schemaVersion: Supported versions are 1 through ${SCHEMA_VERSION}.`] };
  if (source.format !== FORMAT || source.source !== 'local-d1' || !source.data || typeof source.data !== 'object' || Array.isArray(source.data)) return { errors: ['root: Legacy backup header is invalid.'], sourceSchemaVersion: sourceVersion };
  const legacyData = source.data as Record<string, Row[]>;
  const keys = Object.keys(legacyData).sort(), expected = [...legacyKeys].sort();
  if (keys.join('|') !== expected.join('|')) return { errors: ['data: Legacy backup tables do not match schema version 1.'], sourceSchemaVersion: sourceVersion };
  const expectedChecksum = await sha256(checksumSource(legacyData, LEGACY_SCHEMA_VERSION));
  if (source.checksum !== expectedChecksum) return { errors: ['checksum: Legacy backup content does not match its SHA-256 checksum.'], sourceSchemaVersion: sourceVersion };
  const normalizedData = Object.fromEntries((Object.keys(tables) as DataKey[]).map((name) => [name, name==='licenseHoldings'?(legacyData.licenseHoldings??[]).map(row=>({...row,consumption_mode:'none',quantity_normalization_mode:'product_rule',oracle_metric:null,oracle_metric_basis:null})):name==='servers'?(legacyData.servers??[]).map(row=>({...row,asset_code:row.management_code,hardware_kind:'server',is_disposed:0,disposed_date:null,disposal_reason:null,disposed_by:null,last_changed_by:'legacy_restore_preview',usage_status:'in_use',status_effective_date:null,status_reason:null,status_changed_by:null})):(legacyData[name] ?? [])])) as BackupData;
  const normalized: BackupDocument = {
    format: FORMAT, schemaVersion: SCHEMA_VERSION, createdAt: String(source.createdAt), source: 'local-d1',
    dataRevision: Number(source.dataRevision), checksum: await sha256(checksumSource(normalizedData)), data: normalizedData,
  };
  const result = await validateBackupV2Document(normalized);
  return { ...result, sourceSchemaVersion: sourceVersion };
}

async function parseSizedJson(c: BackupContext): Promise<{ value?: unknown; response?: Response }> {
  const declared = Number(c.req.header('content-length') ?? 0);
  if (declared > MAX_BYTES) return { response: apiError(c, 413, 'BACKUP_TOO_LARGE', `最大${MAX_BYTES}バイトです。`) };
  const raw = await c.req.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BYTES) return { response: apiError(c, 413, 'BACKUP_TOO_LARGE', `最大${MAX_BYTES}バイトです。`) };
  try { return { value: JSON.parse(raw) }; } catch { return { response: apiError(c, 400, 'INVALID_JSON', 'JSONの形式が不正です。') }; }
}

function countMap(data: BackupData) { return Object.fromEntries((Object.keys(tables) as DataKey[]).map((key) => [key, data[key].length])); }
type MergeConflict = { table: DataKey; id: string; code: string; message: string };
type MergePlan = { mode: 'empty_database_recovery' | 'additive_merge'; additions: BackupData; addCounts: Record<DataKey, number>; skipCounts: Record<DataKey, number>; conflicts: MergeConflict[]; executable: boolean };

const uniqueKeys: Partial<Record<DataKey, string[][]>> = {
  licenseHoldings: [['management_code'],['idempotency_key']], servers: [['management_code'],['asset_code'],['idempotency_key']], serverCpu: [['server_id','socket_index']], allocations: [['idempotency_key']],
  awsAccounts: [['management_code'],['idempotency_key']], awsResources: [['management_code'],['idempotency_key']], awsResourceRelations: [['idempotency_key'],['from_resource_id','to_resource_id','relation_type']],
  awsCommitments: [['management_code'],['idempotency_key']], awsCommitmentResourceLinks: [['idempotency_key'],['commitment_id','resource_id']], awsPriceLines: [['idempotency_key']],
  microsoftProfiles: [['license_id'],['idempotency_key']], azureArcSqlRecords: [['idempotency_key']], hardwareLicenseLinks: [['idempotency_key']], assetLifecycleEvents: [['idempotency_key']],
  oracleCloudSubscriptions: [['management_code'],['idempotency_key']], oracleCloudUsageLines: [['idempotency_key']],
  manualConsumptionAllocations: [['idempotency_key'],['end_idempotency_key']],
  licenseDemands: [['management_code'],['idempotency_key']],
  licenseCostTerms: [['management_code'],['idempotency_key']], licenseContractConstraints: [['cost_term_id']], licensePaymentEvents: [['idempotency_key']],
  licenseReuseAssessments: [['management_code'],['license_id'],['idempotency_key']],
};
const references: Array<[DataKey,string,DataKey,boolean]> = [
  ['serverCpu','server_id','servers',false],['allocations','license_id','licenseHoldings',false],['allocations','server_id','servers',false],
  ['licenseChangeHistory','license_id','licenseHoldings',false],['allocationHistory','allocation_id','allocations',false],['serverChangeHistory','server_id','servers',false],
  ['awsResources','account_id','awsAccounts',false],['awsResourceRelations','from_resource_id','awsResources',false],['awsResourceRelations','to_resource_id','awsResources',false],
  ['awsCommitments','account_id','awsAccounts',false],['awsCommitmentResourceLinks','commitment_id','awsCommitments',false],['awsCommitmentResourceLinks','resource_id','awsResources',false],
  ['awsPriceLines','account_id','awsAccounts',false],['awsPriceLines','resource_id','awsResources',true],['awsPriceLines','commitment_id','awsCommitments',true],
  ['awsResourceChangeHistory','resource_id','awsResources',false],['awsCommitmentChangeHistory','commitment_id','awsCommitments',false],
  ['microsoftProfiles','license_id','licenseHoldings',false],['azureArcSqlRecords','linked_license_id','licenseHoldings',true],
  ['hardwareLicenseLinks','hardware_id','servers',false],['hardwareLicenseLinks','license_id','licenseHoldings',false],['hardwareChangeHistory','hardware_id','servers',false],
  ['hardwareLicenseLinkHistory','link_id','hardwareLicenseLinks',false],['assetLifecycleEvents','corrected_event_id','assetLifecycleEvents',true],
  ['oracleCloudUsageLines','subscription_id','oracleCloudSubscriptions',false],
  ['manualConsumptionAllocations','license_id','licenseHoldings',false],['manualConsumptionAllocations','hardware_id','servers',false],['manualConsumptionHistory','allocation_id','manualConsumptionAllocations',false],
  ['licenseDemandHistory','demand_id','licenseDemands',false],
  ['licenseContractConstraints','cost_term_id','licenseCostTerms',false],['licensePaymentEvents','cost_term_id','licenseCostTerms',false],['licenseCostHistory','cost_term_id','licenseCostTerms',false],
  ['licenseReuseAssessments','license_id','licenseHoldings',false],['licenseReuseAssessmentHistory','assessment_id','licenseReuseAssessments',false],
];
const historySeries: Array<[DataKey,string,DataKey]> = [
  ['licenseChangeHistory','license_id','licenseHoldings'],['allocationHistory','allocation_id','allocations'],['serverChangeHistory','server_id','servers'],
  ['awsResourceChangeHistory','resource_id','awsResources'],['awsCommitmentChangeHistory','commitment_id','awsCommitments'],
  ['hardwareChangeHistory','hardware_id','servers'],['hardwareLicenseLinkHistory','link_id','hardwareLicenseLinks'],
  ['manualConsumptionHistory','allocation_id','manualConsumptionAllocations'],['licenseDeviceBindings','license_id','licenseHoldings'],['licenseDeviceBindings','hardware_id','servers'],['licenseDeviceBindingHistory','binding_id','licenseDeviceBindings'],
  ['licenseDemandHistory','demand_id','licenseDemands'],
  ['licenseCostHistory','cost_term_id','licenseCostTerms'],
  ['licenseReuseAssessmentHistory','assessment_id','licenseReuseAssessments'],
];
const insertOrder: DataKey[] = ['licenseHoldings','licenseDemands','licenseCostTerms','licenseContractConstraints','licensePaymentEvents','licenseReuseAssessments','servers','awsAccounts','oracleCloudSubscriptions','serverCpu','awsResources','awsCommitments','allocations','microsoftProfiles','azureArcSqlRecords','hardwareLicenseLinks','manualConsumptionAllocations','licenseDeviceBindings','oracleCloudUsageLines','awsResourceRelations','awsCommitmentResourceLinks','awsPriceLines','importRuns','licenseChangeHistory','licenseDemandHistory','licenseCostHistory','licenseReuseAssessmentHistory','allocationHistory','serverChangeHistory','awsResourceChangeHistory','awsCommitmentChangeHistory','hardwareChangeHistory','hardwareLicenseLinkHistory','manualConsumptionHistory','licenseDeviceBindingHistory','assetLifecycleEvents'];

function legacyIgnoredColumns(key:DataKey,sourceVersion:number):Set<string>{
  const ignored=new Set<string>();
  if(key==='licenseDemands'&&sourceVersion<=ORACLE_DEMAND_PREVIOUS_SCHEMA_VERSION)['oracle_metric','oracle_metric_basis'].forEach(column=>ignored.add(column));
  if(key==='licenseHoldings'&&sourceVersion<=MANUAL_CONSUMPTION_PREVIOUS_SCHEMA_VERSION)ignored.add('consumption_mode');
  if(key==='licenseHoldings'&&sourceVersion<=USER_ENTITLEMENT_PREVIOUS_SCHEMA_VERSION)ignored.add('quantity_normalization_mode');
  if(key==='awsAccounts'&&sourceVersion===ANCIENT_SCHEMA_VERSION)ignored.add('iam_signin_url');
  if(key==='awsCommitments'&&sourceVersion<=EARLIER_SCHEMA_VERSION)['cost_currency','cost_tax_basis','upfront_amount','remaining_contract_amount','upfront_charge_date','upfront_payment_due_date','upfront_payment_status','upfront_paid_date','upfront_invoice_reference'].forEach(column=>ignored.add(column));
  if(key==='servers'&&sourceVersion<LIFECYCLE_PREVIOUS_SCHEMA_VERSION)['asset_code','hardware_kind','is_disposed','disposed_date','disposal_reason','disposed_by','last_changed_by'].forEach(column=>ignored.add(column));
  if(key==='servers'&&sourceVersion<ORACLE_CLOUD_PREVIOUS_SCHEMA_VERSION)['usage_status','status_effective_date','status_reason','status_changed_by'].forEach(column=>ignored.add(column));
  if(key==='assetLifecycleEvents'&&sourceVersion===LIFECYCLE_PREVIOUS_SCHEMA_VERSION)['event_type','previous_status','next_status','corrected_event_id'].forEach(column=>ignored.add(column));
  return ignored;
}
function rowsEqual(key: DataKey, left: Row, right: Row,sourceVersion=SCHEMA_VERSION): boolean {
  const ignored=legacyIgnoredColumns(key,sourceVersion);
  return (tables[key].columns as readonly string[]).every((column) => ignored.has(column)||JSON.stringify(left[column] ?? null) === JSON.stringify(right[column] ?? null));
}
function uniqueValue(row: Row, fields: string[]): string | null {
  const values = fields.map((field) => row[field]);
  if (values.some((value) => value === null || value === undefined || value === '')) return null;
  return JSON.stringify(values);
}
function buildMergePlan(current: BackupData, incoming: BackupData,sourceVersion=SCHEMA_VERSION): MergePlan {
  const additions = Object.fromEntries((Object.keys(tables) as DataKey[]).map((key) => [key, []])) as unknown as BackupData;
  const addCounts = {} as Record<DataKey, number>, skipCounts = {} as Record<DataKey, number>, conflicts: MergeConflict[] = [];
  const conflict = (table: DataKey, id: unknown, code: string, message: string) => { if (conflicts.length < 200) conflicts.push({ table, id: String(id ?? ''), code, message }); };
  for (const key of Object.keys(tables) as DataKey[]) {
    const existingById = new Map(current[key].map((row) => [String(row.id), row]));
    for (const row of incoming[key]) {
      const existing = existingById.get(String(row.id));
      if (!existing) additions[key].push(row);
      else if (rowsEqual(key, existing, row,sourceVersion)) skipCounts[key] = (skipCounts[key] ?? 0) + 1;
      else conflict(key, row.id, existing.version !== undefined && row.version !== existing.version ? 'VERSION_MISMATCH' : 'ROW_MISMATCH', 'Same ID has different content; overwrite is not allowed.');
    }
    addCounts[key] = additions[key].length; skipCounts[key] ??= 0;
    for (const fields of uniqueKeys[key] ?? []) {
      const seen = new Map<string,string>();
      for (const row of current[key]) { const value=uniqueValue(row,fields); if(value!==null)seen.set(value,String(row.id)); }
      for (const row of additions[key]) { const value=uniqueValue(row,fields); if(value===null)continue; const other=seen.get(value); if(other&&other!==String(row.id))conflict(key,row.id,'UNIQUE_KEY_CONFLICT',`${fields.join('+')} conflicts with existing ID ${other}.`); else seen.set(value,String(row.id)); }
    }
  }
  const mergedIds = Object.fromEntries((Object.keys(tables) as DataKey[]).map((key) => [key, new Set([...current[key],...additions[key]].map((row) => String(row.id))) ])) as Record<DataKey,Set<string>>;
  for (const [child,field,parent,nullable] of references) for (const row of additions[child]) {
    const value=row[field]; if(nullable&&(value===null||value===undefined||value===''))continue;
    if(!mergedIds[parent].has(String(value))) conflict(child,row.id,'REFERENCE_MISSING',`${field} does not resolve to ${parent}.`);
  }
  const lifecycleTargets:Record<string,Set<string>>={license:mergedIds.licenseHoldings,hardware:mergedIds.servers,aws_account:mergedIds.awsAccounts,aws_resource:mergedIds.awsResources,aws_commitment:mergedIds.awsCommitments,azure_arc_sql:mergedIds.azureArcSqlRecords,oracle_cloud_subscription:mergedIds.oracleCloudSubscriptions};
  for(const row of additions.assetLifecycleEvents)if(!lifecycleTargets[String(row.entity_type)]?.has(String(row.entity_id)))conflict('assetLifecycleEvents',row.id,'REFERENCE_MISSING','Lifecycle target does not exist.');
  for(const [historyKey,parentField,parentKey] of historySeries){
    const currentParents=mergedIds[parentKey];
    for(const added of additions[historyKey]){
      const parentId=String(added[parentField]); if(!currentParents.has(parentId))continue;
      const currentSeries=current[historyKey].filter(row=>String(row[parentField])===parentId);
      const incomingById=new Map(incoming[historyKey].filter(row=>String(row[parentField])===parentId).map(row=>[String(row.id),row]));
      if(currentSeries.some(row=>!incomingById.has(String(row.id))||!rowsEqual(historyKey,row,incomingById.get(String(row.id))!,sourceVersion)))conflict(historyKey,added.id,'HISTORY_BRANCH','Current history is not wholly contained in the incoming history.');
    }
  }
  for(const added of additions.assetLifecycleEvents){
    const entityType=String(added.entity_type),entityId=String(added.entity_id),currentSeries=current.assetLifecycleEvents.filter(row=>String(row.entity_type)===entityType&&String(row.entity_id)===entityId);
    const incomingById=new Map(incoming.assetLifecycleEvents.filter(row=>String(row.entity_type)===entityType&&String(row.entity_id)===entityId).map(row=>[String(row.id),row]));
    if(currentSeries.some(row=>!incomingById.has(String(row.id))||!rowsEqual('assetLifecycleEvents',row,incomingById.get(String(row.id))!,sourceVersion)))conflict('assetLifecycleEvents',added.id,'HISTORY_BRANCH','Current lifecycle history is not wholly contained in the incoming history.');
  }
  const combined=(key:DataKey)=>[...current[key],...additions[key]];
  const licenseById=new Map(combined('licenseHoldings').map(row=>[String(row.id),row])),serverById=new Map(combined('servers').map(row=>[String(row.id),row]));
  const accountById=new Map(combined('awsAccounts').map(row=>[String(row.id),row])),resourceById=new Map(combined('awsResources').map(row=>[String(row.id),row])),commitmentById=new Map(combined('awsCommitments').map(row=>[String(row.id),row]));
  for(const row of additions.allocations){const license=licenseById.get(String(row.license_id)),server=serverById.get(String(row.server_id));if(row.status==='active'&&(license?.record_status!=='active'||server?.record_status!=='active'||Number(server?.is_disposed)===1))conflict('allocations',row.id,'INACTIVE_PARENT','Active allocation requires active license and hardware.');}
  for(const row of additions.hardwareLicenseLinks){const license=licenseById.get(String(row.license_id)),server=serverById.get(String(row.hardware_id));if(row.status==='active'&&(license?.record_status!=='active'||server?.record_status!=='active'||Number(server?.is_disposed)===1))conflict('hardwareLicenseLinks',row.id,'INACTIVE_PARENT','Active hardware link requires active license and hardware.');}
  for(const row of additions.microsoftProfiles)if(licenseById.get(String(row.license_id))?.record_status!=='active')conflict('microsoftProfiles',row.id,'INACTIVE_PARENT','Microsoft profile requires an active license.');
  for(const row of additions.azureArcSqlRecords)if(row.linked_license_id&&licenseById.get(String(row.linked_license_id))?.record_status!=='active')conflict('azureArcSqlRecords',row.id,'INACTIVE_PARENT','Azure reference requires an active license.');
  for(const row of additions.awsResources)if(accountById.get(String(row.account_id))?.record_status!=='active')conflict('awsResources',row.id,'INACTIVE_PARENT','AWS resource requires an active account.');
  for(const row of additions.awsCommitments)if(accountById.get(String(row.account_id))?.record_status!=='active')conflict('awsCommitments',row.id,'INACTIVE_PARENT','AWS commitment requires an active account.');
  for(const row of additions.awsResourceRelations)if(resourceById.get(String(row.from_resource_id))?.record_status!=='active'||resourceById.get(String(row.to_resource_id))?.record_status!=='active')conflict('awsResourceRelations',row.id,'INACTIVE_PARENT','AWS relation requires active resources.');
  for(const row of additions.awsCommitmentResourceLinks)if(commitmentById.get(String(row.commitment_id))?.record_status!=='active'||resourceById.get(String(row.resource_id))?.record_status!=='active')conflict('awsCommitmentResourceLinks',row.id,'INACTIVE_PARENT','AWS link requires active assets.');
  for(const row of additions.awsPriceLines)if(accountById.get(String(row.account_id))?.record_status!=='active'||(row.resource_id&&resourceById.get(String(row.resource_id))?.record_status!=='active')||(row.commitment_id&&commitmentById.get(String(row.commitment_id))?.record_status!=='active'))conflict('awsPriceLines',row.id,'INACTIVE_PARENT','AWS price line requires active referenced assets.');
  const allManual=combined('manualConsumptionAllocations'),activeManualTargets=new Set<string>();
  for(const row of allManual){
    const license=licenseById.get(String(row.license_id)),hardware=serverById.get(String(row.hardware_id)),targetKey=`${row.license_id}:${row.hardware_id}`;
    if(row.status==='active'){
      if(activeManualTargets.has(targetKey))conflict('manualConsumptionAllocations',row.id,'ACTIVE_TARGET_DUPLICATE','Only one active manual assignment is allowed for a holding and hardware target.');activeManualTargets.add(targetKey);
      if(license?.record_status!=='active'||license?.verification_status!=='confirmed'||license?.consumption_mode!=='manual_hardware'||hardware?.record_status!=='active'||Number(hardware?.is_disposed)===1||hardware?.usage_status!=='in_use')conflict('manualConsumptionAllocations',row.id,'INACTIVE_OR_INELIGIBLE_PARENT','Active manual consumption requires confirmed enabled holding and active hardware.');
      if(license?.purchase_unit!==license?.calculation_unit||Number(license?.conversion_factor)!==1||!((license?.calculation_unit==='device'&&hardware?.hardware_kind==='pc')||(license?.calculation_unit==='server'&&hardware?.hardware_kind==='server')))conflict('manualConsumptionAllocations',row.id,'UNIT_TARGET_MISMATCH','Manual consumption metric does not match the hardware target.');
    }
  }
  for(const license of licenseById.values()){const total=allManual.filter(row=>String(row.license_id)===String(license.id)&&row.status==='active').reduce((sum,row)=>sum+Number(row.allocated_quantity),0);if(total>Number(license.calculated_licenses??0))conflict('manualConsumptionAllocations',license.id,'ALLOCATION_EXCEEDS_HOLDING','Merged active manual consumption exceeds the holding quantity.');}
  const allAllocations=combined('allocations');
  for(const license of licenseById.values()){
    const total=allAllocations.filter(row=>String(row.license_id)===String(license.id)&&row.status==='active').reduce((sum,row)=>sum+Number(row.allocated_quantity),0);
    if(total>0&&license.calculated_licenses===null)conflict('allocations',license.id,'ALLOCATION_UNCALCULATED','Active allocations cannot be added to an uncalculated holding.');
    else if(total>Number(license.calculated_licenses??0))conflict('allocations',license.id,'ALLOCATION_EXCEEDS_HOLDING','Merged active allocations exceed the holding quantity.');
  }
  const mode=(Object.values(countMap(current)) as number[]).every(count=>count===0)?'empty_database_recovery':'additive_merge';
  return {mode,additions,addCounts,skipCounts,conflicts,executable:conflicts.length===0};
}
function insertFromJsonSql(definition: (typeof tables)[DataKey]): string {
  const values = definition.columns.map((column) => `json_extract(value, '$.${column}')`).join(',');
  return `INSERT INTO ${definition.table} (${definition.columns.join(',')}) SELECT ${values} FROM json_each(?)`;
}

export const backupApp = new Hono<{ Bindings: Bindings; Variables: Variables }>();

backupApp.get('/export', async (c) => {
  const backup = await readBackup(c.env.DB);
  c.header('Content-Type', 'application/json; charset=utf-8');
  c.header('Content-Disposition', `attachment; filename="oshin-d1-backup-${backup.createdAt.slice(0,10)}.json"`);
  c.header('Cache-Control', 'no-store');
  return c.body(JSON.stringify(backup, null, 2));
});

backupApp.post('/preview', async (c) => {
  if (!c.req.header('content-type')?.includes('application/json')) return apiError(c, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Typeはapplication/jsonにしてください。');
  const parsed = await parseSizedJson(c); if (parsed.response) return parsed.response;
  const validation = await validateBackup(parsed.value);
  if (!validation.document) return apiError(c, 400, 'BACKUP_VALIDATION_ERROR', 'バックアップを復元できません。', { backup: validation.errors.join('\n') });
  const current = await readBackup(c.env.DB), now = new Date(), expires = new Date(now.getTime() + 15 * 60_000), id = crypto.randomUUID();
  const incomingCounts = countMap(validation.document.data), currentCounts = countMap(current.data), mergePlan = buildMergePlan(current.data, validation.document.data,validation.sourceSchemaVersion);
  await c.env.DB.prepare(`INSERT INTO restore_previews (id, backup_checksum, backup_json, base_revision, status, created_at, expires_at) VALUES (?, ?, ?, ?, 'pending', ?, ?)`)
    .bind(id, validation.document.checksum, JSON.stringify(parsed.value), current.dataRevision, now.toISOString(), expires.toISOString()).run();
  return c.json({ previewId: id, expiresAt: expires.toISOString(), baseRevision: current.dataRevision, backupCreatedAt: validation.document.createdAt, incomingCounts, currentCounts, impact: mergePlan.addCounts, confirmationText: CONFIRMATION, sourceSchemaVersion: validation.sourceSchemaVersion, mergeMode: mergePlan.mode, addCounts: mergePlan.addCounts, skipCounts: mergePlan.skipCounts, conflicts: mergePlan.conflicts, executable: mergePlan.executable, legacyBackupWillClearAwsData:false, awsRemovalConfirmationText:null, legacyBackupWillClearMicrosoftData:false, microsoftRemovalConfirmationText:null, legacyBackupWillClearAzureData:false, azureRemovalConfirmationText:null, legacyBackupWillClearHardwareData:false, warning: mergePlan.executable ? null : 'Merge execution is blocked until all conflicts are resolved.' });
});

backupApp.post('/restore', async (c) => {
  if (!c.req.header('content-type')?.includes('application/json')) return apiError(c, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/json.');
  const key = c.req.header('Idempotency-Key');
  if (!key || !/^[0-9a-f-]{36}$/i.test(key)) return apiError(c, 400, 'INVALID_IDEMPOTENCY_KEY', 'Idempotency-KeyにUUIDを指定してください。');
  const existing = await c.env.DB.prepare(`SELECT ro.*, pb.id AS pre_restore_backup_id FROM restore_operations ro LEFT JOIN pre_restore_backups pb ON pb.restore_operation_id=ro.id WHERE ro.idempotency_key=?`).bind(key).first<Row>();
  if (existing) return c.json({ operationId: existing.id, preRestoreBackupId: existing.pre_restore_backup_id, appliedRevision: existing.applied_revision, duplicateSuppressed: true });
  const parsed = await parseSizedJson(c); if (parsed.response) return parsed.response;
  const body = parsed.value as Row;
  if (!body || typeof body !== 'object' || ![CONFIRMATION, EN_CONFIRMATION].includes(String(body.confirmation)) || !isText(body.previewId) || !isText(body.actorName)) return apiError(c, 400, 'EXPLICIT_CONFIRMATION_REQUIRED', `previewId、actorName、確認文「${CONFIRMATION}」または「${EN_CONFIRMATION}」が必要です。`);
  const preview = await c.env.DB.prepare('SELECT * FROM restore_previews WHERE id=?').bind(body.previewId).first<Row>();
  if (!preview) return apiError(c, 404, 'PREVIEW_NOT_FOUND', '復元プレビューが見つかりません。');
  if (preview.status !== 'pending') return apiError(c, 409, 'PREVIEW_ALREADY_USED', 'このプレビューはすでに使用されています。');
  if (String(preview.expires_at) < new Date().toISOString()) return apiError(c, 409, 'PREVIEW_EXPIRED', 'プレビューの有効期限が切れました。再検証してください。');
  let backupValue: unknown; try { backupValue = JSON.parse(String(preview.backup_json)); } catch { return apiError(c, 500, 'STORED_PREVIEW_INVALID', '保存済みプレビューを読み取れません。'); }
  const validation = await validateBackup(backupValue);
  if (!validation.document) return apiError(c, 409, 'PREVIEW_INVALIDATED', '保存済みプレビューの再検証に失敗しました。');
  const current = await readBackup(c.env.DB);
  if (current.dataRevision !== Number(preview.base_revision)) return apiError(c, 409, 'RESTORE_CONFLICT', 'プレビュー後にデータが変更されました。再度プレビューしてください。');
  if (validation.document.checksum !== String(preview.backup_checksum)) return apiError(c, 409, 'PREVIEW_INVALIDATED', 'Stored preview checksum no longer matches.');
  const plan = buildMergePlan(current.data, validation.document.data,validation.sourceSchemaVersion);
  if (!plan.executable) return c.json({ error:{ code:'MERGE_CONFLICT', message:'Non-destructive merge has conflicts. Nothing was changed.', conflicts:plan.conflicts }, requestId:c.get('requestId') },409);
  const operationId=crypto.randomUUID(),preRestoreBackupId=crypto.randomUUID(),now=new Date().toISOString(),appliedRevision=current.dataRevision+1;
  const statements:D1PreparedStatement[]=[
    c.env.DB.prepare(`UPDATE system_state SET restore_mode=CASE WHEN data_revision=? AND restore_mode=0 THEN 1 ELSE -1 END WHERE id=1`).bind(current.dataRevision),
    c.env.DB.prepare(`INSERT INTO pre_restore_backups (id,restore_operation_id,backup_checksum,backup_json,created_at) VALUES (?,?,?,?,?)`).bind(preRestoreBackupId,operationId,current.checksum,JSON.stringify(current),now),
    c.env.DB.prepare(`INSERT INTO restore_operations (id,preview_id,idempotency_key,actor_name,status,applied_revision,created_at) VALUES (?,?,?,?, 'applied',?,?)`).bind(operationId,body.previewId,key,body.actorName,appliedRevision,now),
  ];
  for(const tableKey of insertOrder){const rows=plan.additions[tableKey];if(rows.length)statements.push(c.env.DB.prepare(insertFromJsonSql(tables[tableKey])).bind(JSON.stringify(rows)));}
  statements.push(c.env.DB.prepare(`UPDATE restore_previews SET status='applied' WHERE id=? AND status='pending'`).bind(body.previewId));
  statements.push(c.env.DB.prepare(`UPDATE system_state SET data_revision=?,restore_mode=0,updated_at=? WHERE id=1 AND restore_mode=1`).bind(appliedRevision,now));
  try {
    await c.env.DB.batch(statements);
  } catch {
    const duplicate=await c.env.DB.prepare(`SELECT ro.*,pb.id AS pre_restore_backup_id FROM restore_operations ro LEFT JOIN pre_restore_backups pb ON pb.restore_operation_id=ro.id WHERE ro.idempotency_key=?`).bind(key).first<Row>();
    if(duplicate)return c.json({operationId:duplicate.id,preRestoreBackupId:duplicate.pre_restore_backup_id,appliedRevision:duplicate.applied_revision,duplicateSuppressed:true});
    const used=await c.env.DB.prepare(`SELECT id FROM restore_operations WHERE preview_id=?`).bind(body.previewId).first<Row>();
    if(used)return apiError(c,409,'PREVIEW_ALREADY_USED','This preview was already applied.');
    return apiError(c,409,'MERGE_ATOMIC_FAILURE','The merge failed atomically. No asset or history rows were changed.');
  }
  return c.json({operationId,preRestoreBackupId,appliedRevision,duplicateSuppressed:false,mergeMode:plan.mode,addCounts:plan.addCounts,skipCounts:plan.skipCounts});
});

backupApp.get('/pre-restore/:id', async (c) => {
  const row = await c.env.DB.prepare('SELECT backup_json FROM pre_restore_backups WHERE id=?').bind(c.req.param('id')).first<Row>();
  if (!row) return apiError(c, 404, 'BACKUP_NOT_FOUND', '直前退避バックアップが見つかりません。');
  c.header('Content-Type', 'application/json; charset=utf-8');
  c.header('Content-Disposition', `attachment; filename="oshin-before-restore-${c.req.param('id')}.json"`);
  c.header('Cache-Control', 'no-store');
  return c.body(String(row.backup_json));
});

export { FORMAT, SCHEMA_VERSION, MAX_BYTES, CONFIRMATION, EN_CONFIRMATION, readBackup, validateBackup, buildMergePlan };
