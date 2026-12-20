import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, useFetcher, useLocation, useNavigate, useNavigation, useParams } from "@remix-run/react";
import * as Dialog from "@radix-ui/react-dialog";
import * as Select from "@radix-ui/react-select";
import cx from "classix";
import {
  FiBell,
  FiCheckSquare,
  FiCommand,
  FiCheck,
  FiChevronDown,
  FiChevronLeft,
  FiChevronRight,
  FiFolder,
  FiMenu,
  FiMessageSquare,
  FiPlus,
  FiSearch,
  FiSettings,
  FiUserPlus,
  FiUsers,
  FiX,
} from "react-icons/fi";
import type {
  Notification,
  Project,
  SearchResult,
  SessionContext,
  User,
} from "@shared/contracts";
import { pageInfo } from "@app/lib/page-info";
import { useReturnPosition } from "@app/lib/return-position";
import { workspaceHome } from "@app/lib/workspace-home";
import { AccountMenu } from "./account-menu";
import { StatusBadge, TypeIcon } from "./primitives";
import { CreateIssueModal } from "./create-issue-modal";
import { RouteSkeleton, SearchResultsSkeleton } from "./page-skeletons";
import { ReggiePanel } from "./reggie-panel";
import { ShortcutsDialog } from "./shortcuts-dialog";
import { useDelayedLoading } from "./skeleton";

