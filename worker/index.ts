import { Hono, type Context } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { isAllowedOrigin, isLocalDemoRequest, verifyAccessJwt, type AuthResult } from './auth';
import {
  calculationUnits,
  contractTypes,
  createModes,
  consumptionModes,
  quantityNormalizationModes,
  purchaseUnits,
  recordStatuses,
  renewalOptions,
  validateLicense,
  type LicenseCreateInput,
  type LicenseRecord,
} from '../src/shared/license';
import {
  calculateMetrics,
  eligibility,
  type AllocationRecord,
  type ServerRecord,
} from '../src/shared/assets';
import { simulateServerCapacity, validateCapacitySimulation, type CapacitySimulationInput } from '../src/shared/simulation';
import { simulateOracle, validateOracleSimulation, type OraclePriceInput, type OracleSimulationInput } from '../src/shared/oracle';
import { backupApp } from './backup';
import { reuseApp } from './reuse';
import { microsoftApp } from './microsoft';
import { azureApp } from './azure';
import { awsApp } from './aws';
import { hardwareApp } from './hardware';
import { lifecycleApp } from './lifecycle';
import { oracleCloudApp } from './oracle-cloud';
import { manualConsumptionApp } from './manual-consumption';
import { demandApp } from './demand';
import { costApp } from './cost';
import { buildHoldingSummary, todayInJst, validOverviewDate, type LicenseHistoryEntry, type LicenseLifecycleEntry } from '../src/shared/overview';
import { buildContractPeriodSummary } from '../src/shared/contractSummary';
import type { ManualConsumptionRecord } from '../src/shared/manualConsumption';

type Bindings = { DB: D1Database; ACCESS_TEAM_DOMAIN?: string; ACCESS_AUD?: string; ACCESS_ADMIN_SUB?: string };
type Variables = { requestId: string; authActor: Extract<AuthResult, { ok: true }>['actor'] };

export const app = new Hono<{ Bindings: Bindings; Variables: Variables }>();

app.use('*', secureHeaders());
app.use('/api/*', async (c, next) => {
  const requestId = crypto.randomUUID();
  c.set('requestId', requestId);
  c.header('X-Request-Id', requestId);
  c.header('Cache-Control', 'no-store');
  await next();
});
app.use('/api/*', async (c, next) => {
  const localDemo = isLocalDemoRequest(new URL(c.req.url), import.meta.env.DEV);
  if (!isAllowedOrigin(c.req.raw, { allowMissingMutationOrigin: localDemo })) return c.json({ error: { code: 'ORIGIN_FORBIDDEN', message: '同一オリジンから操作してください。' }, requestId: c.get('requestId') }, 403);
  if (localDemo) {
    c.set('authActor', { email: 'demo@example.invalid', subject: 'local-demo', role: 'demo', expiresAt: null });
    return next();
  }
  const result = await verifyAccessJwt(c.req.header('Cf-Access-Jwt-Assertion') ?? null, {
    teamDomain: c.env.ACCESS_TEAM_DOMAIN, audience: c.env.ACCESS_AUD, adminSubject: c.env.ACCESS_ADMIN_SUB,
  });
  if (!result.ok) return c.json({ error: { code: result.code, message: '認証または権限を確認できません。' }, requestId: c.get('requestId') }, result.status);
  c.set('authActor', result.actor);
  return next();
});

type AppContext = Context<{ Bindings: Bindings; Variables: Variables }>;
function errorResponse(c: AppContext, status: 400 | 404 | 409 | 415 | 500, code: string, message: string, fields?: Record<string, string>) {
  return c.json({ error: { code, message, ...(fields ? { fields } : {}) }, requestId: c.get('requestId') }, status);
}

const allowedKeys = new Set([
  'mode', 'sourceContractNumber', 'manufacturer', 'productName', 'productVersion', 'editionPlan',
  'contractType', 'purchaseQuantity', 'purchaseUnit', 'calculationUnit', 'consumptionMode', 'vendor', 'purchaseDate',
  'quantityNormalizationMode', 'oracleMetric', 'oracleMetricBasis',
  'startDate', 'endDate', 'renewalOption', 'nextRenewalDate', 'cancellationDeadline',
  'ownerOrganization', 'allowedEnvironment', 'evidenceReference', 'openQuestions', 'managerName',
  'department', 'recordStatus',
]);

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function optionalText(value: unknown): string | undefined {
  const result = text(value);
  return result || undefined;
}

function parseInput(body: Record<string, unknown>): LicenseCreateInput {
  return {
    mode: text(body.mode) as LicenseCreateInput['mode'],
    sourceContractNumber: optionalText(body.sourceContractNumber),
    manufacturer: text(body.manufacturer),
    productName: text(body.productName),
    productVersion: optionalText(body.productVersion),
    editionPlan: optionalText(body.editionPlan),
    contractType: text(body.contractType) as LicenseCreateInput['contractType'],
    purchaseQuantity: body.purchaseQuantity as number,
    purchaseUnit: text(body.purchaseUnit) as LicenseCreateInput['purchaseUnit'],
    calculationUnit: text(body.calculationUnit) as LicenseCreateInput['calculationUnit'],
    consumptionMode: text(body.consumptionMode || 'none') as LicenseCreateInput['consumptionMode'],
    quantityNormalizationMode: text(body.quantityNormalizationMode || 'product_rule') as LicenseCreateInput['quantityNormalizationMode'],
    oracleMetric: optionalText(body.oracleMetric) as LicenseCreateInput['oracleMetric'],
    oracleMetricBasis: optionalText(body.oracleMetricBasis) as LicenseCreateInput['oracleMetricBasis'],
    vendor: optionalText(body.vendor),
    purchaseDate: optionalText(body.purchaseDate),
    startDate: optionalText(body.startDate),
    endDate: optionalText(body.endDate),
    renewalOption: text(body.renewalOption) as LicenseCreateInput['renewalOption'],
    nextRenewalDate: optionalText(body.nextRenewalDate),
    cancellationDeadline: optionalText(body.cancellationDeadline),
    ownerOrganization: text(body.ownerOrganization),
    allowedEnvironment: optionalText(body.allowedEnvironment),
    evidenceReference: optionalText(body.evidenceReference),
    openQuestions: optionalText(body.openQuestions),
    managerName: text(body.managerName),
    department: text(body.department),
    recordStatus: text(body.recordStatus) as LicenseCreateInput['recordStatus'],
  };
}

