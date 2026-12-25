import { useEffect, useMemo, useRef, useState } from "react";
import { todayInJst } from "./shared/overview";
import {
  demandUnits,
  type BalancePool,
  type LicenseDemand,
  type LicenseDemandInput,
} from "./shared/demand";
import type { Locale } from "./shared/i18n";
import { LicenseCostPanel } from "./LicenseCostPanel";
import { ReuseAssessmentPanel } from "./ReuseAssessmentPanel";
import { buildDecisionSummary, formatDecisionTimelinePool, oraclePaymentUnmatched, type BalanceResponse } from "./shared/decision-summary";
import { currentAsOf } from "./shared/asOfSnapshot";
type ApiFailure = {
  error?: { message?: string; fields?: Record<string, string> };
};
const empty = (): LicenseDemandInput => ({
  demandName: "",
  manufacturer: "",
  productName: "",
  productVersion: "",
  editionPlan: "",
  ownerOrganization: "",
  allowedEnvironment: "",
  calculationUnit: "" as LicenseDemandInput["calculationUnit"],
  oracleMetric: undefined,
  oracleMetricBasis: undefined,
  requiredQuantity: null,
  startDate: "",
  endDate: "",
  evidenceReference: "",
  verificationStatus: "needs_review",
  notes: "",
  managerName: "",
  recordStatus: "active",
});
const unitJa: Record<string, string> = {
  core: "コア",
  user: "ユーザー",
  device: "端末",
  server: "サーバー",
  other: "その他",
  processor: "Processor",
  nup: "NUP",
};
const reasonText = (reason: string, locale: Locale) =>
  ({
    unconfirmed_demand:
      locale === "en"
        ? "An unverified demand exists"
        : "未確認の必要数があります",
    unconfirmed_holding:
      locale === "en"
        ? "An unverified matching holding exists"
        : "未確認の適合保有があります",
    no_confirmed_demand_at_date:
      locale === "en"
        ? "No confirmed demand is active on this date"
        : "この日に有効な確認済み必要数がありません",
    reuse_eligibility_not_confirmed:
      locale === "en"
        ? "Transfer and reuse eligibility is not confirmed"
        : "移管・再利用条件が未確認です",
    reuse_unit_not_supported: locale === 'en' ? 'Reuse assessment for this unit is not supported yet' : 'この単位の再利用判定は未対応です',
    reuse_balance_indeterminate: locale === 'en' ? 'Calculated surplus is undetermined' : '計算上余剰が未判定です',
    reuse_evidence_missing: locale === 'en' ? 'Contract evidence is missing' : '契約根拠が未登録です',
    reuse_evidence_expired: locale === 'en' ? 'Contract evidence is outside its valid period' : '契約根拠の有効期間外です',
    reuse_quantity_partially_assessed: locale === 'en' ? 'Some quantities are not assessed' : '一部数量が未審査です',
    reuse_condition_unconfirmed: locale === 'en' ? 'Reuse conditions are unconfirmed' : '再利用条件が未確認です',
    reuse_concurrent_limit_unassessed: locale === 'en' ? 'Concurrent-use limit needs destination-level assessment' : '同時利用上限の移管先別確認が必要です',
    waiting_period_active: locale === 'en' ? 'Waiting period is active' : '待機期間中です',
    oem_device_bound: locale === 'en' ? 'Quantity remains bound to the original device' : '元端末への固定数量があります',
    transfer_prohibited: locale === 'en' ? 'Transfer is prohibited' : '移管禁止です',
    price_not_confirmed:
      locale === "en"
        ? "Confirmed price is not registered"
        : "確認済み価格が未登録です",
    reduction_condition_not_confirmed:
      locale === "en"
        ? "Reduction terms are not confirmed"
        : "減数条件が未確認です",
    cancellation_deadline_passed:
      locale === "en"
        ? "Notice deadline has passed; notice completion is unrecorded"
        : "解約通知期限を過ぎています。通知済みか記録がありません",
    complex_pricing_unsupported:
      locale === "en"
        ? "Tiered or bundled pricing is not supported yet"
        : "段階料金・bundleは未対応です",
  })[reason] ?? reason;

