import type { PreviewEpic, PreviewPerson, PreviewTask } from "../contracts/project-draft";
export type { PreviewEpic, PreviewPerson, PreviewTask } from "../contracts/project-draft";

export type PreviewRequirement = { text: string; source: string };

export const PREVIEW_REQUIREMENT_LIMIT = 12;

const groups = [
  { title: "Product experience", skill: "frontend", matches: /\b(ui|app|mobile|search|view|screen|interface|save|favourites?|navigation)\b/i },
  { title: "Data and services", skill: "backend", matches: /\b(api|database|storage|sync|backend|integration|auth|server|account)\b/i },
  { title: "Quality and release", skill: "qa", matches: /\b(test|verify|quality|release|monitor|validation)\b/i },
];
const fallback = { title: "Core requirements", skill: "product" };
const groupFor = (text: string) => groups.find(({ matches }) => matches.test(text)) ?? fallback;

export function collectPreviewRequirements(
  sources: { text: string; source: string }[]
): PreviewRequirement[] {
  const unique = new Map<string, PreviewRequirement>();
  for (const source of sources) {
    const lines = source.text.split(/\n+|(?<=[.!?])\s+/);
    for (const line of lines) {
      const text = line.replace(/^\s*(?:[-*#]+|\d+[.)])\s*/, "").trim();
      const key = text.replace(/[.!?]+$/, "").toLowerCase();
      if (text.length < 12 || /^(?:project )?(?:title|key|name|requirements|target date|description)(?::|$)/i.test(text)) continue;
      if (!unique.has(key)) unique.set(key, { text: text.slice(0, 160), source: source.source });
    }
  }
  return Array.from(unique.values()).slice(0, PREVIEW_REQUIREMENT_LIMIT);
}

export function suggestPreviewPeople(requirements: PreviewRequirement[], team: PreviewPerson[]) {
  const skills = new Set(requirements.map(({ text }) => groupFor(text).skill));
  if (requirements.length) skills.add("qa");
  return team.filter(({ skills: tags, remaining }) =>
    remaining !== null && remaining > 0 && tags.some((tag) => skills.has(tag)));
}

export const previewTasks = (plan: PreviewEpic[]) =>
  plan.flatMap(({ stories }) => stories.flatMap(({ tasks }) => tasks));

export function canAssignPreviewTask(person: PreviewPerson, task: PreviewTask, plan: PreviewEpic[]) {
  const used = previewTasks(plan).reduce((total, item) =>
    item.assigneeId === person.id && item.id !== task.id ? total + (item.points ?? 0) : total, 0);
  return task.points !== null && person.skills.includes(task.skill) && person.remaining !== null && person.remaining - used >= task.points;
}

export function buildPreviewPlan(requirements: PreviewRequirement[], selected: PreviewPerson[]): PreviewEpic[] {
  const epics = new Map<string, PreviewEpic>();
  for (const [index, requirement] of requirements.entries()) {
    const { title, skill } = groupFor(requirement.text);
    const task = (action: string, requiredSkill: string, points: number): PreviewTask => ({
      id: `task-${index}-${action}`,
      type: "SUBTASK",
      title: `${action}: ${requirement.text}`.slice(0, 160),
      skill: requiredSkill, points, assigneeId: null,
    });
    const epic = epics.get(title) ?? { id: `epic-${epics.size}`, type: "EPIC", title, stories: [] };
    epic.stories.push({
      id: `story-${index}`, type: "STORY", title: requirement.text, source: requirement.source,
      tasks: [task("Deliver", skill, 3), task("Verify", "qa", 1)],
    });
    epics.set(title, epic);
  }
  const plan = [...epics.values()];
  assignDraftTasks(plan, selected);
  return plan;
}

export function assignDraftTasks(plan: PreviewEpic[], team: PreviewPerson[]) {
  for (const task of previewTasks(plan)) {
    task.assigneeId = team.find((person) => canAssignPreviewTask(person, task, plan))?.id ?? null;
  }
}
