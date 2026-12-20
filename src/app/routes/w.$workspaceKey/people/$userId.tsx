import React, { useState } from "react";
import type { LoaderFunction, V2_MetaFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import { Link, useCatch, useLoaderData, useLocation, useParams } from "@remix-run/react";
import cx from "classix";
import { FiCheck, FiCopy, FiEdit2 } from "react-icons/fi";
import invariant from "tiny-invariant";
import { Error404 } from "@app/components/error-404";
import { requireAuthenticatedApi, throwLoaderApiError } from "@app/lib/regista-session.server";
import type { ActivityEvent, MemberIssue, MemberProfile } from "@shared/contracts";
import { ChangeTime, describeChange } from "@app/ui/regista/activity-text";
import { LoadProblem } from "@app/ui/regista/load-problem";
import { LocalTime, zoneName } from "@app/ui/regista/local-time";
import { SkillTags } from "@app/ui/regista/member-link";
import { EmptyState, MemberAvatar, RolePill, StatusBadge, TypeIcon } from "@app/ui/regista/primitives";

const TABS = { overview: "Overview", work: "Work", projects: "Projects", activity: "Activity" } as const;
type Tab = keyof typeof TABS;
const readTab = (search: URLSearchParams): Tab => {
  const tab = search.get("tab") ?? "";
  return Object.keys(TABS).includes(tab) ? tab as Tab : "overview";
};

type LoaderData = { profile: MemberProfile; work: MemberIssue[] | null; activity: ActivityEvent[] | null };

export const meta: V2_MetaFunction<typeof loader> = ({ data }) => [{ title: `Regista · ${(data as LoaderData | undefined)?.profile.name ?? "Profile"}` }];

export const loader: LoaderFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  invariant(params.userId, "userId is required");
  const { api } = await requireAuthenticatedApi(request);
  const tab = readTab(new URL(request.url).searchParams);
  try {
    const [profile, work, activity] = await Promise.all([
      api.getPerson(params.workspaceKey, params.userId),
      tab === "work" ? api.listPersonWork(params.workspaceKey, params.userId) : null,
      tab === "activity" ? api.listPersonActivity(params.workspaceKey, params.userId) : null,
    ]);
    return json<LoaderData>({ profile, work, activity });
  } catch (err) {
    throwLoaderApiError(err);
  }
};

const action = "inline-flex items-center gap-1.5 rounded border border-line-strong bg-surface px-3.5 py-2 text-table font-semibold text-ink hover:bg-surface-subtle";

export default function ProfileRoute() {
  const { workspaceKey = "" } = useParams();
  const { profile, work, activity } = useLoaderData<LoaderData>();
  const { pathname, search } = useLocation();
  const tab = readTab(new URLSearchParams(search));

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-table">
        <Link to={`/w/${workspaceKey}/people`} className="text-muted hover:text-ink">People</Link>
        <span aria-hidden="true" className="text-muted">/</span>
        <span aria-current="page" className="truncate font-medium text-ink">{profile.name}</span>
      </nav>

      <header className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <span aria-hidden="true" className="flex shrink-0">
            <MemberAvatar initials={profile.initials} name={profile.name} color={profile.avatarColor} src={profile.avatarUrl} size="lg" />
          </span>
          <div className="min-w-0">
            <h1 className="break-words text-page font-semibold text-ink">{profile.name}</h1>
            <p className="flex flex-wrap gap-x-2 text-body text-muted">
              {profile.jobTitle ? <span>{profile.jobTitle}</span> : null}
              {profile.jobTitle && profile.timezone ? <span aria-hidden="true">·</span> : null}
              {profile.timezone ? <LocalTime timeZone={profile.timezone} /> : null}
            </p>
          </div>
        </div>
        {profile.isSelf
          ? <Link to={`/w/${workspaceKey}/preferences`} className={action}><FiEdit2 size={14} aria-hidden="true" /> Edit profile</Link>
          : <CopyEmail key={profile.id} email={profile.email} />}
      </header>

      <nav aria-label="Profile" className="mt-5 flex gap-1 overflow-x-auto border-b border-line pb-3">
        {(Object.keys(TABS) as Tab[]).map((name) => (
          <Link key={name} to={name === "overview" ? pathname : `${pathname}?tab=${name}`} replace preventScrollReset aria-current={name === tab ? "page" : undefined}
            className={cx("shrink-0 rounded px-3 py-1.5 text-table", name === tab ? "bg-brand-tint font-semibold text-brand" : "font-medium text-muted hover:bg-surface-subtle hover:text-ink")}>
            {TABS[name]}
          </Link>
        ))}
      </nav>

      <div className="mt-6">
        {tab === "overview" ? <Overview profile={profile} workspaceKey={workspaceKey} /> : null}
        {tab === "work" ? (
          work?.length
            ? <Section title="Current work"><IssueList issues={work} workspaceKey={workspaceKey} /></Section>
            : <EmptyState title="No current work" description={profile.isSelf ? "Nothing open is assigned to you." : `${profile.name} has no open work in projects you share.`} />
        ) : null}
        {tab === "projects" ? <Projects profile={profile} workspaceKey={workspaceKey} /> : null}
        {tab === "activity" ? (
          activity?.length
            ? <Section title="Recent activity"><Activity events={activity} workspaceKey={workspaceKey} /></Section>
            : <EmptyState title="No shared history yet" description={profile.isSelf ? "Changes you make to issues appear here." : `Changes ${profile.name} makes in projects you share appear here.`} />
        ) : null}
      </div>
    </div>
  );
}