type LicenseRow = Record<string, unknown>;
const maybeString = (value: unknown) => typeof value === 'string' ? value : undefined;
function rowToRecord(row: LicenseRow): LicenseRecord {
  return {
    id: String(row.id), managementCode: String(row.management_code),
    sourceContractNumber: maybeString(row.source_contract_number), manufacturer: String(row.manufacturer),
    productName: String(row.product_name), productVersion: maybeString(row.product_version),
    editionPlan: maybeString(row.edition_plan), contractType: String(row.contract_type) as LicenseRecord['contractType'],
    purchaseQuantity: Number(row.purchase_quantity), purchaseUnit: String(row.purchase_unit) as LicenseRecord['purchaseUnit'],
    conversionFactor: row.conversion_factor === null ? null : Number(row.conversion_factor),
    calculatedLicenses: row.calculated_licenses === null ? null : Number(row.calculated_licenses),
    calculationUnit: String(row.calculation_unit) as LicenseRecord['calculationUnit'], consumptionMode: String(row.consumption_mode ?? 'none') as LicenseRecord['consumptionMode'], quantityNormalizationMode: String(row.quantity_normalization_mode ?? 'product_rule') as LicenseRecord['quantityNormalizationMode'], oracleMetric: maybeString(row.oracle_metric) as LicenseRecord['oracleMetric'], oracleMetricBasis: maybeString(row.oracle_metric_basis) as LicenseRecord['oracleMetricBasis'], vendor: maybeString(row.vendor),
    purchaseDate: maybeString(row.purchase_date), startDate: maybeString(row.start_date), endDate: maybeString(row.end_date),
    renewalOption: String(row.renewal_option) as LicenseRecord['renewalOption'],
    nextRenewalDate: maybeString(row.next_renewal_date), cancellationDeadline: maybeString(row.cancellation_deadline),
    ownerOrganization: String(row.owner_organization), allowedEnvironment: maybeString(row.allowed_environment),
    evidenceReference: maybeString(row.evidence_reference),
    verificationStatus: String(row.verification_status) as LicenseRecord['verificationStatus'],
    openQuestions: maybeString(row.open_questions), verifiedBy: row.verified_by === null ? null : String(row.verified_by),
    verifiedAt: row.verified_at === null ? null : String(row.verified_at), managerName: String(row.manager_name),
    department: String(row.department), recordStatus: String(row.record_status) as LicenseRecord['recordStatus'],
    createdAt: String(row.created_at), updatedAt: String(row.updated_at), version: Number(row.version),
  };
}

type ServerRow = Record<string, unknown> & { cores_json?: string };
function rowToServer(row: ServerRow): ServerRecord {
  const cores = typeof row.cores_json === 'string' && row.cores_json ? JSON.parse(row.cores_json) as number[] : [];
  return {
    id: String(row.id), managementCode: String(row.management_code), serverName: String(row.server_name),
    ownerOrganization: String(row.owner_organization), environment: String(row.environment), coresPerCpu: cores,
    recordStatus: String(row.record_status) as ServerRecord['recordStatus'], createdAt: String(row.created_at),
    updatedAt: String(row.updated_at), version: Number(row.version),
  };
}

function rowToAllocation(row: Record<string, unknown>): AllocationRecord {
  return {
    id: String(row.id), serverId: String(row.server_id), licenseId: String(row.license_id),
    allocatedQuantity: Number(row.allocated_quantity), status: String(row.status) as AllocationRecord['status'],
    createdAt: String(row.created_at), updatedAt: String(row.updated_at),
    releasedAt: row.released_at === null ? null : String(row.released_at), createdBy: String(row.created_by),
    releasedBy: row.released_by === null ? null : String(row.released_by), version: Number(row.version),
  };
}

