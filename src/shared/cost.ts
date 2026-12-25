import { demandPoolKey, type BalancePool, type DemandUnit } from "./demand";

export type PriceUnit = "entitlement" | "pack";
export type RecurringPeriod = "none" | "monthly" | "annual";
export type CostSource = "actual_contract" | "quote" | "assumption" | "demo";
export type ReductionTiming =
  "immediate" | "fixed_date" | "renewal" | "not_allowed" | "unknown";
export type Verification = "needs_review" | "confirmed";

export interface LicenseCostInput {
  manufacturer: string;
  productName: string;
  productVersion?: string;
  editionPlan?: string;
  ownerOrganization: string;
  allowedEnvironment?: string;
  calculationUnit: DemandUnit;
  currency: "JPY";
  priceUnit: PriceUnit;
  packSize: number | null;
  minimumPurchaseQuantity: number | null;
  initialPriceExTax: number | null;
  recurringPriceExTax: number | null;
  recurringPeriod: RecurringPeriod;
  taxRateBps: number | null;
  validFrom: string;
  validTo: string;
  sourceType: CostSource;
  evidenceReference?: string;
  verificationStatus: Verification;
  notes?: string;
  managerName: string;
  recordStatus: "active" | "ended" | "cancelled";
  reductionTiming: ReductionTiming;
  earliestReductionDate?: string;
  cancellationDeadline?: string;
  minimumRetainedQuantity: number | null;
  complexPricing: boolean;
  prepaidThroughDate?: string;
  earlyTerminationFeeExTax: number | null;
  constraintVerificationStatus: Verification;
  constraintNotes?: string;
}
export interface LicenseCostTerm extends LicenseCostInput {
  id: string;
  managementCode: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  constraintVersion: number;
}
export function matchingCostTerms(pool: BalancePool, terms: LicenseCostTerm[]) {
  const key = demandPoolKey(pool);
  return terms.filter(term => demandPoolKey(term) === key);
}
export interface PaymentInput {
  eventType: "prepaid" | "scheduled";
  paymentDate: string;
  coverageStart?: string;
  coverageEnd?: string;
  amountExTax: number;
  taxRateBps: number | null;
  evidenceReference?: string;
  notes?: string;
  createdBy: string;
}
export interface PaymentEvent extends PaymentInput {
  id: string;
  costTermId: string;
  createdAt: string;
}
export interface CostDecision {
  purchaseQuantity: number | null;
  purchasePacks: number | null;
  purchaseInitialExTax: number | null;
  purchaseRecurringExTax: number | null;
  purchaseSubtotalExTax: number | null;
  purchaseTax: number | null;
  purchaseTotal: number | null;
  referenceSurplusMonthlyExTax: number | null;
  referenceSurplusAnnualExTax: number | null;
  avoidableCurrentMonthExTax: number | null;
  avoidablePeriodExTax: number | null;
  scheduledExTax: number;
  prepaidExTax: number;
  status:
    "calculated" | "unpriced" | "constraint_unknown" | "complex_unsupported";
  reasons: string[];
  termId?: string;
  currency?: "JPY";
}

export function defaultDecisionPeriod(start: string) {
  const [y, m, d] = start.split("-").map(Number),
    targetYear = y + 1,
    last = new Date(Date.UTC(targetYear, m, 0)).getUTCDate(),
    next = new Date(Date.UTC(targetYear, m - 1, Math.min(d, last)));
  next.setUTCDate(next.getUTCDate() - 1);
  return { start, end: next.toISOString().slice(0, 10) };
}

const date = /^\d{4}-\d{2}-\d{2}$/;
const realDate = (v: string) =>
  date.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const nullableInt = (v: unknown) =>
  v === null || v === "" || v === undefined ? null : Number(v);