function CopyEmail({ email }: { email: string }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setResult("copied");
      window.setTimeout(() => setResult(null), 2000);
    } catch {
      setResult("failed");
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-y-2">
      <span role="status" className="mr-3 text-meta text-muted empty:mr-0">{result === "copied" ? "Copied" : result === "failed" ? `Couldn't copy. The address is ${email}` : ""}</span>
      <button type="button" onClick={() => void copy()} className={action}>
        {result === "copied" ? <FiCheck size={14} aria-hidden="true" className="text-success" /> : <FiCopy size={14} aria-hidden="true" />} Copy work email
      </button>
    </div>
  );
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section aria-label={title} className="rounded-lg border border-line bg-surface">
    <h2 className="border-b border-line px-4 py-3 text-section font-semibold text-ink">{title}</h2>
    {children}
  </section>
);

function Overview({ profile, workspaceKey }: { profile: MemberProfile; workspaceKey: string }) {
  /** Only the owner is told that something is missing. */
  const prompt = (field: string, text: string) => profile.isSelf
    ? <Link to={`/w/${workspaceKey}/preferences#${field}`} className="text-body font-semibold text-brand hover:underline">{text}</Link>
    : null;
  const text = (value: string | null, field: string, missing: string) =>
    value ? <p className="whitespace-pre-wrap break-words text-body text-ink">{value}</p> : prompt(field, missing);
  const bio = text(profile.bio, "bio", "Add a short bio");
  const working = text(profile.workingWithMe, "workingWithMe", "Tell people how you like to work");
  const main = Boolean(bio || working || profile.skills.length || profile.recentWork.length);

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <div className="min-w-0 space-y-6 lg:col-span-8">
        {bio ? <Section title="About"><div className="p-4">{bio}</div></Section> : null}
        {working ? <Section title="Working with me"><div className="p-4">{working}</div></Section> : null}
        {profile.skills.length ? <Section title="Skills"><div className="p-4"><SkillTags skills={profile.skills} /></div></Section> : null}
        {profile.recentWork.length ? <Section title="Recent shared work"><IssueList issues={profile.recentWork} workspaceKey={workspaceKey} /></Section> : null}
        {main ? null : <EmptyState title="Nothing shared yet" description={`${profile.name} hasn't added any details.`} />}
      </div>
      <div className="min-w-0 space-y-6 lg:col-span-4">
        <Section title="Contact">
          <dl className="space-y-3 p-4 text-table">
            <div>
              <dt className="text-meta text-muted">Work email</dt>
              <dd><a href={`mailto:${profile.email}`} className="break-all font-medium text-brand hover:underline">{profile.email}</a></dd>
            </div>
            {profile.timezone || profile.isSelf ? (
              <div>
                <dt className="text-meta text-muted">Timezone</dt>
                <dd className="font-medium text-ink">{profile.timezone ? zoneName(profile.timezone) : prompt("timezone", "Choose your timezone")}</dd>
              </div>
            ) : null}
          </dl>
        </Section>
        {profile.projects.length ? (
          <Section title="Projects">
            <ul className="divide-y divide-line">
              {profile.projects.map(({ key, name }) => (
                <li key={key} className="px-4 py-2.5"><Link to={`/w/${workspaceKey}/p/${key}/overview`} className="break-words text-table font-medium text-ink hover:text-brand hover:underline">{name}</Link></li>
              ))}
            </ul>
          </Section>
        ) : null}
      </div>
    </div>
  );
}

