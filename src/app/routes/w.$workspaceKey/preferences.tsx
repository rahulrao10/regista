import React, { useCallback, useEffect, useState } from "react";
import type { ActionFunction, LoaderFunction, V2_MetaFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import { unstable_usePrompt as usePrompt, useBeforeUnload, useFetcher, useLoaderData, useLocation, useOutletContext } from "@remix-run/react";
import cx from "classix";
import invariant from "tiny-invariant";
import { apiErrorToResponse, requireAuthenticatedApi, throwLoaderApiError } from "@app/lib/regista-session.server";
import { PROFILE_LIMITS } from "@shared/contracts";
import type { OwnProfile, SessionContext, UpdateProfileInput } from "@shared/contracts";
import { AppearanceSlider } from "@app/ui/regista/account-menu";
import { LoadProblem } from "@app/ui/regista/load-problem";
import { zoneName } from "@app/ui/regista/local-time";
import { ErrorBanner } from "@app/ui/regista/primitives";

export const meta: V2_MetaFunction = () => [{ title: "Regista · Personal settings" }];

type LoaderData = { profile: OwnProfile; timezones: string[] };
type ActionData = { profile?: OwnProfile; error?: { code: string; message: string; fieldErrors?: Record<string, string> } };

/** Not in TypeScript's library yet. */
const listTimezones = (): string[] => (Intl as unknown as { supportedValuesOf: (key: string) => string[] }).supportedValuesOf("timeZone");

export const loader: LoaderFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  const { api } = await requireAuthenticatedApi(request);
  try {
    const profile = await api.getMyProfile(params.workspaceKey);
    // Some names, such as Asia/Kolkata, are valid but listed under an older spelling.
    const timezones = [...new Set(["UTC", ...listTimezones(), ...(profile.timezone ? [profile.timezone] : [])])].sort();
    return json<LoaderData>({ profile, timezones });
  } catch (err) {
    throwLoaderApiError(err);
  }
};

export const action: ActionFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  const { api } = await requireAuthenticatedApi(request);
  // Passed on whole, so the shared rules reject anything that isn't a profile field.
  const { expectedVersion, ...fields } = Object.fromEntries(await request.formData());
  try {
    const input = { ...fields, expectedVersion: Number(expectedVersion) } as UpdateProfileInput;
    return json<ActionData>({ profile: await api.updateMyProfile(params.workspaceKey, input) });
  } catch (err) {
    return apiErrorToResponse(err);
  }
};

const FIELDS = ["name", "jobTitle", "bio", "workingWithMe", "timezone"] as const;
type Field = (typeof FIELDS)[number];
type Values = Record<Field, string>;
const toValues = (profile: OwnProfile): Values => ({
  name: profile.name, jobTitle: profile.jobTitle ?? "", bio: profile.bio ?? "", workingWithMe: profile.workingWithMe ?? "", timezone: profile.timezone ?? "",
});

export default function PreferencesRoute() {
  const { session } = useOutletContext<{ session: SessionContext }>();
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-page font-semibold text-ink">Personal settings</h1>
        <p className="mt-1 text-body text-muted">Your profile and how Regista looks for you.</p>
      </div>
      <ProfileForm key={session.user.id} />
      <Appearance />
    </div>
  );
}

const inputClass = "mt-1 w-full rounded border bg-surface px-3 py-2 text-body text-ink";

