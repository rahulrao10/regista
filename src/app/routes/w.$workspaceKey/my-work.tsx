import React, { useCallback, useEffect, useRef, useState } from "react";
import type { ActionFunction, LoaderFunction, V2_MetaFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import {
  Link, useCatch, useFetcher, useLoaderData, useLocation, useNavigation, useParams, useRevalidator, useSearchParams,
  type ShouldRevalidateFunction,
} from "@remix-run/react";
import cx from "classix";
import { FiAlertCircle, FiUsers } from "react-icons/fi";
import invariant from "tiny-invariant";
import { apiErrorToResponse, requireAuthenticatedApi, throwLoaderApiError } from "@app/lib/regista-session.server";
import { ISSUE_STATUS_LABELS, MY_WORK_GROUPS } from "@shared/contracts";
import type { Issue, IssueStatus, MyWorkGroup, MyWorkResponse } from "@shared/contracts";
import { dateIn, splitAttention, waitingTotals, workGroup } from "@shared/domain";
import { ChangeTime, describeChange } from "@app/ui/regista/activity-text";
import { LoadProblem } from "@app/ui/regista/load-problem";
import { MemberLink, profilePath } from "@app/ui/regista/member-link";
import { SearchInput } from "@app/ui/regista/search-input";
import { Skeleton, useDelayedLoading } from "@app/ui/regista/skeleton";
import { BlockedBadge, EmptyState, ErrorBanner, PointsChip, PriorityBadge, StatusBadge, TypeIcon } from "@app/ui/regista/primitives";
import type { ChangesData } from "./my-work-changes";

export const meta: V2_MetaFunction = () => [{ title: "Regista · My Work" }];

type LoaderData = { userId: string; myWork: MyWorkResponse };

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

const GROUP_LABELS: Record<MyWorkGroup, string> = { active: "In progress & review", ready: "Ready to start", blocked: "Blocked" };

export const loader: LoaderFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  const { api, session } = await requireAuthenticatedApi(request);
  const q = new URL(request.url).searchParams.get("q") || undefined;
  try {
    return json<LoaderData>({ userId: session.user.id, myWork: await api.getMyWork(params.workspaceKey, { q }) });
  } catch (err) {
    throwLoaderApiError(err);
  }
};

/** The group filter only changes what is shown, so it needs no new data. */
export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl, formMethod, defaultShouldRevalidate }) => {
  const navigating = !formMethod || formMethod.toUpperCase() === "GET";
  const onlyGroup = currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search &&
    (currentUrl.searchParams.get("q") ?? "") === (nextUrl.searchParams.get("q") ?? "");
  return navigating && onlyGroup ? false : defaultShouldRevalidate;
};

export const action: ActionFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  const { api } = await requireAuthenticatedApi(request);
  const formData = await request.formData();
  try {
    await api.moveIssue(params.workspaceKey, formData.get("projectKey") as string, formData.get("issueId") as string, {
      toStatus: formData.get("toStatus") as IssueStatus,
      expectedVersion: Number(formData.get("expectedVersion")),
    });
    return json({ ok: true });
  } catch (err) {
    return apiErrorToResponse(err);
  }
};

type Notice = { issueId: string; issueKey: string; message: string; conflict: boolean };

