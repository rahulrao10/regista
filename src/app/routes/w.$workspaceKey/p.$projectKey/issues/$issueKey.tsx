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
  useCatch,
  useLoaderData,
  useOutletContext,
  useParams,
} from "@remix-run/react";
import invariant from "tiny-invariant";
import {
  FiArchive,
  FiArrowLeft,
  FiCheck,
  FiCopy,
  FiCpu,
  FiEdit2,
  FiLink,
  FiRotateCcw,
  FiTrash2,
} from "react-icons/fi";
import {
  apiErrorToResponse,
  requireAuthenticatedApi,
  throwLoaderApiError,
} from "@app/lib/regista-session.server";
import {
  ISSUE_PRIORITIES,
  ISSUE_PRIORITY_LABELS,
  ISSUE_STATUSES,
  ISSUE_STATUS_LABELS,
  ISSUE_TYPES,
  ISSUE_TYPE_LABELS,
  STORY_POINT_SCALE,
} from "@shared/contracts";
import type {
  EffectiveRole,
  Issue,
  IssueDetail,
  IssuePriority,
  IssueStatus,
  IssueType,
  Project,
  ProjectMemberDetail,
  SessionContext,
  StoryPointValue,
} from "@shared/contracts";
import { canPerform, getAllowedNextStatuses } from "@shared/domain";
import { MemberLink } from "@app/ui/regista/member-link";
import {
  BlockedBadge,
  ErrorBanner,
  MemberAvatar,
  PointsChip,
  PriorityBadge,
  ProvenanceBadge,
  StatusBadge,
  TypeIcon,
} from "@app/ui/regista/primitives";

export const meta: V2_MetaFunction<typeof loader> = ({ data }) => [
  {
    title: data?.detail
      ? `${data.detail.issue.key} · ${data.detail.issue.title} · Regista`
      : "Regista · Issue Detail",
  },
];

type LoaderData = {
  detail: IssueDetail;
  allProjectIssues: Issue[];
};

export const loader: LoaderFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  invariant(params.projectKey, "projectKey is required");
  invariant(params.issueKey, "issueKey is required");
  const { api } = await requireAuthenticatedApi(request);
  try {
    const [detail, page] = await Promise.all([
      api.getIssue(params.workspaceKey, params.projectKey, params.issueKey),
      api.listIssues(params.workspaceKey, params.projectKey, {
        includeEpics: true,
        includeArchived: true,
        pageSize: 100,
      }),
    ]);
    return json<LoaderData>({ detail, allProjectIssues: page.items });
  } catch (err) {
    throwLoaderApiError(err);
  }
};

