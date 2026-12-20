import { useProjectDraft } from "./project-draft";
import { canAssignPreviewTask, PREVIEW_REQUIREMENT_LIMIT, previewTasks, type PreviewPerson } from "@shared/domain/project-plan-draft";

const primary = "rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on disabled:opacity-50";

export function ProjectPlanReview({ team, live, onReview, pending }: {
  team: PreviewPerson[]; live: boolean; onReview?: () => void; pending?: string;
}) {
  const draft = useProjectDraft();
  const tasks = previewTasks(draft.plan);
  const points = tasks.reduce((sum, task) => sum + (task.points ?? 0), 0);
  const unassigned = tasks.filter((task) => !task.assigneeId).length;
  const incomplete = !draft.plan.length || draft.plan.some((epic) =>
    !epic.title.trim() || epic.stories.some((story) =>
      !story.title.trim() || story.tasks.some(({ title }) => !title.trim())));

  return (
    <section className="space-y-5" aria-label="Review project plan">
      <div className="rounded-lg border border-line bg-surface p-4 sm:p-6">
        <h2 className="text-section font-semibold text-ink">{draft.brief.name}</h2>
        {draft.brief.objective && <p className="mt-2 whitespace-pre-wrap text-body text-muted">{draft.brief.objective}</p>}
        <p className="mt-3 text-table tabular-nums text-muted">{draft.plan.length} epics · {draft.plan.reduce((count, epic) => count + epic.stories.length, 0)} stories · {tasks.length} tasks · {points} pts · {unassigned} unassigned</p>
        {!live && draft.requirements.length === PREVIEW_REQUIREMENT_LIMIT && <p className="mt-2 text-meta text-muted">This preview uses up to {PREVIEW_REQUIREMENT_LIMIT} requirements.</p>}
        {team.length > 0 && <p className="mt-2 text-table text-muted">Team: {team.map(({ name }) => name).join(", ")}</p>}
      </div>
      {draft.plan.map((epic, epicIndex) => (
        <article key={epic.id} className="space-y-4 rounded-lg border border-line bg-surface p-4 sm:p-6">
          <label className="grid gap-1 text-meta font-semibold text-muted">
            Epic {epicIndex + 1}
            <input value={epic.title} maxLength={160} className="rounded border border-line-strong bg-surface px-3 py-2 text-section text-ink"
              onChange={(event) => {
                const title = event.target.value;
                draft.setPlan(draft.plan.map((item) => item.id === epic.id ? { ...item, title } : item));
                draft.setApproved(false);
              }} />
          </label>
          {epic.stories.map((story, storyIndex) => (
            <section key={story.id} className="space-y-3 border-l-2 border-line pl-3 sm:pl-4">
              <label className="grid gap-1 text-meta font-semibold text-muted">
                Story {storyIndex + 1}
                <input value={story.title} maxLength={160} className="rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink"
                  onChange={(event) => {
                    const title = event.target.value;
                    draft.setPlan(draft.plan.map((item) => item.id !== epic.id ? item : {
                      ...item, stories: item.stories.map((entry) => entry.id === story.id ? { ...entry, title } : entry),
                    }));
                    draft.setApproved(false);
                  }} />
              </label>
              <p className="text-meta text-muted">Source: {story.source}</p>
              <ul className="space-y-2">
                {story.tasks.map((task, taskIndex) => {
                  const change = (patch: Partial<typeof task>) => {
                    draft.setPlan(draft.plan.map((item) => item.id !== epic.id ? item : {
                      ...item, stories: item.stories.map((entry) => entry.id !== story.id ? entry : {
                        ...entry, tasks: entry.tasks.map((current) => current.id === task.id ? { ...current, ...patch } : current),
                      }),
                    }));
                    draft.setApproved(false);
                  };
                  return (
                    <li key={task.id} className="grid gap-3 rounded border border-line bg-surface-subtle p-3 sm:grid-cols-[1fr_12rem]">
                      <label className="grid gap-1 text-meta text-muted">
                        Task {taskIndex + 1} · {task.skill} · {task.points === null ? "Unestimated" : `${task.points} pts`}
                        <input value={task.title} maxLength={160} onChange={(event) => change({ title: event.target.value })}
                          className="min-w-0 rounded border border-line-strong bg-surface px-2 py-1.5 text-table text-ink" />
                      </label>
                      {live ? <p className="self-end text-table text-ink">
                        {team.find(({ id }) => id === task.assigneeId)?.name ?? "Unassigned"}
                      </p> : <label className="grid gap-1 text-meta text-muted">
                        Assignee
                        <select value={task.assigneeId ?? ""} onChange={(event) => change({ assigneeId: event.target.value || null })}
                          className="min-w-0 rounded border border-line-strong bg-surface px-2 py-1.5 text-table text-ink">
                          <option value="">Unassigned</option>
                          {team.map((person) => (
                            <option key={person.id} value={person.id} disabled={!canAssignPreviewTask(person, task, draft.plan)}>{person.name}</option>
                          ))}
                        </select>
                        {!task.assigneeId && !team.some((person) => canAssignPreviewTask(person, task, draft.plan)) && (
                          <span>No skill and capacity match</span>
                        )}
                      </label>}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </article>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p role="status" className="text-table text-muted">
          {draft.approved ? "Draft reviewed. Nothing was published." : "Reviewing this draft does not publish a project or tickets."}
        </p>
        <button type="button" className={primary} onClick={onReview ?? (() => draft.setApproved(true))}
          disabled={incomplete || draft.approved || Boolean(pending || draft.result?.questions.length)}>
          {pending === "review" ? "Saving…" : draft.approved ? "Reviewed" : "Mark draft reviewed"}
        </button>
      </div>
    </section>
  );
}