const projectKeyPill = "shrink-0 rounded bg-brand px-1.5 py-0.5 text-meta font-semibold text-brand-on tabular-nums";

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
  const { workspaceKey, projectKey } = useParams();
  const wsKey = workspaceKey || session.workspace.key;
  const canCreateProject = session.workspaceRole === "ADMIN" || Object.values(session.projectRoles).includes("LEAD");
  const navigate = useNavigate();
  const location = useLocation();
  const navigation = useNavigation();

  const [railCollapsed, setRailCollapsed] = useState(false);
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [reggieOpen, setReggieOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const searchFetcher = useFetcher<SearchResult>();
  const notifFetcher = useFetcher();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const reggieTriggerRef = useRef<HTMLButtonElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  useReturnPosition(mainRef);
  const shortcutsTrigger = useRef<HTMLButtonElement | null>(null);

  const unreadCount = notifications.filter((n) => !n.readAt).length;
  const activeProjects = projects.filter((p) => p.active && !p.archivedAt);
  const currentProject = projects.find(
    (p) => p.key.toUpperCase() === (projectKey ?? "").toUpperCase()
  );
  const isWorkspaceSettings = location.pathname.replace(/\/$/, "") === `/w/${wsKey}/settings`;
  const selectedProject = currentProject?.active && !currentProject.archivedAt ? currentProject : undefined;

  const nextPath =
    navigation.state === "loading" ? navigation.location?.pathname ?? null : null;
  const currentInfo = pageInfo(location.pathname);
  const nextInfo = nextPath ? pageInfo(nextPath) : null;
  const isSameProject = Boolean(
    currentInfo.projectKey &&
      nextInfo?.projectKey &&
      currentInfo.projectKey === nextInfo.projectKey
  );
  const showShellSkeleton = useDelayedLoading(
    Boolean(nextPath && nextPath !== location.pathname && !isSameProject),
    120
  );
  const isSearchRefreshing = useDelayedLoading(
    searchOpen && searchFetcher.state === "loading" && Boolean(searchFetcher.data),
    150
  );
  const showSearchSkeleton =
    !searchFetcher.data || isSearchRefreshing;

  // Keyboard shortcut Ctrl+K / Cmd+K for Command Search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setNotifOpen(false);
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

  const isAdmin = session.workspaceRole === "ADMIN";

  // The mobile drawer is always expanded, whatever the desktop rail does.
  const renderRail = (collapsed: boolean, inDrawer: boolean) => {
    const close = () => setMobileRailOpen(false);
    return (
      <div data-regista-rail="" className="flex h-full flex-col bg-rail text-rail-fg">
        <div className={cx("flex shrink-0 items-center justify-between border-b border-rail-border p-4", collapsed && "flex-col gap-2 px-2")}>
          <Link to={workspaceHome(wsKey)} aria-label={`Regista, ${session.workspace.name}: My Work`} className="flex min-w-0 items-center gap-2.5" onClick={close}>
            <img src="/images/regista.svg" width={32} height={32} alt="" className="shrink-0 rounded" />
            {!collapsed ? (
              <span className="min-w-0">
                <span className="block text-body font-semibold tracking-tight text-rail-fg">Regista</span>
                <span className="block truncate text-meta text-rail-muted">{session.workspace.name}</span>
              </span>
            ) : null}
          </Link>
          {inDrawer ? (
            <button type="button" onClick={close} aria-label="Close navigation" className="rounded p-1 text-rail-muted hover:bg-rail-active hover:text-rail-fg">
              <FiX size={18} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setRailCollapsed((value) => !value)}
              aria-label={collapsed ? "Expand workspace rail" : "Collapse workspace rail"}
              aria-expanded={!collapsed}
              className="rounded p-1 text-rail-muted hover:bg-rail-active hover:text-rail-fg"
            >
              {collapsed ? <FiChevronRight size={16} /> : <FiChevronLeft size={16} />}
            </button>
          )}
        </div>

        <nav aria-label="Workspace" className="shrink-0 space-y-1 p-3">
          <RailLink to={`/w/${wsKey}/my-work`} icon={<FiCheckSquare size={17} />} label="My Work" collapsed={collapsed} onClick={close} />
          <RailLink to={`/w/${wsKey}/projects`} icon={<FiFolder size={17} />} label="Projects" collapsed={collapsed} onClick={close} />
          <RailLink to={`/w/${wsKey}/people`} icon={<FiUsers size={17} />} label="People" collapsed={collapsed} onClick={close} />
          {canCreateProject ? (
            <RailLink to={`/w/${wsKey}/new-project`} icon={<FiPlus size={17} />} label="New project" collapsed={collapsed} onClick={close} />
          ) : null}
        </nav>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {!collapsed && activeProjects.length > 0 ? (
            <nav aria-label="Active projects" className="border-t border-rail-border px-3 py-4">
              <div className="px-2 text-[11px] font-semibold uppercase tracking-wider text-rail-muted">Active Projects</div>
              <div className="mt-2 space-y-1">
                {activeProjects.map((proj) => (
                  <Link
                    key={proj.id}
                    to={`/w/${wsKey}/p/${proj.key}/overview`}
                    onClick={close}
                    title={proj.name}
                    aria-current={proj.id === currentProject?.id ? "true" : undefined}
                    className={cx(
                      "block truncate rounded px-2.5 py-1.5 text-table font-bold transition-colors",
                      proj.id === currentProject?.id ? "bg-rail-active text-rail-fg" : "text-rail-muted hover:bg-rail-active/60 hover:text-rail-fg"
                    )}
                  >
                    {proj.name}
                  </Link>
                ))}
              </div>
            </nav>
          ) : null}
        </div>

        <div className="shrink-0 space-y-1 border-t border-rail-border p-3">
          {isAdmin ? (
            <>
              <RailLink to={`/w/${wsKey}/settings`} icon={<FiSettings size={17} />} label="Workspace settings" collapsed={collapsed} onClick={close} />
              <RailLink to={`/w/${wsKey}/settings#invite`} icon={<FiUserPlus size={17} />} label="Invite teammates" collapsed={collapsed} onClick={close} shortcut />
            </>
          ) : null}
          <button
            type="button"
            onClick={(event) => {
              shortcutsTrigger.current = inDrawer ? menuButtonRef.current : event.currentTarget;
              close();
              setShortcutsOpen(true);
            }}
            aria-label="Keyboard shortcuts"
            className={cx(railItem, "w-full text-rail-muted hover:bg-rail-active/60 hover:text-rail-fg", collapsed && "justify-center px-0")}
          >
            <FiCommand size={17} aria-hidden="true" className="shrink-0" />
            <RailLabel text="Keyboard shortcuts" collapsed={collapsed} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="relative flex h-full w-full overflow-hidden bg-canvas text-ink">
      {/* Desktop persistent left rail (224px expanded / 64px collapsed) */}
      <aside
        className={cx(
          "hidden h-full shrink-0 transition-[width] duration-150 lg:block",
          railCollapsed ? "w-16" : "w-56"
        )}
      >
        {renderRail(railCollapsed, false)}
      </aside>

      {/* Mobile rail drawer */}
      <Dialog.Root open={mobileRailOpen} onOpenChange={setMobileRailOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-background-interaction lg:hidden" />
          <Dialog.Content
            aria-describedby={undefined}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (!shortcutsOpen) menuButtonRef.current?.focus();
            }}
            className="fixed inset-y-0 left-0 z-50 w-64 max-w-[85vw] shadow-dialog lg:hidden"
          >
            <Dialog.Title className="sr-only">Workspace navigation</Dialog.Title>
            {renderRail(false, true)}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Main canvas */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Global Top Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-3 sm:px-5 lg:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMobileRailOpen(true)}
              aria-label="Open workspace navigation"
              className="inline-flex rounded p-2 text-muted hover:bg-surface-subtle hover:text-ink lg:hidden"
            >
              <FiMenu size={18} />
            </button>

            {/* Project switcher: workspace settings aren't about a project */}
            {!isWorkspaceSettings && <Select.Root
              value={selectedProject?.key ?? ""}
              onValueChange={(key) => navigate(`/w/${wsKey}/p/${key}/overview`)}
              disabled={activeProjects.length === 0}
            >
              <Select.Trigger
                aria-label="Switch project"
                className="hidden min-w-0 max-w-[200px] items-center gap-2 rounded border border-line-strong bg-surface px-2.5 py-1.5 text-table font-medium text-ink disabled:opacity-50 sm:flex"
              >
                <span className="min-w-0">
                  <Select.Value placeholder="Jump to project...">
                    {selectedProject ? <span className="flex items-center gap-2">
                      <span className={projectKeyPill}>{selectedProject.key}</span>
                      <span className="truncate">{selectedProject.name}</span>
                    </span> : "Jump to project..."}
                  </Select.Value>
                </span>
                <Select.Icon asChild><FiChevronDown className="shrink-0 text-muted" aria-hidden="true" /></Select.Icon>
              </Select.Trigger>
              <Select.Portal>
                <Select.Content position="popper" align="start" sideOffset={6}
                  className="z-50 min-w-[var(--radix-select-trigger-width)] max-w-xs rounded-lg border border-line bg-surface shadow-dialog">
                  <Select.Viewport className="max-h-[min(18rem,var(--radix-select-content-available-height))] p-1">
                    {activeProjects.map((project) => (
                      <Select.Item key={project.id} value={project.key} textValue={project.key}
                        className="flex cursor-pointer select-none items-center justify-between gap-3 rounded px-2 py-2 text-table text-ink outline-none data-[highlighted]:bg-surface-subtle data-[state=checked]:font-semibold">
                        {/* ItemText ignores className, so the layout lives on the spans around it */}
                        <span className="min-w-0 flex-1">
                          <Select.ItemText>
                            <span className="flex items-center gap-3">
                              <span className="flex min-w-[3rem] shrink-0">
                                <span className={projectKeyPill}>{project.key}</span>
                              </span>
                              <span className="truncate">{project.name}</span>
                            </span>
                          </Select.ItemText>
                        </span>
                        <span className="flex w-4 shrink-0 justify-end text-brand">
                          <Select.ItemIndicator>
                            <FiCheck size={16} aria-hidden="true" />
                          </Select.ItemIndicator>
                        </span>
                      </Select.Item>
                    ))}
                  </Select.Viewport>
                </Select.Content>
              </Select.Portal>
            </Select.Root>}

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
              <kbd className="hidden whitespace-nowrap rounded border border-line bg-surface px-1.5 py-0.5 font-sans text-[11px] font-medium text-muted xl:inline">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              ref={reggieTriggerRef}
              type="button"
              onClick={() => setReggieOpen(!reggieOpen)}
              aria-label="Reggie"
              aria-expanded={reggieOpen}
              className={cx(
                "inline-flex items-center gap-1.5 rounded border border-brand px-3 py-1.5 text-table font-semibold",
                reggieOpen ? "bg-brand text-brand-on hover:bg-brand-hover" : "bg-brand-tint text-brand hover:bg-brand hover:text-brand-on"
              )}
            >
              <FiMessageSquare size={15} aria-hidden="true" />
              <span className="hidden sm:inline">Reggie</span>
            </button>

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

            {/* Notifications popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                }}
                aria-label={`Notifications (${unreadCount} unread)`}
                className="relative rounded p-2 text-muted hover:bg-surface-subtle hover:text-ink"
              >
                <FiBell size={17} />
                {unreadCount > 0 ? (
                  <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-danger px-1 font-sans text-[10px] font-bold text-danger-on tabular-nums">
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

            <AccountMenu session={session} projectKey={currentProject?.key} fixtureUsers={fixtureUsers} />
          </div>
        </header>

        {/* Scrollable page canvas */}
        <div className="flex min-h-0 flex-1">
          <main ref={mainRef} className="relative min-w-0 flex-1 overflow-y-auto">
            {showShellSkeleton && nextPath ? (
              <RouteSkeleton
                pathname={nextPath}
                includeMasthead={Boolean(nextInfo?.projectKey)}
              />
            ) : (
              children
            )}
          </main>
          <ReggiePanel
            key={JSON.stringify([session.user.id, wsKey])}
            open={reggieOpen}
            onClose={() => setReggieOpen(false)}
            triggerRef={reggieTriggerRef}
            workspace={wsKey}
            userId={session.user.id}
            live={session.mode === "http"}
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
                className="rounded border border-line px-1.5 py-0.5 font-sans text-[11px] font-medium text-muted hover:text-ink"
              >
                Esc
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto p-3">
              {showSearchSkeleton ? (
                <SearchResultsSkeleton />
              ) : searchFetcher.data ? (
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
                              <span className="rounded bg-surface-subtle px-1.5 py-0.5 font-sans text-meta font-semibold tabular-nums text-ink">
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
                              <span className="font-sans text-meta font-semibold tabular-nums text-muted">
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
                <SearchResultsSkeleton />
              )}
            </div>
          </div>
        </div>
      ) : null}

      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} returnFocus={() => shortcutsTrigger.current?.focus()} />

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

