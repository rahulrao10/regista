import React from "react";
import type {
  ActionFunction,
  LoaderFunction,
  V2_MetaFunction,
} from "@remix-run/node";
import { json } from "@remix-run/node";
import { Link, useActionData, useFetcher, useLoaderData, useLocation, useNavigation, useParams, useSearchParams } from "@remix-run/react";
import invariant from "tiny-invariant";
import {
  apiErrorToResponse,
  requireAuthenticatedApi,
  throwLoaderApiError,
} from "@app/lib/regista-session.server";
import { ISSUE_STATUSES, ISSUE_STATUS_LABELS } from "@shared/contracts";
import type { Issue, IssueStatus, MyWorkResponse, SessionContext } from "@shared/contracts";
import { MyWorkListRowsSkeleton } from "@app/ui/regista/page-skeletons";
import { useDelayedLoading } from "@app/ui/regista/skeleton";
import {
  BlockedBadge,
  EmptyState,
  ErrorBanner,
  PointsChip,
  PriorityBadge,
  StatusBadge,
  TypeIcon,
} from "@app/ui/regista/primitives";

export const meta: V2_MetaFunction = () => [{ title: "Regista · My Work" }];

type LoaderData = {
  session: SessionContext;
  myWork: MyWorkResponse;
};

export const loader: LoaderFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  const { api, session } = await requireAuthenticatedApi(request);
  const url = new URL(request.url);
  const q = url.searchParams.get("q") || undefined;
  try {
    const myWork = await api.getMyWork(params.workspaceKey, { q });
    return json<LoaderData>({ session, myWork });
  } catch (err) {
    throwLoaderApiError(err);
  }
};

export const action: ActionFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  const { api } = await requireAuthenticatedApi(request);
  const formData = await request.formData();
  const projectKey = formData.get("projectKey") as string;
  const issueId = formData.get("issueId") as string;
  const toStatus = formData.get("toStatus") as IssueStatus;
  const expectedVersion = Number(formData.get("expectedVersion"));
  try {
    await api.moveIssue(params.workspaceKey, projectKey, issueId, {
      toStatus,
      expectedVersion,
    });
    return json({ ok: true });
  } catch (err) {
    return apiErrorToResponse(err);
  }
};

export default function MyWorkRoute() {
  const { workspaceKey } = useParams();
  const { session, myWork } = useLoaderData<LoaderData>();
  const actionData = useActionData<{ error?: { message: string } }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigation = useNavigation();
  const q = searchParams.get("q") || "";
  const showFilterSkeleton = useDelayedLoading(
    navigation.state === "loading" &&
      !navigation.formMethod &&
      navigation.location?.pathname === location.pathname &&
      navigation.location?.search !== location.search,
    120
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-page font-semibold text-ink">My Work</h1>
          <p className="mt-1 text-body text-muted">
            Open items assigned to {session.user.name} across active projects, ordered by deadline then priority.
          </p>
        </div>
        <input
          type="search"
          value={q}
          onChange={(e) => {
            const next = new URLSearchParams(searchParams);
            if (e.target.value) next.set("q", e.target.value);
            else next.delete("q");
            setSearchParams(next, { replace: true });
          }}
          placeholder="Filter my work..."
          className="w-full max-w-xs rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink placeholder:text-muted"
        />
      </div>

      {/* Summary counters */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <CounterCard label="Total open" value={myWork.counts.totalOpen} />
        <CounterCard label="In progress" value={myWork.counts.inProgress} accent="text-brand" />
        <CounterCard label="Ready to start" value={myWork.counts.readyToStart} />
        <CounterCard
          label="Blocked"
          value={myWork.counts.blocked}
          accent={myWork.counts.blocked > 0 ? "text-danger" : undefined}
        />
      </div>

      {actionData?.error ? (
        <div className="mt-4">
          <ErrorBanner message={actionData.error.message} />
        </div>
      ) : null}

      {showFilterSkeleton ? (
        <div
          role="status"
          aria-busy="true"
          className="relative mt-6 rounded-lg border border-line bg-surface"
        >
          <span className="sr-only">Filtering my work...</span>
          <MyWorkListRowsSkeleton rows={5} />
        </div>
      ) : myWork.counts.totalOpen === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="All caught up"
            description="No active work items are currently assigned to you across authorized projects."
            action={
              <Link
                to={`/w/${workspaceKey}/projects`}
                className="rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover"
              >
                Browse projects
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          <WorkSection
            title="In progress & In review"
            items={myWork.inProgress}
            workspaceKey={workspaceKey!}
            session={session}
          />
          <WorkSection
            title="Ready to start"
            items={myWork.readyToStart}
            workspaceKey={workspaceKey!}
            session={session}
          />
          <WorkSection
            title="Blocked"
            items={myWork.blocked}
            workspaceKey={workspaceKey!}
            session={session}
            isBlockedSection
          />
        </div>
      )}
    </div>
  );
}

function CounterCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: number;
  accent?: string;
}) {
  return (
    <div className="rounded-lg border border-line bg-surface p-4">
      <div className="text-meta font-medium text-muted">{label}</div>
      <div className={`mt-1 text-page font-semibold tabular-nums ${accent ?? "text-ink"}`}>
        {value}
      </div>
    </div>
  );
}