function todayInTokyo(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

async function loadAssetState(db: D1Database) {
  const [licenseResult, serverResult, allocationResult] = await db.batch([
    db.prepare('SELECT * FROM license_holdings ORDER BY updated_at DESC'),
    db.prepare(`SELECT s.*, COALESCE((SELECT json_group_array(physical_cores) FROM (SELECT physical_cores FROM server_cpu WHERE server_id = s.id ORDER BY socket_index)), '[]') AS cores_json FROM servers s WHERE s.hardware_kind='server' ORDER BY s.updated_at DESC`),
    db.prepare('SELECT * FROM allocations ORDER BY created_at DESC'),
  ]);
  return {
    licenses: (licenseResult.results as LicenseRow[]).map(rowToRecord),
    servers: (serverResult.results as ServerRow[]).map(rowToServer),
    allocations: (allocationResult.results as Record<string, unknown>[]).map(rowToAllocation),
  };
}

function parseVersionHeader(value: string | undefined): number | null {
  if (!value) return null;
  const normalized = value.replace(/^W\//, '').replaceAll('"', '');
  const parsed = Number(normalized);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

async function findUserEntitlementDuplicate(db:D1Database,input:LicenseCreateInput,excludeId?:string):Promise<LicenseRow|null>{
  if(input.mode!=='confirmed'||input.quantityNormalizationMode!=='user_entitlement_1to1')return null;
  const contract=input.sourceContractNumber?.trim()||null,evidence=input.evidenceReference?.trim()||null;
  if(!contract&&!evidence)return null;
  return db.prepare(`SELECT * FROM license_holdings WHERE record_status='active' AND verification_status='confirmed' AND quantity_normalization_mode='user_entitlement_1to1' AND id<>COALESCE(?, '') AND ((? IS NOT NULL AND source_contract_number=?) OR (? IS NOT NULL AND evidence_reference=? AND lower(trim(manufacturer))=lower(trim(?)) AND lower(trim(product_name))=lower(trim(?)) AND lower(trim(COALESCE(product_version,'')))=lower(trim(?)) AND lower(trim(COALESCE(edition_plan,'')))=lower(trim(?)))) LIMIT 1`)
    .bind(excludeId??null,contract,contract,evidence,evidence,input.manufacturer,input.productName,input.productVersion??'',input.editionPlan??'').first<LicenseRow>();
}

app.get('/api/health', (c) => c.json({ ok: true, storage: 'local-d1', authentication: c.get('authActor').role !== 'demo' }));
app.get('/api/session', (c) => {
  const actor = c.get('authActor');
  return c.json({ authenticated: actor.role !== 'demo', mode: actor.role, expiresAt: actor.expiresAt });
});

app.get('/api/licenses', async (c) => {
  const result = await c.env.DB.prepare('SELECT * FROM license_holdings ORDER BY updated_at DESC, management_code DESC').all<LicenseRow>();
  return c.json({ items: result.results.map(rowToRecord), count: result.results.length });
});

app.get('/api/renewals/contracts-summary', async (c) => {
  const asOf = c.req.query('asOf') ?? todayInJst();
  const vendor = c.req.query('vendor') ?? 'all';
  if (!['all', 'microsoft', 'oracle'].includes(vendor)) return errorResponse(c, 400, 'INVALID_VENDOR', '対象メーカーを指定してください。');
  if (!validOverviewDate(asOf)) return errorResponse(c, 400, 'INVALID_AS_OF_DATE', '基準日は実在する日付を指定してください。', { asOf: 'YYYY-MM-DD形式の実在する日付が必要です。' });
  const [licenseResult, lifecycleResult] = await c.env.DB.batch([
    c.env.DB.prepare('SELECT * FROM license_holdings ORDER BY management_code'),
    c.env.DB.prepare("SELECT id,entity_id,effective_date,created_at,event_type,next_status,corrected_event_id FROM asset_lifecycle_events WHERE entity_type='license' ORDER BY created_at"),
  ]);
  const lifecycle = (lifecycleResult.results as Record<string, unknown>[]).map((row): LicenseLifecycleEntry => ({ id: String(row.id), entityId: String(row.entity_id), effectiveDate: String(row.effective_date), createdAt: String(row.created_at), eventType: String(row.event_type) as LicenseLifecycleEntry['eventType'], nextStatus: maybeString(row.next_status), correctedEventId: maybeString(row.corrected_event_id) }));
  return c.json(buildContractPeriodSummary((licenseResult.results as LicenseRow[]).map(rowToRecord), lifecycle, asOf, vendor as 'all' | 'microsoft' | 'oracle'));
});

app.get('/api/overview/holdings', async (c) => {
  const asOf = c.req.query('asOf') ?? todayInJst();
  if (!validOverviewDate(asOf)) return errorResponse(c, 400, 'INVALID_AS_OF_DATE', '基準日は実在する日付を指定してください。', { asOf: 'YYYY-MM-DD形式の実在する日付が必要です。' });
  const [licenseResult, allocationResult, historyResult, lifecycleResult, hardwareLinkResult, manualConsumptionResult] = await c.env.DB.batch([
    c.env.DB.prepare('SELECT * FROM license_holdings ORDER BY management_code'),
    c.env.DB.prepare('SELECT * FROM allocations ORDER BY created_at'),
    c.env.DB.prepare('SELECT license_id,operation,changed_fields_json,occurred_at FROM license_change_history ORDER BY occurred_at'),
    c.env.DB.prepare("SELECT id,entity_id,effective_date,created_at,event_type,next_status,corrected_event_id FROM asset_lifecycle_events WHERE entity_type='license' ORDER BY created_at"),
    c.env.DB.prepare("SELECT COUNT(*) count FROM hardware_license_links WHERE relation_type='consumption' AND date(created_at,'+9 hours')<=? AND (retired_at IS NULL OR date(retired_at,'+9 hours')>?)").bind(asOf,asOf),
    c.env.DB.prepare('SELECT * FROM manual_consumption_allocations ORDER BY effective_date,id'),
  ]);
  const history = (historyResult.results as Record<string, unknown>[]).map((row): LicenseHistoryEntry => ({ licenseId: String(row.license_id), operation: String(row.operation), changedFieldsJson: String(row.changed_fields_json), occurredAt: String(row.occurred_at) }));
  const lifecycle = (lifecycleResult.results as Record<string, unknown>[]).map((row): LicenseLifecycleEntry => ({ id: String(row.id), entityId: String(row.entity_id), effectiveDate: String(row.effective_date), createdAt: String(row.created_at), eventType: String(row.event_type) as LicenseLifecycleEntry['eventType'], nextStatus: maybeString(row.next_status), correctedEventId: maybeString(row.corrected_event_id) }));
  const unintegratedOfficeOsLinks=Number((hardwareLinkResult.results[0] as Record<string,unknown>|undefined)?.count??0);
  const manualAllocations=(manualConsumptionResult.results as Record<string,unknown>[]).map((row):ManualConsumptionRecord=>({id:String(row.id),licenseId:String(row.license_id),hardwareId:String(row.hardware_id),allocatedQuantity:Number(row.allocated_quantity),status:String(row.status)as ManualConsumptionRecord['status'],effectiveDate:String(row.effective_date),endedDate:row.ended_date===null?null:String(row.ended_date),endReason:row.end_reason===null?null:String(row.end_reason),notes:row.notes===null?null:String(row.notes),createdBy:String(row.created_by),endedBy:row.ended_by===null?null:String(row.ended_by),createdAt:String(row.created_at),updatedAt:String(row.updated_at),version:Number(row.version)}));
  return c.json(buildHoldingSummary((licenseResult.results as LicenseRow[]).map(rowToRecord), (allocationResult.results as Record<string, unknown>[]).map(rowToAllocation), history, lifecycle, asOf, todayInJst(), unintegratedOfficeOsLinks,manualAllocations));
});

app.get('/api/licenses/:id', async (c) => {
  const row = await c.env.DB.prepare('SELECT * FROM license_holdings WHERE id = ?').bind(c.req.param('id')).first<LicenseRow>();
  return row ? c.json({ item: rowToRecord(row) }) : errorResponse(c, 404, 'NOT_FOUND', '指定された保有ライセンスは見つかりません。');
});

app.post('/api/licenses', async (c) => {
  if (!c.req.header('content-type')?.toLowerCase().includes('application/json')) {
    return errorResponse(c, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type は application/json にしてください。');
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return errorResponse(c, 400, 'INVALID_JSON', 'JSONの形式が不正です。');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return errorResponse(c, 400, 'INVALID_BODY', 'JSONオブジェクトを送信してください。');
  }
  const unknown = Object.keys(body).filter((key) => !allowedKeys.has(key));
  if (unknown.length) {
    return errorResponse(c, 400, 'UNKNOWN_FIELDS', '未定義の項目が含まれています。', { _unknown: unknown.join(', ') });
  }
  const input = parseInput(body as Record<string, unknown>);
  if (!createModes.includes(input.mode) || !contractTypes.includes(input.contractType) ||
      !purchaseUnits.includes(input.purchaseUnit) || !calculationUnits.includes(input.calculationUnit) || !consumptionModes.includes(input.consumptionMode ?? 'none') || !quantityNormalizationModes.includes(input.quantityNormalizationMode ?? 'product_rule') ||
      !renewalOptions.includes(input.renewalOption) || !recordStatuses.includes(input.recordStatus)) {
    const validation = validateLicense(input);
    return errorResponse(c, 400, 'VALIDATION_ERROR', '入力内容を確認してください。', validation.errors);
  }
  const validation = validateLicense(input);
  if (Object.keys(validation.errors).length) {
    return errorResponse(c, 400, 'VALIDATION_ERROR', '入力内容を確認してください。', validation.errors);
  }

  const idempotencyKey = c.req.header('Idempotency-Key');
  if (!idempotencyKey || !/^[0-9a-f-]{36}$/i.test(idempotencyKey)) {
    return errorResponse(c, 400, 'INVALID_IDEMPOTENCY_KEY', 'Idempotency-Key にUUIDを指定してください。');
  }
  const existing = await c.env.DB.prepare('SELECT * FROM license_holdings WHERE idempotency_key = ?').bind(idempotencyKey).first<LicenseRow>();
  if (existing) return c.json({ item: rowToRecord(existing), duplicateSuppressed: true }, 200);
  const duplicate=await findUserEntitlementDuplicate(c.env.DB,input);
  if(duplicate)return errorResponse(c,409,'DUPLICATE_HOLDING_REVIEW_REQUIRED','同じ契約番号、または同じ根拠・製品の確認済みユーザー保有が既にあります。Officeスイートと個別アプリを二重計上していないか確認してください。',{sourceContractNumber:'既存の確認済み保有と重複候補です。'});

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const managementCode = `LIC-${now.slice(0, 10).replaceAll('-', '')}-${id.slice(0, 8).toUpperCase()}`;
  const verificationStatus = input.mode === 'confirmed' ? 'confirmed' : 'needs_review';
  const verifiedBy = input.mode === 'confirmed' ? input.managerName : null;
  const verifiedAt = input.mode === 'confirmed' ? now : null;
  const nullable = (value: string | undefined) => value ?? null;

  const insert = c.env.DB.prepare(`INSERT INTO license_holdings (
    id, management_code, idempotency_key, source_contract_number, manufacturer, product_name, product_version,
    edition_plan, contract_type, purchase_quantity, purchase_unit, conversion_factor, calculated_licenses,
    calculation_unit, consumption_mode, quantity_normalization_mode, vendor, purchase_date, start_date, end_date, renewal_option, next_renewal_date,
    cancellation_deadline, owner_organization, allowed_environment, evidence_reference, verification_status,
    open_questions, verified_by, verified_at, manager_name, department, record_status, created_at, updated_at, oracle_metric, oracle_metric_basis, version
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`).bind(
    id, managementCode, idempotencyKey, nullable(input.sourceContractNumber), input.manufacturer, input.productName,
    nullable(input.productVersion), nullable(input.editionPlan), input.contractType, input.purchaseQuantity,
    input.purchaseUnit, validation.conversionFactor, validation.calculatedLicenses, input.calculationUnit, input.consumptionMode ?? 'none', input.quantityNormalizationMode ?? 'product_rule',
    nullable(input.vendor), nullable(input.purchaseDate), nullable(input.startDate), nullable(input.endDate),
    input.renewalOption, nullable(input.nextRenewalDate), nullable(input.cancellationDeadline), input.ownerOrganization,
    nullable(input.allowedEnvironment), nullable(input.evidenceReference), verificationStatus, nullable(input.openQuestions),
    verifiedBy, verifiedAt, input.managerName, input.department, input.recordStatus, now, now, nullable(input.oracleMetric), nullable(input.oracleMetricBasis),
  );
  const history = c.env.DB.prepare(`INSERT INTO license_change_history
    (id, license_id, operation, changed_fields_json, actor_name, occurred_at) VALUES (?, ?, 'create', ?, ?, ?)`)
    .bind(crypto.randomUUID(), id, JSON.stringify({ mode: input.mode, managementCode, verificationStatus }), input.managerName, now);
  try {
    await c.env.DB.batch([insert, history]);
  } catch (error) {
    const raced = await c.env.DB.prepare('SELECT * FROM license_holdings WHERE idempotency_key = ?').bind(idempotencyKey).first<LicenseRow>();
    if (raced) return c.json({ item: rowToRecord(raced), duplicateSuppressed: true }, 200);
    console.error('license-create-failed', c.get('requestId'), error instanceof Error ? error.message : 'unknown');
    return errorResponse(c, 500, 'DATABASE_ERROR', '保存に失敗しました。入力内容を保持したまま再試行してください。');
  }
  const created = await c.env.DB.prepare('SELECT * FROM license_holdings WHERE id = ?').bind(id).first<LicenseRow>();
  return c.json({ item: rowToRecord(created!), duplicateSuppressed: false }, 201);
});

app.put('/api/licenses/:id', async (c) => {
  const expectedVersion = parseVersionHeader(c.req.header('If-Match'));
  if (expectedVersion === null) return errorResponse(c, 409, 'IF_MATCH_REQUIRED', '更新には現在のversionをIf-Matchで指定してください。');
  let body: unknown;
  try { body = await c.req.json(); } catch { return errorResponse(c, 400, 'INVALID_JSON', 'JSONの形式が不正です。'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return errorResponse(c, 400, 'INVALID_BODY', 'JSONオブジェクトを送信してください。');
  const updateAllowed = new Set([...allowedKeys, 'impactConfirmed']);
  const unknown = Object.keys(body).filter((key) => !updateAllowed.has(key));
  if (unknown.length) return errorResponse(c, 400, 'UNKNOWN_FIELDS', '未定義の項目が含まれています。', { _unknown: unknown.join(', ') });
  const input = parseInput(body as Record<string, unknown>);
  const validation = validateLicense(input);
  if (Object.keys(validation.errors).length) return errorResponse(c, 400, 'VALIDATION_ERROR', '入力内容を確認してください。', validation.errors);
  const row = await c.env.DB.prepare('SELECT * FROM license_holdings WHERE id = ?').bind(c.req.param('id')).first<LicenseRow>();
  if (!row) return errorResponse(c, 404, 'NOT_FOUND', '編集対象の保有ライセンスが見つかりません。');
  const current = rowToRecord(row);
  if (current.oracleMetricBasis && input.oracleMetricBasis !== current.oracleMetricBasis) return errorResponse(c, 409, 'ORACLE_METRIC_BASIS_IMMUTABLE', '登録済みのOracle指標根拠区分は変更できません。DEMOを実契約根拠へ転用しないでください。');
  if (current.oracleMetricBasis === 'demo_fixture' && input.oracleMetric !== current.oracleMetric) return errorResponse(c, 409, 'ORACLE_DEMO_METRIC_IMMUTABLE', 'DEMO保有のProcessor/NUP指標は変更できません。');
  if (current.recordStatus !== input.recordStatus) return errorResponse(c, 409, current.recordStatus === 'active' ? 'LIFECYCLE_RETIRE_REQUIRED' : 'LIFECYCLE_REOPEN_REQUIRED', 'Use the dedicated lifecycle workflow to change active or retired status.');
  if (current.version !== expectedVersion) return errorResponse(c, 409, 'VERSION_CONFLICT', '他の操作で更新されています。一覧から読み直してください。');
  const verificationStatus = input.mode === 'confirmed' ? 'confirmed' : 'needs_review';
  const duplicate=await findUserEntitlementDuplicate(c.env.DB,input,current.id);
  if(duplicate)return errorResponse(c,409,'DUPLICATE_HOLDING_REVIEW_REQUIRED','同じ契約番号、または同じ根拠・製品の確認済みユーザー保有が既にあります。Officeスイートと個別アプリを二重計上していないか確認してください。',{sourceContractNumber:'既存の確認済み保有と重複候補です。'});
  const now = new Date().toISOString();
  const candidate: LicenseRecord = {
    ...input, id: current.id, managementCode: current.managementCode, conversionFactor: validation.conversionFactor,
    calculatedLicenses: validation.calculatedLicenses, verificationStatus,
    verifiedBy: verificationStatus === 'confirmed' ? input.managerName : null,
    verifiedAt: verificationStatus === 'confirmed' ? now : null,
    createdAt: current.createdAt, updatedAt: now, version: current.version + 1,
  };
  const activeAllocatedRow = await c.env.DB.prepare(`SELECT COALESCE((SELECT SUM(allocated_quantity) FROM allocations WHERE license_id=? AND status='active'),0)+COALESCE((SELECT SUM(allocated_quantity) FROM manual_consumption_allocations WHERE license_id=? AND status='active'),0) AS total`).bind(current.id,current.id).first<{ total: number }>();
  const activeAllocated = Number(activeAllocatedRow?.total ?? 0);
  const permanentBoundRow=await c.env.DB.prepare('SELECT COUNT(*) count,COALESCE(SUM(bound_quantity),0) total FROM license_device_bindings WHERE license_id=?').bind(current.id).first<{count:number;total:number}>();
  const permanentBound=Number(permanentBoundRow?.total??0);
  const meaningFields: (keyof LicenseRecord)[] = ['manufacturer', 'productName', 'productVersion', 'editionPlan', 'purchaseUnit', 'calculationUnit', 'consumptionMode', 'quantityNormalizationMode', 'oracleMetric', 'oracleMetricBasis', 'ownerOrganization', 'allowedEnvironment'];
  const meaningChanged = meaningFields.some((field) => (current[field] ?? '') !== (candidate[field] ?? ''));
  const deviceIdentityChanged=meaningChanged||current.sourceContractNumber!==candidate.sourceContractNumber||current.evidenceReference!==candidate.evidenceReference;
  if(permanentBound>0&&deviceIdentityChanged)return errorResponse(c,409,'DEVICE_LOCK_HOLDING_IMMUTABLE',`端末へ恒久固定済みの数量 ${permanentBound} があるため、権利の識別情報・製品・単位・組織・利用範囲は変更できません。`);
  if(permanentBound>0&&(candidate.calculatedLicenses===null||candidate.calculatedLicenses<permanentBound))return errorResponse(c,409,'DEVICE_LOCK_QUANTITY_CONFLICT',`恒久固定済み数量 ${permanentBound} を下回る保有数量には変更できません。`);
  if (activeAllocated > 0 && meaningChanged) return errorResponse(c, 400, 'ACTIVE_ALLOCATION_RESTRICTS_CHANGE', `未解除割当が${activeAllocated}あります。製品・版・単位・組織・利用範囲を変更する前に割当を解除してください。`);
  if (activeAllocated > 0 && (candidate.calculatedLicenses === null || candidate.calculatedLicenses < activeAllocated)) {
    return errorResponse(c, 400, 'ACTIVE_ALLOCATION_EXCEEDS_HOLDING', `未解除割当合計${activeAllocated}を下回る保有数へ変更できません。`, { purchaseQuantity: '割当を先に解除するか、保有数を維持してください。' });
  }
  const state = await loadAssetState(c.env.DB);
  const relatedServers = state.allocations.filter((item) => item.licenseId === current.id && item.status === 'active')
    .map((item) => state.servers.find((server) => server.id === item.serverId)).filter((server): server is ServerRecord => !!server);
  const asOf = todayInTokyo();
  const affectedServers = relatedServers.map((server) => ({ serverId: server.id, serverName: server.serverName, before: eligibility(current, server, asOf), after: eligibility(candidate, server, asOf) }))
    .filter((item) => item.before.eligible !== item.after.eligible || (!item.after.eligible && item.after.reasons.join('|') !== item.before.reasons.join('|')));
  const requiresImpact = (current.verificationStatus === 'confirmed' && verificationStatus !== 'confirmed') ||
    (current.recordStatus === 'active' && candidate.recordStatus !== 'active') || affectedServers.some((item) => item.before.eligible && !item.after.eligible) ||
    (current.verificationStatus === 'confirmed' && current.oracleMetricBasis !== undefined && (current.oracleMetric !== candidate.oracleMetric || current.purchaseQuantity !== candidate.purchaseQuantity || current.purchaseUnit !== candidate.purchaseUnit || current.calculationUnit !== candidate.calculationUnit));
  if (requiresImpact && (body as Record<string, unknown>).impactConfirmed !== true) {
    return c.json({ error: { code: 'IMPACT_CONFIRMATION_REQUIRED', message: '有効割当への影響確認が必要です。' }, impact: affectedServers, requestId: c.get('requestId') }, 409);
  }
  const comparedFields: (keyof LicenseRecord)[] = [...meaningFields, 'sourceContractNumber', 'contractType', 'purchaseQuantity', 'vendor', 'purchaseDate', 'startDate', 'endDate', 'renewalOption', 'nextRenewalDate', 'cancellationDeadline', 'evidenceReference', 'openQuestions', 'managerName', 'department', 'recordStatus', 'verificationStatus', 'calculatedLicenses'];
  if (comparedFields.every((field) => (current[field] ?? null) === (candidate[field] ?? null))) return c.json({ item: current, noChange: true });
  const nullable = (value: string | undefined) => value ?? null;
  const update = await c.env.DB.prepare(`UPDATE license_holdings SET
    source_contract_number=?, manufacturer=?, product_name=?, product_version=?, edition_plan=?, contract_type=?,
    purchase_quantity=?, purchase_unit=?, conversion_factor=?, calculated_licenses=?, calculation_unit=?, consumption_mode=?, quantity_normalization_mode=?, vendor=?,
    purchase_date=?, start_date=?, end_date=?, renewal_option=?, next_renewal_date=?, cancellation_deadline=?,
    owner_organization=?, allowed_environment=?, evidence_reference=?, verification_status=?, open_questions=?, oracle_metric=?, oracle_metric_basis=?,
    verified_by=?, verified_at=?, manager_name=?, department=?, record_status=?, updated_at=?, last_changed_by=?, version=version+1
    WHERE id=? AND version=?`).bind(
      nullable(input.sourceContractNumber), input.manufacturer, input.productName, nullable(input.productVersion), nullable(input.editionPlan), input.contractType,
      input.purchaseQuantity, input.purchaseUnit, validation.conversionFactor, validation.calculatedLicenses, input.calculationUnit, input.consumptionMode ?? 'none', input.quantityNormalizationMode ?? 'product_rule', nullable(input.vendor),
      nullable(input.purchaseDate), nullable(input.startDate), nullable(input.endDate), input.renewalOption, nullable(input.nextRenewalDate), nullable(input.cancellationDeadline),
      input.ownerOrganization, nullable(input.allowedEnvironment), nullable(input.evidenceReference), verificationStatus, nullable(input.openQuestions), nullable(input.oracleMetric), nullable(input.oracleMetricBasis),
      candidate.verifiedBy, candidate.verifiedAt, input.managerName, input.department, input.recordStatus, now, input.managerName, current.id, expectedVersion,
    ).run();
  const updated = await c.env.DB.prepare('SELECT * FROM license_holdings WHERE id = ?').bind(current.id).first<LicenseRow>();
  if (!update.success || Number(update.meta.changes) < 1 || !updated || Number(updated.version) !== expectedVersion + 1) return errorResponse(c, 409, 'VERSION_CONFLICT', '他の操作で更新されています。一覧から読み直してください。');
  return c.json({ item: rowToRecord(updated!), noChange: false, impact: affectedServers });
});

app.get('/api/servers', async (c) => {
  const asOfParam = c.req.query('asOf');
  const asOf = asOfParam && /^\d{4}-\d{2}-\d{2}$/.test(asOfParam) ? asOfParam : todayInTokyo();
  const state = await loadAssetState(c.env.DB);
  return c.json({ items: state.servers.map((server) => ({ ...server, metrics: calculateMetrics(state.licenses, state.servers, state.allocations, server, asOf) })), asOf });
});

app.get('/api/servers/:id', async (c) => {
  const state = await loadAssetState(c.env.DB);
  const server = state.servers.find((item) => item.id === c.req.param('id'));
  if (!server) return errorResponse(c, 404, 'NOT_FOUND', '指定されたサーバーは見つかりません。');
  const asOf = todayInTokyo();
  const allocations = state.allocations.filter((item) => item.serverId === server.id).map((item) => ({ ...item, license: state.licenses.find((license) => license.id === item.licenseId) ?? null }));
  return c.json({ item: { ...server, metrics: calculateMetrics(state.licenses, state.servers, state.allocations, server, asOf), allocations }, asOf });
});

app.post('/api/servers', async (c) => {
  let body: unknown;
  try { body = await c.req.json(); } catch { return errorResponse(c, 400, 'INVALID_JSON', 'JSONの形式が不正です。'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return errorResponse(c, 400, 'INVALID_BODY', 'JSONオブジェクトを送信してください。');
  const input = body as Record<string, unknown>;
  const unknown = Object.keys(input).filter((key) => !['serverName', 'ownerOrganization', 'environment', 'coresPerCpu', 'managerName'].includes(key));
  if (unknown.length) return errorResponse(c, 400, 'UNKNOWN_FIELDS', '未定義の項目が含まれています。', { _unknown: unknown.join(', ') });
  const serverName = text(input.serverName), ownerOrganization = text(input.ownerOrganization), environment = text(input.environment), managerName = text(input.managerName);
  const cores = Array.isArray(input.coresPerCpu) ? input.coresPerCpu : [];
  const fields: Record<string, string> = {};
  if (!serverName) fields.serverName = 'サーバー名を入力してください。';
  if (!ownerOrganization) fields.ownerOrganization = '保有組織を入力してください。';
  if (!environment) fields.environment = '利用環境を入力してください。';
  if (!managerName) fields.managerName = '担当者を入力してください。';
  if (!cores.length || cores.length > 16 || cores.some((value) => !Number.isSafeInteger(value) || Number(value) < 1 || Number(value) > 1024)) fields.coresPerCpu = 'CPUは1〜16基、各物理コア数は1〜1024の整数で入力してください。';
  if (Object.keys(fields).length) return errorResponse(c, 400, 'VALIDATION_ERROR', '入力内容を確認してください。', fields);
  const key = c.req.header('Idempotency-Key');
  if (!key || !/^[0-9a-f-]{36}$/i.test(key)) return errorResponse(c, 400, 'INVALID_IDEMPOTENCY_KEY', 'Idempotency-Key にUUIDを指定してください。');
  const existing = await c.env.DB.prepare(`SELECT s.*, COALESCE((SELECT json_group_array(physical_cores) FROM (SELECT physical_cores FROM server_cpu WHERE server_id=s.id ORDER BY socket_index)), '[]') AS cores_json FROM servers s WHERE idempotency_key=?`).bind(key).first<ServerRow>();
  if (existing) return c.json({ item: rowToServer(existing), duplicateSuppressed: true });
  const id = crypto.randomUUID(), now = new Date().toISOString();
  const managementCode = `SRV-${now.slice(0, 10).replaceAll('-', '')}-${id.slice(0, 8).toUpperCase()}`;
  const statements = [
    c.env.DB.prepare(`INSERT INTO servers (id, management_code, server_name, owner_organization, environment, created_at, updated_at, version, idempotency_key, record_status, asset_code, hardware_kind, is_disposed, last_changed_by) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, 'active', ?, 'server', 0, ?)`).bind(id, managementCode, serverName, ownerOrganization, environment, now, now, key, managementCode, managerName),
    ...cores.map((value, index) => c.env.DB.prepare('INSERT INTO server_cpu (id, server_id, socket_index, physical_cores) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), id, index + 1, Number(value))),
    c.env.DB.prepare(`INSERT INTO server_change_history (id, server_id, operation, snapshot_json, actor_name, occurred_at) VALUES (?, ?, 'create', ?, ?, ?)`).bind(crypto.randomUUID(), id, JSON.stringify({ managementCode, serverName, coresPerCpu: cores }), managerName, now),
    c.env.DB.prepare(`INSERT INTO hardware_change_history (id, hardware_id, operation, snapshot_json, actor_name, occurred_at) VALUES (?, ?, 'create', ?, ?, ?)`).bind(crypto.randomUUID(), id, JSON.stringify({ assetCode: managementCode, hardwareKind: 'server', displayName: serverName }), managerName, now),
  ];
  try { await c.env.DB.batch(statements); } catch (error) {
    const raced = await c.env.DB.prepare(`SELECT s.*, COALESCE((SELECT json_group_array(physical_cores) FROM (SELECT physical_cores FROM server_cpu WHERE server_id=s.id ORDER BY socket_index)), '[]') AS cores_json FROM servers s WHERE idempotency_key=?`).bind(key).first<ServerRow>();
    if (raced) return c.json({ item: rowToServer(raced), duplicateSuppressed: true });
    console.error('server-create-failed', c.get('requestId'), error instanceof Error ? error.message : 'unknown');
    return errorResponse(c, 500, 'DATABASE_ERROR', 'サーバー保存に失敗しました。');
  }
  const created = await c.env.DB.prepare(`SELECT s.*, (SELECT json_group_array(physical_cores) FROM (SELECT physical_cores FROM server_cpu WHERE server_id=s.id ORDER BY socket_index)) AS cores_json FROM servers s WHERE id=?`).bind(id).first<ServerRow>();
  return c.json({ item: rowToServer(created!), duplicateSuppressed: false }, 201);
});

app.get('/api/allocations', async (c) => {
  const result = await c.env.DB.prepare('SELECT * FROM allocations ORDER BY created_at DESC').all<Record<string, unknown>>();
  return c.json({ items: result.results.map(rowToAllocation), count: result.results.length });
});

app.post('/api/simulations/server-capacity', async (c) => {
  let body: unknown;
  try { body = await c.req.json(); } catch { return errorResponse(c, 400, 'INVALID_JSON', 'JSONの形式が不正です。'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return errorResponse(c, 400, 'INVALID_BODY', 'JSONオブジェクトを送信してください。');
  const value = body as Record<string, unknown>;
  const unknown = Object.keys(value).filter((key) => !['licensePoolId', 'coresPerCpu', 'asOf'].includes(key));
  if (unknown.length) return errorResponse(c, 400, 'UNKNOWN_FIELDS', '未定義の項目が含まれています。', { _unknown: unknown.join(', ') });
  const input: CapacitySimulationInput = {
    licensePoolId: text(value.licensePoolId),
    coresPerCpu: Array.isArray(value.coresPerCpu) ? value.coresPerCpu as number[] : [],
    asOf: text(value.asOf) || todayInTokyo(),
  };
  const fields = validateCapacitySimulation(input);
  if (Object.keys(fields).length) return errorResponse(c, 400, 'VALIDATION_ERROR', '入力内容を確認してください。', fields);
  const state = await loadAssetState(c.env.DB);
  try {
    return c.json({ result: simulateServerCapacity(state.licenses, state.allocations, input), readOnly: true });
  } catch (error) {
    const detail = error as Error & { code?: string; fields?: Record<string, string> };
    if (detail.code === 'SIMULATION_POOL_NOT_FOUND') return errorResponse(c, 404, detail.code, detail.message);
    if (detail.fields) return errorResponse(c, 400, 'VALIDATION_ERROR', detail.message, detail.fields);
    throw error;
  }
});

app.post('/api/simulations/oracle', async (c) => {
  let body: unknown;
  try { body = await c.req.json(); } catch { return errorResponse(c, 400, 'INVALID_JSON', 'JSONの形式が不正です。'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return errorResponse(c, 400, 'INVALID_BODY', 'JSONオブジェクトを送信してください。');
  const value = body as Record<string, unknown>;
  const price = (input: unknown): OraclePriceInput => {
    const item = input && typeof input === 'object' && !Array.isArray(input) ? input as Record<string, unknown> : {};
    return { unitPrice: text(item.unitPrice), supportAmount: text(item.supportAmount), currency: text(item.currency), taxBasis: text(item.taxBasis), comparisonPeriod: text(item.comparisonPeriod), quoteExpires: optionalText(item.quoteExpires) };
  };
  const nullableInteger = (input: unknown) => input === null || input === undefined || input === '' ? null : Number(input);
  const input: OracleSimulationInput = {
    edition: text(value.edition) as OracleSimulationInput['edition'], environment: text(value.environment) as OracleSimulationInput['environment'],
    physicalCoresByCpu: Array.isArray(value.physicalCoresByCpu) ? value.physicalCoresByCpu.map(Number) : [],
    installedSockets: nullableInteger(value.installedSockets), maxCapableSockets: nullableInteger(value.maxCapableSockets), cpuThreadsPerInstance: nullableInteger(value.cpuThreadsPerInstance), nupCount: nullableInteger(value.nupCount),
    cpuModel: text(value.cpuModel), coreFactor: text(value.coreFactor), factorSource: text(value.factorSource), factorVersion: text(value.factorVersion), factorApplicabilityConfirmed: value.factorApplicabilityConfirmed === true, factorEvidence: text(value.factorEvidence),
    se2McmConfirmed: value.se2McmConfirmed === true, se2ThreadConditionConfirmed: value.se2ThreadConditionConfirmed === true,
    processorPoolId: optionalText(value.processorPoolId), nupPoolId: optionalText(value.nupPoolId), processorMetricConfirmed: value.processorMetricConfirmed === true, nupMetricConfirmed: value.nupMetricConfirmed === true,
    asOf: text(value.asOf) || todayInTokyo(), processorPrice: price(value.processorPrice), nupPrice: price(value.nupPrice), priceConditionsConfirmed: value.priceConditionsConfirmed === true,
  };
  const fields = validateOracleSimulation(input);
  if (Object.keys(fields).length) return errorResponse(c, 400, 'VALIDATION_ERROR', '入力内容を確認してください。', fields);
  const state = await loadAssetState(c.env.DB);
  return c.json({ result: simulateOracle(state.licenses, state.allocations, input), readOnly: true, mutated: false });
});

app.post('/api/allocations', async (c) => {
  let body: unknown;
  try { body = await c.req.json(); } catch { return errorResponse(c, 400, 'INVALID_JSON', 'JSONの形式が不正です。'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return errorResponse(c, 400, 'INVALID_BODY', 'JSONオブジェクトを送信してください。');
  const input = body as Record<string, unknown>;
  const unknown = Object.keys(input).filter((key) => !['serverId', 'licenseId', 'quantity', 'managerName'].includes(key));
  if (unknown.length) return errorResponse(c, 400, 'UNKNOWN_FIELDS', '未定義の項目が含まれています。', { _unknown: unknown.join(', ') });
  const serverId = text(input.serverId), licenseId = text(input.licenseId), managerName = text(input.managerName), quantity = Number(input.quantity);
  if (!serverId || !licenseId || !managerName || !Number.isSafeInteger(quantity) || quantity < 1) return errorResponse(c, 400, 'VALIDATION_ERROR', 'サーバー、保有契約、担当者、1以上の整数数量を指定してください。');
  const key = c.req.header('Idempotency-Key');
  if (!key || !/^[0-9a-f-]{36}$/i.test(key)) return errorResponse(c, 400, 'INVALID_IDEMPOTENCY_KEY', 'Idempotency-Key にUUIDを指定してください。');
  const existing = await c.env.DB.prepare('SELECT * FROM allocations WHERE idempotency_key=?').bind(key).first<Record<string, unknown>>();
  if (existing) return c.json({ item: rowToAllocation(existing), duplicateSuppressed: true });
  const state = await loadAssetState(c.env.DB), server = state.servers.find((item) => item.id === serverId), license = state.licenses.find((item) => item.id === licenseId);
  if (!server) return errorResponse(c, 404, 'SERVER_NOT_FOUND', '割当先サーバーが見つかりません。');
  if (!license) return errorResponse(c, 404, 'LICENSE_NOT_FOUND', '保有ライセンスが見つかりません。');
  const asOf = todayInTokyo(), check = eligibility(license, server, asOf);
  if (!check.eligible) return errorResponse(c, 400, 'LICENSE_NOT_ELIGIBLE', `この権利は充当できません：${check.reasons.join('、')}`);
  const id = crypto.randomUUID(), now = new Date().toISOString();
  const statement = c.env.DB.prepare(`INSERT INTO allocations
    (id, license_id, server_id, allocated_quantity, status, created_at, updated_at, version, idempotency_key, created_by)
    SELECT ?, ?, ?, ?, 'active', ?, ?, 1, ?, ?
    WHERE EXISTS (
      SELECT 1 FROM license_holdings l JOIN servers s ON s.id = ?
      WHERE l.id = ? AND l.verification_status='confirmed' AND l.record_status='active' AND s.record_status='active' AND s.is_disposed=0
        AND lower(replace(l.manufacturer, ' ', '')) IN ('microsoft','マイクロソフト')
        AND lower(replace(l.product_name, ' ', ''))='sqlserver' AND l.product_version='2025'
        AND lower(l.edition_plan) IN ('standard','スタンダード') AND l.purchase_unit='2core_pack'
        AND l.calculation_unit='core' AND l.conversion_factor=2 AND l.calculated_licenses IS NOT NULL
        AND l.owner_organization=s.owner_organization
        AND (l.allowed_environment LIKE '%オンプレミス%' OR lower(l.allowed_environment) LIKE '%on-prem%')
        AND (l.start_date IS NULL OR l.start_date <= ?) AND (l.end_date IS NULL OR l.end_date >= ?)
        AND ? <= l.calculated_licenses - COALESCE((SELECT SUM(a.allocated_quantity) FROM allocations a WHERE a.license_id=l.id AND a.status='active'), 0)
    )`).bind(id, licenseId, serverId, quantity, now, now, key, managerName, serverId, licenseId, asOf, asOf, quantity);
  try {
    const result = await statement.run();
    const inserted = await c.env.DB.prepare('SELECT id FROM allocations WHERE id=?').bind(id).first<{ id: string }>();
    if (!result.success || Number(result.meta.changes) < 1 || !inserted) return errorResponse(c, 409, 'ALLOCATION_CONFLICT', '同時更新または保有上限により割当できません。最新状態を読み直してください。', { quantity: '他サーバーを含む未割当数を確認してください。' });
  } catch (error) {
    const raced = await c.env.DB.prepare('SELECT * FROM allocations WHERE idempotency_key=?').bind(key).first<Record<string, unknown>>();
    if (raced) return c.json({ item: rowToAllocation(raced), duplicateSuppressed: true });
    console.error('allocation-create-failed', c.get('requestId'), error instanceof Error ? error.message : 'unknown');
    return errorResponse(c, 500, 'DATABASE_ERROR', '割当保存に失敗しました。');
  }
  const created = await c.env.DB.prepare('SELECT * FROM allocations WHERE id=?').bind(id).first<Record<string, unknown>>();
  return c.json({ item: rowToAllocation(created!), duplicateSuppressed: false }, 201);
});

app.post('/api/allocations/:id/release', async (c) => {
  const expectedVersion = parseVersionHeader(c.req.header('If-Match'));
  if (expectedVersion === null) return errorResponse(c, 409, 'IF_MATCH_REQUIRED', '解除には現在のversionをIf-Matchで指定してください。');
  let body: unknown;
  try { body = await c.req.json(); } catch { return errorResponse(c, 400, 'INVALID_JSON', 'JSONの形式が不正です。'); }
  const managerName = body && typeof body === 'object' && !Array.isArray(body) ? text((body as Record<string, unknown>).managerName) : '';
  if (!managerName) return errorResponse(c, 400, 'VALIDATION_ERROR', '解除担当者を入力してください。');
  const now = new Date().toISOString();
  const result = await c.env.DB.prepare(`UPDATE allocations SET status='released', released_at=?, released_by=?, updated_at=?, version=version+1 WHERE id=? AND status='active' AND version=?`)
    .bind(now, managerName, now, c.req.param('id'), expectedVersion).run();
  const updated = await c.env.DB.prepare('SELECT * FROM allocations WHERE id=?').bind(c.req.param('id')).first<Record<string, unknown>>();
  if (!result.success || Number(result.meta.changes) < 1 || !updated || String(updated.status) !== 'released' || Number(updated.version) !== expectedVersion + 1) return errorResponse(c, 409, 'VERSION_CONFLICT', 'すでに解除済みか、他の操作で更新されています。');
  return c.json({ item: rowToAllocation(updated!) });
});

app.route('/api/backups', backupApp);
app.route('/api/reuse-assessments', reuseApp);
app.route('/api/demands', demandApp);
app.route('/api/license-costs', costApp);
app.route('/api/microsoft', microsoftApp);
app.route('/api/azure', azureApp);
app.route('/api/aws', awsApp);
app.route('/api/hardware', hardwareApp);
app.route('/api/manual-consumption', manualConsumptionApp);
app.route('/api/lifecycle', lifecycleApp);
app.route('/api/oracle-cloud', oracleCloudApp);

app.notFound((c) => c.req.path.startsWith('/api/')
  ? errorResponse(c, 404, 'API_NOT_FOUND', 'APIエンドポイントが見つかりません。')
  : c.text('Not found', 404));

app.onError((error, c) => {
  console.error('unhandled-error', c.get('requestId'), error.message);
  return errorResponse(c, 500, 'INTERNAL_ERROR', '予期しないエラーが発生しました。');
});

export default app;
