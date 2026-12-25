import { validateLicense, type LicenseCreateInput, type LicenseRecord } from './license';

export const CSV_MAX_BYTES = 1_048_576;
export const CSV_MAX_ROWS = 2_000;
export const CSV_MAX_COLUMNS = 30;
export const CSV_MAX_CELL_LENGTH = 2_000;
export const CSV_IMPORT_CONFIRMATION = 'IMPORT CSV';

export const CSV_IMPORT_HEADERS = [
  'メーカー','製品名','バージョン','エディション/プラン','契約区分','購入数量','購入単位','算定単位',
  '契約/注文番号','購入先','購入日','開始日','利用終了日','自動更新区分','次回更新日','解約通知期限',
  '保有組織','利用可能製品版/環境','根拠参照先','担当者','部署','未確認事項備考','状態',
] as const;

export interface CsvParsedRow { line: number; cells: string[] }
export interface CsvPreviewRow {
  line: number;
  action: 'add' | 'skip' | 'error';
  input: LicenseCreateInput | null;
  errors: string[];
  warnings: string[];
}
export interface CsvAnalysis {
  headers: string[];
  rows: CsvPreviewRow[];
  totalRows: number;
  addCount: number;
  skipCount: number;
  errorCount: number;
  warningCount: number;
  canImport: boolean;
}

export class CsvFormatError extends Error {
  constructor(message: string, public code = 'CSV_FORMAT_ERROR') { super(message); }
}

