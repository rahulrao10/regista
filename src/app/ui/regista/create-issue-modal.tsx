import React, { useEffect, useState } from "react";
import { useFetcher } from "@remix-run/react";
import { FiChevronDown, FiChevronRight, FiX } from "react-icons/fi";
import {
  ISSUE_PRIORITIES,
  ISSUE_PRIORITY_LABELS,
  ISSUE_TYPES,
  ISSUE_TYPE_LABELS,
  STORY_POINT_SCALE,
} from "@shared/contracts";
import type { Issue, IssueSummary, Project, ProjectMemberDetail } from "@shared/contracts";

export function CreateIssueModal({
  open,
  onClose,
  workspaceKey,
  projects,
  defaultProjectKey,
  members = [],
  existingIssues = [],
}: {
  open: boolean;
  onClose: () => void;
  workspaceKey: string;
  projects: Project[];
  defaultProjectKey?: string;
  members?: ProjectMemberDetail[];
  existingIssues?: IssueSummary[];
}) {
  const fetcher = useFetcher<{ ok?: boolean; issue?: Issue; error?: { message: string; fieldErrors?: Record<string, string> } }>();
  const activeProjects = projects.filter((p) => p.active && !p.archivedAt);
  const [projectKey, setProjectKey] = useState(
    defaultProjectKey || activeProjects[0]?.key || ""
  );
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState("TASK");
  const [priority, setPriority] = useState("MEDIUM");
  const [storyPoints, setStoryPoints] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [parentId, setParentId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [acText, setAcText] = useState("");
  const [labelsText, setLabelsText] = useState("");
  const [showOptional, setShowOptional] = useState(false);

  const isDirty = Boolean(title.trim() || description.trim() || acText.trim());

  useEffect(() => {
    if (defaultProjectKey) setProjectKey(defaultProjectKey);
  }, [defaultProjectKey]);

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.ok) {
      setTitle("");
      setDescription("");
      setStoryPoints("");
      setAssigneeId("");
      setParentId("");
      setStartDate("");
      setDueDate("");
      setAcText("");
      setLabelsText("");
      setShowOptional(false);
      onClose();
    }
  }, [fetcher.state, fetcher.data, onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (!isDirty || window.confirm("Discard unsaved issue draft?")) {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, isDirty, onClose]);

  if (!open) return null;

  const handleClose = () => {
    if (!isDirty || window.confirm("Discard unsaved issue draft?")) {
      onClose();
    }
  };

  const eligibleMembers = members.filter((m) => m.active && m.role !== "VIEWER");
  const parentCandidates = existingIssues.filter((i) => {
    if (i.archivedAt) return false;
    if (type === "EPIC") return false;
    if (type === "SUBTASK") return i.type !== "EPIC" && i.type !== "SUBTASK";
    return i.type === "EPIC";
  });

  const submitting = fetcher.state !== "idle";
  const err = fetcher.data?.error;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background-interaction p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-issue-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-line bg-surface shadow-dialog">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 id="create-issue-title" className="text-section font-semibold text-ink">
            Create work item
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close dialog"
            className="rounded p-1.5 text-muted hover:bg-surface-subtle hover:text-ink"
          >
            <FiX size={18} />
          </button>
        </div>

        <fetcher.Form
          method="post"
          action={`/w/${workspaceKey}/p/${projectKey}/issues/new`}
          className="space-y-4 px-6 py-5"
        >
          {err ? (
            <div
              role="alert"
              className="rounded border border-danger bg-danger-bg px-3.5 py-2.5 text-body text-danger"
            >
              {err.message}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ci-project" className="block text-meta font-semibold text-ink">
                Project
              </label>
              <select
                id="ci-project"
                name="projectKey"
                value={projectKey}
                onChange={(e) => setProjectKey(e.target.value)}
                className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink"
              >
                {activeProjects.map((p) => (
                  <option key={p.id} value={p.key}>
                    {p.key} — {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ci-type" className="block text-meta font-semibold text-ink">
                Work type
              </label>
              <select
                id="ci-type"
                name="type"
                value={type}
                onChange={(e) => {
                  setType(e.target.value);
                  setParentId("");
                }}
                className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink"
              >
                {ISSUE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {ISSUE_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="ci-title" className="block text-meta font-semibold text-ink">
              Title <span className="text-danger">*</span>
            </label>
            <input
              id="ci-title"
              name="title"
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Enforce optimistic concurrency version checks"
              className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink placeholder:text-muted"
            />
            {err?.fieldErrors?.title ? (
              <p className="mt-1 text-meta text-danger">{err.fieldErrors.title}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="ci-desc" className="block text-meta font-semibold text-ink">
              Description
            </label>
            <textarea
              id="ci-desc"
              name="description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Context, implementation boundaries, and constraints..."
              className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink placeholder:text-muted"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="ci-priority" className="block text-meta font-semibold text-ink">
                Priority
              </label>
              <select
                id="ci-priority"
                name="priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink"
              >
                {ISSUE_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {ISSUE_PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ci-points" className="block text-meta font-semibold text-ink">
                Story points (relative)
              </label>
              <select
                id="ci-points"
                name="storyPoints"
                value={storyPoints}
                onChange={(e) => setStoryPoints(e.target.value)}
                className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 font-sans text-body text-ink tabular-nums"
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
              <label htmlFor="ci-assignee" className="block text-meta font-semibold text-ink">
                Assignee
              </label>
              <select
                id="ci-assignee"
                name="assigneeId"
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink"
              >
                <option value="">Unassigned</option>
                {eligibleMembers.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.user.name} ({m.role})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="border-t border-line pt-3">
            <button
              type="button"
              onClick={() => setShowOptional((v) => !v)}
              className="inline-flex items-center gap-1.5 text-meta font-semibold text-brand hover:underline"
            >
              {showOptional ? <FiChevronDown size={14} /> : <FiChevronRight size={14} />}
              Optional planning fields (Parent, dates, acceptance criteria, labels)
            </button>

            {showOptional ? (
              <div className="mt-3 space-y-4 rounded-lg border border-line bg-surface-subtle p-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="ci-parent" className="block text-meta font-semibold text-ink">
                      Parent
                    </label>
                    <select
                      id="ci-parent"
                      name="parentId"
                      value={parentId}
                      disabled={type === "EPIC"}
                      onChange={(e) => setParentId(e.target.value)}
                      className="mt-1 w-full rounded border border-line-strong bg-surface px-2.5 py-1.5 text-table text-ink disabled:opacity-60"
                    >
                      <option value="">None</option>
                      {parentCandidates.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.key}: {p.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="ci-start" className="block text-meta font-semibold text-ink">
                      Start date
                    </label>
                    <input
                      id="ci-start"
                      name="startDate"
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="mt-1 w-full rounded border border-line-strong bg-surface px-2.5 py-1.5 font-sans text-table text-ink tabular-nums"
                    />
                  </div>

                  <div>
                    <label htmlFor="ci-due" className="block text-meta font-semibold text-ink">
                      Due date
                    </label>
                    <input
                      id="ci-due"
                      name="dueDate"
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="mt-1 w-full rounded border border-line-strong bg-surface px-2.5 py-1.5 font-sans text-table text-ink tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="ci-ac" className="block text-meta font-semibold text-ink">
                    Acceptance criteria (one per line)
                  </label>
                  <textarea
                    id="ci-ac"
                    name="acceptanceCriteria"
                    rows={2}
                    value={acText}
                    onChange={(e) => setAcText(e.target.value)}
                    placeholder="Valid input persists and appears across Board and List."
                    className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-1.5 text-table text-ink"
                  />
                </div>

                <div>
                  <label htmlFor="ci-labels" className="block text-meta font-semibold text-ink">
                    Labels (comma separated)
                  </label>
                  <input
                    id="ci-labels"
                    name="labels"
                    type="text"
                    value={labelsText}
                    onChange={(e) => setLabelsText(e.target.value)}
                    placeholder="auth, frontend, a11y"
                    className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-1.5 text-table text-ink"
                  />
                </div>
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-line pt-4">
            <button
              type="button"
              onClick={handleClose}
              className="rounded border border-line-strong bg-surface px-4 py-2 text-body font-medium text-ink hover:bg-surface-subtle"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !title.trim() || !projectKey}
              className="rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover disabled:opacity-50"
            >
              {submitting ? "Creating..." : "Create issue"}
            </button>
          </div>
        </fetcher.Form>
      </div>
    </div>
  );
}