function Field({
  label,
  id,
  error,
  children,
  help,
}: {
  label: string;
  id: string;
  error?: string;
  children: React.ReactNode;
  help?: string;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {help && <p className="hint">{help}</p>}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function LicenseBalance({ locale }: { locale: Locale }) {
  const en = locale === "en";
  const [form, setForm] = useState<LicenseDemandInput>(empty);
  const [items, setItems] = useState<LicenseDemand[]>([]);
  const [loadedBalance, setLoadedBalance] = useState<BalanceResponse | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(true);
  const balanceRequest = useRef(0);
  const [asOf, setAsOf] = useState(() => {
    const value = new URLSearchParams(location.search).get('balanceAsOf');
    return /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') ? value! : todayInJst();
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<LicenseDemand | null>(null);
  const [costReview, setCostReview] = useState<{pool: BalancePool; reasons: string[]; request: number} | null>(null);
  const key = useRef(crypto.randomUUID());
  const set = <K extends keyof LicenseDemandInput>(
    name: K,
    value: LicenseDemandInput[K],
  ) => {
    setForm((old) => ({ ...old, [name]: value, ...(name === 'manufacturer' && String(value).trim().toLowerCase() !== 'oracle' ? { oracleMetric: undefined, oracleMetricBasis: undefined } : {}) }));
    setErrors((old) => ({ ...old, [name]: "" }));
  };
  async function load(date = asOf) {
    const request = ++balanceRequest.current;
    setBalanceLoading(true);
    try {
      const [list, res] = await Promise.all([
        fetch("/api/demands"),
        fetch(`/api/demands/balance/summary?asOf=${encodeURIComponent(date)}`),
      ]);
      if (!list.ok || !res.ok)
        throw new Error(
          en
            ? "Could not load license demand data."
            : "ライセンス必要数を読み込めませんでした。",
        );
      const [nextItems, nextBalance] = await Promise.all([
        list.json() as Promise<{ items: LicenseDemand[] }>,
        res.json() as Promise<BalanceResponse>,
      ]);
      if (nextBalance.asOf !== date) throw new Error(en ? 'The selected-date result did not match.' : '選択日と集計結果の日付が一致しません。');
      if (request === balanceRequest.current) {
        setItems(nextItems.items);
        setLoadedBalance(nextBalance);
      }
    } catch (error) {
      if (request === balanceRequest.current) throw error;
    } finally {
      if (request === balanceRequest.current) setBalanceLoading(false);
    }
  }
  useEffect(() => {
    load().catch((e) => setMessage(String(e.message ?? e)));
  }, []);
  async function save() {
    if (busy) return;
    setBusy(true);
    setErrors({});
    setMessage("");
    try {
      const response = await fetch(
        editing ? `/api/demands/${editing.id}` : "/api/demands",
        {
          method: editing ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
            ...(editing
              ? { "If-Match": `W/"${editing.version}"` }
              : { "Idempotency-Key": key.current }),
          },
          body: JSON.stringify(form),
        },
      );
      const data = (await response.json()) as ApiFailure;
      if (!response.ok) {
        setErrors(data.error?.fields ?? {});
        setMessage(
          data.error?.message ??
            (en ? "Could not save." : "保存できませんでした。"),
        );
        return;
      }
      key.current = crypto.randomUUID();
      setForm(empty());
      setEditing(null);
      setMessage(en ? "Demand record saved." : "必要数を保存しました。");
      await load();
    } catch {
      setMessage(
        en
          ? "The local API could not be reached. Your entries remain on screen."
          : "ローカルAPIに接続できません。入力内容は画面に残しています。",
      );
    } finally {
      setBusy(false);
    }
  }
  function edit(item: LicenseDemand) {
    setEditing(item);
    setForm({
      demandName: item.demandName,
      manufacturer: item.manufacturer,
      productName: item.productName,
      productVersion: item.productVersion,
      editionPlan: item.editionPlan,
      ownerOrganization: item.ownerOrganization,
      allowedEnvironment: item.allowedEnvironment,
      calculationUnit: item.calculationUnit,
      oracleMetric: item.oracleMetric ?? undefined,
      oracleMetricBasis: item.oracleMetricBasis ?? undefined,
      requiredQuantity: item.requiredQuantity,
      startDate: item.startDate,
      endDate: item.endDate,
      evidenceReference: item.evidenceReference,
      verificationStatus: item.verificationStatus,
      notes: item.notes,
      managerName: item.managerName,
      recordStatus: item.recordStatus,
    });
    setErrors({});
    setMessage("");
    queueMicrotask(() => document.getElementById("demandName")?.focus());
  }
  function cancel() {
    setEditing(null);
    setForm(empty());
    setErrors({});
    setMessage(
      en
        ? "Input cleared without saving."
        : "入力を破棄しました。保存はしていません。",
    );
    key.current = crypto.randomUUID();
  }
  const balance = currentAsOf(loadedBalance, asOf);
  const changes = useMemo(
    () =>
      balance?.timeline.filter(
        (row, index, all) =>
          index === 0 ||
          JSON.stringify(
            row.pools.map((p) => [
              p.key,
              p.holdingQuantity,
              p.requiredQuantity,
              p.shortage,
              p.calculatedSurplus,
              p.status,
            ]),
          ) !==
            JSON.stringify(
              all[index - 1].pools.map((p) => [
                p.key,
                p.holdingQuantity,
                p.requiredQuantity,
                p.shortage,
                p.calculatedSurplus,
                p.status,
              ]),
            ),
      ) ?? [],
    [balance],
  );
  const money = (value: number | null | undefined) =>
    value === null || value === undefined
      ? "—"
      : `${new Intl.NumberFormat(en ? "en-US" : "ja-JP").format(value)} ${en ? "JPY" : "円"}`;
  const decisionSummary = useMemo(() => buildDecisionSummary(balance?.pools ?? []), [balance]);
  return (
    <section className="license-balance-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">
            {en ? "License planning" : "ライセンス計画"}
          </p>
          <h1>
            {en
              ? "Shortage, surplus & period changes"
              : "製品別 不足・余剰と期間変化"}
          </h1>
          <p>
            {en
              ? "Compare confirmed demand with exactly compatible confirmed holdings. Different products, terms, organizations, environments, and units are never offset."
              : "確認済みの必要数と、製品・版・組織・利用環境・単位が一致する確認済み保有だけを比較します。異なる条件は相殺しません。"}
          </p>
        </div>
      </div>
      <div className="warning" role="note">
        <strong>{en ? "Decision limits" : "判定上の注意"}</strong>{" "}
        {en
          ? "No demand record does not mean zero demand. Reusable surplus stays undetermined until OEM, transfer, and contract restrictions are confirmed. This demo does not guarantee contractual compliance."
          : "必要数の未登録は必要数0を意味しません。OEM固定・移管・契約条件を確認するまで再利用可能余剰は未判定です。このデモは契約適合を保証しません。"}
      </div>
      {message && (
        <div className="notice" role="status">
          {message}
        </div>
      )}
      <div className="card balance-date">
        <div>
          <h2>{en ? "Decision period" : "判断期間"}</h2>
          <p>
            {balance ? `${balance.period.start} – ${balance.period.end}` : balanceLoading ? (en ? 'Calculating…' : '集計中…') : '—'} ·{" "}
            {en ? "JST, 12 months" : "JST・12カ月"}
          </p>
        </div>
        <label htmlFor="balanceAsOf">
          {en ? "As of (JST)" : "基準日（JST）"}
          <input
            id="balanceAsOf"
            type="date"
            value={asOf}
            onChange={async (e) => {
              if (!e.target.value) return;
              setAsOf(e.target.value);
              setCostReview(null);
              setMessage('');
              const url = new URL(location.href);
              url.searchParams.set('view', 'balance');
              url.searchParams.set('balanceAsOf', e.target.value);
              history.replaceState({}, '', `${url.pathname}${url.search}`);
              try {
                await load(e.target.value);
              } catch (err) {
                setMessage(String((err as Error).message));
              }
            }}
          />
        </label>
      </div>
      {!balance && <div className="notice" role="status">{balanceLoading ? (en ? 'Calculating the selected date…' : '選択日の判断結果を集計中…') : (en ? 'The selected-date result is unavailable. This is not zero demand or zero cost.' : '選択日の集計を取得できません。必要数0・金額0ではありません。')}</div>}
      <div className="decision-cards">
        <article className="card">
          <span>{en ? "Shortage pools (purchase decision separate)" : "不足プール（購入判断は別）"}</span>
          <strong>
            {balance ? `${decisionSummary.short} ${en ? decisionSummary.short === 1 ? "pool" : "pools" : "製品条件"}` : '—'}
          </strong>
          <small>
            {en ? "Confirmed ex-tax estimate" : "確認済み税抜見積"}:{" "}
            {money(decisionSummary.purchase)}
          </small>
        </article>
        <article className="card">
          <span>{en ? "Surplus review" : "余剰・見直し候補"}</span>
          <strong>
            {balance ? `${decisionSummary.surplus} ${en ? decisionSummary.surplus === 1 ? "pool" : "pools" : "製品条件"}` : '—'}
          </strong>
          <small>
            {en ? "Avoidable future spend" : "回避可能な将来支出"}:{" "}
            {money(decisionSummary.avoidable)}
          </small>
        </article>
        <article className="card">
          <span>{en ? "Unresolved" : "判定できない項目"}</span>
          <strong>{balance ? decisionSummary.unknown : '—'}</strong>
          <small>
            {en
              ? "Missing demand, price, or contract terms"
              : "必要数・価格・契約条件を確認"}
          </small>
        </article>
        <article className="card">
          <span>{en ? "Next action" : "次アクション"}</span>
          <strong>
            {!balance ? '—' : decisionSummary.short
              ? en
                ? "Review shortage conditions"
                : "不足条件を確認"
              : decisionSummary.surplus
                ? en
                  ? "Review reduction"
                  : "減数確認"
                : en
                  ? "Register evidence"
                  : "根拠登録"}
          </strong>
          <small>
            {en
              ? "Prioritize deadlines and financial impact"
              : "期限と金額影響で優先"}
          </small>
        </article>
      </div>
      <LicenseCostPanel locale={locale} onSaved={() => {setCostReview(null); load();}} review={costReview} />
      <ReuseAssessmentPanel locale={locale} onSaved={()=>load()} />
      <div className="card">
        <div className="form-card-heading">
          <div>
            <h2>
              {editing
                ? en
                  ? `Edit ${editing.managementCode}`
                  : `${editing.managementCode} を編集`
                : en
                  ? "Register demand"
                  : "必要数を登録"}
            </h2>
            <p className="section-help">
              {en
                ? "The form starts blank. No sample or inferred demand is inserted. Zero is allowed only when explicitly entered."
                : "フォームは空欄で開始し、サンプルや推測した必要数は入れません。0は明示入力した場合だけ有効です。"}
            </p>
          </div>
        </div>
        <div className="grid">
          <Field
            id="demandName"
            label={en ? "Demand name *" : "必要数の名称 *"}
            error={errors.demandName}
          >
            <input
              id="demandName"
              value={form.demandName}
              onChange={(e) => set("demandName", e.target.value)}
            />
          </Field>
          <Field
            id="demandManufacturer"
            label={en ? "Manufacturer *" : "メーカー *"}
            error={errors.manufacturer}
          >
            <input
              id="demandManufacturer"
              value={form.manufacturer}
              onChange={(e) => set("manufacturer", e.target.value)}
            />
          </Field>
          <Field
            id="demandProduct"
            label={en ? "Product *" : "製品名 *"}
            error={errors.productName}
          >
            <input
              id="demandProduct"
              value={form.productName}
              onChange={(e) => set("productName", e.target.value)}
            />
          </Field>
          <Field id="demandVersion" label={en ? "Version" : "バージョン"}>
            <input
              id="demandVersion"
              value={form.productVersion ?? ""}
              onChange={(e) => set("productVersion", e.target.value)}
            />
          </Field>
          <Field
            id="demandEdition"
            label={en ? "Edition / plan" : "エディション／プラン"}
          >
            <input
              id="demandEdition"
              value={form.editionPlan ?? ""}
              onChange={(e) => set("editionPlan", e.target.value)}
            />
          </Field>
          <Field
            id="demandOrg"
            label={en ? "Owner organization *" : "保有組織 *"}
            error={errors.ownerOrganization}
          >
            <input
              id="demandOrg"
              value={form.ownerOrganization}
              onChange={(e) => set("ownerOrganization", e.target.value)}
            />
          </Field>
          <Field
            id="demandEnvironment"
            label={
              en
                ? "Usable product version / environment"
                : "利用可能製品版・環境"
            }
            error={errors.allowedEnvironment}
          >
            <input
              id="demandEnvironment"
              value={form.allowedEnvironment ?? ""}
              onChange={(e) => set("allowedEnvironment", e.target.value)}
            />
          </Field>
          <Field
            id="demandUnit"
            label={en ? "Calculation unit *" : "算定単位 *"}
            error={errors.calculationUnit}
          >
            <select
              id="demandUnit"
              value={form.calculationUnit}
              onChange={(e) =>
                set(
                  "calculationUnit",
                  e.target.value as LicenseDemandInput["calculationUnit"],
                )
              }
            >
              <option value="">{en ? "Select" : "選択してください"}</option>
              {demandUnits.map((u) => (
                <option key={u} value={u}>
                  {en ? u : unitJa[u]}
                </option>
              ))}
            </select>
          </Field>
          {form.manufacturer.trim().toLowerCase() === "oracle" && <>
            <Field id="demandOracleMetric" label={en ? "Oracle licensing metric *" : "Oracle ライセンス指標 *"} error={errors.oracleMetric} help={en ? "Select Processor or NUP. No CPU-to-license or Processor-to-NUP conversion is applied." : "Processor と NUP は別集計です。CPU や指標間の換算はしません。"}>
              <select id="demandOracleMetric" value={form.oracleMetric ?? ""} onChange={e => set("oracleMetric", e.target.value ? e.target.value as LicenseDemandInput["oracleMetric"] : undefined)}><option value="">{en ? "Select" : "選択してください"}</option><option value="processor">Processor</option><option value="nup">NUP</option></select>
            </Field>
            <Field id="demandOracleBasis" label={en ? "Evidence basis *" : "根拠区分 *"} error={errors.oracleMetricBasis} help={en ? "DEMO fixtures are never contract evidence. Oracle simulation alternatives are not automatically registered as demand." : "DEMO は実契約の根拠ではありません。Oracle 試算の二案を自動で必要数に登録しません。"}>
              <select id="demandOracleBasis" value={form.oracleMetricBasis ?? ""} onChange={e => set("oracleMetricBasis", e.target.value ? e.target.value as LicenseDemandInput["oracleMetricBasis"] : undefined)}><option value="">{en ? "Select" : "選択してください"}</option><option value="demo_fixture">DEMO / 架空</option><option value="contract_recorded">{en ? "Contract recorded (not compliance approval)" : "契約記録（適合保証ではない）"}</option></select>
            </Field>
          </>}
          <Field
            id="demandQuantity"
            label={en ? "Required quantity" : "必要数"}
            error={errors.requiredQuantity}
            help={
              en
                ? "Leave blank while unverified; explicit 0 is distinct from blank."
                : "未確認なら空欄可。明示した0は空欄と区別します。"
            }
          >
            <input
              id="demandQuantity"
              type="number"
              min="0"
              step="1"
              value={form.requiredQuantity ?? ""}
              onChange={(e) =>
                set(
                  "requiredQuantity",
                  e.target.value === "" ? null : Number(e.target.value),
                )
              }
            />
          </Field>
          <Field
            id="demandStart"
            label={en ? "Start date" : "開始日"}
            error={errors.startDate}
          >
            <input
              id="demandStart"
              type="date"
              value={form.startDate ?? ""}
              onChange={(e) => set("startDate", e.target.value)}
            />
          </Field>
          <Field
            id="demandEnd"
            label={en ? "End date" : "終了日"}
            error={errors.endDate}
          >
            <input
              id="demandEnd"
              type="date"
              value={form.endDate ?? ""}
              onChange={(e) => set("endDate", e.target.value)}
            />
          </Field>
          <Field
            id="demandEvidence"
            label={en ? "Evidence reference" : "根拠参照先"}
            error={errors.evidenceReference}
            help={
              en
                ? "Stored as text; URLs are not fetched."
                : "文字列として保存し、URLを自動取得しません。"
            }
          >
            <input
              id="demandEvidence"
              value={form.evidenceReference ?? ""}
              onChange={(e) => set("evidenceReference", e.target.value)}
            />
          </Field>
          <Field
            id="demandVerification"
            label={en ? "Verification *" : "確認状態 *"}
            error={errors.verificationStatus}
          >
            <select
              id="demandVerification"
              value={form.verificationStatus}
              onChange={(e) =>
                set(
                  "verificationStatus",
                  e.target.value as LicenseDemandInput["verificationStatus"],
                )
              }
            >
              <option value="needs_review">
                {en ? "Needs review" : "要確認"}
              </option>
              <option value="confirmed">
                {en ? "Confirmed by operator (demo)" : "確認済み（デモ）"}
              </option>
            </select>
          </Field>
          <Field id="demandStatus" label={en ? "Status *" : "状態 *"}>
            <select
              id="demandStatus"
              value={form.recordStatus}
              onChange={(e) =>
                set(
                  "recordStatus",
                  e.target.value as LicenseDemandInput["recordStatus"],
                )
              }
            >
              <option value="active">{en ? "Active" : "有効"}</option>
              <option value="ended">{en ? "Ended" : "終了"}</option>
              <option value="cancelled">{en ? "Cancelled" : "取消"}</option>
            </select>
          </Field>
          <Field
            id="demandManager"
            label={en ? "Manager *" : "担当者 *"}
            error={errors.managerName}
          >
            <input
              id="demandManager"
              value={form.managerName}
              onChange={(e) => set("managerName", e.target.value)}
            />
          </Field>
          <Field id="demandNotes" label={en ? "Notes" : "備考"}>
            <textarea
              id="demandNotes"
              rows={3}
              value={form.notes ?? ""}
              onChange={(e) => set("notes", e.target.value)}
            />
          </Field>
        </div>
        <div className="actions">
          <button className="ghost" onClick={cancel} disabled={busy}>
            {en ? "Cancel" : "キャンセル"}
          </button>
          <button className="primary" onClick={save} disabled={busy}>
            {busy
              ? en
                ? "Saving…"
                : "保存中…"
              : en
                ? "Validate and save"
                : "確認して保存"}
          </button>
        </div>
      </div>
      {!balance ? null : !balance.pools.length ? (
        <div className="card empty-state">
          <h2>
            {en
              ? "No comparable demand pool"
              : "比較できる必要数プールはありません"}
          </h2>
          <p>
            {en
              ? "Demand is unregistered—not zero. Add an evidence-backed demand above before making a shortage or surplus decision."
              : "必要数は0ではなく未登録です。根拠付きの必要数を登録してから不足・余剰を判断してください。"}
          </p>
        </div>
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>{en ? "Product / conditions" : "製品・条件"}</th>
                <th>
                  {en ? "Holding / allocation / demand" : "保有／割当／必要"}
                </th>
                <th>{en ? "Shortage / purchase" : "不足／購入"}</th>
                <th>{en ? "Surplus / reusable" : "余剰／再利用"}</th>
                <th>{en ? "Reference cost" : "参考配賦"}</th>
                <th>{en ? "Avoidable spend" : "回避可能支出"}</th>
                <th>{en ? "Payments" : "支払予定／前払"}</th>
                <th>{en ? "Decision" : "判定"}</th>
              </tr>
            </thead>
            <tbody>
              {balance.pools.map((p) => (
                <tr key={p.key}>
                  <td>
                    <strong>
                      {p.manufacturer} {p.productName}
                    </strong>
                    <small>
                      {[
                        p.productVersion,
                        p.editionPlan,
                        p.ownerOrganization,
                        p.allowedEnvironment,
                        p.oracleMetric ? unitJa[p.oracleMetric] : p.calculationUnit,
                        p.oracleMetricBasis === 'demo_fixture' ? 'DEMO / 架空' : p.oracleMetricBasis === 'contract_recorded' ? (en ? 'Contract record' : '契約記録') : '',
                      ]
                        .filter(Boolean)
                        .join(" / ")}
                    </small>
                  </td>
                  <td>
                    {p.holdingQuantity} / {p.allocatedQuantity} /{" "}
                    {p.requiredQuantity ?? "—"}
                  </td>
                  <td>
                    {p.shortage ?? "—"} / {p.cost.purchaseQuantity ?? "—"}
                    <small>
                      {en ? "Ex-tax estimate" : "税抜見積"}: {money(p.cost.purchaseSubtotalExTax)}
                      <br />
                      {en ? "Tax" : "税額"}: {money(p.cost.purchaseTax)} / {en ? "Tax included" : "税込"}: {money(p.cost.purchaseTotal)}
                    </small>
                  </td>
                  <td>
                    {p.calculatedSurplus ?? "—"} / {p.reusableSurplus ?? "—"}
                    <small>{p.reusableSurplus===null?(en?"Reuse undetermined":"再利用未判定"):(en?"Contract evidence reviewed (demo)":"契約根拠を担当者が確認（デモ）")}</small>
                    <small>{en?'Unallocated candidate':'未割当候補'}: {p.freeCandidateQuantity??'—'} / {en?'Original-device bound':'元端末固定'}: {p.oemBoundQuantity??'—'} / {en?'Waiting':'待機中'}: {p.waitingQuantity??'—'}</small>
                  </td>
                  <td>
                    {money(p.cost.referenceSurplusMonthlyExTax)}
                    <small>
                      {en ? "per month, ex tax" : "月額・税抜"} /{" "}
                      {en ? "annual, ex tax" : "年額・税抜"}: {money(p.cost.referenceSurplusAnnualExTax)}
                    </small>
                  </td>
                  <td>
                    {money(p.cost.avoidablePeriodExTax)}
                    <small>
                      {balance.period.start} – {balance.period.end}
                    </small>
                  </td>
                  <td>
                    {oraclePaymentUnmatched(p) ? '— / —' : `${money(p.cost.scheduledExTax)} / ${money(p.cost.prepaidExTax)}`}
                    <small>{oraclePaymentUnmatched(p) ? (en ? 'Metric-specific price and payments are not matched' : '指標別価格・支払記録は未照合') : (en ? 'kept separate' : '別指標')}</small>
                  </td>
                  <td>
                    <span
                      className={`badge ${p.status === "calculated" && p.cost.status === "calculated" ? "confirmed" : "needs_review"}`}
                    >
                      {p.status === "calculated"
                        ? p.cost.status === "calculated"
                          ? en
                            ? "Calculated"
                            : "算定"
                          : p.cost.status === "constraint_unknown"
                            ? en
                              ? "Reduction terms unconfirmed"
                              : "減数条件未確認"
                          : en
                            ? "Cost uncalculated"
                            : "金額未算定"
                        : en
                          ? "Undetermined"
                          : "未判定"}
                    </span>
                    <small>
                      {[...p.reasons, ...p.cost.reasons]
                        .map((r) => reasonText(r, locale))
                        .join(en ? "; " : "、")}
                    </small>
                    {p.oracleMetric ? <small>{en ? "Metric-specific Oracle pricing is not implemented; no amount is inferred." : "Oracle指標別価格は未実装です。金額は推定しません。"}</small> : p.cost.status !== "calculated" && <button type="button" className="secondary cost-review-action" onClick={() => setCostReview({pool:p,reasons:[...p.reasons,...p.cost.reasons].map(r=>reasonText(r,locale)),request:Date.now()})}>{en ? "Review price & terms" : "価格・減数条件を確認"}</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="card">
        <h2>{en ? "Period change points" : "期間の変化点"}</h2>
        <p className="section-help">
          {en
            ? "Start dates and the day after end dates are recalculated. Renewal is never assumed."
            : "開始日と終了日の翌日で再計算します。更新は自動で仮定しません。"}
        </p>
        {changes.length === 0 ? (
          <p>
            {en
              ? "No calculated change points."
              : "計算できる変化点はありません。"}
          </p>
        ) : (
          <div className="timeline-change-list">
            {changes.map((row) => (
              <div key={row.date}>
                <strong>{row.date}</strong>
                <span>
                  {row.pools.length
                    ? row.pools.map((p) => formatDecisionTimelinePool(p, locale)).join(" / ")
                    : en
                      ? "No confirmed demand pool"
                      : "確認済み必要数プールなし"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="card table-wrap">
        <h2 className="table-title">
          {en ? "Demand records" : "必要数の登録一覧"}
        </h2>
        <table>
          <thead>
            <tr>
              <th>{en ? "Management no." : "管理番号"}</th>
              <th>{en ? "Name / product" : "名称・製品"}</th>
              <th>{en ? "Quantity / unit" : "必要数・単位"}</th>
              <th>{en ? "Period" : "期間"}</th>
              <th>{en ? "Verification" : "確認"}</th>
              <th>{en ? "Action" : "操作"}</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={6}>
                  {en
                    ? "No demand records yet."
                    : "必要数はまだ登録されていません。"}
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id}>
                  <td>{item.managementCode}</td>
                  <td>
                    {item.demandName}
                    <small>
                      {item.manufacturer} {item.productName}
                    </small>
                  </td>
                  <td>
                    {item.requiredQuantity ?? (en ? "Unspecified" : "未入力")}{" "}
                    {unitJa[item.oracleMetric ?? item.calculationUnit] ?? item.calculationUnit}
                  </td>
                  <td>
                    {item.startDate || "—"} – {item.endDate || "—"}
                  </td>
                  <td>
                    {item.verificationStatus === "confirmed"
                      ? en
                        ? "Confirmed"
                        : "確認済み"
                      : en
                        ? "Needs review"
                        : "要確認"}
                  </td>
                  <td>
                    <button
                      className="secondary small-button"
                      onClick={() => edit(item)}
                    >
                      {en ? "Edit" : "編集"}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