export default function MyWorkRoute() {
  const { workspaceKey = "" } = useParams();
  const { userId, myWork } = useLoaderData<LoaderData>();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigation = useNavigation();
  const revalidator = useRevalidator();
  const today = useToday(myWork.asOf, myWork.timezone);
  const q = searchParams.get("q") ?? "";
  const group = MY_WORK_GROUPS.find((name) => name === searchParams.get("group")) ?? null;

  // Kept here because a moved issue can change section, which remounts its row.
  const [notice, setNotice] = useState<Notice | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const onMoved = useCallback((issue: Issue, to: IssueStatus) => {
    setNotice(null);
    setAnnouncement(`${issue.key} moved to ${ISSUE_STATUS_LABELS[to]}.`);
  }, []);

  const changes = useFetcher<ChangesData>();
  const loadChanges = changes.load;
  const changesUrl = `/w/${workspaceKey}/my-work-changes`;
  useEffect(() => loadChanges(changesUrl), [loadChanges, changesUrl]);

  const updating = useDelayedLoading(
    revalidator.state === "loading" || (navigation.state === "loading" && navigation.location?.pathname === location.pathname), 150
  );

  const href = (next: MyWorkGroup | null) => {
    const params = new URLSearchParams(searchParams);
    if (next) params.set("group", next);
    else params.delete("group");
    const search = params.toString();
    return `${location.pathname}${search ? `?${search}` : ""}`;
  };

  const all = [...myWork.inProgress, ...myWork.readyToStart, ...myWork.blocked];
  const { attention, rest } = splitAttention(group ? all.filter((issue) => workGroup(issue) === group) : all, today);
  const shown = attention.length + rest.length;
  const noAssignments = myWork.counts.totalOpen === 0 && !q;
  const waitingFor = new Map(myWork.waiting.map((entry) => [entry.blockerId, waitingTotals([entry], userId)]));

  const showChanges = !changes.data || changes.data.failed || changes.data.changes.length > 0;
  const hasSide = myWork.waiting.length > 0 || showChanges;

  const row = (issue: Issue) => (
    <MyWorkRow
      key={issue.id}
      issue={issue}
      workspaceKey={workspaceKey}
      today={today}
      nextStatuses={myWork.nextStatuses[issue.id] ?? []}
      waiting={waitingFor.get(issue.id)}
      notice={notice?.issueId === issue.id ? notice : null}
      onNotice={setNotice}
      onMoved={onMoved}
      onRefresh={() => { setNotice(null); revalidator.revalidate(); }}
    />
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-page font-semibold text-ink">My Work</h1>
          <p className="mt-1 text-body text-muted">Your open issues across active projects, most urgent first.</p>
        </div>
        <SearchInput q={q} label="Filter my work" placeholder="Filter my work..." onChange={(value) => {
          const next = new URLSearchParams(searchParams);
          if (value) next.set("q", value);
          else next.delete("q");
          setSearchParams(next, { replace: true });
        }} />
      </div>

      {noAssignments ? null : (
        <nav aria-label="Filter by group" className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Counter label="Total open" value={myWork.counts.totalOpen} to={href(null)} active={!group} />
          <Counter label={GROUP_LABELS.active} value={myWork.counts.inProgress} to={href("active")} active={group === "active"} accent="text-brand" />
          <Counter label={GROUP_LABELS.ready} value={myWork.counts.readyToStart} to={href("ready")} active={group === "ready"} />
          <Counter label={GROUP_LABELS.blocked} value={myWork.counts.blocked} to={href("blocked")} active={group === "blocked"}
            accent={myWork.counts.blocked > 0 ? "text-danger" : undefined} />
        </nav>
      )}

      <p role="status" className="sr-only">{announcement}</p>
      <p aria-live="polite" className="h-6 pt-1 text-meta text-muted">{updating ? "Updating…" : ""}</p>

      {notice && !all.some(({ id }) => id === notice.issueId) ? (
        <div className="mb-4"><ErrorBanner message={`${notice.issueKey}: ${notice.message}`} /></div>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12" aria-busy={updating}>
        <div className={cx("min-w-0 space-y-6", hasSide ? "lg:col-span-8" : "lg:col-span-12")}>
          {shown === 0 ? (
            noAssignments ? (
              <EmptyState
                title="All caught up"
                description="Nothing open is assigned to you right now."
                action={<Link to={`/w/${workspaceKey}/projects`} className="rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover">Browse projects</Link>}
              />
            ) : (
              <EmptyState
                title="No matching work"
                description={q ? `None of your open issues match "${q}"${group ? ` in ${GROUP_LABELS[group]}` : ""}.` : `You have no issues in ${group ? GROUP_LABELS[group] : "this view"}.`}
                action={<Link to={location.pathname} className="rounded border border-line-strong bg-surface px-4 py-2 text-body font-semibold text-ink hover:bg-surface-subtle">Clear filters</Link>}
              />
            )
          ) : (
            <>
              <WorkSection title="Needs attention" count={attention.length} urgent>{attention.map(row)}</WorkSection>
              {MY_WORK_GROUPS.map((name) => {
                const items = rest.filter((issue) => workGroup(issue) === name);
                return <WorkSection key={name} title={GROUP_LABELS[name]} count={items.length}>{items.map(row)}</WorkSection>;
              })}
            </>
          )}
        </div>

        {hasSide ? (
          <div className="min-w-0 space-y-6 lg:col-span-4">
            {myWork.waiting.length > 0 ? <WaitingPanel myWork={myWork} userId={userId} workspaceKey={workspaceKey} /> : null}
            {showChanges ? (
              <ChangesPanel data={changes.data} workspaceKey={workspaceKey} retrying={changes.state !== "idle"} onRetry={() => changes.load(changesUrl)} />
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** The member's chosen timezone, or the browser's. The server can't know the browser's, so that starts in UTC and corrects itself on load. */
function useToday(asOf: string, chosen: string | null): string {
  const [zone, setZone] = useState("UTC");
  useEffect(() => setZone(Intl.DateTimeFormat().resolvedOptions().timeZone), []);
  return dateIn(chosen ?? zone, asOf);
}

function Counter({ label, value, to, active, accent }: { label: string; value: number; to: string; active: boolean; accent?: string }) {
  return (
    <Link
      to={to}
      replace
      preventScrollReset
      aria-current={active ? "true" : undefined}
      className={cx("rounded-lg border bg-surface p-4 transition-colors hover:border-brand", active ? "border-brand ring-1 ring-brand" : "border-line")}
    >
      <div className={cx("text-meta font-medium", active ? "text-brand" : "text-muted")}>{label}</div>
      <div className={cx("mt-1 text-page font-semibold tabular-nums", accent ?? "text-ink")}>{value}</div>
    </Link>
  );
}

function WorkSection({ title, count, urgent = false, children }: { title: string; count: number; urgent?: boolean; children: React.ReactNode }) {
  if (count === 0) return null;
  return (
    <section aria-label={title} className={cx("rounded-lg border bg-surface", urgent ? "border-caution/40" : "border-line")}>
      <div className={cx("flex items-center justify-between rounded-t-lg border-b px-4 py-3", urgent ? "border-caution/40 bg-caution-bg" : "border-line")}>
        <h2 className={cx("flex items-center gap-2 text-section font-semibold", urgent ? "text-caution" : "text-ink")}>
          {urgent ? <FiAlertCircle size={18} aria-hidden="true" /> : null}
          {title}
        </h2>
        <span className={cx("rounded px-2 py-0.5 text-meta tabular-nums", urgent ? "bg-surface text-caution" : "bg-surface-subtle text-muted")}>{count}</span>
      </div>
      <ul className="divide-y divide-line">{children}</ul>
    </section>
  );
}

function MyWorkRow({ issue, workspaceKey, today, nextStatuses, waiting, notice, onNotice, onMoved, onRefresh }: {
  issue: Issue;
  workspaceKey: string;
  today: string;
  nextStatuses: IssueStatus[];
  waiting?: { issues: number; people: number };
  notice: Notice | null;
  onNotice: (notice: Notice | null) => void;
  onMoved: (issue: Issue, to: IssueStatus) => void;
  onRefresh: () => void;
}) {
  const fetcher = useFetcher<{ ok?: boolean; error?: { code: string; message: string } }>();
  const requested = useRef<IssueStatus | null>(null);
  const pending = fetcher.state !== "idle";
  const to = `/w/${workspaceKey}/p/${issue.projectKey}/issues/${issue.key}`;

  useEffect(() => {
    if (!fetcher.data || !requested.current) return;
    const target = requested.current;
    requested.current = null;
    if (!fetcher.data.error) return onMoved(issue, target);
    const conflict = fetcher.data.error.code === "VERSION_CONFLICT";
    onNotice({
      issueId: issue.id, issueKey: issue.key, conflict,
      message: conflict ? "Someone else changed this issue, so your change wasn't saved. Check the latest version and try again." : fetcher.data.error.message,
    });
    // Runs once per answer; the issue it describes is the one that was submitted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetcher.data]);

  return (
    <li className="px-4 py-3 hover:bg-surface-subtle/60">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 max-w-full flex-1 basis-64 items-center gap-2.5">
          <span className="shrink-0 rounded bg-surface-subtle px-1.5 py-0.5 text-[11px] font-semibold text-muted tabular-nums">{issue.projectKey}</span>
          <TypeIcon type={issue.type} className="shrink-0" />
          <Link to={to} className="shrink-0 text-table font-semibold text-brand tabular-nums hover:underline">{issue.key}</Link>
          <Link to={to} title={issue.title} className="truncate text-body font-medium text-ink hover:underline">{issue.title}</Link>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <PriorityBadge priority={issue.priority} />
          <PointsChip points={issue.storyPoints} />
          {nextStatuses.length > 0 ? (
            <select
              aria-label={`Change status for ${issue.key}`}
              value={pending && requested.current ? requested.current : issue.status}
              disabled={pending}
              onChange={({ target }) => {
                requested.current = target.value as IssueStatus;
                onNotice(null);
                fetcher.submit({ projectKey: issue.projectKey, issueId: issue.id, expectedVersion: String(issue.version), toStatus: target.value }, { method: "post" });
              }}
              className="rounded border border-line-strong bg-surface px-2 py-1 text-meta font-medium text-ink disabled:opacity-60"
            >
              {[issue.status, ...nextStatuses].map((status) => <option key={status} value={status}>{ISSUE_STATUS_LABELS[status]}</option>)}
            </select>
          ) : <StatusBadge status={issue.status} />}
        </div>
      </div>
      {issue.dueDate || issue.isBlocked || waiting ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-meta text-muted">
          {issue.dueDate ? <DueDate date={issue.dueDate} today={today} /> : null}
          {issue.isBlocked ? <BlockedBadge blockerKeys={issue.unresolvedBlockerKeys} /> : null}
          {waiting ? (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <FiUsers size={12} aria-hidden="true" />
              {plural(waiting.issues, "issue")} waiting{waiting.people ? ` · ${plural(waiting.people, "teammate")}` : ""}
            </span>
          ) : null}
        </div>
      ) : null}
      {notice ? (
        <p role="alert" className="mt-2 flex flex-wrap items-center gap-x-3 text-meta text-danger">
          {notice.message}
          {notice.conflict ? <button type="button" onClick={onRefresh} className="font-semibold text-brand underline">Refresh</button> : null}
        </p>
      ) : null}
    </li>
  );
}

function DueDate({ date, today }: { date: string; today: string }) {
  if (date > today) return <span className="tabular-nums">Due {date}</span>;
  return (
    <span className={cx("font-semibold tabular-nums", date < today ? "text-danger" : "text-caution")}>
      {date < today ? `Overdue · ${date}` : "Due today"}
    </span>
  );
}

const Panel = ({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) => (
  <section aria-label={title} className="rounded-lg border border-line bg-surface">
    <div className="border-b border-line px-4 py-3">
      <h2 className="text-section font-semibold text-ink">{title}</h2>
      {note ? <p className="mt-0.5 text-meta text-muted tabular-nums">{note}</p> : null}
    </div>
    {children}
  </section>
);

function WaitingPanel({ myWork, userId, workspaceKey }: { myWork: MyWorkResponse; userId: string; workspaceKey: string }) {
  const totals = waitingTotals(myWork.waiting, userId);
  return (
    <Panel title="People waiting on me" note={`${plural(totals.issues, "issue")}${totals.people ? ` · ${plural(totals.people, "teammate")}` : ""}`}>
      <ul className="divide-y divide-line">
        {myWork.waiting.map((entry) => (
          <li key={entry.blockerId} className="px-4 py-3">
            <p className="truncate text-meta text-muted" title={entry.blockerTitle}>
              Waiting for{" "}
              <Link to={`/w/${workspaceKey}/p/${entry.projectKey}/issues/${entry.blockerKey}`} className="font-semibold text-ink hover:underline">{entry.blockerKey}</Link>
              {" "}{entry.blockerTitle}
            </p>
            <ul className="mt-1.5 space-y-1.5">
              {entry.dependents.map((item) => (
                <li key={item.id} className="text-table">
                  <Link to={`/w/${workspaceKey}/p/${entry.projectKey}/issues/${item.key}`} className="group flex min-w-0 gap-2" title={item.title}>
                    <span className="shrink-0 font-semibold text-brand tabular-nums">{item.key}</span>
                    <span className="truncate text-ink group-hover:underline">{item.title}</span>
                  </Link>
                  <span className="text-meta text-muted">
                    {item.assignee ? (item.assignee.id === userId ? "You" : <MemberLink person={item.assignee} nameClassName="text-ink" />) : "Unassigned"} · {ISSUE_STATUS_LABELS[item.status]}
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function ChangesPanel({ data, workspaceKey, retrying, onRetry }: { data?: ChangesData; workspaceKey: string; retrying: boolean; onRetry: () => void }) {
  return (
    <Panel title="Recent changes">
      {!data ? (
        <div className="space-y-3 p-4" role="status" aria-label="Loading recent changes">
          {[0, 1, 2].map((item) => <Skeleton key={item} className="h-4 w-full" />)}
        </div>
      ) : data.failed ? (
        <p className="px-4 py-4 text-table text-muted">
          Recent changes couldn&rsquo;t be loaded.{" "}
          <button type="button" onClick={onRetry} disabled={retrying} className="font-semibold text-brand underline disabled:opacity-60">{retrying ? "Retrying…" : "Retry"}</button>
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {data.changes.map((event) => (
            <li key={event.eventId} className="px-4 py-2.5 text-table">
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0">
                  <Link to={profilePath(workspaceKey, event.actorId)} className="font-semibold text-ink hover:text-brand hover:underline">{event.actorName}</Link>{" "}
                  <span className="text-muted">{describeChange(event)}</span>{" "}
                  {event.issueKey ? (
                    <Link to={`/w/${workspaceKey}/p/${event.projectKey ?? event.issueKey.split("-")[0]}/issues/${event.issueKey}`} className="font-semibold text-brand tabular-nums hover:underline">{event.issueKey}</Link>
                  ) : null}
                </p>
                <ChangeTime at={event.createdAt} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function CatchBoundary() {
  const caught = useCatch();
  return <LoadProblem page="My Work" message={caught.status === 403 ? "You no longer have access to this workspace." : "Something went wrong while loading your issues."} />;
}

export function ErrorBoundary() {
  return <LoadProblem page="My Work" message="Something went wrong while loading your issues." />;
}
