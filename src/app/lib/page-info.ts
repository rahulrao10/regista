export type PageInfo = {
  section: "my-work" | "projects" | "directory" | "person" | "preferences" | "new-project" | "settings" | "chat" | "overview" | "list" | "board" | "requirements" | "people" | "planner" | "project-settings" | "issue" | "other";
  label: string;
  projectKey?: string;
  issueKey?: string;
  personId?: string;
  /** Example questions for this page. They are sent as ordinary messages. */
  suggestions: string[];
};

const WORKSPACE_PAGES: Record<string, Omit<PageInfo, "projectKey">> = {
  "my-work": { section: "my-work", label: "My Work", suggestions: ["What should I work on first?", "What's blocking me?", "What's due soon?"] },
  projects: { section: "projects", label: "Projects", suggestions: ["Give me a summary of these projects", "Which projects have target dates coming up?"] },
  people: { section: "directory", label: "People", suggestions: ["Who knows about testing?", "Who works on which project?"] },
  preferences: { section: "preferences", label: "Personal settings", suggestions: ["Which projects are active?"] },
  "new-project": { section: "new-project", label: "New project", suggestions: ["What should I include in a project brief?"] },
  chat: { section: "chat", label: "Planning chat", suggestions: ["What should I include in a project brief?"] },
  settings: { section: "settings", label: "Workspace Settings", suggestions: ["Which projects are active?"] },
};
const PROJECT_PAGES: Record<string, Omit<PageInfo, "projectKey">> = {
  overview: { section: "overview", label: "Overview", suggestions: ["Summarize where this project stands", "What needs attention?", "Is anyone overloaded?"] },
  list: { section: "list", label: "List", suggestions: ["Summarize these issues", "Which ones are unassigned?", "What's overdue or blocked?"] },
  board: { section: "board", label: "Board", suggestions: ["What's blocked and why?", "What's ready to start?", "What's waiting for review?"] },
  requirements: { section: "requirements", label: "Requirements", suggestions: ["Summarize these requirements", "What's unclear or missing?", "Which requirements have no issues yet?"] },
  people: { section: "people", label: "People", suggestions: ["Who has room for more work?", "Which skills are we missing?"] },
  planner: { section: "planner", label: "Planner", suggestions: ["What's still unplanned?", "Summarize the current work"] },
  settings: { section: "project-settings", label: "Project settings", suggestions: ["Summarize this project"] },
};

function decode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/** What a Regista path shows. Used for the panel's label and for loading its context. */
export function pageInfo(pathname: string): PageInfo {
  // /w/:workspace/:area or /w/:workspace/p/:project/:page/:detail
  const [, , area = "", project, page = "overview", detail] = pathname.split("/").filter(Boolean).map(decode);
  if (area === "people" && project) {
    return { section: "person", label: "Profile", personId: project, suggestions: ["What is this person working on?", "How do they like to work?"] };
  }
  if (area !== "p" || !project) {
    return WORKSPACE_PAGES[area] ?? { section: "other", label: "Workspace", suggestions: ["Which projects are active?"] };
  }
  const projectKey = project.toUpperCase();
  if (page === "issues" && detail && detail !== "new") {
    const issueKey = detail.toUpperCase();
    return { section: "issue", label: issueKey, projectKey, issueKey, suggestions: ["Summarize this issue", "What's blocking this?", "What's left to finish it?"] };
  }
  const info = PROJECT_PAGES[page] ?? PROJECT_PAGES.overview;
  return { ...info, label: `${projectKey} ${info.label}`, projectKey };
}