const dangerousPrefix = /^[\u0000-\u0020]*[=+\-@]/;
export function safeCsvValue(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return dangerousPrefix.test(text) ? `'${text}` : text;
}
export function restoreSafeCsvValue(value: string): string {
  return /^'(?=[\u0000-\u0020]*[=+\-@])/.test(value) ? value.slice(1) : value;
}
export function csvCell(value: unknown): string { return `"${safeCsvValue(value).replace(/"/g, '""')}"`; }
export function buildCsv(headers: readonly string[], rows: readonly (readonly unknown[])[]): string {
  return `\uFEFF${[headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

export function decodeCsvUtf8(bytes: Uint8Array): string {
  if (bytes.byteLength > CSV_MAX_BYTES) throw new CsvFormatError(`CSVは${CSV_MAX_BYTES}バイト以下にしてください。`, 'CSV_TOO_LARGE');
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, ''); }
  catch { throw new CsvFormatError('UTF-8として読み取れません。文字コードをUTF-8で保存してください。', 'CSV_INVALID_UTF8'); }
}

export function parseCsv(textValue: string): CsvParsedRow[] {
  const text = String(textValue).replace(/^\uFEFF/, '');
  const rows: CsvParsedRow[] = [];
  let row: string[] = [], cell = '', quoted = false, line = 1, rowStart = 1;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') { if (text[index + 1] === '"') { cell += '"'; index += 1; } else quoted = false; }
      else { cell += char; if (char === '\n') line += 1; }
      continue;
    }
    if (char === '"') { if (cell !== '') throw new CsvFormatError(`行${line}: 引用符の位置が不正です。`); quoted = true; continue; }
    if (char === ',') { row.push(cell); cell = ''; continue; }
    if (char === '\r' && text[index + 1] === '\n') { row.push(cell); rows.push({ line: rowStart, cells: row }); row = []; cell = ''; index += 1; line += 1; rowStart = line; continue; }
    if (char === '\n') { row.push(cell); rows.push({ line: rowStart, cells: row }); row = []; cell = ''; line += 1; rowStart = line; continue; }
    cell += char;
  }
  if (quoted) throw new CsvFormatError(`行${rowStart}: 引用符が閉じていません。`);
  if (cell !== '' || row.length) { row.push(cell); rows.push({ line: rowStart, cells: row }); }
  while (rows.length && rows[rows.length - 1].cells.every((value) => value === '')) rows.pop();
  if (!rows.length) throw new CsvFormatError('CSVが空です。');
  if (rows.length - 1 > CSV_MAX_ROWS) throw new CsvFormatError(`データ行は${CSV_MAX_ROWS}行以下にしてください。`, 'CSV_TOO_MANY_ROWS');
  for (const item of rows) {
    if (item.cells.length > CSV_MAX_COLUMNS) throw new CsvFormatError(`行${item.line}: 列数は${CSV_MAX_COLUMNS}列以下にしてください。`, 'CSV_TOO_MANY_COLUMNS');
    if (item.cells.some((value) => value.length > CSV_MAX_CELL_LENGTH)) throw new CsvFormatError(`行${item.line}: セルは${CSV_MAX_CELL_LENGTH}文字以下にしてください。`, 'CSV_CELL_TOO_LONG');
  }
  return rows;
}

export function validateImportHeaders(headers: string[]): void {
  const duplicates = headers.filter((header, index) => headers.indexOf(header) !== index);
  if (duplicates.length) throw new CsvFormatError(`列名が重複しています: ${[...new Set(duplicates)].join('、')}`, 'CSV_DUPLICATE_HEADERS');
  const missing = CSV_IMPORT_HEADERS.filter((header) => !headers.includes(header));
  const unknown = headers.filter((header) => !CSV_IMPORT_HEADERS.includes(header as (typeof CSV_IMPORT_HEADERS)[number]));
  if (missing.length) throw new CsvFormatError(`必須列が不足しています: ${missing.join('、')}`, 'CSV_MISSING_HEADERS');
  if (unknown.length) throw new CsvFormatError(`未知の列があります: ${unknown.join('、')}`, 'CSV_UNKNOWN_HEADERS');
  if (headers.length !== CSV_IMPORT_HEADERS.length || headers.some((header, index) => header !== CSV_IMPORT_HEADERS[index])) {
    throw new CsvFormatError('列名と列順を固定テンプレートに一致させてください。', 'CSV_HEADER_ORDER');
  }
}

const contractTypes: Record<string, LicenseCreateInput['contractType']> = { '永続': 'perpetual', 'サブスクリプション': 'subscription', '不明': 'unknown' };
const purchaseUnits: Record<string, LicenseCreateInput['purchaseUnit']> = { '2コアパック': '2core_pack', 'ライセンス': 'license', 'ユーザー': 'user', '端末': 'device', 'サーバー': 'server', 'その他': 'other' };
const calculationUnits: Record<string, LicenseCreateInput['calculationUnit']> = { 'コア': 'core', 'ユーザー': 'user', '端末': 'device', 'サーバー': 'server', 'その他': 'other' };
const renewalOptions: Record<string, LicenseCreateInput['renewalOption']> = { 'あり': 'yes', 'なし': 'no', '不明': 'unknown', '該当なし': 'not_applicable', '': 'unknown' };
const recordStatuses: Record<string, LicenseCreateInput['recordStatus']> = { '有効': 'active', '終了': 'ended', '取消': 'cancelled', '': 'active' };

function optional(value: string): string | undefined { const result = restoreSafeCsvValue(value).trim(); return result || undefined; }
function required(value: string): string { return restoreSafeCsvValue(value).trim(); }
function enumValue<T extends string>(map: Record<string, T>, value: string, label: string, errors: string[]): T {
  const found = map[required(value)];
  if (!found) { errors.push(`${label}が固定値ではありません。`); return Object.values(map)[0]; }
  return found;
}

export function mapImportRow(cells: string[]): { input: LicenseCreateInput; errors: string[] } {
  const errors: string[] = [];
  const quantityText = required(cells[5]);
  const quantity = Number(quantityText);
  if (!/^\d+$/.test(quantityText) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1_000_000_000) errors.push('購入数量は1～1000000000の整数で入力してください。');
  const input: LicenseCreateInput = {
    mode: 'draft', manufacturer: required(cells[0]), productName: required(cells[1]), productVersion: optional(cells[2]),
    editionPlan: optional(cells[3]), contractType: enumValue(contractTypes, cells[4], '契約区分', errors),
    purchaseQuantity: quantity, purchaseUnit: enumValue(purchaseUnits, cells[6], '購入単位', errors),
    calculationUnit: enumValue(calculationUnits, cells[7], '算定単位', errors), sourceContractNumber: optional(cells[8]),
    vendor: optional(cells[9]), purchaseDate: optional(cells[10]), startDate: optional(cells[11]), endDate: optional(cells[12]),
    renewalOption: enumValue(renewalOptions, cells[13], '自動更新区分', errors), nextRenewalDate: optional(cells[14]),
    cancellationDeadline: optional(cells[15]), ownerOrganization: required(cells[16]), allowedEnvironment: optional(cells[17]),
    evidenceReference: optional(cells[18]), managerName: required(cells[19]) || 'デモ利用者', department: required(cells[20]),
    openQuestions: optional(cells[21]), recordStatus: enumValue(recordStatuses, cells[22], '状態', errors),
  };
  errors.push(...Object.values(validateLicense(input).errors));
  return { input, errors: [...new Set(errors)] };
}

const exactFields: (keyof LicenseCreateInput)[] = ['manufacturer','productName','productVersion','editionPlan','contractType','purchaseQuantity','purchaseUnit','calculationUnit','sourceContractNumber','vendor','purchaseDate','startDate','endDate','renewalOption','nextRenewalDate','cancellationDeadline','ownerOrganization','allowedEnvironment','evidenceReference','managerName','department','openQuestions','recordStatus'];
const similarFields: (keyof LicenseCreateInput)[] = ['manufacturer','productName','productVersion','editionPlan','purchaseQuantity','purchaseUnit','calculationUnit','ownerOrganization','allowedEnvironment'];
const keyFor = (value: Partial<LicenseCreateInput>, fields: (keyof LicenseCreateInput)[]) => fields.map((field) => String(value[field] ?? '').trim().toLowerCase()).join('\u001f');
export const exactDuplicateKey = (value: Partial<LicenseCreateInput>) => keyFor(value, exactFields);
export const similarDuplicateKey = (value: Partial<LicenseCreateInput>) => keyFor(value, similarFields);

function recordInput(item: LicenseRecord): LicenseCreateInput {
  return {
    mode: 'draft', sourceContractNumber: item.sourceContractNumber, manufacturer: item.manufacturer, productName: item.productName,
    productVersion: item.productVersion, editionPlan: item.editionPlan, contractType: item.contractType,
    purchaseQuantity: item.purchaseQuantity, purchaseUnit: item.purchaseUnit, calculationUnit: item.calculationUnit,
    vendor: item.vendor, purchaseDate: item.purchaseDate, startDate: item.startDate, endDate: item.endDate,
    renewalOption: item.renewalOption, nextRenewalDate: item.nextRenewalDate, cancellationDeadline: item.cancellationDeadline,
    ownerOrganization: item.ownerOrganization, allowedEnvironment: item.allowedEnvironment, evidenceReference: item.evidenceReference,
    openQuestions: item.openQuestions, managerName: item.managerName, department: item.department, recordStatus: item.recordStatus,
  };
}

export function analyzeCsv(text: string, existing: LicenseRecord[]): CsvAnalysis {
  const parsed = parseCsv(text);
  const headers = parsed[0].cells.map((header, index) => (index === 0 ? header.replace(/^\uFEFF/, '') : header));
  validateImportHeaders(headers);
  const existingExact = new Set(existing.map((item) => exactDuplicateKey(recordInput(item))));
  const existingSimilar = new Set(existing.map((item) => similarDuplicateKey(recordInput(item))));
  const fileExact = new Set<string>(), fileSimilar = new Set<string>();
  const rows = parsed.slice(1).map<CsvPreviewRow>((source) => {
    if (source.cells.length !== CSV_IMPORT_HEADERS.length) return { line: source.line, action: 'error', input: null, errors: [`列数は${CSV_IMPORT_HEADERS.length}列必要です。現在は${source.cells.length}列です。`], warnings: [] };
    const mapped = mapImportRow(source.cells), warnings: string[] = [];
    if (mapped.errors.length) return { line: source.line, action: 'error', input: mapped.input, errors: mapped.errors, warnings };
    const exact = exactDuplicateKey(mapped.input), similar = similarDuplicateKey(mapped.input);
    if (existingExact.has(exact) || fileExact.has(exact)) {
      warnings.push(existingExact.has(exact) ? '既存台帳と完全一致するためスキップします。' : '同じCSV内の先行行と完全一致するためスキップします。');
      return { line: source.line, action: 'skip', input: mapped.input, errors: [], warnings };
    }
    if (existingSimilar.has(similar)) warnings.push('既存台帳に製品・版・数量・単位・組織・利用範囲が似た行があります。');
    if (fileSimilar.has(similar)) warnings.push('同じCSV内に製品・版・数量・単位・組織・利用範囲が似た行があります。');
    fileExact.add(exact); fileSimilar.add(similar);
    return { line: source.line, action: 'add', input: mapped.input, errors: [], warnings };
  });
  const addCount = rows.filter((row) => row.action === 'add').length;
  const skipCount = rows.filter((row) => row.action === 'skip').length;
  const errorCount = rows.filter((row) => row.action === 'error').length;
  const warningCount = rows.filter((row) => row.warnings.length > 0).length;
  return { headers, rows, totalRows: rows.length, addCount, skipCount, errorCount, warningCount, canImport: errorCount === 0 && addCount > 0 };
}

export function importTemplateCsv(): string {
  return buildCsv(CSV_IMPORT_HEADERS, [
    ['Microsoft','SQL Server','2025','Standard','永続','4','2コアパック','コア','DEMO-CSV-001','架空販売店','2026-10-01','2026-10-01','','該当なし','','','架空株式会社 Oshin','オンプレミス物理OS環境','架空注文書 DEMO-CSV-001','デモ利用者','情報システム部','本番利用前に契約条件を確認','有効'],
    ['架空ソフトウェア社','架空バックアップ製品','','','サブスクリプション','10','端末','端末','DEMO-CSV-002','架空販売店','2026-10-02','2026-10-02','2027-10-01','あり','2027-10-01','2027-09-01','架空株式会社 Oshin','オンプレミス端末','架空契約 DEMO-CSV-002','デモ利用者','情報システム部','換算未確認','有効'],
  ]);
}