export function validateCost(value: Record<string, unknown>) {
  const e: Record<string, string> = {};
  for (const f of [
    "manufacturer",
    "productName",
    "ownerOrganization",
    "managerName",
  ] as const)
    if (!text(value[f])) e[f] = "必須です。";
  if (
    !["core", "user", "device", "server", "other"].includes(
      text(value.calculationUnit),
    )
  )
    e.calculationUnit = "算定単位を選択してください。";
  if (value.currency !== "JPY") e.currency = "初期版はJPYのみです。";
  if (!["entitlement", "pack"].includes(text(value.priceUnit)))
    e.priceUnit = "価格単位を選択してください。";
  const pack = nullableInt(value.packSize),
    min = nullableInt(value.minimumPurchaseQuantity),
    initial = nullableInt(value.initialPriceExTax),
    recurring = nullableInt(value.recurringPriceExTax),
    tax = nullableInt(value.taxRateBps),
    retained = nullableInt(value.minimumRetainedQuantity),
    fee = nullableInt(value.earlyTerminationFeeExTax);
  if (
    value.priceUnit === "pack" &&
    (!Number.isSafeInteger(pack) || Number(pack) < 1)
  )
    e.packSize = "パック価格には1以上のパックサイズが必要です。";
  for (const [f, n, minValue] of [
    ["minimumPurchaseQuantity", min, 1],
    ["initialPriceExTax", initial, 0],
    ["recurringPriceExTax", recurring, 0],
    ["minimumRetainedQuantity", retained, 0],
    ["earlyTerminationFeeExTax", fee, 0],
  ] as const)
    if (n !== null && (!Number.isSafeInteger(n) || n < minValue))
      e[f] = `${minValue}以上の整数にしてください。`;
  if (!["none", "monthly", "annual"].includes(text(value.recurringPeriod)))
    e.recurringPeriod = "請求周期を選択してください。";
  if (recurring !== null && value.recurringPeriod === "none")
    e.recurringPeriod = "継続単価には月額または年額が必要です。";
  if (tax !== null && (!Number.isInteger(tax) || tax < 0 || tax > 10000))
    e.taxRateBps = "税率は0〜100%で入力してください。";
  for (const f of ["validFrom", "validTo"] as const)
    if (!realDate(text(value[f]))) e[f] = "実在する日付が必要です。";
  if (
    text(value.validFrom) &&
    text(value.validTo) &&
    text(value.validTo) < text(value.validFrom)
  )
    e.validTo = "終了日は開始日以降にしてください。";
  if (
    !["actual_contract", "quote", "assumption", "demo"].includes(
      text(value.sourceType),
    )
  )
    e.sourceType = "価格根拠区分を選択してください。";
  if (!["needs_review", "confirmed"].includes(text(value.verificationStatus)))
    e.verificationStatus = "確認状態を選択してください。";
  if (!["active", "ended", "cancelled"].includes(text(value.recordStatus)))
    e.recordStatus = "状態を選択してください。";
  if (
    !["immediate", "fixed_date", "renewal", "not_allowed", "unknown"].includes(
      text(value.reductionTiming),
    )
  )
    e.reductionTiming = "減数条件を選択してください。";
  for (const f of [
    "earliestReductionDate",
    "cancellationDeadline",
    "prepaidThroughDate",
  ] as const) {
    const v = text(value[f]);
    if (v && !realDate(v)) e[f] = "実在する日付が必要です。";
  }
  if (
    value.reductionTiming === "fixed_date" &&
    !text(value.earliestReductionDate)
  )
    e.earliestReductionDate = "指定日減数には最早減数日が必要です。";
  if (value.verificationStatus === "confirmed") {
    if (initial === null && recurring === null)
      e.initialPriceExTax = "確認済み価格には初期または継続単価が必要です。";
    if (tax === null) e.taxRateBps = "税率0%を含め明示してください。";
    if (!text(value.evidenceReference))
      e.evidenceReference = "確認済み価格には根拠が必要です。";
  }
  return e;
}