const railItem = "group relative flex items-center gap-3 rounded px-2.5 py-2 text-left text-table font-medium transition-colors";

/** When the rail is collapsed, the label becomes a tooltip on hover and keyboard focus. */
function RailLabel({ text, collapsed }: { text: string; collapsed: boolean }) {
  return collapsed ? (
    <span aria-hidden="true" className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 hidden -translate-y-1/2 whitespace-nowrap rounded border border-rail-border bg-rail px-2 py-1 text-meta text-rail-fg shadow-popover group-hover:block group-focus-visible:block">
      {text}
    </span>
  ) : <span className="truncate">{text}</span>;
}

function RailLink({ to, icon, label, collapsed, onClick, shortcut = false }: {
  to: string;
  icon: React.ReactNode;
  label: string;
  collapsed: boolean;
  onClick: () => void;
  /** Points into a page that has its own link, so it is never marked as the current page. */
  shortcut?: boolean;
}) {
  const idle = "text-rail-muted hover:bg-rail-active/60 hover:text-rail-fg";
  const layout = cx(railItem, collapsed && "justify-center px-0");
  const content = (
    <>
      <span aria-hidden="true" className="shrink-0">{icon}</span>
      <RailLabel text={label} collapsed={collapsed} />
    </>
  );
  if (shortcut) return <Link to={to} onClick={onClick} aria-label={label} className={cx(layout, idle)}>{content}</Link>;
  return (
    <NavLink to={to} onClick={onClick} aria-label={label}
      className={({ isActive, isPending }) => cx(layout, isActive ? "bg-rail-active text-rail-fg" : isPending ? "bg-rail-active/50 text-rail-fg" : idle)}>
      {content}
    </NavLink>
  );
}
