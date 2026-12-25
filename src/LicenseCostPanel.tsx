import { useEffect, useRef, useState } from "react";
import type { Locale } from "./shared/i18n";
import {
  defaultDecisionPeriod,
  matchingCostTerms,
  type LicenseCostInput,
  type LicenseCostTerm,
} from "./shared/cost";
import type { BalancePool } from "./shared/demand";
import { todayInJst } from "./shared/overview";
import { microsoftPriceSample } from "./shared/officialSamples";
const blank = (): LicenseCostInput => {
  const p = defaultDecisionPeriod(todayInJst());
  return {
    manufacturer: "",
    productName: "",
    productVersion: "",
    editionPlan: "",
    ownerOrganization: "",
    allowedEnvironment: "",
    calculationUnit: "" as LicenseCostInput["calculationUnit"],
    currency: "JPY",
    priceUnit: "entitlement",
    packSize: null,
    minimumPurchaseQuantity: null,
    initialPriceExTax: null,
    recurringPriceExTax: null,
    recurringPeriod: "monthly",
    taxRateBps: null,
    validFrom: p.start,
    validTo: p.end,
    sourceType: "actual_contract",
    evidenceReference: "",
    verificationStatus: "needs_review",
    notes: "",
    managerName: "",
    recordStatus: "active",
    reductionTiming: "unknown",
    earliestReductionDate: "",
    cancellationDeadline: "",
    minimumRetainedQuantity: null,
    complexPricing: false,
    prepaidThroughDate: "",
    earlyTerminationFeeExTax: null,
    constraintVerificationStatus: "needs_review",
    constraintNotes: "",
  };
};
function F({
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
export function LicenseCostPanel({
  locale,
  onSaved,
  review,
}: {
  locale: Locale;
  onSaved: () => void;
  review: { pool: BalancePool; reasons: string[]; request: number } | null;
}) {
  const en = locale === "en",
    [form, setForm] = useState(blank),
    [items, setItems] = useState<LicenseCostTerm[]>([]),
    [loadError, setLoadError] = useState(false),
    [errors, setErrors] = useState<Record<string, string>>({}),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [editing, setEditing] = useState<LicenseCostTerm | null>(null),
    key = useRef(crypto.randomUUID());
  const details = useRef<HTMLDetailsElement>(null);
  const set = (k: keyof LicenseCostInput, v: unknown) => {
    setForm((o) => ({ ...o, [k]: v }));
    setErrors((o) => ({ ...o, [k]: "" }));
  };
  const load = async () => {
    try {
      const r = await fetch("/api/license-costs");
      if (!r.ok) throw Error('LOAD_FAILED');
      setItems(((await r.json()) as { items: LicenseCostTerm[] }).items);
      setLoadError(false);
    } catch { setLoadError(true); }
  };
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    if (!review || !details.current) return;
    details.current.open = true;
    details.current.scrollIntoView({block: 'start'});
    details.current.querySelector('summary')?.focus();
  }, [review]);
  const matching = review ? matchingCostTerms(review.pool, items) : [];
  const startEdit = (item: LicenseCostTerm) => {
    const input = Object.fromEntries(Object.entries(item).filter(([name]) => !['id','managementCode','createdAt','updatedAt','version','constraintVersion'].includes(name))) as unknown as LicenseCostInput;
    setForm(input);
    setEditing(item);
    setErrors({});
    setMessage(en ? `Editing ${item.managementCode}. No changes saved yet.` : `${item.managementCode} を編集中です。まだ保存していません。`);
    details.current?.querySelector<HTMLInputElement>('#costMaker')?.focus();
  };
  const save = async () => {
    if (busy) return;
    setBusy(true);
    setErrors({});
    setMessage("");
    try {
      const r = await fetch(editing ? `/api/license-costs/${encodeURIComponent(editing.id)}` : "/api/license-costs", {
          method: editing ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
            ...(editing ? {"If-Match": String(editing.version)} : {"Idempotency-Key": key.current}),
          },
          body: JSON.stringify(form),
        }),
        d = (await r.json()) as {
          error?: { message?: string; fields?: Record<string, string> };
        };
      if (!r.ok) {
        setErrors(d.error?.fields ?? {});
        setMessage(r.status === 409 && editing
          ? (en ? "Update conflict. Cancel editing, reload the page, and review the latest term before retrying." : "更新が競合しました。編集をキャンセルして画面を再読込し、最新の条件を確認してください。")
          : d.error?.message ?? (en ? "Could not save." : "保存できませんでした。"));
        return;
      }
      key.current = crypto.randomUUID();
      setEditing(null);
      setForm(blank());
      setMessage(
        en
          ? editing ? "Cost and reduction terms updated." : "Cost and reduction terms saved."
          : editing ? "価格・減数条件を更新しました。" : "価格・減数条件を保存しました。",
      );
      await load();
      onSaved();
    } catch {
      setMessage(
        en ? "Local API unavailable." : "ローカルAPIに接続できません。",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <details className="card cost-entry" ref={details}>
      <summary>
        <strong>
          {en ? "Register price & reduction terms" : "価格・減数条件を登録"}
        </strong>
        <span>
          {en
            ? "Manual JPY input; starts blank and never auto-saves"
            : "JPY手入力。空欄開始・自動保存なし"}
        </span>
      </summary>
      {message && (
        <div className="notice" role="status">
          {message}
        </div>
      )}
      {review && <div className="notice cost-review-context" role="status">
        <strong>{en ? "Reviewing product conditions" : "確認対象の製品条件"}</strong>
        <p>{[review.pool.manufacturer,review.pool.productName,review.pool.productVersion,review.pool.editionPlan,review.pool.ownerOrganization,review.pool.allowedEnvironment,review.pool.calculationUnit].filter(Boolean).join(' / ')}</p>
        <p>{review.reasons.join(en ? '; ' : '、') || (en ? 'Review evidence and terms.' : '根拠と条件を確認してください。')}</p>
        <p>{en ? "Selection does not fill or save contract facts. Check evidence before editing or registering." : "選択だけでは契約条件の入力・保存はしません。編集・登録前に根拠を確認してください。"}</p>
        {loadError ? <p role="alert">{en ? "Saved terms could not be loaded. Do not register a duplicate; retry after reloading." : "保存済み条件を読み込めません。重複登録せず、再読込して確認してください。"}</p> : matching.length ? <div className="cost-review-matches">
          <strong>{en ? "Matching saved terms" : "完全一致する保存済み条件"}: {matching.length}</strong>
          {matching.map(item => <div key={item.id}>
            <span>{item.managementCode} / {item.validFrom}–{item.validTo} / {item.sourceType === 'demo' ? 'DEMO / ' : ''}{item.verificationStatus === 'confirmed' ? (en ? 'Price confirmed by entrant' : '価格を入力者が確認') : (en ? 'Price needs review' : '価格要確認')} / {({unknown:en?'Unknown':'不明',immediate:en?'Immediate':'即時',fixed_date:en?'Fixed date':'指定日',renewal:en?'At renewal':'更新時',not_allowed:en?'Not allowed':'減数不可'} as Record<string,string>)[item.reductionTiming] ?? item.reductionTiming} / {item.constraintVerificationStatus === 'confirmed' ? (en ? 'Terms confirmed by entrant' : '減数条件を入力者が確認') : (en ? 'Terms need review' : '減数条件要確認')}</span>
            <button type="button" className="secondary" disabled={busy || !!editing} onClick={() => startEdit(item)}>{en ? `Edit ${item.managementCode}` : `${item.managementCode} を編集`}</button>
          </div>)}
          <small>{en ? "Review an existing term before adding another; overlapping confirmed prices remain uncalculated. Cancel current editing before selecting another." : "新規追加前に既存条件を確認してください。確認済み価格が重複すると未算定のままです。別の条件を編集する前に現在の編集をキャンセルしてください。"}</small>
        </div> : <p>{en ? "No matching saved term. The new form below remains blank; do not assume a price or reduction right." : "一致する保存済み条件はありません。下の新規フォームは空欄のままです。価格や減数権を推定しないでください。"}</p>}
      </div>}
      <div className="warning" role="note">
        {en
          ? "Tiered pricing, multiple currencies, and complex bundles remain uncalculated in this first version."
          : "段階料金・複数通貨・複雑bundleは初期対応外で、安全に未算定とします。"}
      </div>
      <div className="sample-toolbar" role="group" aria-label={en ? "Official public price samples" : "公式公開価格サンプル"}>
        <div>
          <strong>{en ? "Official public price samples" : "公式公開価格サンプル"}</strong>
          <p className="section-help">
            {en
              ? "Fills only this unsaved form. Quantity, organization, validity, and reduction terms remain DEMO or unconfirmed; verify them before saving."
              : "未保存の入力欄だけを上書きします。数量・組織・価格有効期間・減数条件はDEMOまたは未確認のままなので、保存前に確認してください。"}
          </p>
        </div>
        <div className="button-row">
          <button type="button" className="secondary" disabled={!!editing} onClick={() => { setForm(microsoftPriceSample("apps_monthly", locale)); setErrors({}); setMessage(en ? "Filled the Apps for business monthly public-price sample. Nothing was saved." : "Apps for business 月額の公開価格サンプルを反映しました。保存はしていません。"); }}>Apps for business / {en ? "monthly" : "月額"}</button>
          <button type="button" className="secondary" disabled={!!editing} onClick={() => { setForm(microsoftPriceSample("apps_annual", locale)); setErrors({}); setMessage(en ? "Filled the Apps for business annual public-price sample. Nothing was saved." : "Apps for business 年額の公開価格サンプルを反映しました。保存はしていません。"); }}>Apps for business / {en ? "annual" : "年額"}</button>
          <button type="button" className="secondary" disabled={!!editing} onClick={() => { setForm(microsoftPriceSample("business_standard_annual", locale)); setErrors({}); setMessage(en ? "Filled the Business Standard annual public-price sample. Nothing was saved." : "Business Standard 年額の公開価格サンプルを反映しました。保存はしていません。"); }}>Business Standard / {en ? "annual" : "年額"}</button>
        </div>
      </div>
      <div className="grid">
        <F
          id="costMaker"
          label={en ? "Manufacturer *" : "メーカー *"}
          error={errors.manufacturer}
        >
          <input
            id="costMaker"
            value={form.manufacturer}
            onChange={(e) => set("manufacturer", e.target.value)}
          />
        </F>
        <F
          id="costProduct"
          label={en ? "Product *" : "製品名 *"}
          error={errors.productName}
        >
          <input
            id="costProduct"
            value={form.productName}
            onChange={(e) => set("productName", e.target.value)}
          />
        </F>
        <F id="costVersion" label={en ? "Version" : "バージョン"}>
          <input
            id="costVersion"
            value={form.productVersion ?? ""}
            onChange={(e) => set("productVersion", e.target.value)}
          />
        </F>
        <F
          id="costEdition"
          label={en ? "Edition / plan" : "エディション／プラン"}
        >
          <input
            id="costEdition"
            value={form.editionPlan ?? ""}
            onChange={(e) => set("editionPlan", e.target.value)}
          />
        </F>
        <F
          id="costOrg"
          label={en ? "Organization *" : "保有組織 *"}
          error={errors.ownerOrganization}
        >
          <input
            id="costOrg"
            value={form.ownerOrganization}
            onChange={(e) => set("ownerOrganization", e.target.value)}
          />
        </F>
        <F id="costEnv" label={en ? "Environment" : "利用環境"}>
          <input
            id="costEnv"
            value={form.allowedEnvironment ?? ""}
            onChange={(e) => set("allowedEnvironment", e.target.value)}
          />
        </F>
        <F
          id="costUnit"
          label={en ? "Calculation unit *" : "算定単位 *"}
          error={errors.calculationUnit}
        >
          <select
            id="costUnit"
            value={form.calculationUnit}
            onChange={(e) => set("calculationUnit", e.target.value)}
          >
            <option value="">{en ? "Select" : "選択してください"}</option>
            {["core", "user", "device", "server", "other"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </F>
        <F id="priceUnit" label={en ? "Price unit *" : "価格単位 *"}>
          <select
            id="priceUnit"
            value={form.priceUnit}
            onChange={(e) => set("priceUnit", e.target.value)}
          >
            <option value="entitlement">
              {en ? "Per entitlement" : "1権利単価"}
            </option>
            <option value="pack">{en ? "Per pack" : "パック価格"}</option>
          </select>
        </F>
        <F
          id="packSize"
          label={en ? "Pack size" : "パックサイズ"}
          error={errors.packSize}
        >
          <input
            id="packSize"
            type="number"
            min="1"
            disabled={form.priceUnit !== "pack"}
            value={form.packSize ?? ""}
            onChange={(e) =>
              set(
                "packSize",
                e.target.value === "" ? null : Number(e.target.value),
              )
            }
          />
        </F>
        <F
          id="minPurchase"
          label={en ? "Minimum purchase quantity" : "最低購入数量"}
        >
          <input
            id="minPurchase"
            type="number"
            min="1"
            value={form.minimumPurchaseQuantity ?? ""}
            onChange={(e) =>
              set(
                "minimumPurchaseQuantity",
                e.target.value === "" ? null : Number(e.target.value),
              )
            }
          />
        </F>
        <F
          id="initialPrice"
          label={en ? "Initial price ex tax (JPY)" : "初期単価・税抜（円）"}
        >
          <input
            id="initialPrice"
            type="number"
            min="0"
            value={form.initialPriceExTax ?? ""}
            onChange={(e) =>
              set(
                "initialPriceExTax",
                e.target.value === "" ? null : Number(e.target.value),
              )
            }
          />
        </F>
        <F
          id="recurringPrice"
          label={en ? "Recurring price ex tax (JPY)" : "継続単価・税抜（円）"}
        >
          <input
            id="recurringPrice"
            type="number"
            min="0"
            value={form.recurringPriceExTax ?? ""}
            onChange={(e) =>
              set(
                "recurringPriceExTax",
                e.target.value === "" ? null : Number(e.target.value),
              )
            }
          />
        </F>
        <F id="recurringPeriod" label={en ? "Recurring period" : "継続費周期"}>
          <select
            id="recurringPeriod"
            value={form.recurringPeriod}
            onChange={(e) => set("recurringPeriod", e.target.value)}
          >
            <option value="monthly">{en ? "Monthly" : "月額"}</option>
            <option value="annual">{en ? "Annual" : "年額"}</option>
            <option value="none">{en ? "None" : "なし"}</option>
          </select>
        </F>
        <F
          id="taxRate"
          label={en ? "Tax rate (%)" : "税率（%）"}
          error={errors.taxRateBps}
          help={
            en
              ? "Blank is uncalculated; enter 0 for 0%."
              : "空欄は未算定。0%は0を明示入力。"
          }
        >
          <input
            id="taxRate"
            type="number"
            min="0"
            max="100"
            step="0.01"
            value={form.taxRateBps === null ? "" : form.taxRateBps / 100}
            onChange={(e) =>
              set(
                "taxRateBps",
                e.target.value === ""
                  ? null
                  : Math.round(Number(e.target.value) * 100),
              )
            }
          />
        </F>
        <F id="costFrom" label={en ? "Price valid from *" : "価格適用開始 *"}>
          <input
            id="costFrom"
            type="date"
            value={form.validFrom}
            onChange={(e) => set("validFrom", e.target.value)}
          />
        </F>
        <F id="costTo" label={en ? "Price valid to *" : "価格適用終了 *"}>
          <input
            id="costTo"
            type="date"
            value={form.validTo}
            onChange={(e) => set("validTo", e.target.value)}
          />
        </F>
        <F id="costSource" label={en ? "Price evidence type" : "価格根拠区分"}>
          <select
            id="costSource"
            value={form.sourceType}
            onChange={(e) => set("sourceType", e.target.value)}
          >
            <option value="actual_contract">
              {en ? "Actual contract" : "実契約"}
            </option>
            <option value="quote">{en ? "Quote" : "見積"}</option>
            <option value="assumption">{en ? "Assumption" : "参考仮定"}</option>
            <option value="demo">DEMO</option>
          </select>
        </F>
        <F
          id="costEvidence"
          label={en ? "Evidence reference" : "根拠参照先"}
          error={errors.evidenceReference}
        >
          <input
            id="costEvidence"
            value={form.evidenceReference ?? ""}
            onChange={(e) => set("evidenceReference", e.target.value)}
          />
        </F>
        <F id="costVerify" label={en ? "Price verification" : "価格確認状態"}>
          <select
            id="costVerify"
            value={form.verificationStatus}
            onChange={(e) => set("verificationStatus", e.target.value)}
          >
            <option value="needs_review">
              {en ? "Needs review" : "要確認"}
            </option>
            <option value="confirmed">{en ? "Confirmed" : "確認済み"}</option>
          </select>
        </F>
        <F id="reductionTiming" label={en ? "Reduction timing" : "減数条件"}>
          <select
            id="reductionTiming"
            value={form.reductionTiming}
            onChange={(e) => set("reductionTiming", e.target.value)}
          >
            <option value="unknown">{en ? "Unknown" : "不明"}</option>
            <option value="immediate">{en ? "Immediate" : "即時"}</option>
            <option value="fixed_date">{en ? "Fixed date" : "指定日"}</option>
            <option value="renewal">{en ? "At renewal" : "更新時"}</option>
            <option value="not_allowed">
              {en ? "Not allowed" : "減数不可"}
            </option>
          </select>
        </F>
        <F
          id="reductionDate"
          label={en ? "Earliest reduction date" : "最早減数日"}
          error={errors.earliestReductionDate}
        >
          <input
            id="reductionDate"
            type="date"
            value={form.earliestReductionDate ?? ""}
            onChange={(e) => set("earliestReductionDate", e.target.value)}
          />
        </F>
        <F
          id="constraintVerify"
          label={en ? "Constraint verification" : "減数条件確認"}
        >
          <select
            id="constraintVerify"
            value={form.constraintVerificationStatus}
            onChange={(e) =>
              set("constraintVerificationStatus", e.target.value)
            }
          >
            <option value="needs_review">
              {en ? "Needs review" : "要確認"}
            </option>
            <option value="confirmed">{en ? "Confirmed" : "確認済み"}</option>
          </select>
        </F>
        <F
          id="prepaidThrough"
          label={en ? "Prepaid through" : "前払済み期間末"}
        >
          <input
            id="prepaidThrough"
            type="date"
            value={form.prepaidThroughDate ?? ""}
            onChange={(e) => set("prepaidThroughDate", e.target.value)}
          />
        </F>
        <F
          id="cancellationDeadline"
          label={en ? "Cancellation notice deadline" : "解約通知期限"}
        >
          <input
            id="cancellationDeadline"
            type="date"
            value={form.cancellationDeadline ?? ""}
            onChange={(e) => set("cancellationDeadline", e.target.value)}
          />
        </F>
        <F
          id="minimumRetained"
          label={en ? "Minimum retained quantity" : "最低保有数量"}
          error={errors.minimumRetainedQuantity}
        >
          <input
            id="minimumRetained"
            type="number"
            min="0"
            value={form.minimumRetainedQuantity ?? ""}
            onChange={(e) =>
              set(
                "minimumRetainedQuantity",
                e.target.value === "" ? null : Number(e.target.value),
              )
            }
          />
        </F>
        <F
          id="terminationFee"
          label={en ? "Early termination fee ex tax (JPY)" : "中途解約金・税抜（円）"}
          error={errors.earlyTerminationFeeExTax}
        >
          <input
            id="terminationFee"
            type="number"
            min="0"
            value={form.earlyTerminationFeeExTax ?? ""}
            onChange={(e) =>
              set(
                "earlyTerminationFeeExTax",
                e.target.value === "" ? null : Number(e.target.value),
              )
            }
          />
        </F>
        <F
          id="constraintNotes"
          label={en ? "Constraint notes" : "減数条件の備考"}
        >
          <textarea
            id="constraintNotes"
            value={form.constraintNotes ?? ""}
            onChange={(e) => set("constraintNotes", e.target.value)}
          />
        </F>
        <F
          id="costManager"
          label={en ? "Manager *" : "担当者 *"}
          error={errors.managerName}
        >
          <input
            id="costManager"
            value={form.managerName}
            onChange={(e) => set("managerName", e.target.value)}
          />
        </F>
      </div>
      <label className="checkbox-line">
        <input
          type="checkbox"
          checked={form.complexPricing}
          onChange={(e) => set("complexPricing", e.target.checked)}
        />
        {en
          ? "Tiered/bundled/complex pricing (uncalculated)"
          : "段階料金・bundle等の複雑条件（未算定）"}
      </label>
      <div className="actions">
        <button
          className="ghost"
          onClick={() => {
            setForm(blank());
            setEditing(null);
            setErrors({});
            setMessage(en ? "Cleared without saving." : "入力を破棄しました。");
          }}
          disabled={busy}
        >
          {en ? "Cancel" : "キャンセル"}
        </button>
        <button className="primary" onClick={save} disabled={busy}>
          {editing ? en ? "Review and update" : "確認して更新" : en ? "Validate and save" : "確認して保存"}
        </button>
      </div>
      <p className="section-help">
        {en
          ? `${items.length} saved terms. No sample is auto-inserted.`
          : `保存済み価格条件 ${items.length}件。サンプルは自動投入しません。`}
      </p>
    </details>
  );
}
