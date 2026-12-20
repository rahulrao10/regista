import { json, type LoaderFunction, type V2_MetaFunction } from "@remix-run/node";
import { Link, useFetcher, useLoaderData, useNavigate, useParams } from "@remix-run/react";
import { useEffect, useRef, type FormEvent } from "react";
import { FiArrowLeft, FiArrowRight, FiEdit3, FiMessageSquare } from "react-icons/fi";
import { requireAuthenticatedApi } from "@app/lib/regista-session.server";
import { ErrorBanner } from "@app/ui/regista/primitives";
import { DraftAttachments, DraftSuggestions, useProjectDraft } from "@app/ui/regista/project-draft";
import { ProjectPlanningChat } from "@app/ui/regista/project-planning-chat";
import type { PreviewPerson } from "@shared/domain/project-plan-draft";
import { createSeedFixtureDatabase } from "@adapters/fixture/seed";
import { computeWorkloadRows } from "@shared/domain";
import { ProjectDraftVersionSchema, type ProjectDraftSummary, type SavedProjectDraft } from "@shared/contracts/project-draft";
import { isWorkspaceApiError } from "@shared/contracts";

export const meta: V2_MetaFunction = () => [{ title: "Regista — New Project" }];

type NewProjectData = { team: PreviewPerson[]; live: boolean; drafts?: ProjectDraftSummary[]; saved?: SavedProjectDraft; loadError?: string };

export const loader: LoaderFunction = async ({ request, params }) => {
  const { session, mode, api } = await requireAuthenticatedApi(request);
  if (session.workspaceRole !== "ADMIN" && !Object.values(session.projectRoles).includes("LEAD")) {
    throw new Response("Only Workspace Admins and Project Leads can create projects.", { status: 403 });
  }
  if (mode === "http") {
    const data: NewProjectData = { team: [], live: true };
    const workspaceKey = params.workspaceKey ?? "";
    const requested = new URL(request.url).searchParams.get("draft");
    const id = ProjectDraftVersionSchema.shape.id.safeParse(requested);
    try {
      if (id.success) data.saved = await api.getProjectDraft?.(workspaceKey, id.data);
      else if (requested) data.loadError = "That saved draft is unavailable.";
      data.drafts = await api.listProjectDrafts?.(workspaceKey);
    } catch (error) {
      data.loadError = isWorkspaceApiError(error) ? error.message : "Reggie couldn’t load saved drafts. Try again.";
    }
    return json(data, { headers: { "Cache-Control": "private, no-store" } });
  }
  const fixture = createSeedFixtureDatabase();
  const activeProjectIds = new Set(fixture.projects.filter(({ active }) => active).map(({ id }) => id));
  const members = fixture.users.filter(({ id, active }) => active && fixture.projectMembers.some((member) =>
    member.userId === id && member.active && member.role !== "VIEWER" && activeProjectIds.has(member.projectId)));
  const workload = computeWorkloadRows({
    projectIssues: fixture.issues.filter(({ projectId }) => activeProjectIds.has(projectId)),
    members: members.map((user) => ({ user, capacityWindow: fixture.capacityWindows.find(({ userId }) => userId === user.id) })),
    includeCapacityDetails: true,
  });
  const team: PreviewPerson[] = members.map((user) => ({
    id: user.id,
    name: user.name,
    skills: [...new Set(fixture.projectMembers.filter((member) => member.userId === user.id && member.active && activeProjectIds.has(member.projectId)).flatMap(({ skillTags }) => skillTags))],
    remaining: workload.find(({ userId }) => userId === user.id)?.remainingCapacity ?? null,
  }));
  return json({ team, live: false });
};

const fields = [
  { name: "name", label: "Project title", maxLength: 100, required: true },
  { name: "key", label: "Project key", maxLength: 10, required: true, pattern: "[A-Za-z][A-Za-z0-9]{1,9}", title: "Use 2–10 letters or numbers, starting with a letter." },
  { name: "objective", label: "Project brief", maxLength: 400 },
  { name: "description", label: "Description", maxLength: 5000 },
  { name: "targetDate", label: "Target date", type: "date" },
  { name: "timezone", label: "Time zone", placeholder: "UTC if left blank" },
] as const;

