import React from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { Link, useParams, useSubmit } from "@remix-run/react";
import cx from "classix";
import { FiLogOut, FiMonitor, FiMoon, FiRefreshCw, FiSliders, FiSun, FiUser } from "react-icons/fi";
import { getSystemTheme, Preference, Theme, useTheme } from "@app/store/theme.store";
import type { SessionContext, User } from "@shared/contracts";
import { profilePath } from "./member-link";
import { MemberAvatar, RolePill } from "./primitives";

type Appearance = "light" | "dark" | "system";

export function useAppearance(): [Appearance, (next: Appearance) => void] {
  const { theme, preference, setTheme } = useTheme();
  const current = preference === Preference.SYSTEM ? "system" : theme === Theme.DARK ? "dark" : "light";
  return [current, (next) => {
    if (next === "system") setTheme(getSystemTheme(), Preference.SYSTEM);
    else setTheme(next === "dark" ? Theme.DARK : Theme.LIGHT, Preference.SELECTED);
  }];
}

const APPEARANCES: Array<{ value: Appearance; label: string; icon: React.ReactNode }> = [
  { value: "light", label: "Light", icon: <FiSun size={14} aria-hidden="true" /> },
  { value: "dark", label: "Dark", icon: <FiMoon size={14} aria-hidden="true" /> },
  { value: "system", label: "System", icon: <FiMonitor size={14} aria-hidden="true" /> },
];
const sliderTrack = "relative grid grid-cols-3 rounded border border-line-strong bg-surface-subtle p-0.5";
const sliderOption = "relative flex cursor-pointer select-none items-center justify-center gap-1.5 rounded px-2 py-1.5 text-meta font-semibold outline-none transition-colors motion-reduce:transition-none";

/** The filled part that slides under the chosen option. */
function SliderThumb({ value }: { value: Appearance }) {
  const position = APPEARANCES.findIndex((option) => option.value === value);
  return (
    <span aria-hidden="true" style={{ width: "calc((100% - 4px) / 3)", transform: `translateX(${position * 100}%)` }}
      className="absolute inset-y-0.5 left-0.5 rounded bg-brand transition-transform duration-200 motion-reduce:transition-none" />
  );
}

/** The same slider as the account menu, for use on a page. */
export function AppearanceSlider({ labelledBy }: { labelledBy: string }) {
  const [appearance, setAppearance] = useAppearance();
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className={cx(sliderTrack, "max-w-sm")}>
      <SliderThumb value={appearance} />
      {APPEARANCES.map(({ value, label, icon }) => (
        <label key={value} className={cx(sliderOption, "focus-within:ring-2 focus-within:ring-inset focus-within:ring-focus", appearance === value ? "text-brand-on" : "text-muted hover:text-ink")}>
          <input type="radio" name="appearance" value={value} checked={appearance === value} onChange={() => setAppearance(value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          {icon}{label}
        </label>
      ))}
    </div>
  );
}

const item = "flex cursor-pointer select-none items-center gap-2 rounded px-3 py-2 text-table text-ink outline-none data-[highlighted]:bg-surface-subtle";
const heading = "px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide";
const divider = "my-1 h-px bg-line";

export function AccountMenu({ session, projectKey, fixtureUsers }: {
  session: SessionContext;
  projectKey?: string;
  fixtureUsers: Array<User & { label: string }>;
}) {
  const submit = useSubmit();
  const { workspaceKey = session.workspace.key } = useParams();
  const [appearance, setAppearance] = useAppearance();
  const { user } = session;
  const projectRole = projectKey ? session.effectiveRoleForProject[projectKey] : undefined;

  return (
    // Not modal, so search, Reggie and notifications stay usable.
    <Menu.Root modal={false}>
      <Menu.Trigger
        aria-label={`Account menu for ${user.name}`}
        className="flex items-center gap-2 rounded-full border border-line bg-surface p-1 hover:bg-surface-subtle data-[state=open]:border-brand md:pr-2.5"
      >
        <MemberAvatar initials={user.initials} name={user.name} color={user.avatarColor} src={user.avatarUrl} size="sm" />
        <span className="hidden max-w-[8rem] truncate text-meta font-medium text-ink md:inline">{user.name.split(" ")[0]}</span>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={8} collisionPadding={8} loop
          className="z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] w-72 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-lg border border-line bg-surface p-1.5 shadow-popover">
          <div className="px-3 pb-2 pt-1.5">
            <div className="truncate text-table font-semibold text-ink">{user.name}</div>
            <div className="truncate text-meta text-muted">{user.email}</div>
            <div className="mt-1.5 flex items-center gap-2">
              <RolePill role={session.workspaceRole} />
              {projectRole ? <span className="text-meta text-muted">{projectKey}: {projectRole}</span> : null}
            </div>
          </div>
          <Menu.Separator className={divider} />
          <Menu.Item asChild className={item}>
            <Link to={profilePath(workspaceKey, user.id)}><FiUser size={15} aria-hidden="true" /> View profile</Link>
          </Menu.Item>
          <Menu.Item asChild className={item}>
            <Link to={`/w/${workspaceKey}/preferences`}><FiSliders size={15} aria-hidden="true" /> Personal settings</Link>
          </Menu.Item>
          <Menu.Separator className={divider} />
          <Menu.Label className={cx(heading, "text-muted")}>Appearance</Menu.Label>
          <Menu.RadioGroup value={appearance} onValueChange={(value) => setAppearance(value as Appearance)}
            onKeyDown={(event) => {
              // The menu only handles up and down, but this row runs sideways.
              const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
              if (!step) return;
              const options = [...event.currentTarget.querySelectorAll<HTMLElement>("[role=menuitemradio]")];
              options[options.indexOf(document.activeElement as HTMLElement) + step]?.focus();
            }}
            className={cx(sliderTrack, "mx-3 mb-1.5")}>
            <SliderThumb value={appearance} />
            {APPEARANCES.map(({ value, label, icon }) => (
              // Stays open, so the choice can be compared.
              <Menu.RadioItem key={value} value={value} onSelect={(event) => event.preventDefault()}
                className={cx(sliderOption, "data-[highlighted]:ring-2 data-[highlighted]:ring-inset data-[highlighted]:ring-focus", appearance === value ? "text-brand-on" : "text-muted")}>
                {icon}{label}
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
          {session.mode === "fixture" ? (
            <>
              <Menu.Separator className={divider} />
              <Menu.Label className={cx(heading, "text-caution")}>Development only · demo data</Menu.Label>
              {fixtureUsers.map((person) => (
                <Menu.Item key={person.id} onSelect={() => submit({ userId: person.id }, { method: "post", action: "/action/switch-role" })}
                  className={cx(item, person.id === user.id && "bg-brand-tint")}>
                  <MemberAvatar initials={person.initials} name={person.name} color={person.avatarColor} src={person.avatarUrl} size="xs" />
                  <span className="min-w-0">
                    <span className="block truncate text-meta font-semibold">{person.name}</span>
                    <span className="block truncate text-[11px] text-muted">{person.label}</span>
                  </span>
                </Menu.Item>
              ))}
              <Menu.Item onSelect={() => submit(null, { method: "post", action: "/action/reset-demo" })} className={item}>
                <FiRefreshCw size={15} aria-hidden="true" /> Reset demo data
              </Menu.Item>
            </>
          ) : null}
          <Menu.Separator className={divider} />
          <Menu.Item onSelect={() => submit(null, { method: "post", action: "/action/logout" })}
            className={cx(item, "!text-danger data-[highlighted]:bg-danger-bg")}>
            <FiLogOut size={15} aria-hidden="true" /> Sign out
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
