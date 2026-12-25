import { addDecimalStrings, type AwsAccount, type AwsCommitment, type AwsPriceLine, type AwsResource } from './aws';
import type { AzureArcSqlRecord } from './azure';

export type CloudProvider = 'aws' | 'azure' | 'oracle';
export type OracleSummarySubscription = {
  id: string; subscriptionStatus: string; startDate: string; endDate: string; verificationStatus: string;
  contractTotal: string; contractCurrency: string; nextPaymentDueDate: string;
};
export type OracleSummaryUsage = {
  id: string; subscriptionId: string; estimatedTotal: string | null; currency: string; taxBasis: string;
};
export type CloudSummarySource =
  | { provider: 'aws'; accounts: AwsAccount[]; resources: AwsResource[]; commitments: AwsCommitment[]; priceLines: AwsPriceLine[] }
  | { provider: 'azure'; records: AzureArcSqlRecord[] }
  | { provider: 'oracle'; subscriptions: OracleSummarySubscription[]; usageLines: OracleSummaryUsage[] };
export type CloudAmount = { currency: string; taxBasis: string; amount: string; count: number };
export type CloudSummary = {
  asOf: string; month: string; provider: CloudProvider;
  accountCount: number | null; tenantReferenceCount: number | null; subscriptionReferenceCount: number | null;
  resourceCount: number | null; contractCount: number | null; usageLineCount: number | null;
  referenceAmounts: CloudAmount[]; referenceLineCount: number;
  scheduledUpfront: CloudAmount[]; scheduledUpfrontCount: number;
  monthlyEquivalent: CloudAmount[];
  reasons: Array<{ code: string; count: number }>;
  excluded: Array<{ code: string; count: number }>;
};

const decimal = (value: unknown): value is string => typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value);
const month = (asOf: string) => asOf.slice(0, 7);
const starts = (start: string, asOf: string) => !!start && start <= asOf;
const notEnded = (end: string, asOf: string) => !end || asOf <= end;
const grouped = () => {
  const values = new Map<string, CloudAmount>();
  return {
    add(amount: string, currency: string, taxBasis: string) {
      const key = `${currency}\u001f${taxBasis}`, current = values.get(key);
      values.set(key, { currency, taxBasis, amount: addDecimalStrings(current?.amount ?? '0', amount), count: (current?.count ?? 0) + 1 });
    },
    result: () => [...values.values()].sort((a, b) => `${a.currency}/${a.taxBasis}`.localeCompare(`${b.currency}/${b.taxBasis}`)),
  };
};
const count = (values: Map<string, number>, key: string) => values.set(key, (values.get(key) ?? 0) + 1);
const entries = (values: Map<string, number>) => [...values].map(([code, amount]) => ({ code, count: amount })).sort((a, b) => a.code.localeCompare(b.code));
const usableMoney = (amount: unknown, currency: string, taxBasis: string) => decimal(amount) && /^[A-Z]{3}$/.test(currency) && ['tax_excluded', 'tax_included', 'unknown'].includes(taxBasis);

