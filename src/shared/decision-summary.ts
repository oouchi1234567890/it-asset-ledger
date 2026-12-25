import type { CostDecision } from './cost';
import type { BalancePool } from './demand';

export type DecisionPool = BalancePool & { cost: CostDecision };
export type BalanceResponse = {
  asOf: string;
  period: { start: string; end: string };
  pools: DecisionPool[];
  timeline: Array<{ date: string; pools: BalancePool[] }>;
  notice: string;
};

export type QuantityTotal = { calculationUnit: string; quantity: number };
export type MoneyTotal = { currency: string; amount: number };

export const decisionPreviewLimit = 2;
export const oraclePaymentUnmatched = (pool: DecisionPool) => Boolean(pool.oracleMetric && !pool.cost.termId);

export function formatDecisionTimelinePool(pool: BalancePool, locale: 'ja' | 'en') {
  const metric = pool.oracleMetric === 'processor' ? 'Processor' : pool.oracleMetric === 'nup' ? 'NUP' : '';
  const basis = pool.oracleMetricBasis === 'demo_fixture' ? (locale === 'en' ? 'DEMO fixture' : 'DEMO・架空') : pool.oracleMetricBasis === 'contract_recorded' ? (locale === 'en' ? 'Contract record' : '契約記録') : '';
  const name = metric ? `${pool.productName} [${metric}${basis ? ` / ${basis}` : ''}]` : pool.productName;
  const result = pool.status === 'calculated' ? (pool.shortage ? `不足 ${pool.shortage}` : `計算上余剰 ${pool.calculatedSurplus}`) : '未判定';
  if (locale === 'ja') return `${name}: ${result}`;
  return `${name}: ${pool.status === 'calculated' ? (pool.shortage ? `shortage ${pool.shortage}` : `surplus ${pool.calculatedSurplus}`) : 'undetermined'}`;
}
export function decisionPreviewPools(pools: DecisionPool[], field: 'shortage' | 'calculatedSurplus') {
  const matching = pools.filter(pool => pool.status === 'calculated' && pool[field] !== null && pool[field] > 0);
  return { visible: matching.slice(0, decisionPreviewLimit), remaining: Math.max(0, matching.length - decisionPreviewLimit) };
}

export type DecisionSummary = {
  hasPools: boolean;
  short: number;
  surplus: number;
  unknown: number;
  shortageByUnit: QuantityTotal[];
  surplusByUnit: QuantityTotal[];
  purchaseByCurrency: MoneyTotal[];
  referenceMonthlyByCurrency: MoneyTotal[];
  avoidableByCurrency: MoneyTotal[];
  purchaseUncalculated: number;
  referenceMonthlyUncalculated: number;
  avoidableUncalculated: number;
  purchase: number | null;
  avoidable: number | null;
};

function quantities(pools: DecisionPool[], field: 'shortage' | 'calculatedSurplus') {
  const totals = new Map<string, number>();
  for (const pool of pools) {
    const value = pool[field];
    if (value === null || value <= 0) continue;
    totals.set(pool.calculationUnit, (totals.get(pool.calculationUnit) ?? 0) + value);
  }
  return [...totals.entries()]
    .map(([calculationUnit, quantity]) => ({ calculationUnit, quantity }))
    .sort((a, b) => a.calculationUnit.localeCompare(b.calculationUnit));
}

function moneyTotals(pools: DecisionPool[], select: (pool: DecisionPool) => number | null) {
  const totals = new Map<string, number>();
  let uncalculated = 0;
  for (const pool of pools) {
    const value = select(pool);
    const currency = pool.cost.currency;
    if (value === null || !currency) {
      uncalculated += 1;
      continue;
    }
    totals.set(currency, (totals.get(currency) ?? 0) + value);
  }
  return {
    totals: [...totals.entries()]
      .map(([currency, amount]) => ({ currency, amount }))
      .sort((a, b) => a.currency.localeCompare(b.currency)),
    uncalculated,
  };
}

export function buildDecisionSummary(pools: DecisionPool[]): DecisionSummary {
  const shortPools = pools.filter(pool => (pool.shortage ?? 0) > 0);
  const surplusPools = pools.filter(pool => (pool.calculatedSurplus ?? 0) > 0);
  const purchase = moneyTotals(shortPools, pool => pool.cost.purchaseSubtotalExTax);
  const referenceMonthly = moneyTotals(surplusPools, pool => pool.cost.referenceSurplusMonthlyExTax);
  const avoidable = moneyTotals(surplusPools, pool => pool.cost.avoidablePeriodExTax);
  return {
    hasPools: pools.length > 0,
    short: shortPools.length,
    surplus: surplusPools.length,
    unknown: pools.filter(pool => pool.status !== 'calculated' || pool.cost.status !== 'calculated').length,
    shortageByUnit: quantities(shortPools, 'shortage'),
    surplusByUnit: quantities(surplusPools, 'calculatedSurplus'),
    purchaseByCurrency: purchase.totals,
    referenceMonthlyByCurrency: referenceMonthly.totals,
    avoidableByCurrency: avoidable.totals,
    purchaseUncalculated: purchase.uncalculated,
    referenceMonthlyUncalculated: referenceMonthly.uncalculated,
    avoidableUncalculated: avoidable.uncalculated,
    purchase: !pools.length || purchase.uncalculated ? null : purchase.totals.reduce((sum, item) => sum + item.amount, 0),
    avoidable: !pools.length || avoidable.uncalculated ? null : avoidable.totals.reduce((sum, item) => sum + item.amount, 0),
  };
}
