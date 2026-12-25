export type Locale = 'ja' | 'en';
export const LOCALE_STORAGE_KEY = 'oshin-ui-locale-v1';

const en: Record<string, string> = {
  '日本語': 'Japanese', '英語': 'English', '表示言語': 'Language',
  'メインナビゲーション': 'Main navigation', 'Oshin 台帳': 'Oshin Ledger', 'IT資産管理台帳': 'IT Asset Ledger', 'ダミーデータ専用': 'Dummy data only',
  '保有ライセンス登録': 'Register license holding', '保有ライセンス一覧': 'License holdings', '契約期限': 'Contract deadlines', 'サーバー・不足': 'Servers & shortfalls', 'バックアップ・復元': 'Backup & Restore',
  '概要': 'Overview', 'CSV取込': 'CSV import', '準備中': 'Coming soon', '今回未実装': 'Not implemented in this prototype',
  '購入契約単位の保有と、サーバーへの割当は別管理です。': 'Purchased rights and server allocations are managed separately.',
  'ローカル試作・実データ投入禁止': 'Local prototype — no real data', '認証なし／外部公開なし。保存先はこのPCのローカルD1です。': 'No authentication or public access. Data is stored in local D1 on this PC.',
  '保有・契約': 'Holdings & contracts', '契約上の保有権利を登録します。サーバーへの割当はこの画面では行いません。': 'Register contractual license rights. Server allocation is handled separately.', 'サンプル入力': 'Fill sample',
  '基本情報': 'Basic information', '管理番号': 'Management ID', '保存時にサーバーが自動発行し、変更しません。': 'Issued automatically on save and never changed.', '保存時に自動発行': 'Issued on save',
  '正式契約／注文番号（任意）': 'Contract / order number (optional)', 'メーカー *': 'Manufacturer *', '製品名 *': 'Product name *', 'バージョン': 'Version',
  '不明の場合は空欄にできます。': 'Leave blank if unknown.', 'エディション／プラン': 'Edition / plan', '不明・該当なしの場合は空欄にできます。': 'Leave blank if unknown or not applicable.',
  '契約区分 *': 'Contract type *', '永続': 'Perpetual', 'サブスクリプション': 'Subscription', '不明': 'Not specified',
  '数量': 'Quantity', '購入数量 *': 'Purchased quantity *', '購入単位 *': 'Purchase unit *', '算定単位 *': 'Calculation unit *',
  '2コアパック': '2-core pack', 'ライセンス': 'License', 'ユーザー': 'User', '端末': 'Device', 'サーバー': 'Server', 'その他': 'Other', 'コア': 'Core',
  '換算係数': 'Conversion factor', '未確認': 'Unverified', '保有ライセンス数': 'Calculated holdings', '未算定': 'Not calculated',
  '0ではありません。確認済み設定がないため計算しません。': 'This is not zero. No verified conversion rule is available.',
  '購入・契約': 'Purchase & contract', '購入先': 'Vendor', '購入日': 'Purchase date', '開始日': 'Start date', '終了日': 'End date', '次回更新日': 'Next renewal date', '解約通知期限': 'Cancellation notice deadline',
  '更新': 'Renewal', 'あり': 'Yes', 'なし': 'No', '該当なし': 'Not applicable',
  '更新あり': 'Renewal enabled', '更新なし': 'No renewal', '更新不明': 'Renewal not verified',
  '利用条件・管理': 'Usage conditions & management', '保有組織 *': 'Owning organization *', '利用可能製品版・環境': 'Eligible product versions / environments', '根拠参照先': 'Evidence reference',
  '文字列として保存するだけで、URLを自動取得しません。': 'Stored as text only; URLs are not fetched.', '未確認事項備考': 'Open questions / notes', '担当者 *': 'Manager *', '部署 *': 'Department *', '状態': 'Status',
  '有効': 'Active', '終了': 'Ended', '取消': 'Cancelled', 'キャンセル': 'Cancel', '保存中…': 'Saving…', '仮登録': 'Save draft', '確認して登録': 'Confirm & register',
  '「確認して登録」は、デモ利用者本人が入力項目を確認した状態です。契約適合・法的適合を保証しません。要確認の保有は、将来の有効保有数へ自動充当しません。': '“Confirm & register” only records that the demo user reviewed the input. It does not guarantee contractual or legal compliance. Unverified holdings are not counted as available rights.',
  'ローカルD1に保存されたダミーデータです。': 'Dummy data stored in local D1.', '新規登録': 'New registration', '製品': 'Product', '購入': 'Purchased', '保有（算定）': 'Holdings (calculated)', '確認': 'Verification', '更新日時（JST）': 'Updated (JST)', 'まだ登録がありません。': 'No records yet.',
  '要確認': 'Needs review', '確認済み': 'Verified',
  '契約更新確認': 'Contract renewal review', '契約期限一覧': 'Contract deadline list', '期限イベント件数です。同じ契約でも3種類の期限を別件として数え、累積条件同士の件数は重複します。': 'Counts are deadline events, not unique contracts. One contract can produce three events, and cumulative ranges overlap.',
  '期限区分': 'Deadline category', 'すべての期限イベント': 'All deadline events', '期限切れ': 'Overdue', '今日': 'Today', '1〜7日後': 'In 1–7 days', '8〜30日後': 'In 8–30 days', '今日〜90日後': 'Today through 90 days', '今日〜180日後': 'Today through 180 days', '今日〜1年後': 'Today through one year', '30日超': 'More than 30 days', '買い切り': 'Perpetual purchase', '未設定': 'Not set',
  '1〜7日後（排他的区分）': 'In 1–7 days (exclusive band)', '8〜30日後（排他的区分）': 'In 8–30 days (exclusive band)', '今日〜90日後（累積・両端含む）': 'Today through 90 days (cumulative, inclusive)', '今日〜180日後（累積・両端含む）': 'Today through 180 days (cumulative, inclusive)', '今日〜翌年同日（累積・両端含む）': 'Today through the same date next year (cumulative, inclusive)', '30日超（排他的区分）': 'More than 30 days (exclusive band)', '買い切り（永続契約・日付なし）': 'Perpetual purchase (no date)',
  '並べ替え': 'Sort', '期限が近い順': 'Nearest deadline first', '期限が遠い順': 'Farthest deadline first', '管理番号順': 'Management ID', '条件をクリア': 'Clear filters',
  '「未設定」は期限なしの確定ではありません。': '“Not set” does not confirm that no deadline exists.', '明示的な永続契約の日付なし項目だけを「買い切り」と表示します。買い切りでも登録済みの日付は期限イベントとして表示します。': 'Only undated fields on explicitly perpetual contracts are shown as “Perpetual purchase.” Existing dates remain visible as deadline events.',
  '日付': 'Date', '契約': 'Contract', '担当・更新': 'Manager / renewal', '操作': 'Actions', '条件に一致する期限情報はありません。': 'No deadline events match these filters.', '期限なしとは確定していません': 'No deadline has not been confirmed', '契約区分: 永続／この期限項目は適用なし': 'Contract type: perpetual / this deadline is not applicable', '詳細': 'Details', '編集': 'Edit',
  '編集をキャンセル': 'Cancel editing', '製品・数量・適用条件': 'Product, quantity & eligibility', '確認状態': 'Verification status', '更新後の保有数': 'Updated holdings', '契約更新情報': 'Contract renewal information', '未設定は「期限なし」の確定ではありません。根拠資料を確認して入力してください。': 'Blank dates do not confirm that no deadline exists. Check the supporting documents.', '正式契約／注文番号': 'Contract / order number', '更新内容を確認': 'Review update', '更新中…': 'Updating…',
  '有効割当への影響確認': 'Confirm impact on active allocations', 'この変更後、次のサーバーで充当対象外になります。データは削除せず、割当履歴を保持します。': 'After this change, these servers will no longer be eligible. Allocation history will be retained.', '影響を確認して更新': 'Confirm impact & update',
  'サーバー・割当': 'Servers & allocations', 'サーバーと不足判定': 'Servers and shortfall assessment', '物理CPU構成を登録し、保有契約とは別に割当を管理します。': 'Register physical CPU configurations and manage allocations separately from holdings.', 'ダミーサーバー登録': 'Register dummy server', 'サーバー名 *': 'Server name *', '組織 *': 'Organization *', '環境 *': 'Environment *', 'CPUごとの物理コア数 *': 'Physical cores per CPU *', '例: 6,6（CPU 2基・各6コア）': 'Example: 6,6 (two CPUs, six cores each)', 'サーバー登録': 'Register server', 'CPU構成': 'CPU configuration', '必要': 'Required', '有効割当': 'Effective allocation', '割当不足': 'Allocation shortfall', '利用可能未割当': 'Eligible unallocated', '追加購入': 'Additional purchase', 'サーバーはまだありません。': 'No servers yet.', '暫定値・未確認保有あり': 'Provisional — unverified holdings exist', '一覧へ戻る': 'Back to list', '暫定追加購入': 'Provisional additional purchase',
  '追加購入必要は確定できません。': 'Additional purchase cannot be confirmed.', '関連する未確認保有があります。条件確認後に再計算してください。': 'Related unverified holdings exist. Recalculate after verification.', '保有契約を割当': 'Allocate a holding', '保有ライセンス': 'License holding', '選択してください': 'Select one', '割当数': 'Allocation quantity', '割当を保存': 'Save allocation', '保有契約': 'Holding', '登録日時（JST）': 'Created (JST)', '割当はまだありません。': 'No allocations yet.', '解除済み': 'Released', '失効': 'Expired', '解除': 'Release',
  'データ管理': 'Data management', 'DB版バックアップ・復元': 'D1 backup & restore', 'DB版専用のJSONです。旧localStorage試作のファイルは自動移行しません。': 'This JSON format is only for the D1 version. Old localStorage files are not migrated automatically.', 'バックアップを書き出す': 'Export backup', 'JSONをダウンロード': 'Download JSON', 'バックアップを検証': 'Validate backup', 'DB版JSONファイル': 'D1 JSON file', '復元前プレビュー': 'Restore preview', 'バックアップ作成日時': 'Backup created', 'プレビュー有効期限': 'Preview expires', '基準リビジョン': 'Base revision', '区分': 'Category', '現在': 'Current', '復元後': 'After restore', '差分': 'Difference', 'この操作は現在のDB内容をバックアップ内容へ入れ替えます。': 'This operation replaces the current database with the backup contents.', '実行直前の状態は別バックアップとして保存されます。プレビュー後に変更があれば拒否されます。': 'The pre-restore state is saved separately. Changes after preview cause rejection.', '確認して復元': 'Confirm & restore', '復元中…': 'Restoring…', '復元完了': 'Restore complete', '適用リビジョン': 'Applied revision', '復元直前バックアップを保存': 'Save pre-restore backup',
  '登録結果・詳細': 'Registration result & details', '購入数量': 'Purchased quantity', '未知換算（0ではありません）': 'Conversion not configured (not zero)', '有効保有数へは充当しません': 'Not counted as available holdings', '保存内容': 'Saved data', '内部ID': 'Internal ID', '未登録': 'Not registered', '購入単位／算定単位': 'Purchase / calculation unit', '保有組織': 'Owning organization', '担当': 'Manager',
  'RUN LOCAL RESTORE': 'RUN LOCAL RESTORE',
  'CPU行': 'CPU rows', '割当': 'Allocations', '保有変更履歴': 'Holding change history', '割当履歴': 'Allocation history', 'サーバー履歴': 'Server history', '取込履歴': 'Import history',
  '対象製品・版が異なります': 'Product or version does not match', '算定単位がコアではありません': 'Calculation unit is not cores', '換算が確認済みではありません': 'Conversion is not verified', '保有組織が異なります': 'Owning organization differs', '利用範囲がオンプレミスと確認できません': 'On-premises eligibility is unverified', '利用条件が要確認です': 'Usage conditions need review', '保有台帳が有効ではありません': 'Holding is not active', 'サーバー台帳が有効ではありません': 'Server is not active', '利用開始前です': 'Before the usage start date', '期限切れです': 'Expired',
  '購入単位と算定単位は別々に保存します。': 'Purchase and calculation units are stored separately.',
  '一覧を取得できませんでした。': 'Could not load the list.', 'サーバー一覧を取得できませんでした。': 'Could not load the server list.', '一覧の読み込みに失敗しました。': 'Failed to load the lists.',
  '保存に失敗しました。': 'Save failed.', 'ローカルAPIへ接続できません。入力内容は画面に保持されています。': 'Could not connect to the local API. Your input remains on screen.', '詳細を取得できませんでした。': 'Could not load details.',
  '影響確認が必要です。': 'Impact confirmation is required.', '更新に失敗しました。': 'Update failed.', 'ローカルAPIへ接続できません。入力内容は保持されています。': 'Could not connect to the local API. Your input is preserved.',
  'サーバー登録に失敗しました。': 'Server registration failed.', 'サーバー登録APIへ接続できません。': 'Could not connect to the server registration API.', 'サーバー詳細を取得できませんでした。': 'Could not load server details.',
  '割当に失敗しました。': 'Allocation failed.', '保有契約単位の割当を保存しました。': 'Saved the allocation by holding.', '割当APIへ接続できません。': 'Could not connect to the allocation API.', '解除に失敗しました。': 'Release failed.', '割当を解除し、履歴を保存しました。': 'Released the allocation and saved its history.', '解除APIへ接続できません。': 'Could not connect to the release API.',
  'ダウンロードに失敗しました。': 'Download failed.', 'バックアップは2,000,000バイト以下にしてください。': 'The backup must be 2,000,000 bytes or smaller.', 'バックアップを検証できません。': 'Could not validate the backup.', '検証が完了しました。まだ復元していません。件数と影響を確認してください。': 'Validation completed. Nothing has been restored yet. Review counts and impact.', 'JSONファイルを読み取れません。': 'Could not read the JSON file.',
  '復元に失敗しました。': 'Restore failed.', '復元しました。復元直前バックアップをダウンロードできます。': 'Restore completed. You can download the pre-restore backup.', '復元APIへ接続できません。元データは変更されていません。': 'Could not connect to the restore API. Existing data was not changed.', '入力を取り消しました。保存はしていません。': 'Input cleared. Nothing was saved.',
  'SQL Serverのダミー入力を反映しました。': 'Filled the SQL Server dummy sample.',
  'OSサンプル入力': 'Fill OS sample', 'OS・Officeサンプル入力': 'Fill OS / Office sample', 'SQL Serverサンプル': 'SQL Server sample',
  'Windows 11 Proのダミー入力を反映しました。保存はしていません。': 'Filled the Windows 11 Pro dummy sample. Nothing was saved.',
  'Windows Serverのダミー入力を反映しました。保存はしていません。': 'Filled the Windows Server dummy sample. Nothing was saved.',
};