function WorkSection({
  title,
  items,
  workspaceKey,
  session,
  isBlockedSection = false,
}: {
  title: string;
  items: Issue[];
  workspaceKey: string;
  session: SessionContext;
  isBlockedSection?: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <section className="rounded-lg border border-line bg-surface">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="text-section font-semibold text-ink">{title}</h2>
        <span className="rounded bg-surface-subtle px-2 py-0.5 font-sans text-meta text-muted tabular-nums">
          {items.length}
        </span>
      </div>
      <div className="divide-y divide-line">
        {items.map((issue) => (
          <MyWorkRow
            key={issue.id}
            issue={issue}
            workspaceKey={workspaceKey}
            canEdit={session.effectiveRoleForProject[issue.projectKey] !== "VIEWER"}
            isBlockedSection={isBlockedSection}
          />
        ))}
      </div>
    </section>
  );
}

function MyWorkRow({
  issue,
  workspaceKey,
  canEdit,
  isBlockedSection,
}: {
  issue: Issue;
  workspaceKey: string;
  canEdit: boolean;
  isBlockedSection: boolean;
}) {
  const fetcher = useFetcher<{ error?: { message: string } }>();
  return (
    <div className="px-4 py-3 hover:bg-surface-subtle/60">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="rounded bg-surface-subtle px-1.5 py-0.5 font-sans text-[11px] font-semibold text-muted tabular-nums">
            {issue.projectKey}
          </span>
          <TypeIcon type={issue.type} />
          <Link
            to={`/w/${workspaceKey}/p/${issue.projectKey}/issues/${issue.key}`}
            className="font-sans text-table font-semibold text-brand tabular-nums hover:underline"
          >
            {issue.key}
          </Link>
          <Link
            to={`/w/${workspaceKey}/p/${issue.projectKey}/issues/${issue.key}`}
            className="truncate text-body font-medium text-ink hover:underline"
          >
            {issue.title}
          </Link>
          {issue.isBlocked ? (
            <BlockedBadge blockerKeys={issue.unresolvedBlockerKeys} />
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <PriorityBadge priority={issue.priority} />
          <PointsChip points={issue.storyPoints} />
          {issue.dueDate ? (
            <span className="font-sans text-meta text-muted tabular-nums">
              Due {issue.dueDate}
            </span>
          ) : null}

          {canEdit && !isBlockedSection ? (
            <fetcher.Form method="post">
              <input type="hidden" name="projectKey" value={issue.projectKey} />
              <input type="hidden" name="issueId" value={issue.id} />
              <input type="hidden" name="expectedVersion" value={issue.version} />
              <select
                name="toStatus"
                aria-label={`Change status for ${issue.key}`}
                value={issue.status}
                onChange={(e) => fetcher.submit(e.currentTarget.form)}
                className="rounded border border-line-strong bg-surface px-2 py-1 text-meta font-medium text-ink"
              >
                {ISSUE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {ISSUE_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </fetcher.Form>
          ) : (
            <StatusBadge status={issue.status} />
          )}
        </div>
      </div>
      {fetcher.data?.error ? (
        <p role="alert" className="mt-2 text-meta text-danger">
          {fetcher.data.error.message}
        </p>
      ) : null}
    </div>
  );
}
