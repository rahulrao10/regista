import React from "react";
import type { LoaderFunction, V2_MetaFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import { Link, useCatch, useLoaderData, useLocation, useNavigation, useOutletContext, useParams, useSearchParams } from "@remix-run/react";
import cx from "classix";
import { FiChevronDown, FiUserPlus } from "react-icons/fi";
import invariant from "tiny-invariant";
import { requireAuthenticatedApi, throwLoaderApiError } from "@app/lib/regista-session.server";
import { parsePeopleFilters } from "@app/lib/people-filters";
import type { DirectoryPerson, PeopleDirectory, SessionContext } from "@shared/contracts";
import { LoadProblem } from "@app/ui/regista/load-problem";
import { profilePath, SkillTags } from "@app/ui/regista/member-link";
import { EmptyState, MemberAvatar } from "@app/ui/regista/primitives";
import { SearchInput } from "@app/ui/regista/search-input";
import { useDelayedLoading } from "@app/ui/regista/skeleton";

export const meta: V2_MetaFunction = () => [{ title: "Regista · People" }];

export const loader: LoaderFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  const { api } = await requireAuthenticatedApi(request);
  try {
    return json<PeopleDirectory>(await api.listPeople(params.workspaceKey, parsePeopleFilters(new URL(request.url).searchParams)));
  } catch (err) {
    throwLoaderApiError(err);
  }
};

const pageLink = "rounded border border-line-strong bg-surface px-3 py-1.5 text-table font-semibold text-ink hover:bg-surface-subtle";

export default function PeopleDirectoryRoute() {
  const { workspaceKey = "" } = useParams();
  const directory = useLoaderData<PeopleDirectory>();
  const { session } = useOutletContext<{ session: SessionContext }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigation = useNavigation();
  const updating = useDelayedLoading(navigation.state === "loading" && navigation.location?.pathname === location.pathname, 150);

  const { q = "", project = "", skill = "" } = parsePeopleFilters(searchParams);
  const filtered = Boolean(q || project || skill);
  const setFilter = (name: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(name, value);
    else next.delete(name);
    next.delete("page");
    setSearchParams(next, { replace: true, preventScrollReset: true });
  };
  const pageHref = (page: number) => {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(page));
    return `${location.pathname}?${next}`;
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-page font-semibold text-ink">People</h1>
          <p className="mt-1 text-body text-muted">
            {session.workspaceRole === "ADMIN" ? "Everyone in this workspace." : "Everyone you share a project with."}
          </p>
        </div>
        {session.workspaceRole === "ADMIN" ? (
          <Link to={`/w/${workspaceKey}/settings#invite`} className="inline-flex items-center gap-1.5 rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover">
            <FiUserPlus size={15} aria-hidden="true" /> Invite teammates
          </Link>
        ) : null}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <SearchInput q={q} label="Search people" placeholder="Search by name, title or skill..." onChange={(value) => setFilter("q", value)} />
        <FilterSelect label="Project" all="All projects" value={project} onChange={(value) => setFilter("project", value)}
          options={directory.projects.map(({ key, name }) => ({ value: key, label: name }))} />
        <FilterSelect label="Skill" all="All skills" value={skill} onChange={(value) => setFilter("skill", value)}
          options={directory.skills.map((name) => ({ value: name, label: name }))} />
        {filtered ? <Link to={location.pathname} className="text-table font-semibold text-brand hover:underline">Clear filters</Link> : null}
        <p role="status" className="w-full text-meta text-muted tabular-nums sm:ml-auto sm:w-auto">
          {updating ? "Updating…" : `${directory.total} ${directory.total === 1 ? "person" : "people"}`}
        </p>
      </div>

      <div className="mt-4" aria-busy={updating}>
        {directory.people.length ? (
          <ul className={cx("divide-y divide-line rounded-lg border border-line bg-surface", updating && "opacity-60")}>
            {directory.people.map((person) => <PersonRow key={person.id} person={person} workspaceKey={workspaceKey} isSelf={person.id === session.user.id} />)}
          </ul>
        ) : filtered ? (
          <EmptyState
            title="No matching people"
            description="Nobody you can see matches these filters."
            action={<Link to={location.pathname} className="rounded border border-line-strong bg-surface px-4 py-2 text-body font-semibold text-ink hover:bg-surface-subtle">Clear filters</Link>}
          />
        ) : <EmptyState title="No people yet" description="Teammates appear here once you share a project with them." />}
        {!filtered && directory.visibleTotal === 1 ? (
          <p className="mt-3 text-meta text-muted">
            {session.workspaceRole === "ADMIN" ? "You're the only person here so far." : "Teammates appear here once you share a project with them."}
          </p>
        ) : null}
      </div>

      {directory.pageCount > 1 ? (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3 text-table text-muted">
          <span className="tabular-nums">Page {directory.page} of {directory.pageCount}</span>
          <span className="flex gap-2">
            {directory.page > 1 ? <Link to={pageHref(directory.page - 1)} rel="prev" className={pageLink}>Previous</Link> : null}
            {directory.page < directory.pageCount ? <Link to={pageHref(directory.page + 1)} rel="next" className={pageLink}>Next</Link> : null}
          </span>
        </nav>
      ) : null}
    </div>
  );
}