Object.assign(en, {
  'Microsoft SQL Server 増設試算': 'Microsoft SQL Server Expansion Estimate',
  '対象: Microsoft SQL Server 2025 Standard / オンプレミス物理サーバー / コア方式': 'Scope: Microsoft SQL Server 2025 Standard / on-premises physical server / per-core licensing',
  'サーバー増設試算': 'Server expansion estimate', '読み取り専用試算': 'Read-only estimate', '増設時の必要数を試算': 'Estimate requirements for a new server',
  '既存の保有契約を1件選び、その契約と製品・版・組織・利用範囲・期間が一致する権利だけで試算します。登録・割当・購入は実行しません。': 'Select one existing holding as the pool anchor. Only rights matching its contract, product, version, organization, usage scope, and period are estimated. Nothing is registered, allocated, or purchased.',
  '保有プール基準 *': 'Holding pool anchor *', 'SQL Server 2025 Standardの保有契約を選択': 'Select a SQL Server 2025 Standard holding',
  '基準日 *': 'As-of date *', '試算例を入力': 'Fill estimate sample', '再計算': 'Recalculate', '試算する': 'Estimate', '試算中…': 'Estimating…',
  '選択中のプール': 'Selected pool', '契約番号': 'Contract number', '利用範囲': 'Usage scope', '試算結果': 'Estimate result',
  '入力変更後・要再計算': 'Inputs changed — recalculate', '入力が変更されています。以下は変更前の試算結果です。再計算してください。': 'Inputs changed. The result below is from the previous inputs; recalculate before using it.',
  '判定': 'Assessment', '充足': 'Covered', '不足': 'Shortage', '余剰': 'Surplus', '未判定': 'Indeterminate',
  '必要コア数': 'Required cores', '保有で賄える数': 'Covered by eligible holdings', '購入不足コア数': 'Purchase shortfall cores', '必要2コアパック数': 'Required 2-core packs', '試算後の余剰': 'Surplus after estimate',
  '未確認情報があるため確定できません。': 'Cannot be finalized because unverified information exists.', '表示中の購入不足数は暫定値です。未確認事項を確認してから再計算してください。': 'The displayed purchase shortfall is provisional. Resolve unverified items and recalculate.',
  'プール内保有の内訳': 'Pool holding details', '算定保有': 'Calculated holdings', '既存割当': 'Existing allocations', '試算利用可能': 'Available for estimate', '適格性': 'Eligibility', '対象': 'Eligible', '対象外': 'Excluded',
  '計算根拠・前提': 'Calculation basis and assumptions', '各CPUに最低4コアを適用し、CPUごとの値を合計します。': 'Apply a minimum of four cores to each CPU, then total the CPU values.',
  '購入不足コア数を2で割り、小数はパック単位で切り上げます。': 'Divide purchase-shortfall cores by two and round up to whole packs.',
  '契約番号がない保有は、選択した1レコードだけをプールとして扱います。': 'If the holding has no contract number, only the selected record is treated as the pool.',
  'すべてのサーバーに対する有効な既存割当を差し引き、同じ保有を重複利用しません。': 'Subtract active allocations across all servers so the same holding is not reused.',
  'この試算はデモ上の数量確認であり、契約適合性や法的な購入必要数を保証しません。': 'This estimate checks quantities in the demo only. It does not guarantee contractual compliance or a legally required purchase quantity.',
  '試算に利用できるSQL Server 2025 Standardの保有契約がありません。': 'No SQL Server 2025 Standard holding is available for this estimate.',
  '試算に成功しました。データは変更していません。': 'Estimate completed. No data was changed.', '試算に失敗しました。': 'Estimate failed.', '試算APIへ接続できません。データは変更していません。': 'Could not connect to the estimate API. No data was changed.',
});