type CreateResponse = { projectKey?: string; error?: { message: string; fieldErrors?: Record<string, string> } };
const fieldClass = "w-full rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink";
const primaryClass = "rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover disabled:opacity-50";
const secondaryClass = "inline-flex items-center gap-2 rounded border border-line-strong px-4 py-2 text-body font-medium text-ink hover:bg-surface-subtle";

export default function NewProjectRoute() {
  const { workspaceKey } = useParams();
  const workspace = `/w/${encodeURIComponent(workspaceKey ?? "")}`;
  const navigate = useNavigate();
  const creation = useFetcher<CreateResponse>();
  const { team, live, drafts, saved, loadError } = useLoaderData<NewProjectData>();
  const draft = useProjectDraft();
  const resumed = useRef<string>();
  const handled = useRef<CreateResponse>();
  const heading = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const error = creation.data?.error;
  const pending = creation.state !== "idle";
  useEffect(() => {
    if (saved && resumed.current !== saved.id) {
      resumed.current = saved.id;
      if (draft.saved?.id !== saved.id) draft.resume(saved);
    }
    if (!saved) resumed.current = undefined;
  }, [draft, saved]);
  useEffect(() => { heading.current?.focus(); }, [draft.view]);
  useEffect(() => {
    const result = creation.data;
    if (!result || result === handled.current || creation.state !== "idle") return;
    handled.current = result;
    if (result.projectKey) {
      draft.finish(result.projectKey);
      navigate(`${workspace}/p/${encodeURIComponent(result.projectKey)}/overview`, { replace: true });
    } else if (result.error) {
      const key = Object.keys(result.error.fieldErrors ?? {})[0];
      const field = key ? form.current?.elements.namedItem(key) : undefined;
      if (field instanceof HTMLElement) field.focus();
      else form.current?.querySelector<HTMLElement>('[role="alert"]')?.focus();
    }
  }, [creation.data, creation.state, draft, navigate, workspace]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || draft.assisted) return;
    creation.submit({ ...draft.brief, _intent: "create-draft" }, { method: "post", action: `${workspace}/projects` });
  }

  return (
    <div className={`mx-auto max-w-4xl px-4 py-6 sm:px-8 sm:py-10 ${draft.view === "chat" ? "max-sm:fixed max-sm:inset-0 max-sm:z-40 max-sm:overflow-y-auto max-sm:bg-canvas" : ""}`}>
      <Link to={`${workspace}/projects`} className="inline-flex items-center gap-2 text-table text-link hover:underline">
        <FiArrowLeft aria-hidden="true" /> Projects
      </Link>
      {loadError && <div className="mt-4" role="alert"><ErrorBanner message={loadError} /></div>}

      {draft.view === "choices" ? (
        <>
          <h1 ref={heading} tabIndex={-1} className="mt-4 text-page font-semibold text-ink">New project</h1>
          <p className="mt-2 text-body text-muted">Start with a blank brief or work through it with Reggie.</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <button type="button" onClick={() => { draft.setAssisted(false); draft.setView("details"); }} className="grid justify-items-start gap-3 rounded-lg border border-line bg-surface p-6 text-left hover:border-brand">
              <FiEdit3 size={22} className="text-brand" aria-hidden="true" />
              <span className="text-section font-semibold text-ink">Create manually</span>
              <span className="text-body text-muted">Enter the project details directly.</span>
              <FiArrowRight className="text-brand" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => { draft.setAssisted(true); draft.setView("chat"); }} className="grid justify-items-start gap-3 rounded-lg border border-line bg-surface p-6 text-left hover:border-brand">
              <FiMessageSquare size={22} className="text-brand" aria-hidden="true" />
              <span className="text-section font-semibold text-ink">{draft.saved ? "Continue with Reggie" : "Create with Reggie"}</span>
              <span className="text-body text-muted">Describe the project or attach requirements to start a draft.</span>
              <FiArrowRight className="text-brand" aria-hidden="true" />
            </button>
          </div>
          {draft.saved && <button type="button" className="mt-4 text-table text-link hover:underline" onClick={() => {
            if (!window.confirm("Start a new draft? Edits since your last save will be cleared.")) return;
            draft.reset();
            draft.setAssisted(true);
            draft.setView("chat");
            navigate(`${workspace}/new-project`);
          }}>Start another draft</button>}
          {Boolean(drafts?.length) && <section className="mt-8 space-y-3" aria-label="Saved Reggie drafts">
            <h2 className="text-section font-semibold text-ink">Saved Reggie drafts</h2>
            <ul className="space-y-2">
              {drafts?.map(({ id, title }) => <li key={id}>
                <Link to={`?draft=${encodeURIComponent(id)}`} className="text-body text-link hover:underline"
                  onClick={(event) => {
                    if (id === draft.saved?.id) draft.setView("chat");
                    else if (draft.hasDraft && !window.confirm("Open this saved draft? Edits since your last save will be cleared.")) event.preventDefault();
                  }}>{title}</Link>
              </li>)}
            </ul>
          </section>}
        </>
      ) : (
        <>
          <div className="my-5 flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 ref={heading} tabIndex={-1} className="text-page font-semibold text-ink">
                {draft.view === "chat" ? "What are we building?" : "Project details"}
              </h1>
              <button type="button" onClick={() => draft.setView("choices")} className="mt-2 text-table text-link hover:underline">
                Back to creation options
              </button>
            </div>
            {draft.view === "chat" ? (
              <button type="button" className={secondaryClass} onClick={() => draft.setView("details")}>Edit project details</button>
            ) : (
              <button type="button" className={secondaryClass} onClick={() => draft.setSidebarOpen(true)}>
                <FiMessageSquare aria-hidden="true" /> Ask Reggie
              </button>
            )}
          </div>

          {draft.view === "chat" ? (
            <section className="flex h-[calc(100dvh-13rem)] min-h-[26rem] flex-col rounded-lg border border-line bg-surface">
              <ProjectPlanningChat key={saved?.id ?? "new"} workspace={workspace} fixtureTeam={team} live={live} />
            </section>
          ) : (
            <form ref={form} onSubmit={submit} className="space-y-5 rounded-lg border border-line bg-surface p-4 sm:p-6">
              {error?.message && <div tabIndex={-1} role="alert"><ErrorBanner message={error.message} /></div>}
              <div className="grid gap-5 sm:grid-cols-2">
                {fields.map(({ name, label, ...attributes }) => (
                  <label key={name} className={`grid gap-1.5 text-table font-medium text-ink ${name === "description" || name === "objective" ? "sm:col-span-2" : ""}`}>
                    <span>{label}{"required" in attributes && <span className="text-danger"> *</span>}</span>
                    {name === "description" || name === "objective" ? (
                      <textarea name={name} rows={name === "objective" ? 3 : 5} value={draft.brief[name]}
                        maxLength={name === "objective" ? 400 : 5000} className={fieldClass}
                        onChange={(event) => draft.edit(name, event.target.value)} />
                    ) : (
                      <input name={name} value={draft.brief[name]} {...attributes} className={fieldClass}
                        aria-invalid={Boolean(error?.fieldErrors?.[name])}
                        aria-describedby={error?.fieldErrors?.[name] ? `project-error-${name}` : undefined}
                        onChange={(event) => draft.edit(name, event.target.value)} />
                    )}
                    {error?.fieldErrors?.[name] && (
                      <span id={`project-error-${name}`} className="text-meta text-danger">{error.fieldErrors[name]}</span>
                    )}
                  </label>
                ))}
              </div>
              <DraftSuggestions />
              <div className="space-y-2">
                <h2 className="text-section font-semibold text-ink">Requirements</h2>
                <p className="text-meta text-muted">Attachments provide context for this draft. Save requirements to the project after creation.</p>
                <DraftAttachments />
              </div>
              <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-4">
                <button type="button" className={secondaryClass} disabled={pending} onClick={() => {
                  if (draft.hasDraft && !window.confirm(draft.saved ? "Leave this draft? Edits since your last save will be cleared." : "Discard this project draft and conversation?")) return;
                  draft.reset();
                  navigate(`${workspace}/projects`);
                }}>Cancel</button>
                {draft.assisted ? <button type="button" className={primaryClass} onClick={() => draft.setView("chat")}>Return to Reggie</button>
                  : <button type="submit" className={primaryClass} disabled={pending}>{pending ? "Creating…" : "Create project"}</button>}
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}
