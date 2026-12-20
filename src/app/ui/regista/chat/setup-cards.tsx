import { useId, useState, type FormEvent } from "react";
import { Link } from "@remix-run/react";
import cx from "classix";
import { FiCheckCircle } from "react-icons/fi";
import type { CardPart, ConfirmProjectInput, ProjectSetupCard, QuestionsCard } from "@shared/contracts";
import { MemberAvatar } from "../primitives";
import { card as cardClass, field, formatDate, plural, primaryButton } from "./styles";

type QuestionsProps = { card: QuestionsCard; active: boolean; busy: boolean; onAnswer: (text: string) => Promise<unknown> };

export function QuestionsForm({ card, active, busy, onAnswer }: QuestionsProps) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [own, setOwn] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string>();
  const name = useId();
  const answered = card.questions.filter(({ id }) => answers[id]?.trim());

  // Answers come back as the user's next message, so the questions only need a short record.
  if (!active) {
    return (
      <ul className="space-y-1 border-l-2 border-line pl-3 text-table text-muted">
        {card.questions.map(({ id, question }) => <li key={id}>{question}</li>)}
      </ul>
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    try {
      await onAnswer(answered.map(({ id, question }) => `${question}\n${answers[id].trim()}`).join("\n\n"));
    } catch (failure) {
      setError((failure as Error).message);
    }
  }

  return (
    <form onSubmit={submit} aria-label="Questions from Reggie" className={cx(cardClass, "space-y-5 p-4 sm:p-5")}>
      {card.questions.map(({ id, question, options }) => (
        <fieldset key={id} disabled={busy} className="min-w-0">
          <legend className="mb-2 text-body font-semibold text-ink">{question}</legend>
          {options.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {options.map((option) => (
                <label key={option} className={cx("cursor-pointer rounded-lg border px-3 py-2 text-body focus-within:ring-2 focus-within:ring-focus",
                  !own[id] && answers[id] === option ? "border-brand bg-brand-tint text-brand" : "border-line-strong text-ink hover:bg-surface-subtle")}>
                  <input type="radio" className="sr-only" name={`${name}-${id}`} checked={!own[id] && answers[id] === option}
                    onChange={() => { setOwn({ ...own, [id]: false }); setAnswers({ ...answers, [id]: option }); }} />
                  {option}
                </label>
              ))}
            </div>
          )}
          <input className={field} maxLength={1000} placeholder={options.length ? "Or type your own answer" : "Your answer"} aria-label={`Your answer: ${question}`}
            value={own[id] || !options.length ? answers[id] ?? "" : ""}
            onChange={(event) => { setOwn({ ...own, [id]: true }); setAnswers({ ...answers, [id]: event.target.value }); }} />
        </fieldset>
      ))}
      {error && <p role="alert" className="text-table text-danger">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || !answered.length} className={primaryButton}>{card.questions.length === 1 ? "Send answer" : "Send answers"}</button>
        {card.questions.length > 1 && <span className="text-meta text-muted">Skip any you aren’t sure about.</span>}
      </div>
    </form>
  );
}

type SetupProps = {
  part: CardPart & { card: ProjectSetupCard };
  workspace: string;
  userId: string;
  busy: boolean;
  onConfirm: (input: ConfirmProjectInput) => Promise<unknown>;
};
type Member = ProjectSetupCard["team"][number] & { capacity: string };

function capacityText(person: Member): string {
  if (person.usablePoints === null) return "Capacity not set";
  if (person.remainingPoints === null) return `${plural(person.unestimatedCount, "unestimated task")}, so free points aren’t known`;
  return `${person.remainingPoints} of ${person.usablePoints} points free`;
}

