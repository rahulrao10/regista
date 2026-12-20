import React from "react";
import type {
  ActionFunction,
  LoaderFunction,
  V2_MetaFunction,
} from "@remix-run/node";
import { json, redirect } from "@remix-run/node";
import {
  Form,
  Link,
  useActionData,
  useLoaderData,
  useOutletContext,
  useParams,
} from "@remix-run/react";
import invariant from "tiny-invariant";
import { FiAlertTriangle, FiArrowRight, FiCpu, FiFileText, FiPlay, FiUsers } from "react-icons/fi";
import {
  apiErrorToResponse,
  requireAuthenticatedApi,
  throwLoaderApiError,
} from "@app/lib/regista-session.server";
import { isWorkspaceApiError } from "@shared/contracts";
import type {
  ConversationApi,
  EffectiveRole,
  PlanRun,
  Project,
  ProjectMemberDetail,
  RequirementDocument,
  SessionContext,
} from "@shared/contracts";
import { canPerform } from "@shared/domain";
import { ProjectPlanner, type ProjectPlannerData } from "@app/ui/regista/chat/project-planner";
import {
  EmptyState,
  ErrorBanner,
  PlanStatusBadge,
} from "@app/ui/regista/primitives";

export const meta: V2_MetaFunction = () => [{ title: "Regista — Planner" }];

type LoaderData = {
  runs: PlanRun[];
  documents: RequirementDocument[];
  live?: ProjectPlannerData;
};

/** Opens the requested conversation, or the latest one. `?new` starts another. */
async function loadLivePlanner(api: ConversationApi, request: Request, workspace: string, projectKey: string): Promise<ProjectPlannerData> {
  let conversations;
  try {
    conversations = await api.list(workspace, projectKey);
  } catch (error) {
    if (isWorkspaceApiError(error) && error.status === 403) return { conversations: null, detail: null, unavailable: false };
    throw error;
  }
  const { searchParams } = new URL(request.url);
  const requested = searchParams.get("c");
  const id = requested ?? (searchParams.has("new") ? null : conversations[0]?.id);
  if (!id) return { conversations, detail: null, unavailable: false };
  try {
    const detail = await api.get(workspace, id);
    const matches = detail.project?.key === projectKey.toUpperCase();
    return { conversations, detail: matches ? detail : null, unavailable: !matches };
  } catch (error) {
    if (isWorkspaceApiError(error) && error.status === 404) return { conversations, detail: null, unavailable: true };
    throw error;
  }
}

export const loader: LoaderFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  invariant(params.projectKey, "projectKey is required");
  const { api } = await requireAuthenticatedApi(request);
  try {
    if (api.conversations) {
      const live = await loadLivePlanner(api.conversations, request, params.workspaceKey, params.projectKey);
      return json<LoaderData>({ runs: [], documents: [], live }, { headers: { "Cache-Control": "private, no-store" } });
    }
    const [runs, documents] = await Promise.all([
      api.listPlanRuns(params.workspaceKey, params.projectKey),
      api.listDocuments(params.workspaceKey, params.projectKey),
    ]);
    return json<LoaderData>({ runs, documents });
  } catch (err) {
    throwLoaderApiError(err);
  }
};

export const action: ActionFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  invariant(params.projectKey, "projectKey is required");
  const { api } = await requireAuthenticatedApi(request);
  const formData = await request.formData();
  const title = (formData.get("title") as string) || "Simulated Plan Check";
  const docRevId = (formData.get("docRevId") as string) || "";
  const windowStart = (formData.get("windowStart") as string) || "2027-01-04";
  const windowEnd = (formData.get("windowEnd") as string) || "2027-01-15";
  const scenario = ((formData.get("scenario") as string) || "STANDARD") as
    | "STANDARD"
    | "NEEDS_INPUT"
    | "STALE_FAILURE";

  try {
    const run = await api.startPlanRun(params.workspaceKey, params.projectKey, {
      title,
      documentRevisionIds: docRevId ? [docRevId] : [],
      windowStart,
      windowEnd,
      scenario,
    });
    return redirect(
      `/w/${params.workspaceKey}/p/${params.projectKey}/planner/${run.id}`
    );
  } catch (err) {
    return apiErrorToResponse(err);
  }
};