function ProfileForm() {
  const { profile, timezones } = useLoaderData<LoaderData>();
  // Kept apart from the loaded data, so a reload in the background never replaces what is being typed.
  const [saved, setSaved] = useState(profile);
  const [values, setValues] = useState(() => toValues(profile));
  const [notice, setNotice] = useState("");
  const [error, setError] = useState<ActionData["error"]>();
  const fetcher = useFetcher<ActionData>();
  const { hash } = useLocation();
  const saving = fetcher.state !== "idle";
  const before = toValues(saved);
  const dirty = FIELDS.some((field) => values[field] !== before[field]);
  const conflict = error?.code === "VERSION_CONFLICT";

  usePrompt({ when: dirty, message: "Leave without saving your changes?" });
  useBeforeUnload(useCallback((event) => {
    if (!dirty) return;
    event.preventDefault();
    event.returnValue = "";
  }, [dirty]));

  // Setup prompts on the profile lead straight to a field.
  useEffect(() => {
    const field = FIELDS.find((name) => `#${name}` === hash);
    if (field) document.getElementById(field)?.focus();
  }, [hash]);

  useEffect(() => {
    if (!fetcher.data) return;
    if (fetcher.data.profile) {
      setSaved(fetcher.data.profile);
      setValues(toValues(fetcher.data.profile));
      setError(undefined);
      setNotice("Your profile is saved.");
      return;
    }
    const problem = fetcher.data.error ?? { code: "INTERNAL_ERROR", message: "Your changes couldn't be saved. Try again." };
    setError(problem);
    const first = FIELDS.find((field) => problem.fieldErrors?.[field]);
    if (first) document.getElementById(first)?.focus();
  }, [fetcher.data]);

  const reset = (to: OwnProfile) => {
    setSaved(to);
    setValues(toValues(to));
    setError(undefined);
  };
  const props = (field: Field) => ({
    id: field,
    name: field,
    value: values[field],
    onChange: ({ target }: { target: { value: string } }) => {
      setNotice("");
      setValues((current) => ({ ...current, [field]: target.value }));
    },
    "aria-invalid": error?.fieldErrors?.[field] ? true : undefined,
    "aria-describedby": `${field}-note`,
    className: cx(inputClass, error?.fieldErrors?.[field] ? "border-danger" : "border-line-strong"),
  });
  const note = (field: Field, hint: string) => <FieldNote field={field} hint={hint} error={error?.fieldErrors?.[field]} />;
  const left = (field: "bio" | "workingWithMe") => `${values[field].length} of ${PROFILE_LIMITS[field]} characters`;

  return (
    <section aria-labelledby="profile-heading" className="rounded-lg border border-line bg-surface p-5">
      <h2 id="profile-heading" className="text-section font-semibold text-ink">Profile</h2>
      <p className="mt-1 text-meta text-muted">Shown to people you share a project with, and to workspace admins.</p>
      {error ? (
        <div className="mt-4 space-y-2">
          <ErrorBanner message={error.message} />
          {conflict ? <button type="button" onClick={() => reset(profile)} className="text-table font-semibold text-brand underline">Discard my edits and load the latest version</button> : null}
        </div>
      ) : null}

      <fetcher.Form method="post" noValidate className="mt-4 space-y-4">
        <input type="hidden" name="expectedVersion" value={saved.version} />
        <div>
          <label htmlFor="name" className="block text-meta font-semibold text-ink">Display name</label>
          <input {...props("name")} required autoComplete="name" />
          {note("name", "")}
        </div>
        <div>
          <label htmlFor="jobTitle" className="block text-meta font-semibold text-ink">Job title</label>
          <input {...props("jobTitle")} autoComplete="organization-title" />
          {note("jobTitle", "This doesn't change what you can do in Regista.")}
        </div>
        <div>
          <label htmlFor="bio" className="block text-meta font-semibold text-ink">Short bio</label>
          <textarea {...props("bio")} rows={3} />
          {note("bio", left("bio"))}
        </div>
        <div>
          <label htmlFor="workingWithMe" className="block text-meta font-semibold text-ink">Working with me</label>
          <textarea {...props("workingWithMe")} rows={4} placeholder="How and when is it best to reach you?" />
          {note("workingWithMe", left("workingWithMe"))}
        </div>
        <div>
          <label htmlFor="timezone" className="block text-meta font-semibold text-ink">Timezone</label>
          <select {...props("timezone")}>
            <option value="">Not set (use this device&rsquo;s timezone)</option>
            {timezones.map((zone) => <option key={zone} value={zone}>{zoneName(zone)}</option>)}
          </select>
          {note("timezone", "Decides what counts as due today in My Work.")}
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <button type="submit" disabled={!dirty || saving} className="rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover disabled:opacity-50">
            {saving ? "Saving…" : "Save changes"}
          </button>
          <button type="button" disabled={!dirty || saving} onClick={() => reset(saved)}
            className="rounded border border-line-strong px-4 py-2 text-body font-semibold text-ink hover:bg-surface-subtle disabled:opacity-50">
            Cancel
          </button>
          <p role="status" className="text-table text-success">{notice}</p>
        </div>
      </fetcher.Form>
      <p className="mt-4 text-meta text-muted">You sign in as <span className="break-all font-medium text-ink">{saved.email}</span>. Admins and project leads manage roles, skills and capacity.</p>
    </section>
  );
}

const FieldNote = ({ field, hint, error }: { field: Field; hint: string; error?: string }) => (
  <p id={`${field}-note`} className={cx("mt-1 text-meta tabular-nums", error ? "font-medium text-danger" : "text-muted")}>{error ?? hint}</p>
);

function Appearance() {
  return (
    <section aria-labelledby="appearance-heading" className="rounded-lg border border-line bg-surface p-5">
      <h2 id="appearance-heading" className="text-section font-semibold text-ink">Appearance</h2>
      <p className="mt-1 text-meta text-muted">Changes right away, on this browser only.</p>
      <div className="mt-4"><AppearanceSlider labelledBy="appearance-heading" /></div>
    </section>
  );
}

export function CatchBoundary() {
  return <LoadProblem page="Personal settings" message="Something went wrong while loading your settings." />;
}

export function ErrorBoundary() {
  return <LoadProblem page="Personal settings" message="Something went wrong while loading your settings." />;
}