function IssueList({ issues, workspaceKey }: { issues: MemberIssue[]; workspaceKey: string }) {
  return (
    <ul className="divide-y divide-line">
      {issues.map((issue) => (
        <li key={issue.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-3">
          <div className="flex min-w-0 max-w-full flex-1 basis-64 items-center gap-2.5">
            <span className="shrink-0 rounded bg-surface-subtle px-1.5 py-0.5 text-[11px] font-semibold text-muted tabular-nums">{issue.projectKey}</span>
            <TypeIcon type={issue.type} className="shrink-0" />
            <Link to={`/w/${workspaceKey}/p/${issue.projectKey}/issues/${issue.key}`} title={issue.title} className="group flex min-w-0 gap-2">
              <span className="shrink-0 text-table font-semibold text-brand tabular-nums">{issue.key}</span>
              <span className="truncate text-body font-medium text-ink group-hover:underline">{issue.title}</span>
            </Link>
          </div>
          <div className="flex items-center gap-3">
            {issue.dueDate ? <span className="text-meta text-muted tabular-nums">Due {issue.dueDate}</span> : null}
            <StatusBadge status={issue.status} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Projects({ profile, workspaceKey }: { profile: MemberProfile; workspaceKey: string }) {
  return (
    <div className="space-y-4">
      <p className="flex flex-wrap items-center gap-2 text-table text-muted">Workspace access: <RolePill role={profile.workspaceRole} /></p>
      {profile.projects.length ? (
        <Section title="Project roles">
          <ul className="divide-y divide-line">
            {profile.projects.map(({ key, name, role }) => (
              <li key={key} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <Link to={`/w/${workspaceKey}/p/${key}/overview`} className="min-w-0 break-words text-body font-medium text-ink hover:text-brand hover:underline">{name}</Link>
                <span className="flex items-center gap-2 text-meta text-muted">Role in project <RolePill role={role} /></span>
              </li>
            ))}
          </ul>
        </Section>
      ) : <EmptyState title="No projects" description={profile.isSelf ? "You aren't a member of any active project." : "You don't share an active project."} />}
    </div>
  );
}

function Activity({ events, workspaceKey }: { events: ActivityEvent[]; workspaceKey: string }) {
  return (
    <ul className="divide-y divide-line">
      {events.map((event) => (
        <li key={event.eventId} className="flex items-baseline justify-between gap-3 px-4 py-2.5 text-table">
          <p className="min-w-0 break-words">
            <span className="inline-block text-muted first-letter:uppercase">{describeChange(event)}</span>{" "}
            {event.issueKey ? (
              <Link to={`/w/${workspaceKey}/p/${event.projectKey ?? event.issueKey.split("-")[0]}/issues/${event.issueKey}`} className="font-semibold text-brand tabular-nums hover:underline">{event.issueKey}</Link>
            ) : null}{" "}
            {event.issueTitle ? <span className="text-ink">{event.issueTitle}</span> : null}
          </p>
          <ChangeTime at={event.createdAt} />
        </li>
      ))}
    </ul>
  );
}

export function CatchBoundary() {
  const caught = useCatch();
  const { workspaceKey } = useParams();
  // Unknown people and people this viewer can't see look the same.
  if (caught.status !== 404) return <LoadProblem page="Profile" message="Something went wrong while loading this profile." />;
  return (
    <div className="flex min-h-full items-center justify-center p-8">
      <Error404 message="This person isn't available. Back to People" href={`/w/${workspaceKey}/people`} />
    </div>
  );
}

export function ErrorBoundary() {
  return <LoadProblem page="Profile" message="Something went wrong while loading this profile." />;
}
