import React, { useEffect, useRef, useState } from "react";
import { Form, Link, NavLink, useFetcher, useLocation, useNavigate, useParams } from "@remix-run/react";
import cx from "classix";
import {
  FiBell,
  FiCheckSquare,
  FiChevronLeft,
  FiChevronRight,
  FiFolder,
  FiLogOut,
  FiMenu,
  FiMessageSquare,
  FiMoon,
  FiPlus,
  FiRefreshCw,
  FiSearch,
  FiSettings,
  FiSun,
  FiX,
} from "react-icons/fi";
import type {
  Notification,
  Project,
  SearchResult,
  SessionContext,
  User,
} from "@shared/contracts";
import { Preference, Theme, useTheme } from "@app/store/theme.store";
import { MemberAvatar, RolePill, StatusBadge, TypeIcon } from "./primitives";
import { CreateIssueModal } from "./create-issue-modal";
import { ReggiePanel } from "./reggie-panel";
import { useProjectDraft } from "./project-draft";

export interface AppShellProps {
  session: SessionContext;
  projects: Project[];
  notifications: Notification[];
  fixtureUsers: Array<User & { label: string }>;
  children: React.ReactNode;
}

export function AppShell({
  session,
  projects,
  notifications,
  fixtureUsers,
  children,
}: AppShellProps) {
  const { workspaceKey, projectKey, issueKey } = useParams();
  const { pathname } = useLocation();
  const wsKey = workspaceKey || session.workspace.key;
  const newProject = pathname.replace(/\/$/, "").endsWith("/new-project");
  const projectDraft = useProjectDraft();
  const canCreateProject = session.workspaceRole === "ADMIN" || Object.values(session.projectRoles).includes("LEAD");
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();

  const [railCollapsed, setRailCollapsed] = useState(false);
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [reggieOpen, setReggieOpen] = useState(false);
  const handoffKey = projectDraft.completed?.key;
  const isReggieOpen = newProject ? projectDraft.sidebarOpen && projectDraft.view !== "chat" : reggieOpen;

  const [searchQuery, setSearchQuery] = useState("");
  const searchFetcher = useFetcher<SearchResult>();
  const notifFetcher = useFetcher();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const reggieTriggerRef = useRef<HTMLButtonElement>(null);

  const unreadCount = notifications.filter((n) => !n.readAt).length;
  const activeProjects = projects.filter((p) => p.active && !p.archivedAt);
  const currentProject = projects.find(
    (p) => p.key.toUpperCase() === (projectKey ?? "").toUpperCase()
  );

  useEffect(() => {
    if (handoffKey && handoffKey === projectKey) setReggieOpen(true);
  }, [handoffKey, projectKey]);

  // Keyboard shortcut Ctrl+K / Cmd+K for Command Search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
        setMobileRailOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    setTimeout(() => searchInputRef.current?.focus(), 20);
    searchFetcher.load(
      `/w/${wsKey}/search?q=${encodeURIComponent(searchQuery)}`
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchOpen, searchQuery, wsKey]);

  const railNav = (
    <div className="flex h-full flex-col justify-between bg-rail text-rail-fg">
      <div>
        <div
          className={cx(
            "flex items-center justify-between border-b border-rail-border p-4",
            railCollapsed && "lg:flex-col lg:gap-2 lg:px-2"
          )}
        >
          <Link
            to={`/w/${wsKey}/projects`}
            className="flex items-center gap-2.5 overflow-hidden"
            onClick={() => setMobileRailOpen(false)}
          >
            <img
              src="/images/regista.svg"
              width={32}
              height={32}
              alt="Regista"
              className="shrink-0 rounded"
            />
            {!railCollapsed ? (
              <div className="truncate">
                <div className="text-body font-semibold tracking-tight text-rail-fg">
                  Regista
                </div>
                <div className="truncate text-meta text-rail-muted">
                  {session.workspace.name}
                </div>
              </div>
            ) : null}
          </Link>
          <button
            type="button"
            onClick={() => setRailCollapsed((v) => !v)}
            aria-label={railCollapsed ? "Expand workspace rail" : "Collapse workspace rail"}
            className="hidden rounded p-1 text-rail-muted hover:bg-rail-active hover:text-rail-fg lg:inline-flex"
          >
            {railCollapsed ? <FiChevronRight size={16} /> : <FiChevronLeft size={16} />}
          </button>
          <button
            type="button"
            onClick={() => setMobileRailOpen(false)}
            aria-label="Close navigation drawer"
            className="rounded p-1 text-rail-muted hover:bg-rail-active hover:text-rail-fg lg:hidden"
          >
            <FiX size={18} />
          </button>
        </div>

        <nav aria-label="Workspace navigation" className="space-y-1 p-3">
          <RailNavLink
            to={`/w/${wsKey}/my-work`}
            icon={<FiCheckSquare size={17} aria-hidden="true" />}
            label="My Work"
            collapsed={railCollapsed}
            onClick={() => setMobileRailOpen(false)}
          />
          <RailNavLink
            to={`/w/${wsKey}/projects`}
            icon={<FiFolder size={17} aria-hidden="true" />}
            label="Projects"
            collapsed={railCollapsed}
            onClick={() => setMobileRailOpen(false)}
          />
          {canCreateProject ? (
            <RailNavLink
              to={`/w/${wsKey}/new-project`}
              icon={<FiPlus size={17} aria-hidden="true" />}
              label="New project"
              collapsed={railCollapsed}
              onClick={() => setMobileRailOpen(false)}
            />
          ) : null}
          {session.workspaceRole === "ADMIN" ? (
            <RailNavLink
              to={`/w/${wsKey}/settings`}
              icon={<FiSettings size={17} aria-hidden="true" />}
              label="Workspace Settings"
              collapsed={railCollapsed}
              onClick={() => setMobileRailOpen(false)}
            />
          ) : null}
        </nav>

        {!railCollapsed && activeProjects.length > 0 ? (
          <div className="mt-4 border-t border-rail-border px-3 pt-4">
            <div className="px-2 text-[11px] font-semibold uppercase tracking-wider text-rail-muted">
              Active Projects
            </div>
            <div className="mt-2 space-y-1">
              {activeProjects.map((proj) => {
                const isSelected =
                  proj.key.toUpperCase() === (projectKey ?? "").toUpperCase();
                return (
                  <Link
                    key={proj.id}
                    to={`/w/${wsKey}/p/${proj.key}/overview`}
                    onClick={() => setMobileRailOpen(false)}
                    className={cx(
                      "flex items-center gap-2 rounded px-2.5 py-1.5 text-table transition-colors",
                      isSelected
                        ? "bg-rail-active font-semibold text-rail-fg"
                        : "text-rail-muted hover:bg-rail-active/60 hover:text-rail-fg"
                    )}
                  >
                    <span className="rounded bg-rail-border px-1.5 py-0.5 font-mono text-[11px] text-rail-fg">
                      {proj.key}
                    </span>
                    <span className="truncate">{proj.name}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      <div className="border-t border-rail-border p-3">
        {session.mode === "fixture" && !railCollapsed ? (
          <div className="mb-2.5 rounded border border-rail-border bg-rail-active/70 px-2.5 py-2 text-meta text-rail-muted">
            <div className="flex items-center justify-between font-semibold text-rail-fg">
              <span>Demo fixture mode</span>
              <Form method="post" action="/action/reset-demo">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 text-[11px] text-rail-muted hover:text-rail-fg"
                  title="Reset demo fixture data"
                >
                  <FiRefreshCw size={11} />
                  Reset
                </button>
              </Form>
            </div>
            <p className="mt-0.5 text-[11px]">
              Canonical in-memory store · G1 UI review
            </p>
          </div>
        ) : null}
        <div className="flex items-center gap-2.5 px-1">
          <MemberAvatar
            initials={session.user.initials}
            name={session.user.name}
            color={session.user.avatarColor}
            size="sm"
          />
          {!railCollapsed ? (
            <div className="min-w-0 flex-1">
              <div className="truncate text-table font-medium text-rail-fg">
                {session.user.name}
              </div>
              <div className="truncate text-[11px] text-rail-muted">
                {session.workspaceRole}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-full w-full overflow-hidden bg-canvas text-ink">
      {/* Desktop persistent left rail (224px expanded / 64px collapsed) */}
      <aside
        className={cx(
          "hidden h-full shrink-0 transition-[width] duration-150 lg:block",
          railCollapsed ? "w-16" : "w-56"
        )}
      >
        {railNav}
      </aside>

      {/* Mobile rail drawer */}
      {mobileRailOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="h-full w-64 shadow-dialog">{railNav}</div>
          <button
            type="button"
            aria-label="Close navigation overlay"
            className="flex-1 bg-background-interaction"
            onClick={() => setMobileRailOpen(false)}
          />
        </div>
      ) : null}

      {/* Main canvas */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Global Top Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-3 sm:px-5 lg:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileRailOpen(true)}
              aria-label="Open workspace navigation"
              className="inline-flex rounded p-2 text-muted hover:bg-surface-subtle hover:text-ink lg:hidden"
            >
              <FiMenu size={18} />
            </button>

            {/* Project switcher */}
            <label htmlFor="global-project-switcher" className="sr-only">
              Switch project
            </label>
            <select
              id="global-project-switcher"
              value={currentProject?.key ?? ""}
              onChange={(e) => {
                if (e.target.value) {
                  navigate(`/w/${wsKey}/p/${e.target.value}/overview`);
                }
              }}
              className="hidden max-w-[200px] truncate rounded border border-line-strong bg-surface px-2.5 py-1.5 text-table font-medium text-ink sm:block"
            >
              <option value="" disabled>
                Jump to project...
              </option>
              {activeProjects.map((p) => (
                <option key={p.id} value={p.key}>
                  {p.key} — {p.name}
                </option>
              ))}
            </select>

            {/* Command Search trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex min-w-0 flex-1 max-w-md items-center justify-between gap-2 rounded border border-line bg-surface-subtle px-3 py-1.5 text-left text-table text-muted hover:border-line-strong hover:text-ink"
              aria-label="Search workspace issues and projects"
            >
              <span className="flex items-center gap-2 truncate">
                <FiSearch size={14} aria-hidden="true" />
                <span className="truncate">Search issues, keys, or projects...</span>
              </span>
              <kbd className="hidden rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[11px] text-muted md:inline">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {(!newProject || projectDraft.view !== "chat") && <button
              ref={reggieTriggerRef}
              type="button"
              onClick={() => newProject ? projectDraft.setSidebarOpen(!isReggieOpen) : setReggieOpen(!isReggieOpen)}
              aria-label="Reggie"
              aria-expanded={isReggieOpen}
              className="inline-flex items-center gap-1.5 rounded border border-line px-2.5 py-1.5 text-table font-medium text-brand hover:bg-brand-tint"
            >
              <FiMessageSquare size={15} aria-hidden="true" />
              <span className="hidden sm:inline">Reggie</span>
            </button>}

            {/* Primary New Issue button */}
            {activeProjects.length > 0 ? (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 rounded bg-brand px-3 py-1.5 text-table font-semibold text-brand-on hover:bg-brand-hover"
              >
                <FiPlus size={15} aria-hidden="true" />
                <span className="hidden sm:inline">New issue</span>
              </button>
            ) : null}

            {/* Theme toggle (Light / Dark) */}
            <button
              type="button"
              onClick={() =>
                setTheme(
                  theme === Theme.DARK ? Theme.LIGHT : Theme.DARK,
                  Preference.SELECTED
                )
              }
              aria-label={`Switch to ${theme === Theme.DARK ? "light" : "dark"} theme`}
              className="rounded p-2 text-muted hover:bg-surface-subtle hover:text-ink"
              title="Toggle light / dark theme"
            >
              {theme === Theme.DARK ? <FiSun size={17} /> : <FiMoon size={17} />}
            </button>

            {/* Notifications popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                aria-label={`Notifications (${unreadCount} unread)`}
                className="relative rounded p-2 text-muted hover:bg-surface-subtle hover:text-ink"
              >
                <FiBell size={17} />
                {unreadCount > 0 ? (
                  <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-danger px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                    {unreadCount}
                  </span>
                ) : null}
              </button>

              {notifOpen ? (
                <div className="absolute right-0 mt-2 w-80 rounded-lg border border-line bg-surface shadow-popover z-40">
                  <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
                    <span className="text-table font-semibold text-ink">
                      Notifications
                    </span>
                    <span className="text-meta text-muted tabular-nums">
                      {unreadCount} unread
                    </span>
                  </div>
                  <div className="max-h-80 divide-y divide-line overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-6 text-center text-meta text-muted">
                        No notifications yet.
                      </p>
                    ) : (
                      notifications.map((ntf) => (
                        <button
                          key={ntf.id}
                          type="button"
                          onClick={() => {
                            if (!ntf.readAt) {
                              notifFetcher.submit(
                                { notificationId: ntf.id },
                                {
                                  method: "post",
                                  action: `/w/${wsKey}/notifications`,
                                }
                              );
                            }
                            setNotifOpen(false);
                            navigate(ntf.targetUrl);
                          }}
                          className={cx(
                            "block w-full px-4 py-3 text-left hover:bg-surface-subtle",
                            !ntf.readAt && "bg-brand-tint/40"
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-table font-semibold text-ink">
                              {ntf.title}
                            </span>
                            {!ntf.readAt ? (
                              <span
                                className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand"
                                aria-label="Unread"
                              />
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-meta text-muted">{ntf.body}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Profile & Dev Fixture Role Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                aria-label="User profile and role switcher"
                className="flex items-center gap-2 rounded-full border border-line bg-surface p-1 pr-2.5 hover:bg-surface-subtle"
              >
                <MemberAvatar
                  initials={session.user.initials}
                  name={session.user.name}
                  color={session.user.avatarColor}
                  size="sm"
                />
                <span className="hidden text-meta font-medium text-ink md:inline">
                  {session.user.name.split(" ")[0]}
                </span>
              </button>

              {profileOpen ? (
                <div className="absolute right-0 mt-2 w-72 rounded-lg border border-line bg-surface shadow-popover z-40">
                  <div className="border-b border-line px-4 py-3">
                    <div className="text-table font-semibold text-ink">
                      {session.user.name}
                    </div>
                    <div className="text-meta text-muted">{session.user.email}</div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <RolePill role={session.workspaceRole} />
                      {currentProject &&
                      session.effectiveRoleForProject[currentProject.key] ? (
                        <span className="text-meta text-muted">
                          {currentProject.key}:{" "}
                          {session.effectiveRoleForProject[currentProject.key]}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {session.mode === "fixture" ? (
                    <div className="border-b border-line px-4 py-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-caution">
                        Dev-only role switcher
                      </div>
                      <div className="mt-2 space-y-1">
                        {fixtureUsers.map((fu) => (
                          <Form
                            key={fu.id}
                            method="post"
                            action="/action/switch-role"
                            onSubmit={() => setProfileOpen(false)}
                          >
                            <input type="hidden" name="userId" value={fu.id} />
                            <button
                              type="submit"
                              className={cx(
                                "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-meta hover:bg-surface-subtle",
                                fu.id === session.user.id &&
                                  "bg-brand-tint font-semibold text-brand"
                              )}
                            >
                              <MemberAvatar
                                initials={fu.initials}
                                name={fu.name}
                                color={fu.avatarColor}
                                size="xs"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-ink">{fu.name}</div>
                                <div className="truncate text-[11px] text-muted">
                                  {fu.label}
                                </div>
                              </div>
                            </button>
                          </Form>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div className="p-2">
                    <Form method="post" action="/action/logout">
                      <button
                        type="submit"
                        className="flex w-full items-center gap-2 rounded px-3 py-2 text-table text-danger hover:bg-danger-bg"
                      >
                        <FiLogOut size={15} />
                        Sign out
                      </button>
                    </Form>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        {/* Scrollable page canvas */}
        <div className="flex min-h-0 flex-1">
          <main className="min-w-0 flex-1 overflow-y-auto">{children}</main>
          <ReggiePanel
            key={JSON.stringify([session.user.id, wsKey, projectKey, newProject])}
            open={isReggieOpen}
            onClose={() => newProject ? projectDraft.setSidebarOpen(false) : setReggieOpen(false)}
            triggerRef={reggieTriggerRef}
            workspace={wsKey}
            project={currentProject}
            issue={issueKey}
            newProject={newProject}
            canCreateProject={canCreateProject}
          />
        </div>
      </div>

      {/* Command Search Palette */}
      {searchOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-background-interaction px-4 pt-20"
          role="dialog"
          aria-modal="true"
          aria-label="Global workspace search"
        >
          <div className="w-full max-w-xl overflow-hidden rounded-xl border border-line bg-surface shadow-dialog">
            <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
              <FiSearch size={17} className="text-muted" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search authorized projects, issue keys (REG-4), or titles..."
                className="flex-1 bg-transparent text-body text-ink outline-none placeholder:text-muted"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="rounded border border-line px-1.5 py-0.5 font-mono text-[11px] text-muted hover:text-ink"
              >
                Esc
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto p-3">
              {searchFetcher.data ? (
                <div className="space-y-4">
                  {searchFetcher.data.projects.length > 0 ? (
                    <div>
                      <div className="px-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
                        Projects
                      </div>
                      <div className="mt-1 space-y-1">
                        {searchFetcher.data.projects.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              navigate(`/w/${wsKey}/p/${p.key}/overview`);
                            }}
                            className="flex w-full items-center justify-between rounded px-2.5 py-2 text-left hover:bg-surface-subtle"
                          >
                            <span className="flex items-center gap-2">
                              <span className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-meta font-semibold text-ink">
                                {p.key}
                              </span>
                              <span className="text-body font-medium text-ink">
                                {p.name}
                              </span>
                            </span>
                            {!p.active ? (
                              <span className="text-meta text-muted">Archived</span>
                            ) : null}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div>
                    <div className="px-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
                      Work items
                    </div>
                    {searchFetcher.data.issues.length === 0 ? (
                      <p className="px-2.5 py-4 text-meta text-muted">
                        No matching issues in your authorized projects.
                      </p>
                    ) : (
                      <div className="mt-1 space-y-1">
                        {searchFetcher.data.issues.map((issue) => (
                          <button
                            key={issue.id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              navigate(
                                `/w/${wsKey}/p/${issue.projectKey}/issues/${issue.key}`
                              );
                            }}
                            className="flex w-full items-center justify-between gap-3 rounded px-2.5 py-2 text-left hover:bg-surface-subtle"
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <TypeIcon type={issue.type} />
                              <span className="font-mono text-meta text-muted">
                                {issue.key}
                              </span>
                              <span className="truncate text-body text-ink">
                                {issue.title}
                              </span>
                            </span>
                            <StatusBadge status={issue.status} />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <p className="px-2.5 py-4 text-meta text-muted">Searching...</p>
              )}
            </div>
          </div>
        </div>
      ) : null}

      <CreateIssueModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        workspaceKey={wsKey}
        projects={projects}
        defaultProjectKey={currentProject?.active ? currentProject.key : undefined}
      />
    </div>
  );
}

function RailNavLink({
  to,
  icon,
  label,
  collapsed,
  onClick,
}: {
  to: string;
  icon: React.ReactNode;
  label: string;
  collapsed: boolean;
  onClick?: () => void;
}) {
  return (
    <NavLink
      to={to}
      onClick={onClick}
      className={({ isActive }) =>
        cx(
          "flex items-center gap-3 rounded px-2.5 py-2 text-table font-medium transition-colors",
          isActive
            ? "bg-rail-active text-rail-fg"
            : "text-rail-muted hover:bg-rail-active/60 hover:text-rail-fg",
          collapsed && "justify-center px-0"
        )
      }
      title={collapsed ? label : undefined}
    >
      {icon}
      {!collapsed ? <span className="truncate">{label}</span> : null}
    </NavLink>
  );
}