export const costPoolKey = (
  v: Pick<
    LicenseCostInput,
    | "manufacturer"
    | "productName"
    | "productVersion"
    | "editionPlan"
    | "ownerOrganization"
    | "allowedEnvironment"
    | "calculationUnit"
  >,
) => demandPoolKey(v);
const addDays = (value: string, days: number) => {
  const d = new Date(`${value}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const monthlyOccurrences = (start: string, end: string) => {
  const anchor = new Date(`${start}T00:00:00Z`);
  let count = 0;
  for (let i = 0; i < 1200; i++) {
    const d = new Date(anchor);
    d.setUTCMonth(anchor.getUTCMonth() + i);
    if (d.toISOString().slice(0, 10) > end) break;
    count++;
  }
  return count;
};
const annualOccurrences = (start: string, end: string) => {
  const anchor = new Date(`${start}T00:00:00Z`);
  let count = 0;
  for (let i = 0; i < 100; i++) {
    const d = new Date(anchor);
    d.setUTCFullYear(anchor.getUTCFullYear() + i);
    if (d.toISOString().slice(0, 10) > end) break;
    count++;
  }
  return count;
};
const priceUnits = (quantity: number, term: LicenseCostTerm) =>
  term.priceUnit === "pack"
    ? Math.ceil(quantity / (term.packSize ?? 1))
    : quantity;
export function costDecision(
  pool: BalancePool,
  terms: LicenseCostTerm[],
  payments: PaymentEvent[],
  periodStart: string,
  periodEnd: string,
): CostDecision {
  const base: CostDecision = {
    purchaseQuantity: null,
    purchasePacks: null,
    purchaseInitialExTax: null,
    purchaseRecurringExTax: null,
    purchaseSubtotalExTax: null,
    purchaseTax: null,
    purchaseTotal: null,
    referenceSurplusMonthlyExTax: null,
    referenceSurplusAnnualExTax: null,
    avoidableCurrentMonthExTax: null,
    avoidablePeriodExTax: null,
    scheduledExTax: 0,
    prepaidExTax: 0,
    status: "unpriced",
    reasons: [],
  };
  const applicable = terms.filter(
    (t) =>
      t.recordStatus === "active" &&
      t.verificationStatus === "confirmed" &&
      costPoolKey(t) === pool.key &&
      t.validFrom <= periodStart &&
      t.validTo >= periodStart,
  );
  if (applicable.length > 1) {
    base.reasons.push("price_overlap_ambiguous");
    return base;
  }
  const term = applicable[0];
  if (!term) {
    base.reasons.push("price_not_confirmed");
    return base;
  }
  base.termId = term.id;
  base.currency = "JPY";
  for (const p of payments.filter(
    (p) =>
      p.costTermId === term.id &&
      p.paymentDate >= periodStart &&
      p.paymentDate <= periodEnd,
  )) {
    if (p.eventType === "scheduled") base.scheduledExTax += p.amountExTax;
    else base.prepaidExTax += p.amountExTax;
  }
  if (term.complexPricing) {
    base.status = "complex_unsupported";
    base.reasons.push("complex_pricing_unsupported");
    return base;
  }
  if (pool.shortage !== null) {
    const raw =
      pool.shortage === 0
        ? 0
        : Math.max(pool.shortage, term.minimumPurchaseQuantity ?? 0);
    const q =
      term.priceUnit === "pack"
        ? Math.ceil(raw / (term.packSize ?? 1)) * (term.packSize ?? 1)
        : raw;
    base.purchaseQuantity = q;
    base.purchasePacks =
      term.priceUnit === "pack" && q > 0 ? q / (term.packSize ?? 1) : 0;
    const units = priceUnits(q, term);
    base.purchaseInitialExTax =
      term.initialPriceExTax === null ? null : units * term.initialPriceExTax;
    base.purchaseRecurringExTax =
      term.recurringPriceExTax === null
        ? null
        : units * term.recurringPriceExTax;
    const priced = [
      base.purchaseInitialExTax,
      base.purchaseRecurringExTax,
    ].filter((v): v is number => v !== null);
    if (priced.length)
      base.purchaseSubtotalExTax = priced.reduce((n, v) => n + v, 0);
    if (term.taxRateBps !== null && base.purchaseSubtotalExTax !== null) {
      base.purchaseTax = Math.round(
        (base.purchaseSubtotalExTax * term.taxRateBps) / 10000,
      );
      base.purchaseTotal = base.purchaseSubtotalExTax + base.purchaseTax;
    }
  }
  const reducibleSurplus =
    pool.calculatedSurplus === null
      ? null
      : Math.min(
          pool.calculatedSurplus,
          Math.max(
            0,
            pool.holdingQuantity - (term.minimumRetainedQuantity ?? 0),
          ),
        );
  if (reducibleSurplus !== null && term.recurringPriceExTax !== null) {
    const allocated =
      priceUnits(reducibleSurplus, term) * term.recurringPriceExTax;
    base.referenceSurplusMonthlyExTax =
      term.recurringPeriod === "monthly"
        ? allocated
        : term.recurringPeriod === "annual"
          ? Math.round(allocated / 12)
          : null;
    base.referenceSurplusAnnualExTax =
      term.recurringPeriod === "annual"
        ? allocated
        : term.recurringPeriod === "monthly"
          ? allocated * 12
          : null;
  }
  if (term.validTo < periodEnd) {
    base.reasons.push("price_period_not_covered");
    return base;
  }
  if (
    term.constraintVerificationStatus !== "confirmed" ||
    term.reductionTiming === "unknown"
  ) {
    base.status = "constraint_unknown";
    base.reasons.push("reduction_condition_not_confirmed");
    return base;
  }
  if (term.reductionTiming === "not_allowed") {
    base.avoidableCurrentMonthExTax = 0;
    base.avoidablePeriodExTax = 0;
    base.status = "calculated";
    return base;
  }
  if (
    (term.reductionTiming === "fixed_date" ||
      term.reductionTiming === "renewal") &&
    !term.earliestReductionDate
  ) {
    base.status = "constraint_unknown";
    base.reasons.push("reduction_date_not_confirmed");
    return base;
  }
  if (
    (term.reductionTiming === "fixed_date" || term.reductionTiming === "renewal") &&
    term.cancellationDeadline && term.cancellationDeadline < periodStart
  ) {
    base.status = "constraint_unknown";
    base.reasons.push("cancellation_deadline_passed");
    return base;
  }
  let effective =
    term.reductionTiming === "immediate"
      ? periodStart
      : term.earliestReductionDate!;
  if (term.prepaidThroughDate && term.prepaidThroughDate >= effective)
    effective = addDays(term.prepaidThroughDate, 1);
  if (effective > periodEnd) {
    base.avoidableCurrentMonthExTax = 0;
    base.avoidablePeriodExTax = 0;
    base.status = "calculated";
    return base;
  }
  const recurring =
    term.recurringPeriod === "annual"
      ? base.referenceSurplusAnnualExTax
      : base.referenceSurplusMonthlyExTax;
  base.avoidableCurrentMonthExTax =
    effective.slice(0, 7) === periodStart.slice(0, 7) ? (recurring ?? null) : 0;
  const occurrences =
    term.recurringPeriod === "annual"
      ? annualOccurrences(effective, periodEnd)
      : monthlyOccurrences(effective, periodEnd);
  base.avoidablePeriodExTax =
    recurring === null
      ? null
      : recurring * occurrences - Number(term.earlyTerminationFeeExTax ?? 0);
  if (base.avoidablePeriodExTax !== null)
    base.avoidablePeriodExTax = Math.max(0, base.avoidablePeriodExTax);
  base.status = "calculated";
  return base;
}