export function buildCloudSummary(source: CloudSummarySource, asOf: string): CloudSummary {
  const reference = grouped(), upfront = grouped(), equivalent = grouped();
  const reasons = new Map<string, number>(), excluded = new Map<string, number>();
  const result: CloudSummary = {
    asOf, month: month(asOf), provider: source.provider, accountCount: null, tenantReferenceCount: null,
    subscriptionReferenceCount: null, resourceCount: null, contractCount: null, usageLineCount: null,
    referenceAmounts: [], referenceLineCount: 0, scheduledUpfront: [], scheduledUpfrontCount: 0,
    monthlyEquivalent: [], reasons: [], excluded: [],
  };
  if (source.provider === 'aws') {
    const accounts = source.accounts.filter(row => row.recordStatus === 'active');
    const accountIds = new Set(accounts.map(row => row.id));
    result.accountCount = accounts.length;
    for (const row of source.accounts) if (row.recordStatus !== 'active') count(excluded, 'inactive_account');
    const resources = source.resources.filter(row => {
      if (row.recordStatus !== 'active') { count(excluded, 'inactive_resource'); return false; }
      if (!accountIds.has(row.accountId)) { count(excluded, 'inactive_parent'); return false; }
      if (!row.startDate) { count(reasons, 'resource_period_unknown'); return false; }
      if (!starts(row.startDate, asOf)) { count(excluded, 'future_resource'); return false; }
      if (!notEnded(row.retirementDate, asOf)) { count(excluded, 'retired_resource'); return false; }
      return true;
    });
    const resourceIds = new Set(resources.map(row => row.id));
    result.resourceCount = resources.length;
    const commitments = source.commitments.filter(row => {
      if (row.recordStatus !== 'active') { count(excluded, 'inactive_contract'); return false; }
      if (!accountIds.has(row.accountId)) { count(excluded, 'inactive_parent'); return false; }
      if (!row.startDate) { count(reasons, 'contract_period_unknown'); return false; }
      if (!starts(row.startDate, asOf)) { count(excluded, 'future_contract'); return false; }
      if (!notEnded(row.endDate, asOf)) { count(excluded, 'expired_contract'); return false; }
      return true;
    });
    const commitmentIds = new Set(commitments.map(row => row.id));
    result.contractCount = commitments.length;
    const pricedAccounts = new Set<string>(), pricedResources = new Set<string>();
    const seenLines = new Set<string>();
    for (const line of source.priceLines) {
      if (seenLines.has(line.id)) continue;
      seenLines.add(line.id);
      if (!accountIds.has(line.accountId) || (line.resourceId && !resourceIds.has(line.resourceId)) || (line.commitmentId && !commitmentIds.has(line.commitmentId))) {
        count(excluded, 'inactive_or_unmatched_price_line'); continue;
      }
      const resourceParent = line.resourceId ? resources.find(row => row.id === line.resourceId) : undefined;
      const commitmentParent = line.commitmentId ? commitments.find(row => row.id === line.commitmentId) : undefined;
      if ((resourceParent && resourceParent.verificationStatus !== 'confirmed') || (commitmentParent && commitmentParent.verificationStatus !== 'confirmed')) {
        count(reasons, 'unverified_price_parent'); continue;
      }
      if (!usableMoney(line.estimatedTotal, line.currency, line.taxBasis)) { count(reasons, 'price_line_uncalculated'); continue; }
      reference.add(line.estimatedTotal!, line.currency, line.taxBasis);
      result.referenceLineCount += 1;
      pricedAccounts.add(line.accountId);
      if (line.resourceId) pricedResources.add(line.resourceId);
    }
    for (const account of accounts) if (!pricedAccounts.has(account.id)) count(reasons, 'account_without_estimate');
    for (const resource of resources) if (!pricedResources.has(resource.id)) count(reasons, 'resource_without_estimate');
    for (const row of commitments) {
      if (row.verificationStatus !== 'confirmed') { count(reasons, 'unverified_contract'); continue; }
      if (usableMoney(row.monthlyEquivalent, row.costCurrency, row.costTaxBasis)) equivalent.add(row.monthlyEquivalent!, row.costCurrency, row.costTaxBasis);
      else count(reasons, 'monthly_equivalent_unknown');
      if (row.paymentOption === 'no_upfront') continue;
      if (!row.upfrontChargeDate || !decimal(row.upfrontAmount) || !row.costCurrency || !row.costTaxBasis) {
        count(reasons, 'upfront_schedule_unknown'); continue;
      }
      if (row.upfrontChargeDate.slice(0, 7) !== result.month || row.upfrontPaymentStatus === 'paid') continue;
      if (row.upfrontPaymentStatus !== 'unpaid' || !usableMoney(row.upfrontAmount, row.costCurrency, row.costTaxBasis)) {
        count(reasons, 'upfront_schedule_unknown'); continue;
      }
      upfront.add(row.upfrontAmount, row.costCurrency, row.costTaxBasis);
      result.scheduledUpfrontCount += 1;
    }
  } else if (source.provider === 'azure') {
    const records = source.records.filter(row => {
      if (row.resourceKind !== 'azure_arc_sql_server') { count(excluded, 'not_arc_sql'); return false; }
      if (row.activationState !== 'active') { count(excluded, 'inactive_resource'); return false; }
      return true;
    });
    result.resourceCount = records.length;
    result.tenantReferenceCount = new Set(records.map(row => row.tenantReference?.trim().toLowerCase()).filter(Boolean)).size;
    result.subscriptionReferenceCount = new Set(records.map(row => row.subscriptionReference?.trim().toLowerCase()).filter(Boolean)).size;
    for (const row of records) {
      if (row.verificationStatus !== 'confirmed') { count(reasons, 'unverified_resource'); continue; }
      const amount = row.estimateAmount;
      if (amount === null || !Number.isFinite(amount) || amount < 0 || !Number.isFinite(row.estimatedHours ?? NaN) || !/^[A-Z]{3}$/.test(row.currency ?? '')) {
        count(reasons, 'azure_estimate_uncalculated'); continue;
      }
      reference.add(String(amount), row.currency!, 'unknown');
      result.referenceLineCount += 1;
    }
  } else {
    result.usageLineCount = 0;
    const subscriptions = source.subscriptions.filter(row => {
      if (row.subscriptionStatus !== 'active') { count(excluded, 'inactive_contract'); return false; }
      if (!row.startDate) { count(reasons, 'contract_period_unknown'); return false; }
      if (!starts(row.startDate, asOf)) { count(excluded, 'future_contract'); return false; }
      if (!notEnded(row.endDate, asOf)) { count(excluded, 'expired_contract'); return false; }
      return true;
    });
    result.contractCount = subscriptions.length;
    const byId = new Map(subscriptions.map(row => [row.id, row]));
    const seenLines = new Set<string>(), pricedSubscriptions = new Set<string>(), unverifiedSubscriptions = new Set<string>();
    for (const line of source.usageLines) {
      if (seenLines.has(line.id)) continue;
      seenLines.add(line.id);
      const parent = byId.get(line.subscriptionId);
      if (!parent) { count(excluded, 'inactive_or_unmatched_usage_line'); continue; }
      result.usageLineCount = (result.usageLineCount ?? 0) + 1;
      if (parent.verificationStatus !== 'confirmed') { unverifiedSubscriptions.add(parent.id); continue; }
      if (!usableMoney(line.estimatedTotal, line.currency, line.taxBasis)) { count(reasons, 'usage_line_uncalculated'); continue; }
      reference.add(line.estimatedTotal!, line.currency, line.taxBasis);
      result.referenceLineCount += 1;
      pricedSubscriptions.add(parent.id);
    }
    for (const id of unverifiedSubscriptions) count(reasons, 'unverified_contract');
    for (const row of subscriptions) {
      if (!pricedSubscriptions.has(row.id)) count(reasons, 'contract_without_estimate');
      if (row.nextPaymentDueDate?.slice(0, 7) === result.month) count(reasons, 'payment_amount_unscheduled');
    }
  }
  result.referenceAmounts = reference.result();
  result.scheduledUpfront = upfront.result();
  result.monthlyEquivalent = equivalent.result();
  result.reasons = entries(reasons);
  result.excluded = entries(excluded);
  return result;
}
