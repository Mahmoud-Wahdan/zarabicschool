"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import ApproveForm from "./approve-form";
import CredentialsPanel from "./credentials-panel";
import { useApiError } from "../../../../_components/ui/use-api-error";

type Account = {
  key: string;
  role: string;
  username: string;
  displayName: string;
  tempPassword: string;
};
type IdentityCandidate = {
  id: string;
  username: string;
  displayName: string;
  role: string;
  isActive: boolean;
};
export default function ReviewActions({
  applicationId,
  identityCandidates,
  applicationType,
  status,
  identityReviewStatus,
  identityResolvedUserId,
  details,
  childCount,
  subjectTeachersByEntry,
  
}: {
  applicationId: string;
  identityCandidates: IdentityCandidate[];
  applicationType: "GUARDIAN" | "STUDENT" | "TEACHER";
  status: string;
  identityReviewStatus: "NOT_REQUIRED" | "REVIEW_REQUIRED" | "VERIFIED_NO_LINK" | "VERIFIED_LINKED";
  identityResolvedUserId: string | null;
  details: Record<string, unknown>;
  childCount: number;
  subjectTeachersByEntry: Record<string, { teacherId: string; displayName: string }[]>;
}) {
  const apiError = useApiError();
  const t = useTranslations("adminApplications");
  const linkableCandidates =
  identityCandidates.filter(
    (candidate) =>
      candidate.role === "STUDENT" &&
      candidate.isActive,
  );
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showReject, setShowReject] = useState(false);
  const [reason, setReason] = useState("");
  const [identityAction, setIdentityAction] = useState<"VERIFIED_NO_LINK" | "VERIFIED_LINKED">("VERIFIED_NO_LINK");
  const [identityUserId, setIdentityUserId] = useState(identityResolvedUserId ?? "");
  const [identityReason, setIdentityReason] = useState("");
  const [accounts, setAccounts] = useState<Account[] | null>(null);

  async function post(path: string, body?: unknown) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/applications/${applicationId}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
      });
      const payload = (await response.json()) as {
        error?: { message?: string };
        accounts?: Account[];
      };
      if (!response.ok) {
        setError(apiError(payload, t("errors.generic")));
        return null;
      }
      router.refresh();
      return payload;
    } catch {
      setError(t("errors.generic"));
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function reject() {
    if (!reason.trim()) {
      setError(t("rejectForm.reasonRequired"));
      return;
    }
    const result = await post("reject", { reason });
    if (result) setShowReject(false);
  }

  async function resolveIdentity() {
    if (!identityReason.trim()) {
      setError(t("identity.reasonRequired"));
      return;
    }
    if (identityAction === "VERIFIED_LINKED" && !identityUserId.trim()) {
      setError(t("identity.existingUserRequired"));
      return;
    }
    await post("identity-review", {
      action: identityAction,
      reason: identityReason.trim(),
      existingUserId: identityAction === "VERIFIED_LINKED" ? identityUserId.trim() : undefined,
    });
  }

  if (accounts) return <CredentialsPanel accounts={accounts} />;
  if (status === "APPROVED") return null;

  return (
    <section className="mt-4 z-card rounded-xl p-5">
      <h2 className="font-semibold text-primary">{t("actions.title")}</h2>
      {error && <p role="alert" className="mt-3 rounded-lg bg-error-container p-3 text-sm text-on-error-container">{error}</p>}

   {identityReviewStatus === "REVIEW_REQUIRED" &&
     (status === "NEW" || status === "REVIEWED") && (
        <div className="mt-4 max-w-2xl rounded-lg border border-warning/40 bg-warning-container/30 p-4">
          <h3 className="text-sm font-semibold text-on-warning-container">{t("identity.title")}</h3>
          <p className="mt-1 text-xs text-on-warning-container">{t("identity.description")}</p>
          {identityCandidates.length > 0 && (
  <div className="mt-4 space-y-2">
    {identityCandidates.map((candidate) => (
      <div
        key={candidate.id}
        className="rounded-lg border border-outline-variant bg-surface-container-lowest p-3"
      >
        <p className="text-sm font-semibold">
          {candidate.displayName}
        </p>

        <p className="mt-1 text-xs text-on-surface-variant">
          @{candidate.username}
          {" · "}
          {candidate.role}
          {" · "}
          {candidate.isActive
            ? "Active"
            : "Inactive"}
        </p>
      </div>
    ))}
  </div>
)}
          <label className="mt-3 block text-sm font-semibold" htmlFor="identity-action">{t("identity.outcome")}</label>
          <select
            id="identity-action"
            value={identityAction}
            disabled={busy}
            onChange={(event) => setIdentityAction(event.target.value as "VERIFIED_NO_LINK" | "VERIFIED_LINKED")}
            className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm"
          >
<option value="VERIFIED_NO_LINK">
  {t("identity.noLink")}
</option>

{applicationType === "STUDENT" && (
  <option value="VERIFIED_LINKED">
    {t("identity.linkExisting")}
  </option>
)}
          </select>
          {identityAction === "VERIFIED_LINKED" && (
            <label className="mt-3 block text-sm font-semibold" htmlFor="identity-user">
              {t("identity.existingUser")}
          <select
  id="identity-user"
  value={identityUserId}
  disabled={busy}
  onChange={(event) =>
    setIdentityUserId(event.target.value)
  }
  className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm"
>
  <option value="">
    {t("identity.existingUser")}
  </option>

  {linkableCandidates.map((candidate) => (
    <option
      key={candidate.id}
      value={candidate.id}
    >
      {candidate.displayName}
      {" — "}
      @{candidate.username}
    </option>
  ))}
</select>
            </label>
          )}
          <label className="mt-3 block text-sm font-semibold" htmlFor="identity-reason">{t("identity.reason")}</label>
          <textarea
            id="identity-reason"
            value={identityReason}
            disabled={busy}
            onChange={(event) => setIdentityReason(event.target.value)}
            maxLength={1000}
            rows={3}
            className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void resolveIdentity()}
            className="mt-3 rounded-lg border border-primary px-4 py-2 text-sm font-semibold text-primary disabled:opacity-50"
          >
            {busy ? t("actions.submitting") : t("identity.save")}
          </button>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-3">
        {status === "NEW" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void post("review")}
            className="rounded-lg border border-primary px-4 py-2 text-sm font-semibold text-primary disabled:opacity-50"
          >
            {busy ? t("actions.submitting") : t("actions.markReviewed")}
          </button>
        )}
        {(status === "NEW" || status === "REVIEWED") && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => setShowReject((value) => !value)}
              className="rounded-lg border border-error/40 px-4 py-2 text-sm font-semibold text-error disabled:opacity-50"
            >
              {t("actions.reject")}
            </button>
      {identityReviewStatus === "REVIEW_REQUIRED" ? (
  <p className="basis-full rounded-lg border border-warning/40 bg-warning-container/30 p-3 text-sm text-on-warning-container">
    {t("identity.description")}
  </p>
) : identityReviewStatus === "VERIFIED_LINKED" ? (
  <button
    type="button"
    disabled={busy}
    onClick={async () => {
      await post("approve");
    }}
    className="rounded-lg bg-secondary px-4 py-2 text-sm font-semibold text-on-secondary disabled:opacity-50"
  >
    {busy
      ? t("actions.submitting")
      : t("actions.approve")}
  </button>
) : (
  <ApproveForm
    applicationType={applicationType}
    details={details}
    childCount={childCount}
    subjectTeachersByEntry={subjectTeachersByEntry}
    busy={busy}
    onSubmit={async (body) => {
      const result = await post("approve", body);

      if (result?.accounts) {
        setAccounts(result.accounts);
      }
    }}
    onError={setError}
  />
)}
          </>
        )}
      </div>

      {showReject && (
        <div className="mt-4 max-w-xl rounded-lg border border-error/30 bg-error-container/50 p-4">
          <label className="text-sm font-semibold text-on-error-container" htmlFor="rejection-reason">
            {t("rejectForm.title")}
          </label>
          <textarea
            id="rejection-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={1000}
            rows={4}
            placeholder={t("rejectForm.placeholder")}
            className="mt-2 w-full rounded-lg border border-error/40 bg-surface-container-lowest p-3 text-sm"
          />
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={busy} onClick={() => void reject()} className="rounded-lg btn bg-error text-on-error disabled:opacity-50">
              {busy ? t("actions.submitting") : t("rejectForm.confirm")}
            </button>
            <button type="button" onClick={() => setShowReject(false)} className="rounded-lg border px-4 py-2 text-sm font-semibold">
              {t("rejectForm.cancel")}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