export const action: ActionFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  invariant(params.projectKey, "projectKey is required");
  invariant(params.issueKey, "issueKey is required");
  const { api } = await requireAuthenticatedApi(request);
  const formData = await request.formData();
  const intent = formData.get("_intent") as string;
  const issueId = (formData.get("issueId") as string) || params.issueKey;
  const expectedVersion = Number(formData.get("expectedVersion") || 1);

  try {
    if (intent === "updateContent") {
      const acRaw = (formData.get("acceptanceCriteria") as string) || "";
      const acceptanceCriteria = acRaw
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      const updated = await api.updateIssue(
        params.workspaceKey,
        params.projectKey,
        issueId,
        {
          expectedVersion,
          title: (formData.get("title") as string) || undefined,
          description: (formData.get("description") as string) ?? undefined,
          acceptanceCriteria,
        }
      );
      return json({ ok: true, notice: `Saved ${updated.key} (v${updated.version}).` });
    }

    if (intent === "updateStatus") {
      const toStatus = formData.get("status") as IssueStatus;
      const reason = ((formData.get("reason") as string) || "").trim() || undefined;
      await api.moveIssue(params.workspaceKey, params.projectKey, issueId, {
        toStatus,
        expectedVersion,
        reason,
      });
      return json({ ok: true, notice: `Moved to ${ISSUE_STATUS_LABELS[toStatus]}.` });
    }

    if (intent === "updatePlanning") {
      const rawSp = (formData.get("storyPoints") as string) || "";
      const storyPoints = rawSp ? (Number(rawSp) as StoryPointValue) : null;
      const assigneeId = ((formData.get("assigneeId") as string) || "").trim() || null;
      const parentId = ((formData.get("parentId") as string) || "").trim() || null;
      await api.updateIssue(params.workspaceKey, params.projectKey, issueId, {
        expectedVersion,
        type: (formData.get("type") as IssueType) || undefined,
        priority: (formData.get("priority") as IssuePriority) || undefined,
        storyPoints,
        assigneeId,
        parentId,
        startDate: ((formData.get("startDate") as string) || "").trim() || null,
        dueDate: ((formData.get("dueDate") as string) || "").trim() || null,
      });
      return json({ ok: true, notice: "Updated planning fields." });
    }

    if (intent === "updateDependencies") {
      const dependsOn = formData.getAll("dependsOn").map(String).filter(Boolean);
      await api.setDependencies(params.workspaceKey, params.projectKey, issueId, {
        dependsOn,
        expectedVersion,
      });
      return json({ ok: true, notice: "Updated dependencies." });
    }

    if (intent === "archive") {
      await api.archiveIssue(
        params.workspaceKey,
        params.projectKey,
        issueId,
        expectedVersion
      );
      return json({ ok: true, notice: "Issue archived." });
    }

    if (intent === "restore") {
      await api.restoreIssue(
        params.workspaceKey,
        params.projectKey,
        issueId,
        expectedVersion
      );
      return json({ ok: true, notice: "Issue restored." });
    }

    if (intent === "addComment") {
      await api.addComment(
        params.workspaceKey,
        params.projectKey,
        issueId,
        (formData.get("body") as string) || ""
      );
      return json({ ok: true, notice: "Comment posted." });
    }

    if (intent === "editComment") {
      await api.updateComment(
        params.workspaceKey,
        params.projectKey,
        issueId,
        formData.get("commentId") as string,
        (formData.get("body") as string) || "",
        Number(formData.get("commentVersion") || 1)
      );
      return json({ ok: true, notice: "Comment updated." });
    }

    if (intent === "deleteComment") {
      await api.deleteComment(
        params.workspaceKey,
        params.projectKey,
        issueId,
        formData.get("commentId") as string
      );
      return json({ ok: true, notice: "Comment removed." });
    }

    return json({ ok: false }, { status: 400 });
  } catch (err) {
    return apiErrorToResponse(err);
  }
};

export function CatchBoundary() {
  const caught = useCatch();
  return (
    <div className="mx-auto max-w-2xl px-6 py-12">
      <ErrorBanner
        message={
          caught.status === 404
            ? "Issue not found in this project."
            : "Unable to load issue details."
        }
      />
    </div>
  );
}

