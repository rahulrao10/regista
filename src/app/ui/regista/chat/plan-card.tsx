import { useEffect, useState } from "react";
import { Link } from "@remix-run/react";
import cx from "classix";
import { FiAlertTriangle, FiChevronRight, FiEdit2, FiRefreshCw, FiTrash2 } from "react-icons/fi";
import {
  ISSUE_PRIORITIES, ISSUE_PRIORITY_LABELS, STORY_POINT_SCALE, UNASSIGNED_REASON_LABELS,
  type CardPart, type ConversationPlan, type DraftPlanItem, type IssuePriority, type PlanCard as PlanSummary, type StoryPointValue,
} from "@shared/contracts";
import { planLeaves, removePlanItems, summarizePlan } from "@shared/domain";
import { MemberAvatar, PointsChip, PriorityBadge, TypeIcon } from "../primitives";
import { card as cardClass, field, formatDate, plural, primaryButton, secondaryButton } from "./styles";
import { ChatError } from "./use-conversation";

type Props = {
  part: CardPart & { card: PlanSummary };
  plan: ConversationPlan | null;
  project: { key: string } | null;
  workspace: string;
  busy: boolean;
  onSave: (plan: Pick<ConversationPlan, "revision" | "windowStart" | "windowEnd" | "items">) => Promise<unknown>;
  onPublish: (revision: number, acknowledgedWarnings: string[]) => Promise<unknown>;
};

const totals = ({ tasks, points, unassigned }: PlanSummary) =>
  `${plural(tasks, "task")} · ${plural(points, "point")}${unassigned ? ` · ${unassigned} unassigned` : ""}`;

const AUTO = "auto";
const NOBODY = "none";
const small = cx(field, "!px-2 !py-1.5 !text-table");

