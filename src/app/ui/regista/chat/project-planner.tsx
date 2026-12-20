import { Link } from "@remix-run/react";
import { FiPlus } from "react-icons/fi";
import type { ConversationDetail, ConversationSummary, Project } from "@shared/contracts";
import { EmptyState } from "../primitives";
import { ReggieChat } from "./reggie-chat";
import { StartChat } from "./start-chat";
import { secondaryButton } from "./styles";

export type ProjectPlannerData = {
  /** Null when this person can't plan the project. */
  conversations: ConversationSummary[] | null;
  detail: ConversationDetail | null;
  unavailable: boolean;
};

export function ProjectPlanner({ data, project, workspace, userId }: { data: ProjectPlannerData; project: Project; workspace: string; userId: string }) {
  const { conversations, detail, unavailable } = data;
  const archived = !project.active || Boolean(project.archivedAt);
  const notice = (title: string, description: string, action?: React.ReactNode) =>
    <div className="mx-auto w-full max-w-2xl px-4 py-12"><EmptyState title={title} description={description} action={action} /></div>;

  if (!conversations) return notice("Planning is for project leads", "Admins and this project's leads can plan work with Reggie. Approved work appears on the board and list.");
  if (unavailable) {
    return notice("This conversation isn't available", "Planning conversations are private to the person who started them.",
      <Link to="?new" className={secondaryButton}>Start a new conversation</Link>);
  }
  if (!detail) {
    if (archived) return notice("This project is archived", "Restore it to plan more work.");
    return <StartChat workspace={workspace} projectKey={project.key} recent={conversations}
      title={`Plan work for ${project.name}`}
      description="Say what you want to deliver next. Reggie checks the project and team, then drafts a plan for you to approve."
      placeholder="What should we plan?" />;
  }
  return (
    <>
      <header className="mx-auto flex w-full max-w-[49rem] items-center justify-between gap-3 px-4 pt-4 sm:px-6">
        <h2 className="min-w-0 truncate text-body font-semibold text-ink">{detail.title}</h2>
        {!archived && <Link to="?new" className="inline-flex shrink-0 items-center gap-1.5 rounded px-2 py-1.5 text-table text-link hover:bg-surface-subtle"><FiPlus size={14} aria-hidden="true" /> New conversation</Link>}
      </header>
      <ReggieChat key={detail.id} workspace={workspace} userId={userId} initial={detail} readOnly={archived} />
    </>
  );
}
