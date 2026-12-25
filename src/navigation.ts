export type View =
  | 'overview' | 'register' | 'list' | 'renewals' | 'detail' | 'edit'
  | 'hardware' | 'servers' | 'serverDetail' | 'simulation' | 'oracle'
  | 'aws' | 'azure' | 'oracle-cloud' | 'microsoft' | 'contracts' | 'estimates' | 'balance' | 'data';

export type HardwareKindFilter = 'all' | 'server' | 'pc';
export type AssetStateFilter = 'active' | 'inactive' | 'returned' | 'disposed' | 'all';
export type LicenseContractFilter = 'all' | 'perpetual' | 'subscription';

const knownViews = new Set<View>([
  'overview', 'register', 'list', 'renewals', 'detail', 'edit', 'hardware',
  'servers', 'serverDetail', 'simulation', 'oracle', 'aws', 'azure', 'oracle-cloud',
  'microsoft', 'contracts', 'estimates', 'balance', 'data',
]);

export function readNavigation(search: string): {
  view: View;
  hardwareKind: HardwareKindFilter;
  assetState: AssetStateFilter;
  licenseContract: LicenseContractFilter;
} {
  const params = new URLSearchParams(search);
  const requested = params.get('view');
  let view: View = requested && knownViews.has(requested as View) ? requested as View : 'overview';
  // Compatibility for the former Azure tab under Microsoft.
  if (view === 'microsoft' && ['azure', 'azure-arc-sql'].includes(params.get('tab') ?? '')) view = 'azure';
  const kind = params.get('kind');
  const state = params.get('state');
  const contract = params.get('contract');
  return {
    view,
    hardwareKind: kind === 'server' || kind === 'pc' ? kind : 'all',
    assetState: state === 'inactive' || state === 'returned' || state === 'disposed' || state === 'all' ? state : 'active',
    licenseContract: contract === 'perpetual' || contract === 'subscription' ? contract : 'all',
  };
}

export function navigationUrl(
  view: View,
  options: { hardwareKind?: HardwareKindFilter; assetState?: AssetStateFilter; licenseContract?: LicenseContractFilter; oracleCloudTab?: 'subscriptions' | 'resources' | 'usage'; balanceAsOf?: string } = {},
): string {
  const params = new URLSearchParams();
  params.set('view', view);
  if (view === 'hardware' && options.hardwareKind && options.hardwareKind !== 'all') params.set('kind', options.hardwareKind);
  if ((view === 'hardware' || view === 'list') && options.assetState && options.assetState !== 'active') params.set('state', options.assetState);
  if (view === 'list' && options.licenseContract && options.licenseContract !== 'all') params.set('contract', options.licenseContract);
  if (view === 'oracle-cloud' && options.oracleCloudTab && options.oracleCloudTab !== 'subscriptions') params.set('oracleCloudTab', options.oracleCloudTab);
  if (view === 'balance' && options.balanceAsOf && /^\d{4}-\d{2}-\d{2}$/.test(options.balanceAsOf)) params.set('balanceAsOf', options.balanceAsOf);
  return `?${params.toString()}`;
}
