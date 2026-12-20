import React, { useState } from "react";
import type {
  ActionFunction,
  LoaderFunction,
  V2_MetaFunction,
} from "@remix-run/node";
import { json } from "@remix-run/node";
import {
  Form,
  Link,
  useActionData,
  useLoaderData,
  useOutletContext,
  useParams,
} from "@remix-run/react";
import invariant from "tiny-invariant";
import { FiClock, FiCpu, FiEye, FiFileText, FiPlus } from "react-icons/fi";
import {
  apiErrorToResponse,
  requireAuthenticatedApi,
  throwLoaderApiError,
} from "@app/lib/regista-session.server";
import type {
  EffectiveRole,
  Project,
  RequirementDocument,
} from "@shared/contracts";
import { canPerform } from "@shared/domain";
import { EmptyState, ErrorBanner } from "@app/ui/regista/primitives";

export const meta: V2_MetaFunction = () => [{ title: "Regista · Requirements" }];

export const loader: LoaderFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  invariant(params.projectKey, "projectKey is required");
  const { api } = await requireAuthenticatedApi(request);
  try {
    const documents = await api.listDocuments(
      params.workspaceKey,
      params.projectKey
    );
    return json<RequirementDocument[]>(documents);
  } catch (err) {
    throwLoaderApiError(err);
  }
};

export const action: ActionFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  invariant(params.projectKey, "projectKey is required");
  const { api } = await requireAuthenticatedApi(request);
  const formData = await request.formData();

  const openQuestions = ((formData.get("openQuestions") as string) || "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);

  try {
    const rev = await api.saveDocumentRevision(
      params.workspaceKey,
      params.projectKey,
      {
        documentId: ((formData.get("documentId") as string) || "").trim() || undefined,
        expectedVersion: formData.get("expectedVersion")
          ? Number(formData.get("expectedVersion"))
          : undefined,
        title: (formData.get("title") as string) || "",
        markdown: (formData.get("markdown") as string) || "",
        changeSummary:
          (formData.get("changeSummary") as string) || "Updated requirements",
        goal: (formData.get("goal") as string) || "",
        scopeSummary: (formData.get("scopeSummary") as string) || "",
        exclusions: (formData.get("exclusions") as string) || "",
        constraints: (formData.get("constraints") as string) || "",
        openQuestions,
        targetDate: ((formData.get("targetDate") as string) || "").trim() || null,
      }
    );
    return json({
      ok: true,
      notice: `Saved immutable revision v${rev.revision}.`,
    });
  } catch (err) {
    return apiErrorToResponse(err);
  }
};

