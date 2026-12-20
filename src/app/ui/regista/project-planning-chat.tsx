import { useEffect, useRef, useState } from "react";
import type { PreviewPerson, ProjectDraftAction, ProjectDraftResult, SavedProjectDraft } from "@shared/contracts/project-draft";
import { AcceptedProjectBriefSchema, ProjectDraftRequestSchema } from "@shared/contracts/project-draft";
import { buildPreviewPlan, previewTasks, suggestPreviewPeople } from "@shared/domain/project-plan-draft";
import { DraftConversation, DraftSuggestions, useProjectDraft } from "./project-draft";
import { ProjectPlanReview } from "./project-plan-review";

const card = "space-y-3 rounded-lg border border-line bg-surface-subtle p-4";

export function ProjectPlanningChat({ workspace, fixtureTeam, live }: {
  workspace: string;
  fixtureTeam: PreviewPerson[];
  live: boolean;
}) {
  const draft = useProjectDraft();
  const [pending, setPending] = useState<ProjectDraftAction["action"]>();
  const [error, setError] = useState<string>();
  const controllerRef = useRef<AbortController>();
  const accepted = AcceptedProjectBriefSchema.safeParse(draft.acceptedBrief);
  const payload = JSON.stringify(accepted.success ? accepted.data : draft.acceptedBrief);
  const latestPayload = useRef(payload);
  latestPayload.current = payload;
  const latestPlan = useRef(draft.plan);
  latestPlan.current = draft.plan;
  const briefSaved = Boolean(draft.saved && JSON.stringify(draft.saved.brief) === payload);

  useEffect(() => () => controllerRef.current?.abort(), []);

  async function request(action: ProjectDraftAction) {
    if (controllerRef.current) return;
    const controller = new AbortController();
    const planBeforeRequest = draft.plan;
    controllerRef.current = controller;
    setPending(action.action);
    setError(undefined);

    try {
      const response = await fetch(`${workspace}/reggie-plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(action),
        signal: controller.signal,
      });
      const body = await response.json() as SavedProjectDraft & { error?: { message: string; requestId?: string } };
      if (!response.ok || !body.id) {
        const message = body.error?.message ?? "Reggie couldn’t save the draft. Try again.";
        throw new Error(body.error?.requestId ? `${message} Request ID: ${body.error.requestId}` : message);
      }
      if (controller.signal.aborted) return;
      const reflectPlan = latestPayload.current === payload && (action.action !== "review" || latestPlan.current === planBeforeRequest);
      draft.applySaved(body, reflectPlan);
      if (reflectPlan && action.action === "plan" && body.result) summarize(body.result);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Reggie couldn’t save the draft. Try again.");
    } finally {
      controllerRef.current = undefined;
      if (!controller.signal.aborted) setPending(undefined);
    }
  }

  function summarize(result: ProjectDraftResult) {
    const tasks = previewTasks(result.plan);
    const unassigned = tasks.filter(({ assigneeId }) => !assigneeId).length;
    draft.reply("", tasks.length
      ? `I’ve drafted ${tasks.length} tasks from the supplied requirements. ${unassigned ? `${unassigned} remain unassigned where a skill, estimate, or capacity match was unavailable.` : "Each task has a matching skill and available capacity."}`
      : "I need a little more information before I can propose the work.");
  }

  function accept() {
    if (!accepted.success) {
      setError(accepted.error.issues[0]?.message);
      return;
    }
    void request({ action: "accept", ...draft.draftVersion(), brief: accepted.data });
  }

  function generate() {
    if (draft.reading) return;
    if (live) {
      if (!briefSaved) {
        setError("Accept and save the project brief first.");
        return;
      }
      void request({ action: "plan", ...draft.draftVersion() });
      return;
    }

    const input = ProjectDraftRequestSchema.safeParse({ title: draft.brief.name, sources: draft.sources });
    if (!input.success) {
      setError(!draft.brief.name.trim() ? "Give the project a title first." : input.error.issues[0]?.message);
      return;
    }
    setError(undefined);
    const team = suggestPreviewPeople(draft.requirements, fixtureTeam);
    const plan = buildPreviewPlan(draft.requirements, team);
    const result = { team, plan, questions: [] };
    draft.setResult(result);
    draft.setPlan(plan);
    draft.setApproved(false);
    summarize(result);
  }

  function review() {
    const titles = Object.fromEntries(draft.plan.flatMap((epic) => [
      [epic.id, epic.title],
      ...epic.stories.flatMap((story) => [[story.id, story.title], ...story.tasks.map((task) => [task.id, task.title])]),
    ]));
    void request({ action: "review", ...draft.draftVersion(), titles });
  }

  const result = draft.result;
  const assigned = previewTasks(draft.plan);
  const canGenerate = !draft.reading && (live
    ? briefSaved
    : Boolean(draft.brief.name.trim() && draft.sources.some(({ text }) => text.trim())));
  return (
    <DraftConversation expanded onPlan={() => { void generate(); }} capabilities={
      <div className="mt-4 space-y-4">
        {draft.brief.name && (
          <section className={card} aria-label="Project brief">
            <h2 className="text-section font-semibold text-ink">{draft.brief.name}</h2>
            {draft.brief.objective && <p className="whitespace-pre-wrap break-words text-body text-muted">{draft.brief.objective}</p>}
            <DraftSuggestions />
            {live && <p className="text-meta text-muted" role="status">
              {briefSaved ? "Brief saved. Drafting sends your saved brief and context to Gemini." : "Accept the title and brief to save them before drafting."}
            </p>}
            <div className="flex flex-wrap gap-2">
              {live && !briefSaved && <button type="button" disabled={Boolean(pending) || draft.reading} onClick={accept}
                className="rounded bg-brand px-4 py-2 text-table font-semibold text-brand-on disabled:opacity-50">
                {pending === "accept" ? "Saving…" : "Accept and save brief"}
              </button>}
              {(!live || briefSaved) && <button type="button" disabled={!canGenerate || Boolean(pending)} onClick={generate}
                className="rounded bg-brand px-4 py-2 text-table font-semibold text-brand-on disabled:opacity-50">
                {pending === "plan" ? "Drafting…" : result ? "Redraft plan" : "Draft plan"}
              </button>}
            </div>
          </section>
        )}
        {error && <p role="alert" className="rounded border border-line p-3 text-body text-danger">{error}</p>}
        {result?.questions.length ? (
          <section className={card} aria-label="Questions from Reggie">
            <h2 className="text-section font-semibold text-ink">Questions before we proceed</h2>
            <ul className="list-disc space-y-1 pl-5 text-body">{result.questions.map((question, i) => <li key={i}>{question}</li>)}</ul>
            <p className="text-meta text-muted">{live ? "Reply in the chat, then accept the updated brief and draft again." : "Reply in the chat, then draft again."}</p>
          </section>
        ) : null}
        {result && draft.plan.length > 0 && (
          <>
            <section className={card} aria-label="Team recommendation">
              <h2 className="text-section font-semibold text-ink">Recommended team</h2>
              {result.window && <p className="text-meta text-muted tabular-nums">Capacity window: {result.window.start} to {result.window.end}</p>}
              {result.team.filter(({ id }) => assigned.some(({ assigneeId }) => assigneeId === id)).length ? (
                <ul className="space-y-2 text-body">
                  {result.team.map((person) => {
                    const tasks = assigned.filter(({ assigneeId }) => assigneeId === person.id);
                    if (!tasks.length) return null;
                    const skills = [...new Set(tasks.map(({ skill }) => skill))];
                    return <li key={person.id}><strong>{person.name}</strong><span className="text-muted"> · {skills.join(", ")} match · {tasks.length} {tasks.length === 1 ? "task" : "tasks"}, {tasks.reduce((sum, task) => sum + (task.points ?? 0), 0)} pts within capacity</span></li>;
                  })}
                </ul>
              ) : <p className="text-body text-muted">No eligible teammate had both the needed skills and confirmed capacity. Can we narrow the scope, or should I leave these tasks unassigned?</p>}
            </section>
            <ProjectPlanReview team={result.team} live={live} pending={pending} onReview={live ? review : undefined} />
          </>
        )}
      </div>
    } />
  );
}