export function ProjectSetup({ part, workspace, userId, busy, onConfirm }: SetupProps) {
  const { card } = part;
  const [values, setValues] = useState({
    name: card.name, key: card.key, objective: card.objective, targetDate: card.targetDate ?? "",
    windowStart: card.windowStart, windowEnd: card.windowEnd,
  });
  const [team, setTeam] = useState<Member[]>(() => card.team.map((person) => ({ ...person, capacity: "" })));
  const [showAll, setShowAll] = useState(false);
  const [suggested] = useState(() => new Set(card.team.filter(({ included }) => included).map(({ userId: id }) => id)));
  const [error, setError] = useState<string>();

  if (part.state !== "ACTIVE") {
    const people = card.team.filter(({ included }) => included);
    if (!card.createdKey) return <p className="border-l-2 border-line pl-3 text-table text-muted">Earlier setup: {card.name}</p>;
    return (
      <section aria-label={`Project ${card.name}`} className={cx(cardClass, "p-4 sm:p-5")}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded bg-brand-tint px-2 py-0.5 font-sans text-meta font-semibold text-brand tabular-nums">{card.createdKey}</span>
          <h3 className="text-section font-semibold text-ink">{card.name}</h3>
          <span className="ml-auto inline-flex items-center gap-1.5 text-meta font-medium text-success"><FiCheckCircle size={14} aria-hidden="true" /> Created</span>
        </div>
        {card.objective && <p className="mt-2 text-body text-muted">{card.objective}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-meta text-muted">
          <span className="flex -space-x-1.5">{people.map((person) => <MemberAvatar key={person.userId} initials={person.initials} name={person.name} color={person.avatarColor} src={person.avatarUrl} />)}</span>
          <span className="tabular-nums">{formatDate(card.windowStart)} – {formatDate(card.windowEnd)}</span>
          <Link to={`/w/${workspace}/p/${card.createdKey}/people`} className="text-link underline">Manage team</Link>
        </div>
      </section>
    );
  }

  const update = (id: string, patch: Partial<Member>) => setTeam(team.map((person) => person.userId === id ? { ...person, ...patch } : person));
  const shown = team.filter((person) => showAll || person.included || suggested.has(person.userId));
  const included = team.filter((person) => person.included);
  const windowChanged = values.windowStart !== card.windowStart || values.windowEnd !== card.windowEnd;
  const text = (name: keyof typeof values) => ({
    name, value: values[name], className: field,
    onChange: (event: { target: { value: string } }) => setValues({ ...values, [name]: event.target.value }),
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    try {
      await onConfirm({
        cardId: part.id, ...values, key: values.key.trim().toUpperCase(), targetDate: values.targetDate || null,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        team: included.map(({ userId: id, role, capacity }) => ({ userId: id, role, ...(capacity === "" ? {} : { capacityPoints: Number(capacity) }) })),
      });
    } catch (failure) {
      setError((failure as Error).message);
    }
  }

  return (
    <form onSubmit={submit} aria-label="Project setup" className={cardClass}>
      <fieldset disabled={busy} className="min-w-0">
        <div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-6 sm:p-5">
          <label className="grid min-w-0 gap-1.5 text-table font-medium text-ink col-span-2 sm:col-span-4">Project name<input required maxLength={100} {...text("name")} /></label>
          <label className="grid min-w-0 gap-1.5 text-table font-medium text-ink col-span-2">Key
            <input required maxLength={10} pattern="[A-Za-z][A-Za-z0-9]{1,9}" title="Use 2–10 letters or numbers, starting with a letter." {...text("key")} className={cx(field, "font-sans uppercase tabular-nums")} />
          </label>
          <label className="grid min-w-0 gap-1.5 text-table font-medium text-ink col-span-2 sm:col-span-6">Goal<textarea rows={2} maxLength={400} {...text("objective")} /></label>
          <label className="grid min-w-0 gap-1.5 text-table font-medium text-ink sm:col-span-2">Plan from<input type="date" required {...text("windowStart")} /></label>
          <label className="grid min-w-0 gap-1.5 text-table font-medium text-ink sm:col-span-2">Plan until<input type="date" required min={values.windowStart} {...text("windowEnd")} /></label>
          <label className="grid min-w-0 gap-1.5 text-table font-medium text-ink col-span-2">Target date (optional)<input type="date" {...text("targetDate")} /></label>
        </div>

        <div className="border-t border-line">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4 sm:px-5">
            <h3 className="text-body font-semibold text-ink">Team</h3>
            <span className="text-meta tabular-nums text-muted">{plural(included.length, "person", "people")}</span>
          </div>
          {windowChanged && <p className="px-4 pt-1 text-meta text-muted sm:px-5">Free points below are for the original dates. They’re checked again for the new ones.</p>}
          <ul className="divide-y divide-line px-4 sm:px-5">
            {shown.map((person) => {
              const you = person.userId === userId;
              return (
                <li key={person.userId} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                  <label className="flex min-w-0 flex-1 basis-52 cursor-pointer items-center gap-3">
                    <input type="checkbox" className="h-4 w-4 shrink-0 accent-brand" checked={person.included} disabled={you}
                      onChange={(event) => update(person.userId, { included: event.target.checked })} />
                    <MemberAvatar initials={person.initials} name={person.name} color={person.avatarColor} src={person.avatarUrl} size="md" />
                    <span className="min-w-0">
                      <span className="block truncate text-body font-medium text-ink">{person.name}{you && " (you)"}</span>
                      <span className="block text-meta text-muted">{person.skills.join(", ") || "No skills listed"}</span>
                      <span className="block text-meta tabular-nums text-muted">{capacityText(person)}</span>
                    </span>
                  </label>
                  {person.included && (
                    <div className="flex items-center gap-2 pl-7 sm:pl-0">
                      {person.usablePoints === null && (
                        <input type="number" min={0} max={999} step={1} placeholder="Points" aria-label={`Capacity in points for ${person.name}`} value={person.capacity}
                          onChange={(event) => update(person.userId, { capacity: event.target.value })} className={cx(field, "!w-24 tabular-nums")} />
                      )}
                      <select aria-label={`Role for ${person.name}`} value={person.role} disabled={you} className={cx(field, "!w-28")}
                        onChange={(event) => update(person.userId, { role: event.target.value as Member["role"] })}>
                        <option value="LEAD">Lead</option>
                        <option value="MEMBER">Member</option>
                      </select>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {shown.length < team.length && <button type="button" onClick={() => setShowAll(true)} className="mx-4 mb-4 text-table text-link underline sm:mx-5">Add someone else ({team.length - shown.length})</button>}
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-line bg-surface-subtle px-4 py-3 sm:px-5">
          <button type="submit" className={primaryButton}>Create project</button>
          <span className="text-meta text-muted">Or tell Reggie what to change.</span>
          {error && <p role="alert" className="w-full text-table text-danger">{error}</p>}
        </div>
      </fieldset>
    </form>
  );
}