export function PlanCard({ part, plan, project, workspace, busy, onSave, onPublish }: Props) {
  const current = plan && part.state !== "SUPERSEDED" && plan.revision === part.card.revision ? plan : null;
  const [edits, setEdits] = useState<DraftPlanItem[]>();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [reviewed, setReviewed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<{ message: string; stale: boolean }>();

  useEffect(() => {
    setEdits(undefined);
    setReviewed(false);
    setFailure(undefined);
  }, [current?.id]);

  if (!current) return <p className="border-l-2 border-line pl-3 text-table tabular-nums text-muted">Earlier plan: {totals(part.card)}</p>;

  const items = edits ?? current.items;
  const summary = summarizePlan(items, current.revision);
  const leaves = new Set(planLeaves(items).map(({ tempId }) => tempId));
  const keys = new Map(current.publication?.issues.map(({ tempId, issueKey }) => [tempId, issueKey]));
  const titles = new Map(items.map(({ tempId, title }) => [tempId, title]));
  const locked = busy || saving;
  const published = Boolean(current.publication);

  async function run(work: () => Promise<unknown>) {
    setSaving(true);
    setFailure(undefined);
    try {
      await work();
    } catch (error) {
      setFailure({ message: (error as Error).message, stale: error instanceof ChatError && error.code === "STALE_PLAN" });
    } finally {
      setSaving(false);
    }
  }
  const save = (next: DraftPlanItem[]) => run(() => onSave({
    revision: current.revision, windowStart: current.windowStart, windowEnd: current.windowEnd, items: next,
  }));
  const edit = (tempId: string, patch: Partial<DraftPlanItem>) =>
    setEdits(items.map((item) => item.tempId === tempId ? { ...item, ...patch } : item));

  function row(item: DraftPlanItem, depth: number) {
    const { tempId } = item;
    const children = items.filter(({ parentTempId }) => parentTempId === tempId);
    const leaf = leaves.has(tempId);
    const expanded = open[tempId] ?? !leaf;
    const person = current?.ledger.find(({ userId }) => userId === item.assigneeId);
    const issueKey = keys.get(tempId);
    const toggle = () => setOpen({ ...open, [tempId]: !expanded });
    return (
      <li key={tempId}>
        <div className={cx("flex flex-wrap items-start gap-x-3 gap-y-2 border-t border-line py-2.5 pr-4 sm:pr-5", depth === 0 && "bg-surface-subtle", depth === 0 ? "pl-2 sm:pl-3" : depth === 1 ? "pl-5 sm:pl-8" : "pl-8 sm:pl-[3.25rem]")}>
          {edits ? (
            <div className="grid min-w-0 flex-1 gap-2 pl-2">
              <div className="flex items-center gap-2">
                <TypeIcon type={item.type} />
                <input value={item.title} maxLength={160} aria-label={`Title: ${item.title}`} className={small} onChange={(event) => edit(tempId, { title: event.target.value })} />
                <button type="button" aria-label={`Remove ${item.title}`} onClick={() => setEdits(removePlanItems(items, [tempId]))} className="shrink-0 rounded p-2 text-muted hover:bg-danger-bg hover:text-danger"><FiTrash2 size={14} aria-hidden="true" /></button>
              </div>
              {leaf && (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-[6.5rem_8rem_minmax(0,1fr)]">
                  <select aria-label={`Points for ${item.title}`} className={small} value={item.storyPoints ?? ""}
                    onChange={(event) => edit(tempId, { storyPoints: event.target.value ? Number(event.target.value) as StoryPointValue : null })}>
                    <option value="">No points</option>
                    {STORY_POINT_SCALE.map((points) => <option key={points} value={points}>{plural(points, "point")}</option>)}
                  </select>
                  <select aria-label={`Priority for ${item.title}`} className={small} value={item.priority} onChange={(event) => edit(tempId, { priority: event.target.value as IssuePriority })}>
                    {ISSUE_PRIORITIES.map((priority) => <option key={priority} value={priority}>{ISSUE_PRIORITY_LABELS[priority]}</option>)}
                  </select>
                  <select aria-label={`Assignee for ${item.title}`} className={cx(small, "col-span-2 sm:col-span-1")} value={item.overrideReason ? item.assigneeId ?? NOBODY : AUTO}
                    onChange={({ target: { value } }) => edit(tempId, value === AUTO ? { assigneeId: null, overrideReason: null }
                      : { assigneeId: value === NOBODY ? null : value, overrideReason: "Chosen by you" })}>
                    <option value={AUTO}>Let Regista choose</option>
                    <option value={NOBODY}>Unassigned</option>
                    {current?.ledger.map(({ userId, userName }) => <option key={userId} value={userId}>{userName}</option>)}
                  </select>
                </div>
              )}
            </div>
          ) : (
            <>
              <button type="button" aria-expanded={expanded} onClick={toggle} className="flex min-w-0 flex-1 basis-56 items-start gap-2 rounded text-left">
                <FiChevronRight size={14} aria-hidden="true" className={cx("mt-1 shrink-0 text-muted transition-transform", expanded && "rotate-90")} />
                <span className="mt-0.5"><TypeIcon type={item.type} /></span>
                <span className={cx("min-w-0 break-words text-body text-ink", !leaf && "font-semibold")}>{item.title}</span>
              </button>
              <div className="flex min-h-[1.625rem] items-center gap-2 pl-6 sm:pl-0">
                {issueKey && project && <Link to={`/w/${workspace}/p/${project.key}/issues/${issueKey}`} className="font-sans text-meta text-link tabular-nums underline">{issueKey}</Link>}
                {leaf && <PointsChip points={item.storyPoints} />}
                {leaf && (person
                  ? <span className="inline-flex items-center gap-1.5 text-meta text-ink"><MemberAvatar initials={person.initials} name={person.userName} color={person.avatarColor} src={person.avatarUrl} size="xs" />{person.userName.split(" ")[0]}</span>
                  : <span className="text-meta text-caution">Unassigned</span>)}
              </div>
            </>
          )}
        </div>
        {!edits && expanded && leaf && (
          <div className="space-y-2 pb-4 pl-12 pr-4 text-table text-muted sm:pl-20 sm:pr-5">
            {item.description && <p className="text-ink">{item.description}</p>}
            {item.acceptanceCriteria.length > 0 && <div><p className="font-medium text-ink">Done when</p><ul className="list-disc pl-4">{item.acceptanceCriteria.map((check) => <li key={check}>{check}</li>)}</ul></div>}
            {item.dependsOnTempIds.length > 0 && <p>After: {item.dependsOnTempIds.map((id) => titles.get(id)).filter(Boolean).join(", ")}</p>}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <PriorityBadge priority={item.priority} />
              <span>{person ? `${person.userName}: ${item.assignmentReason ?? "assigned"}` : item.overrideReason ?? (item.unassignedReason ? UNASSIGNED_REASON_LABELS[item.unassignedReason] : "Unassigned")}</span>
            </div>
          </div>
        )}
        {!edits && expanded && !leaf && (item.description || item.acceptanceCriteria.length > 0) && depth > 0 && (
          <div className="space-y-1 pb-3 pl-12 pr-4 text-table text-muted sm:pl-20 sm:pr-5">
            {item.description && <p>{item.description}</p>}
            {item.acceptanceCriteria.length > 0 && <ul className="list-disc pl-4">{item.acceptanceCriteria.map((check) => <li key={check}>{check}</li>)}</ul>}
          </div>
        )}
        {(expanded || edits) && children.length > 0 && <ul>{children.map((child) => row(child, depth + 1))}</ul>}
      </li>
    );
  }

  return (
    <section aria-label="Work plan" className={cardClass}>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-4 sm:px-5">
        <div className="min-w-0 flex-1">
          <h3 className="text-section font-semibold text-ink">Work plan</h3>
          <p className="mt-0.5 text-meta tabular-nums text-muted">{totals(summary)}</p>
          <p className="text-meta tabular-nums text-muted">{formatDate(current.windowStart)} – {formatDate(current.windowEnd)}</p>
        </div>
        {!published && !edits && <button type="button" disabled={locked} onClick={() => setEdits(current.items)} className={cx(secondaryButton, "!px-3 !py-1.5 !text-table")}><FiEdit2 size={13} aria-hidden="true" /> Edit plan</button>}
      </header>

      <ul>{items.filter(({ parentTempId }) => !parentTempId).map((item) => row(item, 0))}</ul>

      {failure && <p role="alert" className="border-t border-line px-4 py-3 text-table text-danger sm:px-5">{failure.message}</p>}
      {edits ? (
        <footer className="flex flex-wrap items-center gap-3 border-t border-line bg-surface-subtle px-4 py-3 sm:px-5">
          <button type="button" disabled={locked || !leaves.size || edits.some(({ title }) => !title.trim())} onClick={() => void save(edits)} className={primaryButton}>{saving ? "Saving…" : "Save changes"}</button>
          <button type="button" disabled={saving} onClick={() => setEdits(undefined)} className={secondaryButton}>Cancel</button>
        </footer>
      ) : !published && (
        <footer className="space-y-3 border-t border-line bg-surface-subtle px-4 py-4 sm:px-5">
          {current.warnings.length > 0 && (
            <div className="space-y-2">
              <ul className="space-y-1">
                {current.warnings.map(({ id, message }) => (
                  <li key={id} className="flex gap-2 text-table text-ink"><FiAlertTriangle size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-caution" />{message}</li>
                ))}
              </ul>
              <label className="flex cursor-pointer items-center gap-2 text-table text-ink">
                <input type="checkbox" className="h-4 w-4 accent-brand" checked={reviewed} disabled={locked} onChange={(event) => setReviewed(event.target.checked)} />
                Continue with {current.warnings.length === 1 ? "this warning" : "these warnings"}
              </label>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            {failure?.stale ? (
              <button type="button" disabled={locked} onClick={() => void save(current.items)} className={primaryButton}><FiRefreshCw size={14} aria-hidden="true" /> {saving ? "Rechecking…" : "Recheck plan"}</button>
            ) : (
              <button type="button" disabled={locked || (current.warnings.length > 0 && !reviewed)} className={primaryButton}
                onClick={() => void run(() => onPublish(current.revision, current.warnings.map(({ id }) => id)))}>
                {saving ? "Creating issues…" : `Create ${plural(items.length, "issue")}`}
              </button>
            )}
            <span className="text-meta text-muted">They start in To Do. Nothing is created until you press this.</span>
          </div>
        </footer>
      )}
    </section>
  );
}