export default function PlannerRoute() {
  const { workspaceKey = "" } = useParams();
  const { live } = useLoaderData<LoaderData>();
  const { session, project } = useOutletContext<{ session: SessionContext; project: Project }>();
  return live ? <ProjectPlanner data={live} project={project} workspace={workspaceKey} userId={session.user.id} /> : <FixturePlanner />;
}

/** The seeded planner demo, used only in fixture mode. */
function FixturePlanner() {
  const { workspaceKey, projectKey } = useParams();
  const { runs, documents } = useLoaderData<LoaderData>();
  const { project, role, members } = useOutletContext<{
    project: Project;
    role: EffectiveRole;
    members: ProjectMemberDetail[];
  }>();
  const actionData = useActionData<{ error?: { message: string } }>();

  const isArchived = !project.active || Boolean(project.archivedAt);
  const canRun = !isArchived && canPerform(role, "PLANNER_RUN_AND_PUBLISH");
  const base = `/w/${workspaceKey}/p/${projectKey}`;

  const activeContributors = members.filter((m) => m.active && m.role !== "VIEWER");
  const unknownCapMembers = activeContributors.filter(
    (m) =>
      m.capacityWindow?.usablePoints === null ||
      m.capacityWindow?.usablePoints === undefined
  );

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-section font-semibold text-ink">
              Approval-First Planner
            </h1>
            <span className="rounded bg-caution-bg px-2 py-0.5 font-sans text-[11px] font-semibold text-caution">
              G1 Simulated Fixture Mode
            </span>
          </div>
          <p className="mt-1 max-w-3xl text-body text-muted">
            Check requirements for ambiguities, review decomposed issues and dependency DAGs, verify capacity-aware allocations, and explicitly approve an immutable revision before publishing into the workspace.
          </p>
        </div>
      </div>

      {actionData?.error ? <ErrorBanner message={actionData.error.message} /> : null}

      {/* Readiness cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-line bg-surface p-5">
          <div className="flex items-center gap-2 text-table font-semibold text-ink">
            <FiFileText size={16} className="text-brand" />
            Source requirements readiness
          </div>
          {documents.length === 0 ? (
            <p className="mt-2 text-body text-muted">
              No requirement documents authored yet.{" "}
              <Link to={`${base}/requirements`} className="font-semibold text-brand hover:underline">
                Add requirements
              </Link>
            </p>
          ) : (
            <div className="mt-2 space-y-1.5 text-table">
              {documents.map((doc) => (
                <div key={doc.id} className="flex items-center justify-between">
                  <span className="font-medium text-ink">{doc.title}</span>
                  <span className="font-sans text-meta text-muted tabular-nums">
                    rev {doc.currentRevision.revision} ·{" "}
                    {doc.currentRevision.requirementRefs.length} REQ refs
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-line bg-surface p-5">
          <div className="flex items-center gap-2 text-table font-semibold text-ink">
            <FiUsers size={16} className="text-brand" />
            Roster & capacity readiness
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-table">
            <span className="text-muted">
              {activeContributors.length} eligible active contributors
            </span>
            {unknownCapMembers.length > 0 ? (
              <Link
                to={`${base}/people`}
                className="inline-flex items-center gap-1 rounded bg-caution-bg px-2 py-0.5 text-meta font-semibold text-caution hover:underline"
              >
                <FiAlertTriangle size={12} />
                {unknownCapMembers.length} with unknown capacity
              </Link>
            ) : (
              <span className="rounded bg-success-bg px-2 py-0.5 text-meta font-semibold text-success">
                All capacities declared
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Start a new simulated run (Lead/Admin only) */}
      {canRun ? (
        <section className="rounded-lg border border-line bg-surface p-5">
          <div className="flex items-center gap-2 text-section font-semibold text-ink">
            <FiCpu size={17} className="text-brand" />
            Start simulated requirement check & plan
          </div>
          <Form method="post" className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-4">
              <label htmlFor="pl-title" className="block text-meta font-semibold text-ink">
                Run title
              </label>
              <input
                id="pl-title"
                name="title"
                required
                defaultValue="Sprint Q1 Requirement Plan"
                className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-table text-ink"
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="pl-doc" className="block text-meta font-semibold text-ink">
                Requirement revision
              </label>
              <select
                id="pl-doc"
                name="docRevId"
                className="mt-1 w-full rounded border border-line-strong bg-surface px-2.5 py-2 text-table text-ink"
              >
                {documents.length === 0 ? (
                  <option value="">No source doc (draft brief)</option>
                ) : (
                  documents.map((doc) => (
                    <option key={doc.id} value={doc.currentRevisionId}>
                      {doc.title} (v{doc.currentRevision.revision})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="pl-scenario" className="block text-meta font-semibold text-ink">
                Fixture outcome
              </label>
              <select
                id="pl-scenario"
                name="scenario"
                defaultValue="STANDARD"
                className="mt-1 w-full rounded border border-line-strong bg-surface px-2.5 py-2 text-table text-ink"
              >
                <option value="STANDARD">Valid review + unassigned risk</option>
                <option value="NEEDS_INPUT">Needs clarification (blocker)</option>
                <option value="STALE_FAILURE">Stale snapshot conflict</option>
              </select>
            </div>

            <div className="md:col-span-3 flex items-end gap-2">
              <input type="hidden" name="windowStart" value="2027-01-04" />
              <input type="hidden" name="windowEnd" value="2027-01-15" />
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-2 rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover"
              >
                <FiPlay size={14} />
                Run check
              </button>
            </div>
          </Form>
        </section>
      ) : (
        <div className="rounded-lg border border-line bg-surface-subtle px-4 py-3 text-table text-muted">
          Only Project Leads and Workspace Admins can start, inspect unapproved proposals, or publish Planner runs. Published provenance remains visible to all project members.
        </div>
      )}

      {/* Previous runs */}
      <section className="rounded-lg border border-line bg-surface">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="text-section font-semibold text-ink">
            Planner runs ({runs.length})
          </h2>
        </div>

        {runs.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No planner runs visible"
              description={
                canRun
                  ? "Start your first simulated requirement check above."
                  : "Published plans will appear here once approved by a Project Lead."
              }
            />
          </div>
        ) : (
          <div className="divide-y divide-line">
            {runs.map((run) => {
              const latestRev = run.revisions[run.revisions.length - 1];
              const openBlockers = run.findings.filter(
                (f) => f.severity === "BLOCKER" && f.status === "OPEN"
              ).length;
              return (
                <Link
                  key={run.id}
                  to={`${base}/planner/${run.id}`}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-surface-subtle/70"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-body font-semibold text-ink">
                        {run.title}
                      </span>
                      <PlanStatusBadge status={run.status} />
                      {run.snapshotStale ? (
                        <span className="rounded bg-danger-bg px-2 py-0.5 text-[11px] font-semibold text-danger">
                          Stale snapshot
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-meta text-muted tabular-nums">
                      <span>Requested by {run.requestedByName}</span>
                      <span className="font-sans tabular-nums">
                        Window {run.windowStart} → {run.windowEnd}
                      </span>
                      {latestRev ? (
                        <span className="font-sans tabular-nums">
                          Rev {latestRev.revision} · {latestRev.items.length} draft items
                        </span>
                      ) : null}
                      {openBlockers > 0 ? (
                        <span className="font-semibold text-danger">
                          {openBlockers} blocking finding(s)
                        </span>
                      ) : null}
                      {run.errorMessage ? (
                        <span className="text-danger">{run.errorMessage}</span>
                      ) : null}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-table font-semibold text-brand">
                    Inspect
                    <FiArrowRight size={14} />
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