Object.assign(en, {
  'Oracle Processor / NUP 比較': 'Oracle Processor / NUP Comparison',
  'Oracle Processor / NUP 比較試算': 'Oracle Processor / NUP Comparison Estimate',
  '読み取り専用・購入判断の参考': 'Read-only purchasing reference',
  '単一のオンプレミス物理サーバーについて、確認済み入力だけで両方式を比較します。登録、割当、発注、契約変更は行いません。': 'Compare both methods for one on-premises physical server using confirmed inputs only. Nothing is registered, allocated, ordered, or changed.',
  '共通台帳へ登録': 'Open shared ledger registration', '契約適合保証ではありません。': 'This is not a contractual-compliance guarantee.',
  '一般資料に基づくデモ試算です。実注文書、契約、定義書、販売元確認、社内承認を優先してください。': 'This demo estimate uses general reference material. Actual order documents, contracts, definitions, vendor confirmation, and internal approval take precedence.',
  '1. 構成とライセンス条件': '1. Configuration and licensing conditions', 'Edition *': 'Edition *', '環境区分 *': 'Environment *',
  '単一オンプレミス物理サーバー': 'Single on-premises physical server', '仮想化（未対応）': 'Virtualized (unsupported)', 'クラウド（未対応）': 'Cloud (unsupported)',
  '未対応': 'unsupported', '制限付き契約（未対応）': 'Restricted contract (unsupported)', 'NUP対象利用者・端末数': 'NUP users/devices',
  '空欄は未確認。0とは区別します。': 'Blank means unverified and is distinct from zero.', 'CPUモデル *': 'CPU model *',
  '確認済みCore Factor *': 'Confirmed Core Factor *', 'Factor出典 *': 'Factor source *', 'Factor資料版 *': 'Factor source version *', 'Factor適用根拠 *': 'Factor applicability evidence *',
  'このCPUと契約へFactorを適用できることを確認した': 'I confirmed this Factor applies to this CPU and contract.',
  '実装ソケット数 *': 'Installed sockets *', '最大搭載可能ソケット数 *': 'Maximum-capable sockets *', 'インスタンスあたりCPUスレッド数 *': 'CPU threads per instance *',
  'MCMとソケット数の扱いを確認した': 'I confirmed MCM and socket treatment.', '最大16 CPUスレッド条件を確認した': 'I confirmed the maximum 16 CPU-thread condition.',
  '2. 方式別の既存保有': '2. Existing holdings by metric',
  '共通台帳のOracle Database保有を根拠として選びます。指標は台帳から推測せず、この試算で明示確認します。': 'Select Oracle Database holdings from the shared ledger as evidence. The metric is never inferred; confirm it explicitly for this estimate.',
  'Processor保有プール': 'Processor holding pool', 'NUP保有プール': 'NUP holding pool', '使用しない／未確認': 'Not used / unverified',
  '保有数量': 'Holding quantity', '説明': 'Description', '根拠': 'Evidence', '未選択': 'Not selected',
  '保有を選択すると管理番号と製品情報を表示します。': 'Select a holding to show its management code and product information.',
  '保有プールを選択してから指標を確認してください。': 'Select a holding pool before confirming its metric.',
  '選択保有がProcessor指標であることを証憑で確認した': 'I confirmed from evidence that the selected holding uses the Processor metric.',
  '選択保有がNUP指標であることを証憑で確認した': 'I confirmed from evidence that the selected holding uses the NUP metric.',
  '共通台帳にOracle Database保有はありません。既存保有0としてではなく、保有根拠未選択の試算になります。': 'No Oracle Database holding exists in the shared ledger. This is an estimate with no holding evidence selected, not a confirmed zero holding.',
  '3. 見積条件': '3. Quote conditions', '空欄と確認済み0円を区別します。PDF記載価格を現在価格として自動利用しません。': 'Blank is distinct from a confirmed zero amount. Prices from reference PDFs are never used automatically as current prices.',
  '単価': 'Unit price', '空欄は未算定。0は確認済み0円。': 'Blank is uncalculated; 0 is a confirmed zero amount.', '追加support額': 'Additional support amount',
  '通貨': 'Currency', '税区分': 'Tax basis', '税別': 'Tax excluded', '税込': 'Tax included', '比較期間': 'Comparison period', '見積有効期限': 'Quote expiry',
  '通貨・税区分・比較期間・support条件が比較可能であることを確認した': 'I confirmed currency, tax basis, comparison period, and support conditions are comparable.',
  '比較試算する': 'Run comparison', 'Oracle比較試算が完了しました。台帳は変更していません。': 'Oracle comparison completed. The ledger was not changed.',
  'Oracle試算に失敗しました。': 'Oracle estimate failed.', 'Oracle試算APIへ接続できません。台帳は変更していません。': 'Could not connect to the Oracle estimate API. The ledger was not changed.',
  '比較結果': 'Comparison result', 'Processor方式が安価': 'Processor is lower', 'NUP方式が安価': 'NUP is lower', '同額': 'Equal total', '比較保留': 'Comparison on hold',
  '比較を確定できません。': 'The comparison cannot be finalized.', '必要数': 'Required', '適格な未割当保有': 'Eligible unallocated holdings', '追加購入数': 'Additional purchase quantity', '見積総額': 'Quoted total',
  '計算根拠・制約': 'Calculation basis and limitations', 'EE Processorは物理コア合計×確認済みFactorを切り上げます。': 'EE Processor rounds up total physical cores multiplied by the confirmed Factor.',
  'EE NUPは確認済みNUP数と25×必要Processor数の大きい方、SE2 NUPは最低10です。': 'EE NUP is the greater of confirmed NUP count and 25 times required Processors; SE2 NUP has a minimum of 10.',
  'Processor保有とNUP保有は相互換算せず、既存割当を差し引きます。': 'Processor and NUP holdings are never cross-converted; existing allocations are subtracted.',
  'Oracle向け割当作成は未対応です。この画面は台帳を変更しません。': 'Creating Oracle allocations is unsupported. This screen does not change the ledger.',
  'CPU数': 'CPU count', '1 CPUあたりの物理コア数': 'Physical cores per CPU', 'CPUごとに異なるコア数を指定する': 'Specify different core counts for each CPU',
  'CPU {number} の物理コア数': 'Physical cores for CPU {number}', '総物理コア数': 'Total physical cores', '数量試算に必須': 'Required for quantity estimate',
  'CPU数またはコア数を変更すると、直前の試算は要再計算になります。': 'Changing CPU count or core count makes the previous estimate stale and requires recalculation.',
  'CPU数は1〜16、物理コア数は1〜{max}の整数で入力してください。': 'Enter CPU count as an integer from 1 to 16 and physical cores as an integer from 1 to {max}.',
  'コア係数（Core Factor）': 'Core Factor', 'コア係数の出典': 'Core Factor source', 'コア係数資料の版': 'Core Factor source version', 'コア係数の適用根拠': 'Core Factor applicability evidence',
  '入力したコア係数が、今回のCPUとライセンス契約で使えることを確認しました': 'I confirmed that the entered Core Factor can be used for this CPU and license contract.',
  'コア係数（Core Factor）は、物理コア数からProcessorライセンスの必要数を計算するための倍率です。Oracleの係数表と契約条件で確認してください': 'The Core Factor is the multiplier used to calculate required Processor licenses from physical core count. Verify it against Oracle’s Core Factor table and your contract terms.',
  '試算または最安判断に必要な未入力・未確認項目': 'Missing or unverified items required for the estimate or lowest-cost decision',
  'CPU数と物理コア数': 'CPU count and physical cores', 'CPUモデル': 'CPU model', 'コア係数の値・出典・版・適用根拠': 'Core Factor value, source, version, and applicability evidence', 'コア係数の適用確認': 'Core Factor applicability confirmation',
  'SE2のソケット数とCPUスレッド数': 'SE2 socket and CPU-thread values', 'SE2条件の確認': 'SE2 condition confirmations',
  '両方式の見積価格・通貨・税区分・期間・有効期限': 'Quote price, currency, tax basis, period, and expiry for both methods', '価格条件の比較可能確認': 'Confirmation that price conditions are comparable',
  '3. NUP対象数と見積条件': '3. NUP count and quote conditions', 'CPUと現在保有だけでは金額の最安方式を断定できません。NUP対象数と同じ条件の実見積を入力してください。': 'CPU configuration and current holdings alone cannot determine the lowest cost. Enter the NUP population and comparable actual quotes.',
  '追加購入総額が安い方式': 'Lower additional-purchase total', '差額': 'Difference', '同額は差額0として表示します。': 'Equal totals are shown with a zero difference.',
  'この比較条件内の追加購入費用です。将来の全体最適や契約適合を保証しません。': 'This is the additional-purchase cost within these comparison conditions; it does not guarantee future overall optimization or contractual compliance.',
  '最安判断に不足している情報': 'Information missing for a lowest-cost decision', '保有': 'Holding', '利用可能': 'Available',
  '表示形式': 'Display format', '一覧': 'List', 'タイムライン': 'Timeline', '12カ月': '12 months', '24カ月': '24 months', '36カ月': '36 months',
  'タイムライン凡例': 'Timeline legend', '契約期間（開始日〜終了日・終了日を含む）': 'Contract period (start through end, inclusive)', '契約終了': 'Contract end', '次回更新': 'Next renewal', '今日': 'Today',
  '表示範囲': 'Display range', '範囲外の期限は左右端に矢印付きで表示します。開始日または終了日がない契約は期間バーを描きません。': 'Dates outside the range appear at the left or right edge with an arrow. No period bar is drawn when the start or end date is missing.',
  '契約期限タイムライン。横方向にスクロールできます。': 'Contract deadline timeline. Scroll horizontally to review it.', '契約': 'Contract',
  '買い切り（終了日なし・無限期間として描画しません）': 'Perpetual purchase (no end date; not drawn as an infinite period)', '開始日または終了日が未設定': 'Start date or end date is unset',
  '契約期間': 'Contract period', '表示範囲より前から': 'starts before the display range', '表示範囲より後まで': 'continues after the display range', '表示範囲より前': 'before the display range', '表示範囲より後': 'after the display range',
  '該当なし': 'No matches', '現在のフィルターに一致する契約はありません。': 'No contracts match the current filter.', 'キーボード操作や日付の正確な確認には「一覧」表示を利用できます。': 'Use List view for keyboard operation and exact date review.',
});

