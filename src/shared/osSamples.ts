import type { LicenseCreateInput } from './license';
import type { MicrosoftProfileInput } from './microsoft';

export type OsSampleKind = 'windows_client' | 'windows_server' | 'office_365' | 'office_oem';

const commonHolding = {
  mode: 'draft',
  manufacturer: 'Microsoft',
  contractType: 'unknown',
  renewalOption: 'unknown',
  ownerOrganization: '架空株式会社 Oshin',
  managerName: 'デモ利用者',
  department: '情報システム部',
  recordStatus: 'active',
} as const;

export const osHoldingSamples: Record<OsSampleKind, LicenseCreateInput> = {
  windows_client: {
    ...commonHolding,
    productName: 'Windows 11',
    productVersion: '24H2',
    editionPlan: 'Pro',
    purchaseQuantity: 5,
    purchaseUnit: 'device',
    calculationUnit: 'device',
    allowedEnvironment: 'Windows 11 Pro 端末（ダミー条件・実契約で要確認）',
    openQuestions: 'ダミー例です。契約形態、取得・移管条件、利用権、対象端末数を実契約へ置き換えて確認してください。',
  },
  windows_server: {
    ...commonHolding,
    productName: 'Windows Server',
    productVersion: '2025',
    editionPlan: 'Standard',
    purchaseQuantity: 1,
    purchaseUnit: 'other',
    calculationUnit: 'core',
    allowedEnvironment: 'オンプレミスサーバー（ダミー条件・実契約で要確認）',
    openQuestions: 'ダミー例です。コアライセンス数量、最低コア、CAL、仮想化権を実契約へ置き換えて確認してください。購入数量1を必要数とは判定しません。',
  },
  office_365: {
    ...commonHolding,
    productName: 'Microsoft 365 Apps for business',
    productVersion: '',
    editionPlan: 'Monthly commitment',
    contractType: 'subscription',
    purchaseQuantity: 1,
    purchaseUnit: 'user',
    calculationUnit: 'user',
    quantityNormalizationMode: 'product_rule',
    allowedEnvironment: 'DEMOユーザー保有（実テナント・対象組織・利用条件は要確認）',
    openQuestions: '公式製品名の入力例です。価格確認日は2026-10-12ですが、実契約期間・請求条件・価格有効期間は未確認です。実ユーザー割当は作成しません。',
  },
  office_oem: {
    ...commonHolding,
    productName: 'Office',
    productVersion: '',
    editionPlan: 'OEM／プレインストール（正式製品名を要確認）',
    contractType: 'perpetual',
    purchaseQuantity: 1,
    purchaseUnit: 'device',
    calculationUnit: 'device',
    consumptionMode: 'manual_hardware',
    quantityNormalizationMode: 'product_rule',
    allowedEnvironment: '購入時の元端末だけ（端末は未選択・要確認）',
    openQuestions: 'ダミー例です。取得根拠、正式製品名、元端末を確認してください。テンプレートは端末を推測せず、関連付けも保存しません。',
  },
};

const commonProfile: Omit<MicrosoftProfileInput, 'licenseId' | 'productCategory' | 'productFamily' | 'licenseModel' | 'assignmentScope'> = {
  microsoft365Plan: '',
  transferRestriction: 'unknown',
  softwareAssurance: 'unknown',
  virtualizationRights: 'unknown',
  requirementQuantity: null,
  requirementUnit: null,
  requirementStatus: 'needs_review',
  calDependency: 'unknown',
  dependencyNotes: '',
  conditionNotes: '',
  managerName: 'デモ利用者',
};

export const osProfileSamples: Record<OsSampleKind, MicrosoftProfileInput> = {
  windows_client: {
    ...commonProfile,
    licenseId: '',
    productCategory: 'client_os',
    productFamily: 'windows_client',
    licenseModel: 'per_device',
    assignmentScope: 'device',
    conditionNotes: 'ダミー例です。OEM／プリインストールは原則として元のPCにひもづき、廃棄後も他PC向け余剰として扱いません。バンドル、DSP、Officeは個別契約の取得・移管条件と対象端末を確認してください。必要数は未確認のままです。',
  },
  windows_server: {
    ...commonProfile,
    licenseId: '',
    productCategory: 'server_os',
    productFamily: 'windows_server',
    licenseModel: 'per_core',
    assignmentScope: 'core',
    conditionNotes: 'ダミー例です。最低コア、CAL、仮想化権、SAを実契約で確認してください。必要数は未確認のままです。',
  },
  office_365: {
    ...commonProfile,
    licenseId: '',
    productCategory: 'microsoft_365',
    productFamily: 'microsoft_365',
    licenseModel: 'per_user_subscription',
    assignmentScope: 'user',
    transferRestriction: 'not_applicable',
    calDependency: 'none',
    conditionNotes: 'Microsoft 365 Apps for businessの入力例です。実契約・テナント・割当は選択しません。購入ユーザー数を実ユーザー割当数として扱いません。',
  },
  office_oem: {
    ...commonProfile,
    licenseId: '',
    productCategory: 'office_perpetual',
    productFamily: 'custom',
    licenseModel: 'per_device',
    assignmentScope: 'device',
    transferRestriction: 'oem_bound',
    calDependency: 'none',
    conditionNotes: 'ダミー例です。OEM／プレインストール権は実際の関連付け時に元端末へ恒久固定します。このテンプレートは元端末を推測・選択せず、別端末への転用を許可しません。',
  },
};

export function holdingSample(kind: OsSampleKind): LicenseCreateInput {
  return { ...osHoldingSamples[kind] };
}

export function profileSample(kind: OsSampleKind, current: MicrosoftProfileInput): MicrosoftProfileInput {
  return { ...osProfileSamples[kind], licenseId: current.licenseId, managerName: current.managerName };
}