export default function IssueDetailRoute() {
  const { workspaceKey, projectKey } = useParams();
  const { detail, allProjectIssues } = useLoaderData<LoaderData>();
  const { session, project, role, members } = useOutletContext<{
    session: SessionContext;
    project: Project;
    role: EffectiveRole;
    members: ProjectMemberDetail[];
  }>();
  const actionData = useActionData<{
    ok?: boolean;
    notice?: string;
    error?: { code?: string; message: string };
  }>();

  const { issue, parent, children, blockers, dependents, comments, activity, reporter } =
    detail;

  const [copied, setCopied] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [selectedDeps, setSelectedDeps] = useState<string[]>(issue.dependsOn);
  const [reopenReason, setReopenReason] = useState("");

  const isArchivedProject = !project.active || Boolean(project.archivedAt);
  const isArchivedIssue = Boolean(issue.archivedAt);
  const canEditContent =
    !isArchivedProject && !isArchivedIssue && canPerform(role, "ISSUE_EDIT_CONTENT");
  const canEditPlanning =
    !isArchivedProject &&
    !isArchivedIssue &&
    canPerform(role, "ISSUE_EDIT_PLANNING_FIELDS");
  const canComment =
    !isArchivedProject && !isArchivedIssue && canPerform(role, "COMMENT_WRITE");
  const canModerate = !isArchivedProject && canPerform(role, "COMMENT_MODERATE");

  // Former members stay as plain names, because their profile may not be available.
  const current = new Map(members.filter((m) => m.active).map((m) => [m.userId, m.user]));
  const personName = (id: string, name: string) => {
    const person = current.get(id);
    return person ? <MemberLink person={person} nameClassName="font-semibold text-ink" /> : <span className="font-semibold text-ink">{name}</span>;
  };
  const assignee = issue.assigneeId ? current.get(issue.assigneeId) : undefined;

  const allowedStatuses = getAllowedNextStatuses(issue, role, allProjectIssues);
  const eligibleMembers = members.filter((m) => m.active && m.role !== "VIEWER");
  const parentCandidates = allProjectIssues.filter((i) => {
    if (i.archivedAt || i.id === issue.id) return false;
    if (issue.type === "EPIC") return false;
    if (issue.type === "SUBTASK") return i.type !== "EPIC" && i.type !== "SUBTASK";
    return i.type === "EPIC";
  });
  const depCandidates = allProjectIssues.filter(
    (i) => !i.archivedAt && i.id !== issue.id && i.type !== "EPIC"
  );

  const handleCopyLink = () => {
    if (typeof window !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      {/* Top breadcrumb & actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-table">
          <Link
            to={`/w/${workspaceKey}/p/${projectKey}/board`}
            className="inline-flex items-center gap-1.5 text-muted hover:text-ink"
          >
            <FiArrowLeft size={15} />
            Board
          </Link>
          <span className="text-muted">/</span>
          <Link
            to={`/w/${workspaceKey}/p/${projectKey}/list`}
            className="text-muted hover:text-ink"
          >
            List
          </Link>
          <span className="text-muted">/</span>
          <TypeIcon type={issue.type} showLabel />
          <span className="font-sans font-semibold text-ink tabular-nums">{issue.key}</span>
          <span className="font-sans text-meta text-muted tabular-nums">v{issue.version}</span>
          {issue.isBlocked ? (
            <BlockedBadge blockerKeys={issue.unresolvedBlockerKeys} />
          ) : null}
          <ProvenanceBadge runId={issue.provenance.runId} />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 rounded border border-line-strong bg-surface px-3 py-1.5 text-meta font-medium text-ink hover:bg-surface-subtle"
          >
            {copied ? <FiCheck size={14} className="text-success" /> : <FiCopy size={14} />}
            {copied ? "Link copied" : "Copy link"}
          </button>

          {!isArchivedProject && canPerform(role, "ISSUE_EDIT_PLANNING_FIELDS") ? (
            isArchivedIssue ? (
              <Form method="post">
                <input type="hidden" name="_intent" value="restore" />
                <input type="hidden" name="issueId" value={issue.id} />
                <input type="hidden" name="expectedVersion" value={issue.version} />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded bg-brand px-3 py-1.5 text-meta font-semibold text-brand-on hover:bg-brand-hover"
                >
                  <FiRotateCcw size={14} />
                  Restore issue
                </button>
              </Form>
            ) : (
              <Form
                method="post"
                onSubmit={(e) => {
                  if (!window.confirm(`Archive ${issue.key}? It will be hidden from default views.`)) {
                    e.preventDefault();
                  }
                }}
              >
                <input type="hidden" name="_intent" value="archive" />
                <input type="hidden" name="issueId" value={issue.id} />
                <input type="hidden" name="expectedVersion" value={issue.version} />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded border border-danger bg-surface px-3 py-1.5 text-meta font-medium text-danger hover:bg-danger-bg"
                >
                  <FiArchive size={14} />
                  Archive
                </button>
              </Form>
            )
          ) : null}
        </div>
      </div>

      {isArchivedIssue ? (
        <div className="mt-4 rounded-lg border border-line-strong bg-status-closed-bg px-4 py-3 text-body text-status-closed">
          This issue is archived (key <span className="font-sans font-semibold tabular-nums">{issue.key}</span> is permanently reserved). Restore it to resume editing.
        </div>
      ) : null}

      {actionData?.error ? (
        <div className="mt-4">
          <ErrorBanner message={actionData.error.message} />
        </div>
      ) : null}

      {actionData?.notice ? (
        <div className="mt-4 rounded-lg border border-success bg-success-bg px-4 py-2.5 text-body text-success">
          {actionData.notice}
        </div>
      ) : null}

      {/* Main 2-column detail grid */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left main content (8 cols) */}
        <div className="space-y-6 lg:col-span-8">
          {/* Editable Title, Description & Acceptance Criteria */}
          <section className="rounded-lg border border-line bg-surface p-5">
            <Form method="post" className="space-y-4">
              <input type="hidden" name="_intent" value="updateContent" />
              <input type="hidden" name="issueId" value={issue.id} />
              <input type="hidden" name="expectedVersion" value={issue.version} />

              <div>
                <label htmlFor="id-title" className="block text-meta font-semibold text-muted">
                  Title
                </label>
                <input
                  id="id-title"
                  name="title"
                  defaultValue={issue.title}
                  disabled={!canEditContent}
                  className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-section font-semibold text-ink disabled:bg-surface-subtle"
                />
              </div>

              <div>
                <label htmlFor="id-desc" className="block text-meta font-semibold text-muted">
                  Description
                </label>
                <textarea
                  id="id-desc"
                  name="description"
                  rows={4}
                  defaultValue={issue.description}
                  disabled={!canEditContent}
                  className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink disabled:bg-surface-subtle"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="id-ac" className="block text-meta font-semibold text-muted">
                    Acceptance criteria (one statement per line)
                  </label>
                  {issue.acceptanceCriteria.length === 0 ? (
                    <span className="rounded bg-caution-bg px-2 py-0.5 text-[11px] font-medium text-caution">
                      Missing acceptance criteria
                    </span>
                  ) : null}
                </div>
                <textarea
                  id="id-ac"
                  name="acceptanceCriteria"
                  rows={3}
                  defaultValue={issue.acceptanceCriteria.join("\n")}
                  disabled={!canEditContent}
                  placeholder="Add observable acceptance criteria..."
                  className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-table text-ink disabled:bg-surface-subtle"
                />
              </div>

              {canEditContent ? (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="rounded bg-brand px-4 py-2 text-table font-semibold text-brand-on hover:bg-brand-hover"
                  >
                    Save content
                  </button>
                </div>
              ) : null}
            </Form>
          </section>

          {/* Provenance (if Orchestrator generated or linked to REQ-*) */}
          {issue.provenance.kind === "ORCHESTRATOR" ||
          issue.provenance.requirementRefs.length > 0 ? (
            <section className="rounded-lg border border-line bg-surface p-5">
              <div className="flex items-center gap-2 text-section font-semibold text-ink">
                <FiCpu size={16} className="text-info" />
                Requirement traceability & provenance
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-table text-muted">
                <span>Source:</span>
                <span className="font-sans font-semibold text-ink">
                  {issue.provenance.kind}
                </span>
                {issue.provenance.runId ? (
                  <Link
                    to={`/w/${workspaceKey}/p/${projectKey}/planner/${issue.provenance.runId}`}
                    className="rounded bg-info-bg px-2 py-0.5 font-sans text-meta font-semibold text-info tabular-nums hover:underline"
                  >
                    Plan run {issue.provenance.runId}
                  </Link>
                ) : null}
                {issue.provenance.requirementRefs.map((reqId) => (
                  <Link
                    key={reqId}
                    to={`/w/${workspaceKey}/p/${projectKey}/requirements`}
                    className="rounded border border-line bg-surface-subtle px-2 py-0.5 font-sans text-meta font-medium text-ink tabular-nums hover:border-brand"
                  >
                    {reqId}
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          {/* Hierarchy & Dependencies */}
          <section className="rounded-lg border border-line bg-surface p-5 space-y-4">
            <h2 className="text-section font-semibold text-ink">
              Linked work & dependencies
            </h2>

            {parent ? (
              <div>
                <div className="text-meta font-semibold text-muted">Parent</div>
                <Link
                  to={`/w/${workspaceKey}/p/${projectKey}/issues/${parent.key}`}
                  className="mt-1 inline-flex items-center gap-2 rounded border border-line bg-surface-subtle px-3 py-1.5 text-table hover:border-brand"
                >
                  <TypeIcon type={parent.type} />
                  <span className="font-sans font-semibold text-brand tabular-nums">{parent.key}</span>
                  <span className="text-ink">{parent.title}</span>
                  <StatusBadge status={parent.status} />
                </Link>
              </div>
            ) : null}

            {children.length > 0 ? (
              <div>
                <div className="text-meta font-semibold text-muted">
                  Child items ({children.length})
                </div>
                <div className="mt-1.5 divide-y divide-line rounded border border-line">
                  {children.map((child) => (
                    <Link
                      key={child.id}
                      to={`/w/${workspaceKey}/p/${projectKey}/issues/${child.key}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-surface-subtle"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <TypeIcon type={child.type} />
                        <span className="font-sans text-meta font-semibold text-brand tabular-nums">
                          {child.key}
                        </span>
                        <span className="truncate text-table text-ink">{child.title}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <PointsChip points={child.storyPoints} />
                        <StatusBadge status={child.status} />
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Blockers */}
            <div>
              <div className="flex items-center gap-1.5 text-meta font-semibold text-muted">
                <FiLink size={13} />
                Depends on (blockers)
              </div>
              {blockers.length === 0 ? (
                <p className="mt-1 text-meta text-muted">No upstream blockers.</p>
              ) : (
                <div className="mt-1.5 space-y-1.5">
                  {blockers.map((b) => {
                    const satisfied =
                      (b.status === "DONE" || b.status === "CLOSED") &&
                      b.resolution === "COMPLETED";
                    return (
                      <Link
                        key={b.id}
                        to={`/w/${workspaceKey}/p/${projectKey}/issues/${b.key}`}
                        className="flex items-center justify-between gap-2 rounded border border-line px-3 py-2 hover:bg-surface-subtle"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="font-sans text-meta font-semibold text-brand tabular-nums">
                            {b.key}
                          </span>
                          <span className="truncate text-table text-ink">{b.title}</span>
                        </span>
                        <span className="flex items-center gap-2">
                          <StatusBadge status={b.status} />
                          <span
                            className={`text-meta font-semibold ${
                              satisfied ? "text-success" : "text-danger"
                            }`}
                          >
                            {satisfied ? "Satisfied" : "Blocking"}
                          </span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}

              {canEditPlanning && issue.type !== "EPIC" ? (
                <Form method="post" className="mt-3 rounded border border-line bg-surface-subtle p-3">
                  <input type="hidden" name="_intent" value="updateDependencies" />
                  <input type="hidden" name="issueId" value={issue.id} />
                  <input type="hidden" name="expectedVersion" value={issue.version} />
                  <label htmlFor="dep-select" className="block text-meta font-semibold text-ink">
                    Edit dependencies (Ctrl/Cmd+Click multiple; cycles are rejected)
                  </label>
                  <select
                    id="dep-select"
                    name="dependsOn"
                    multiple
                    size={Math.min(4, Math.max(2, depCandidates.length))}
                    value={selectedDeps}
                    onChange={(e) =>
                      setSelectedDeps(
                        Array.from(e.target.selectedOptions).map((o) => o.value)
                      )
                    }
                    className="mt-1.5 w-full rounded border border-line-strong bg-surface p-1.5 text-table text-ink"
                  >
                    {depCandidates.map((cand) => (
                      <option key={cand.id} value={cand.id}>
                        {cand.key} — {cand.title} ({ISSUE_STATUS_LABELS[cand.status]})
                      </option>
                    ))}
                  </select>
                  <div className="mt-2 flex justify-end">
                    <button
                      type="submit"
                      className="rounded border border-line-strong bg-surface px-3 py-1 text-meta font-semibold text-ink hover:bg-surface-hover"
                    >
                      Save dependencies
                    </button>
                  </div>
                </Form>
              ) : null}
            </div>

            {dependents.length > 0 ? (
              <div>
                <div className="text-meta font-semibold text-muted">
                  Blocks downstream ({dependents.length})
                </div>
                <div className="mt-1 flex flex-wrap gap-2">
                  {dependents.map((d) => (
                    <Link
                      key={d.id}
                      to={`/w/${workspaceKey}/p/${projectKey}/issues/${d.key}`}
                      className="inline-flex items-center gap-1.5 rounded border border-line bg-surface-subtle px-2.5 py-1 text-meta hover:border-brand"
                    >
                      <span className="font-sans font-semibold text-brand tabular-nums">{d.key}</span>
                      <span className="text-ink">{d.title}</span>
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          {/* Comments */}
          <section className="rounded-lg border border-line bg-surface p-5">
            <h2 className="text-section font-semibold text-ink">
              Comments ({comments.length})
            </h2>

            <div className="mt-4 space-y-3">
              {comments.length === 0 ? (
                <p className="text-meta text-muted">No comments yet.</p>
              ) : (
                comments.map((cmt) => {
                  const isAuthor = cmt.authorId === session.user.id;
                  const isEditing = editingCommentId === cmt.id;
                  return (
                    <div
                      key={cmt.id}
                      className="rounded-lg border border-line bg-surface-subtle p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {current.has(cmt.authorId) ? null : (
                            <MemberAvatar
                              initials={cmt.authorInitials ?? "?"}
                              name={cmt.authorName ?? "Member"}
                              color={cmt.authorColor ?? ""}
                              size="xs"
                            />
                          )}
                          <span className="min-w-0 text-table">{personName(cmt.authorId, cmt.authorName ?? "Member")}</span>
                          <span className="font-sans text-[11px] text-muted tabular-nums">
                            {cmt.createdAt.slice(0, 16).replace("T", " ")} UTC
                          </span>
                          {cmt.editedAt ? (
                            <span className="text-[11px] italic text-muted">(edited)</span>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-1">
                          {isAuthor && canComment ? (
                            <button
                              type="button"
                              onClick={() =>
                                setEditingCommentId(isEditing ? null : cmt.id)
                              }
                              aria-label="Edit comment"
                              className="rounded p-1 text-muted hover:bg-surface hover:text-ink"
                            >
                              <FiEdit2 size={13} />
                            </button>
                          ) : null}
                          {(isAuthor || canModerate) && !isArchivedProject ? (
                            <Form method="post">
                              <input type="hidden" name="_intent" value="deleteComment" />
                              <input type="hidden" name="issueId" value={issue.id} />
                              <input type="hidden" name="commentId" value={cmt.id} />
                              <button
                                type="submit"
                                aria-label="Delete comment"
                                className="rounded p-1 text-muted hover:bg-danger-bg hover:text-danger"
                              >
                                <FiTrash2 size={13} />
                              </button>
                            </Form>
                          ) : null}
                        </div>
                      </div>

                      {isEditing ? (
                        <Form
                          method="post"
                          onSubmit={() => setEditingCommentId(null)}
                          className="mt-2 space-y-2"
                        >
                          <input type="hidden" name="_intent" value="editComment" />
                          <input type="hidden" name="issueId" value={issue.id} />
                          <input type="hidden" name="commentId" value={cmt.id} />
                          <input type="hidden" name="commentVersion" value={cmt.version} />
                          <textarea
                            name="body"
                            defaultValue={cmt.body}
                            rows={2}
                            className="w-full rounded border border-line-strong bg-surface p-2 text-body text-ink"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingCommentId(null)}
                              className="rounded border border-line-strong px-2.5 py-1 text-meta text-ink"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="rounded bg-brand px-3 py-1 text-meta font-semibold text-brand-on"
                            >
                              Save
                            </button>
                          </div>
                        </Form>
                      ) : (
                        <p className="mt-2 whitespace-pre-wrap text-body text-ink">
                          {cmt.body}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {canComment ? (
              <Form method="post" className="mt-4 space-y-2">
                <input type="hidden" name="_intent" value="addComment" />
                <input type="hidden" name="issueId" value={issue.id} />
                <label htmlFor="new-comment" className="block text-meta font-semibold text-muted">
                  Add a comment
                </label>
                <textarea
                  id="new-comment"
                  name="body"
                  rows={2}
                  required
                  placeholder="Share progress, blockers, or handoff notes..."
                  className="w-full rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink placeholder:text-muted"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="rounded bg-brand px-3.5 py-1.5 text-table font-semibold text-brand-on hover:bg-brand-hover"
                  >
                    Post comment
                  </button>
                </div>
              </Form>
            ) : null}
          </section>

          {/* Activity History */}
          <section className="rounded-lg border border-line bg-surface p-5">
            <h2 className="text-section font-semibold text-ink">
              Activity history ({activity.length})
            </h2>
            <div className="mt-3 divide-y divide-line">
              {activity.length === 0 ? (
                <p className="text-meta text-muted">No recorded events yet.</p>
              ) : (
                activity.map((ev) => (
                  <div key={ev.id} className="py-2.5 text-table">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        {personName(ev.actorId, ev.actorName)}{" "}
                        <span className="text-muted">
                          {ev.action.toLowerCase().replace(/_/g, " ")}
                        </span>
                      </div>
                      <span className="font-sans text-[11px] text-muted tabular-nums">
                        {ev.createdAt.slice(0, 16).replace("T", " ")} UTC
                      </span>
                    </div>
                    {ev.diffs.length > 0 ? (
                      <div className="mt-1 space-y-0.5 text-meta text-muted">
                        {ev.diffs.map((d, idx) => (
                          <div key={idx}>
                            <span className="font-sans font-medium text-ink">{d.field}</span>:{" "}
                            {d.before ?? "none"} →{" "}
                            <span className="font-medium text-ink">{d.after ?? "none"}</span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    {ev.reason ? (
                      <p className="mt-1 text-meta italic text-muted">
                        Reason: {ev.reason}
                      </p>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Right inspector sidebar (4 cols) */}
        <aside className="space-y-4 lg:col-span-4">
          {/* Workflow Status Transition */}
          <section className="rounded-lg border border-line bg-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-table font-semibold text-ink">Status</h2>
              <StatusBadge status={issue.status} />
            </div>

            {canEditContent ? (
              <Form method="post" className="mt-3 space-y-2.5">
                <input type="hidden" name="_intent" value="updateStatus" />
                <input type="hidden" name="issueId" value={issue.id} />
                <input type="hidden" name="expectedVersion" value={issue.version} />

                <label htmlFor="detail-status" className="sr-only">
                  Transition status
                </label>
                <select
                  id="detail-status"
                  name="status"
                  defaultValue={issue.status}
                  className="w-full rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink"
                >
                  {ISSUE_STATUSES.map((st) => {
                    const info = allowedStatuses.find((a) => a.status === st);
                    return (
                      <option key={st} value={st} disabled={!info?.allowed}>
                        {ISSUE_STATUS_LABELS[st]}
                        {!info?.allowed && info?.reason ? ` — (${info.reason})` : ""}
                      </option>
                    );
                  })}
                </select>

                {issue.status === "CLOSED" ? (
                  <input
                    name="reason"
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                    placeholder="Reason required to reopen closed issue..."
                    className="w-full rounded border border-line-strong bg-surface px-3 py-1.5 text-table text-ink"
                  />
                ) : null}

                <button
                  type="submit"
                  className="w-full rounded border border-line-strong bg-surface-subtle px-3 py-1.5 text-table font-semibold text-ink hover:bg-surface-hover"
                >
                  Update status
                </button>
              </Form>
            ) : null}
          </section>

          {/* Planning Fields (Lead/Admin editable; read-only for Member/Viewer) */}
          <section className="rounded-lg border border-line bg-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-table font-semibold text-ink">Planning details</h2>
              {!canEditPlanning ? (
                <span className="text-[11px] text-muted">Lead/Admin only</span>
              ) : null}
            </div>

            <Form method="post" className="mt-4 space-y-3">
              <input type="hidden" name="_intent" value="updatePlanning" />
              <input type="hidden" name="issueId" value={issue.id} />
              <input type="hidden" name="expectedVersion" value={issue.version} />

              <div>
                <label htmlFor="pd-type" className="block text-meta font-medium text-muted">
                  Type
                </label>
                <select
                  id="pd-type"
                  name="type"
                  defaultValue={issue.type}
                  disabled={!canEditPlanning}
                  className="mt-1 w-full rounded border border-line-strong bg-surface px-2.5 py-1.5 text-table text-ink disabled:bg-surface-subtle"
                >
                  {ISSUE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {ISSUE_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pd-priority" className="block text-meta font-medium text-muted">
                  Priority (urgency/impact)
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <select
                    id="pd-priority"
                    name="priority"
                    defaultValue={issue.priority}
                    disabled={!canEditPlanning}
                    className="w-full rounded border border-line-strong bg-surface px-2.5 py-1.5 text-table text-ink disabled:bg-surface-subtle"
                  >
                    {ISSUE_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {ISSUE_PRIORITY_LABELS[p]}
                      </option>
                    ))}
                  </select>
                  <PriorityBadge priority={issue.priority} />
                </div>
              </div>

              <div>
                <label htmlFor="pd-sp" className="block text-meta font-medium text-muted">
                  Story points (independent of priority)
                </label>
                <select
                  id="pd-sp"
                  name="storyPoints"
                  defaultValue={issue.storyPoints ?? ""}
                  disabled={!canEditPlanning}
                  className="mt-1 w-full rounded border border-line-strong bg-surface px-2.5 py-1.5 font-sans text-table text-ink tabular-nums disabled:bg-surface-subtle"
                >
                  <option value="">Unestimated (—)</option>
                  {STORY_POINT_SCALE.map((pt) => (
                    <option key={pt} value={pt}>
                      {pt} pts
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pd-assignee" className="block text-meta font-medium text-muted">
                  Assignee
                </label>
                <select
                  id="pd-assignee"
                  name="assigneeId"
                  defaultValue={issue.assigneeId ?? ""}
                  disabled={!canEditPlanning}
                  className="mt-1 w-full rounded border border-line-strong bg-surface px-2.5 py-1.5 text-table text-ink disabled:bg-surface-subtle"
                >
                  <option value="">Unassigned</option>
                  {eligibleMembers.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.user.name} ({m.role})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pd-parent" className="block text-meta font-medium text-muted">
                  Parent
                </label>
                <select
                  id="pd-parent"
                  name="parentId"
                  defaultValue={issue.parentId ?? ""}
                  disabled={!canEditPlanning || issue.type === "EPIC"}
                  className="mt-1 w-full rounded border border-line-strong bg-surface px-2.5 py-1.5 text-table text-ink disabled:bg-surface-subtle"
                >
                  <option value="">None</option>
                  {parentCandidates.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.key}: {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="pd-start" className="block text-meta font-medium text-muted">
                    Start date
                  </label>
                  <input
                    id="pd-start"
                    name="startDate"
                    type="date"
                    defaultValue={issue.startDate ?? ""}
                    disabled={!canEditPlanning}
                    className="mt-1 w-full rounded border border-line-strong bg-surface px-2 py-1.5 font-sans text-meta text-ink tabular-nums disabled:bg-surface-subtle"
                  />
                </div>
                <div>
                  <label htmlFor="pd-due" className="block text-meta font-medium text-muted">
                    Due date
                  </label>
                  <input
                    id="pd-due"
                    name="dueDate"
                    type="date"
                    defaultValue={issue.dueDate ?? ""}
                    disabled={!canEditPlanning}
                    className="mt-1 w-full rounded border border-line-strong bg-surface px-2 py-1.5 font-sans text-meta text-ink tabular-nums disabled:bg-surface-subtle"
                  />
                </div>
              </div>

              {canEditPlanning ? (
                <button
                  type="submit"
                  className="w-full rounded bg-brand px-3 py-2 text-table font-semibold text-brand-on hover:bg-brand-hover"
                >
                  Save planning fields
                </button>
              ) : null}
            </Form>

            <dl className="mt-4 space-y-2 border-t border-line pt-3 text-meta">
              <div className="flex justify-between">
                <dt className="text-muted">Assignee</dt>
                <dd className="min-w-0">{assignee ? personName(assignee.id, assignee.name) : <span className="text-ink">{issue.assigneeId ? "Former member" : "Unassigned"}</span>}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Reporter</dt>
                <dd className="min-w-0">{personName(reporter.id, reporter.name)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Resolution</dt>
                <dd className="font-sans text-ink">{issue.resolution ?? "Unresolved"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Created</dt>
                <dd className="font-sans text-muted tabular-nums">
                  {issue.createdAt.slice(0, 10)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Updated</dt>
                <dd className="font-sans text-muted tabular-nums">
                  {issue.updatedAt.slice(0, 10)}
                </dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}