const ja = Object.fromEntries(Object.keys(en).map((key) => [key, key])) as Record<string, string>;
export const messages: Record<Locale, Record<string, string>> = { ja, en };

export function translate(locale: Locale, key: string, values: Record<string, string | number> = {}): string {
  const template = messages[locale][key] ?? messages.ja[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? `{${name}}`));
}

export function loadLocale(storage?: Pick<Storage, 'getItem'>): Locale {
  try { return storage?.getItem(LOCALE_STORAGE_KEY) === 'en' ? 'en' : 'ja'; } catch { return 'ja'; }
}
export function saveLocale(locale: Locale, storage?: Pick<Storage, 'setItem'>): void {
  try { storage?.setItem(LOCALE_STORAGE_KEY, locale); } catch { /* language preference is optional */ }
}
export function htmlLanguage(locale: Locale): string { return locale === 'en' ? 'en' : 'ja'; }
export function intlLocale(locale: Locale): string { return locale === 'en' ? 'en-US' : 'ja-JP'; }
export function formatJst(value: string | null | undefined, locale: Locale): string {
  return value ? new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tokyo' }).format(new Date(value)) : '—';
}
export function formatNumber(value: number, locale: Locale): string { return new Intl.NumberFormat(intlLocale(locale)).format(value); }