function FilterSelect({ label, all, value, options, onChange }: {
  label: string; all: string; value: string; options: Array<{ value: string; label: string }>; onChange: (value: string) => void;
}) {
  // A value from an old link may no longer be an option. It stays selected so it can be cleared.
  const known = !value || options.some((option) => option.value === value);
  return (
    // Drawn without the browser's own styling, so it lines up with the search box everywhere.
    <span className="relative min-w-0 flex-1 sm:w-48 sm:flex-none">
      <select aria-label={label} value={value} onChange={({ target }) => onChange(target.value)}
        className="h-10 w-full appearance-none truncate rounded border border-line-strong bg-surface pl-3 pr-9 text-body text-ink">
        <option value="">{all}</option>
        {known ? null : <option value={value}>{value}</option>}
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <FiChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
    </span>
  );
}

function PersonRow({ person, workspaceKey, isSelf }: { person: DirectoryPerson; workspaceKey: string; isSelf: boolean }) {
  return (
    <li className="grid grid-cols-1 gap-x-6 gap-y-2 px-4 py-3 hover:bg-surface-subtle/60 md:grid-cols-12 md:items-center">
      <div className="flex min-w-0 items-center gap-3 md:col-span-4">
        <span aria-hidden="true" className="flex shrink-0">
          <MemberAvatar initials={person.initials} name={person.name} color={person.avatarColor} src={person.avatarUrl} size="md" />
        </span>
        <div className="min-w-0">
          <p className="flex min-w-0 items-baseline gap-2">
            <Link to={profilePath(workspaceKey, person.id)} className="truncate text-body font-semibold text-ink hover:text-brand hover:underline">{person.name}</Link>
            {isSelf ? <span className="shrink-0 text-meta text-muted">You</span> : null}
          </p>
          {person.jobTitle ? <p className="truncate text-meta text-muted">{person.jobTitle}</p> : null}
        </div>
      </div>
      <div className="min-w-0 md:col-span-5">{person.skills.length ? <SkillTags skills={person.skills} /> : null}</div>
      <p className="min-w-0 break-words text-meta text-muted md:col-span-3">
        {person.projects.length ? <><span className="sr-only">Projects: </span>{person.projects.map(({ name }) => name).join(", ")}</> : null}
      </p>
    </li>
  );
}

export function CatchBoundary() {
  const caught = useCatch();
  return <LoadProblem page="People" message={caught.status === 403 ? "You no longer have access to this workspace." : "Something went wrong while loading people."} />;
}

export function ErrorBoundary() {
  return <LoadProblem page="People" message="Something went wrong while loading people." />;
}
