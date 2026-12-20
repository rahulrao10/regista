import { useEffect, useRef } from "react";
import { Link, useFetcher } from "@remix-run/react";
import { ErrorBanner } from "./primitives";
import { field, primaryButton, secondaryButton } from "./chat/styles";

const fields = [
  { name: "name", label: "Project title", maxLength: 100, required: true },
  { name: "key", label: "Project key", maxLength: 10, required: true, pattern: "[A-Za-z][A-Za-z0-9]{1,9}", title: "Use 2–10 letters or numbers, starting with a letter." },
  { name: "objective", label: "Goal", maxLength: 400, rows: 3 },
  { name: "description", label: "Description", maxLength: 5000, rows: 5 },
  { name: "targetDate", label: "Target date", type: "date" },
  { name: "timezone", label: "Time zone", placeholder: "UTC if left blank" },
] as const;

type Failure = { error?: { message: string; fieldErrors?: Record<string, string> } };

export function ManualProjectForm({ workspace }: { workspace: string }) {
  const creation = useFetcher<Failure>();
  const form = useRef<HTMLFormElement>(null);
  const error = creation.data?.error;
  const pending = creation.state !== "idle";

  useEffect(() => {
    if (!error) return;
    const key = Object.keys(error.fieldErrors ?? {})[0];
    const target = key ? form.current?.elements.namedItem(key) : form.current?.querySelector("[data-error]");
    if (target instanceof HTMLElement) target.focus();
  }, [error]);

  return (
    <creation.Form ref={form} method="post" action={`/w/${workspace}/projects`} className="space-y-5 rounded-lg border border-line bg-surface p-4 sm:p-6">
      {error && <div data-error tabIndex={-1}><ErrorBanner message={error.message} /></div>}
      <div className="grid gap-5 sm:grid-cols-2">
        {fields.map(({ name, label, ...attributes }) => {
          const problem = error?.fieldErrors?.[name];
          const shared = { name, className: field, "aria-invalid": Boolean(problem), "aria-describedby": problem ? `project-error-${name}` : undefined };
          return (
            <label key={name} className={`grid content-start gap-1.5 text-table font-medium text-ink ${"rows" in attributes ? "sm:col-span-2" : ""}`}>
              <span>{label}{"required" in attributes && <span className="text-danger"> *</span>}</span>
              {"rows" in attributes ? <textarea {...shared} {...attributes} /> : <input {...shared} {...attributes} />}
              {problem && <span id={`project-error-${name}`} className="text-meta text-danger">{problem}</span>}
            </label>
          );
        })}
      </div>
      <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-4">
        <Link to={`/w/${workspace}/projects`} className={secondaryButton}>Cancel</Link>
        <button type="submit" className={primaryButton} disabled={pending}>{pending ? "Creating…" : "Create project"}</button>
      </div>
    </creation.Form>
  );
}
