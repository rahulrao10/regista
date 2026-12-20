import { json, type LoaderFunction, type V2_MetaFunction } from "@remix-run/node";
import { Link, useLoaderData, useParams, useSearchParams } from "@remix-run/react";
import { FiArrowLeft } from "react-icons/fi";
import { requireAuthenticatedApi, throwLoaderApiError } from "@app/lib/regista-session.server";
import { StartChat } from "@app/ui/regista/chat/start-chat";
import { ManualProjectForm } from "@app/ui/regista/manual-project-form";
import type { ConversationSummary } from "@shared/contracts";

export const meta: V2_MetaFunction = () => [{ title: "Regista · New Project" }];

type LoaderData = { live: boolean; recent: ConversationSummary[] };

export const loader: LoaderFunction = async ({ request, params }) => {
  const { session, api } = await requireAuthenticatedApi(request);
  if (session.workspaceRole !== "ADMIN" && !Object.values(session.projectRoles).includes("LEAD")) {
    throw new Response("Only Workspace Admins and Project Leads can create projects.", { status: 403 });
  }
  try {
    const recent = await api.conversations?.list(params.workspaceKey ?? "") ?? [];
    return json<LoaderData>({ live: Boolean(api.conversations), recent: recent.slice(0, 8) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    throwLoaderApiError(error);
  }
};

export default function NewProjectRoute() {
  const { workspaceKey = "" } = useParams();
  const { live, recent } = useLoaderData<LoaderData>();
  const [search] = useSearchParams();

  if (live && !search.has("manual")) {
    return (
      <div className="flex min-h-full flex-col">
        <StartChat workspace={workspaceKey} projectKey={null} recent={recent}
          title="What are we building?"
          description="Describe the idea or attach your requirements. Reggie will suggest a setup and team, then draft the work for you to approve."
          placeholder="Describe your project">
          <p className="mt-3 text-center text-table text-muted">Already have the details? <Link to="?manual" className="text-link underline">Create manually</Link></p>
        </StartChat>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-8 sm:py-10">
      <Link to={live ? "?" : `/w/${workspaceKey}/projects`} className="inline-flex items-center gap-2 text-table text-link hover:underline">
        <FiArrowLeft aria-hidden="true" /> {live ? "Plan with Reggie" : "Projects"}
      </Link>
      <h1 className="mt-4 text-page font-semibold text-ink">New project</h1>
      <p className="mb-6 mt-2 text-body text-muted">{live ? "Enter the project details directly." : "Enter the project details directly. Planning with Reggie isn't available in demo mode."}</p>
      <ManualProjectForm workspace={workspaceKey} />
    </div>
  );
}