const apiErrorEn: Record<string, string> = {
  INVALID_JSON: 'Invalid JSON.', INVALID_BODY: 'Send a JSON object.', UNKNOWN_FIELDS: 'Unknown fields are present.', VALIDATION_ERROR: 'Check the entered values.',
  NOT_FOUND: 'The requested record was not found.', VERSION_CONFLICT: 'This record was updated elsewhere. Reload the latest version.', IF_MATCH_REQUIRED: 'The current version is required.',
  DATABASE_ERROR: 'The database operation failed. Your input remains on screen.', INVALID_IDEMPOTENCY_KEY: 'A UUID idempotency key is required.', UNSUPPORTED_MEDIA_TYPE: 'Content-Type must be application/json.',
  BACKUP_TOO_LARGE: 'The backup file is too large.', BACKUP_VALIDATION_ERROR: 'This backup cannot be restored. Check the validation details.', EXPLICIT_CONFIRMATION_REQUIRED: 'Preview ID, actor, and the exact confirmation phrase are required.',
  RESTORE_DISABLED_NON_DESTRUCTIVE_POLICY: 'Restore execution is disabled because the current replacement method can delete asset records. Export and preview remain available.',
  PREVIEW_NOT_FOUND: 'Restore preview not found.', PREVIEW_ALREADY_USED: 'This preview has already been used.', PREVIEW_EXPIRED: 'The preview expired. Validate the file again.', PREVIEW_INVALIDATED: 'The saved preview failed revalidation.', RESTORE_CONFLICT: 'Data changed after preview or another restore completed. Preview again.', RESTORE_FAILED: 'Restore failed. Existing data was not changed.', BACKUP_NOT_FOUND: 'The pre-restore backup was not found.',
  SERVER_NOT_FOUND: 'The destination server was not found.', LICENSE_NOT_FOUND: 'The license holding was not found.', LICENSE_NOT_ELIGIBLE: 'This holding is not eligible for allocation.', ALLOCATION_CONFLICT: 'Allocation failed because data changed or the holding limit was reached.', ACTIVE_ALLOCATION_RESTRICTS_CHANGE: 'Release active allocations before changing product, version, unit, organization, or environment.', ACTIVE_ALLOCATION_EXCEEDS_HOLDING: 'Holdings cannot be reduced below active allocations.', API_NOT_FOUND: 'API endpoint not found.', INTERNAL_ERROR: 'An unexpected error occurred.',
};
apiErrorEn.SIMULATION_POOL_NOT_FOUND = 'The selected holding pool was not found. Reload the holdings and try again.';
export function localizeApiError(locale: Locale, code: string | undefined, serverMessage: string | undefined, fallback: string): string {
  return locale === 'en' ? (code && apiErrorEn[code] ? apiErrorEn[code] : fallback) : (serverMessage ?? fallback);
}
export function localizeFieldErrors(locale: Locale, fields: Record<string, string> | undefined): Record<string, string> {
  if (!fields || locale === 'ja') return fields ?? {};
  return Object.fromEntries(Object.keys(fields).map((key) => [key, key === 'backup' ? 'The backup content is invalid. Review the file and preview details.' : 'Check this value.']));
}
export function restoreDisplayPhrase(locale: Locale, serverPhrase: string): string { return locale === 'en' ? 'RUN LOCAL RESTORE' : serverPhrase; }