export default function RequirementsRoute() {
  const { workspaceKey, projectKey } = useParams();
  const documents = useLoaderData<RequirementDocument[]>();
  const { project, role } = useOutletContext<{
    project: Project;
    role: EffectiveRole;
  }>();
  const actionData = useActionData<{
    ok?: boolean;
    notice?: string;
    error?: { message: string };
  }>();

  const [selectedDocId, setSelectedDocId] = useState<string | "NEW">(
    documents[0]?.id ?? "NEW"
  );
  const [viewingRevId, setViewingRevId] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState(false);

  const isArchived = !project.active || Boolean(project.archivedAt);
  const canEdit = !isArchived && canPerform(role, "DOCS_EDIT");
  const activeDoc =
    selectedDocId === "NEW"
      ? null
      : documents.find((d) => d.id === selectedDocId) ?? documents[0] ?? null;

  const activeRev =
    activeDoc && viewingRevId
      ? activeDoc.revisions.find((r) => r.id === viewingRevId) ??
        activeDoc.currentRevision
      : activeDoc?.currentRevision ?? null;
  const isHistoricalView = Boolean(
    activeDoc && activeRev && activeRev.id !== activeDoc.currentRevisionId
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      {actionData?.error ? (
        <div className="mb-4">
          <ErrorBanner message={actionData.error.message} />
        </div>
      ) : null}
      {actionData?.notice ? (
        <div className="mb-4 rounded-lg border border-success bg-success-bg px-4 py-2.5 text-body text-success">
          {actionData.notice}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left navigator: docs & revision history */}
        <aside className="space-y-4 lg:col-span-3">
          <div className="rounded-lg border border-line bg-surface p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-table font-semibold text-ink">Documents</h2>
              {canEdit ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDocId("NEW");
                    setViewingRevId(null);
                  }}
                  className="inline-flex items-center gap-1 text-meta font-semibold text-brand hover:underline"
                >
                  <FiPlus size={13} />
                  New
                </button>
              ) : null}
            </div>
            <div className="mt-3 space-y-1">
              {documents.length === 0 ? (
                <p className="text-meta text-muted">No documents yet.</p>
              ) : (
                documents.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => {
                      setSelectedDocId(doc.id);
                      setViewingRevId(null);
                    }}
                    className={`flex w-full items-start gap-2 rounded px-2.5 py-2 text-left text-table ${
                      activeDoc?.id === doc.id && selectedDocId !== "NEW"
                        ? "bg-brand-tint font-semibold text-brand"
                        : "text-ink hover:bg-surface-subtle"
                    }`}
                  >
                    <FiFileText size={15} className="mt-0.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{doc.title}</div>
                      <div className="font-sans text-[11px] text-muted tabular-nums">
                        rev {doc.currentRevision.revision} ·{" "}
                        {doc.updatedAt.slice(0, 10)}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {activeDoc ? (
            <div className="rounded-lg border border-line bg-surface p-4">
              <div className="flex items-center gap-1.5 text-table font-semibold text-ink">
                <FiClock size={14} className="text-muted" />
                Immutable revisions
              </div>
              <div className="mt-2.5 space-y-1.5">
                {activeDoc.revisions.map((rev) => (
                  <button
                    key={rev.id}
                    type="button"
                    onClick={() => setViewingRevId(rev.id)}
                    className={`w-full rounded border px-2.5 py-2 text-left text-meta ${
                      activeRev?.id === rev.id
                        ? "border-brand bg-brand-tint/50"
                        : "border-line hover:bg-surface-subtle"
                    }`}
                  >
                    <div className="flex items-center justify-between font-sans font-semibold text-ink tabular-nums">
                      <span>Revision v{rev.revision}</span>
                      {rev.id === activeDoc.currentRevisionId ? (
                        <span className="rounded bg-success-bg px-1.5 py-0.5 text-[10px] text-success">
                          Latest
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-muted">
                      {rev.changeSummary}
                    </p>
                    <div className="mt-1 text-[11px] text-muted">
                      {rev.authorName} · {rev.createdAt.slice(0, 10)}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </aside>

        {/* Center editor / preview */}
        <section className="rounded-lg border border-line bg-surface p-5 lg:col-span-6">
          {!activeDoc && selectedDocId !== "NEW" ? (
            <EmptyState
              title="No requirement documents yet"
              description="Author a versioned Markdown brief with goals, exclusions, and constraints so the Planner can verify scope."
              action={
                canEdit ? (
                  <button
                    type="button"
                    onClick={() => setSelectedDocId("NEW")}
                    className="rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on"
                  >
                    Create first requirement doc
                  </button>
                ) : null
              }
            />
          ) : (
            <Form
              key={activeRev?.id ?? "new-doc"}
              method="post"
              className="space-y-4"
            >
              {activeDoc ? (
                <>
                  <input type="hidden" name="documentId" value={activeDoc.id} />
                  <input
                    type="hidden"
                    name="expectedVersion"
                    value={activeDoc.version}
                  />
                </>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                <div>
                  <span className="font-sans text-meta font-semibold text-brand tabular-nums">
                    {activeRev ? `Revision v${activeRev.revision}` : "New document draft"}
                  </span>
                  {isHistoricalView ? (
                    <span className="ml-2 rounded bg-caution-bg px-2 py-0.5 text-[11px] font-semibold text-caution">
                      Viewing historical revision (read-only)
                    </span>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewMode((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded border border-line-strong bg-surface-subtle px-2.5 py-1 text-meta font-medium text-ink hover:bg-surface-hover"
                >
                  <FiEye size={13} />
                  {previewMode ? "Edit Markdown" : "Preview"}
                </button>
              </div>

              <div>
                <label htmlFor="doc-title" className="block text-meta font-semibold text-ink">
                  Document title
                </label>
                <input
                  id="doc-title"
                  name="title"
                  required
                  defaultValue={activeRev?.title ?? ""}
                  disabled={!canEdit || isHistoricalView}
                  placeholder="e.g. Release 1 Product Specification"
                  className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-section font-semibold text-ink disabled:bg-surface-subtle"
                />
              </div>

              {previewMode ? (
                <div className="min-h-[300px] whitespace-pre-wrap rounded-lg border border-line bg-surface-subtle p-4 font-sans text-body text-ink">
                  {activeRev?.markdown || "Nothing to preview yet."}
                </div>
              ) : (
                <div>
                  <label htmlFor="doc-md" className="block text-meta font-semibold text-ink">
                    Requirements Markdown (cite REQ-1, REQ-2... for traceability)
                  </label>
                  <textarea
                    id="doc-md"
                    name="markdown"
                    rows={12}
                    defaultValue={activeRev?.markdown ?? ""}
                    disabled={!canEdit || isHistoricalView}
                    placeholder="# Project Brief&#10;&#10;## 1. Scope (REQ-1)&#10;- Describe verifiable requirements..."
                    className="mt-1 w-full rounded border border-line-strong bg-surface p-3 font-mono text-table text-ink disabled:bg-surface-subtle"
                  />
                </div>
              )}

              {/* Context fields stored in revision */}
              <div className="grid grid-cols-1 gap-3 border-t border-line pt-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="doc-goal" className="block text-meta font-semibold text-ink">
                    Delivery goal
                  </label>
                  <input
                    id="doc-goal"
                    name="goal"
                    defaultValue={activeRev?.goal ?? ""}
                    disabled={!canEdit || isHistoricalView}
                    className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-1.5 text-table text-ink disabled:bg-surface-subtle"
                  />
                </div>
                <div>
                  <label htmlFor="doc-target" className="block text-meta font-semibold text-ink">
                    Target date
                  </label>
                  <input
                    id="doc-target"
                    name="targetDate"
                    type="date"
                    defaultValue={activeRev?.targetDate ?? ""}
                    disabled={!canEdit || isHistoricalView}
                    className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-1.5 font-sans text-table text-ink tabular-nums disabled:bg-surface-subtle"
                  />
                </div>
                <div>
                  <label htmlFor="doc-exclusions" className="block text-meta font-semibold text-ink">
                    Explicit exclusions
                  </label>
                  <textarea
                    id="doc-exclusions"
                    name="exclusions"
                    rows={2}
                    defaultValue={activeRev?.exclusions ?? ""}
                    disabled={!canEdit || isHistoricalView}
                    className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-1.5 text-table text-ink disabled:bg-surface-subtle"
                  />
                </div>
                <div>
                  <label htmlFor="doc-constraints" className="block text-meta font-semibold text-ink">
                    Constraints
                  </label>
                  <textarea
                    id="doc-constraints"
                    name="constraints"
                    rows={2}
                    defaultValue={activeRev?.constraints ?? ""}
                    disabled={!canEdit || isHistoricalView}
                    className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-1.5 text-table text-ink disabled:bg-surface-subtle"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="doc-questions" className="block text-meta font-semibold text-ink">
                  Open questions (one per line)
                </label>
                <textarea
                  id="doc-questions"
                  name="openQuestions"
                  rows={2}
                  defaultValue={(activeRev?.openQuestions ?? []).join("\n")}
                  disabled={!canEdit || isHistoricalView}
                  className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-1.5 text-table text-ink disabled:bg-surface-subtle"
                />
              </div>

              {canEdit && !isHistoricalView ? (
                <div className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
                  <div className="min-w-[200px] flex-1">
                    <label htmlFor="doc-summary" className="block text-meta font-semibold text-ink">
                      Revision change summary <span className="text-danger">*</span>
                    </label>
                    <input
                      id="doc-summary"
                      name="changeSummary"
                      required
                      placeholder="Describe what changed in this immutable revision..."
                      className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-table text-ink"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover"
                  >
                    Save revision
                  </button>
                </div>
              ) : null}
            </Form>
          )}
        </section>

        {/* Right context inspector: REQ traceability & Planner CTA */}
        <aside className="space-y-4 lg:col-span-3">
          <div className="rounded-lg border border-line bg-surface p-4">
            <h2 className="text-table font-semibold text-ink">
              Requirement coverage
            </h2>
            <p className="mt-1 text-meta text-muted">
              Click any requirement reference to inspect linked work items.
            </p>
            <div className="mt-3 space-y-2">
              {activeRev && activeRev.requirementRefs.length > 0 ? (
                activeRev.requirementRefs.map((ref) => {
                  const count = activeDoc?.linkedIssueCounts[ref.id] ?? 0;
                  return (
                    <Link
                      key={ref.id}
                      to={`/w/${workspaceKey}/p/${projectKey}/list`}
                      className="block rounded border border-line bg-surface-subtle p-2.5 hover:border-brand"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-sans text-meta font-semibold text-brand tabular-nums">
                          {ref.id}
                        </span>
                        <span className="font-sans text-[11px] text-muted tabular-nums">
                          {count} issues
                        </span>
                      </div>
                      <p className="mt-1 text-meta text-ink">{ref.summary}</p>
                    </Link>
                  );
                })
              ) : (
                <p className="text-meta text-muted">No REQ-* references extracted yet.</p>
              )}
            </div>
          </div>

          {canEdit ? (
            <div className="rounded-lg border border-brand bg-brand-tint/40 p-4">
              <div className="flex items-center gap-2 text-table font-semibold text-brand">
                <FiCpu size={16} />
                Ready to check scope?
              </div>
              <p className="mt-1 text-meta text-ink">
                Run the Planner against this immutable revision to detect ambiguities and generate a reviewable plan.
              </p>
              <Link
                to={`/w/${workspaceKey}/p/${projectKey}/planner`}
                className="mt-3 inline-flex w-full items-center justify-center rounded bg-brand px-3 py-2 text-table font-semibold text-brand-on hover:bg-brand-hover"
              >
                Check requirements in Planner
              </Link>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
