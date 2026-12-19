import type { ActionFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import invariant from "tiny-invariant";
import {
  apiErrorToResponse,
  requireAuthenticatedApi,
} from "@app/lib/regista-session.server";
import type { IssuePriority, IssueType, StoryPointValue } from "@shared/contracts";

export const action: ActionFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  invariant(params.projectKey, "projectKey is required");
  const { api } = await requireAuthenticatedApi(request);
  const formData = await request.formData();

  const rawSp = (formData.get("storyPoints") as string) || "";
  const storyPoints = rawSp ? (Number(rawSp) as StoryPointValue) : null;
  const rawAc = (formData.get("acceptanceCriteria") as string) || "";
  const acceptanceCriteria = rawAc
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const rawLabels = (formData.get("labels") as string) || "";
  const labels = rawLabels
    .split(",")
    .map((l) => l.trim().toLowerCase())
    .filter(Boolean);

  try {
    const created = await api.createIssue(
      params.workspaceKey,
      params.projectKey,
      {
        title: (formData.get("title") as string) || "",
        description: (formData.get("description") as string) || "",
        type: ((formData.get("type") as string) || "TASK") as IssueType,
        priority: ((formData.get("priority") as string) || "MEDIUM") as IssuePriority,
        storyPoints,
        assigneeId: ((formData.get("assigneeId") as string) || "").trim() || null,
        parentId: ((formData.get("parentId") as string) || "").trim() || null,
        dependsOn: [],
        acceptanceCriteria,
        labels,
        requiredSkills: [],
        startDate: ((formData.get("startDate") as string) || "").trim() || null,
        dueDate: ((formData.get("dueDate") as string) || "").trim() || null,
      },
      (formData.get("idempotencyKey") as string) || undefined
    );
    return json({ ok: true, issue: created }, { status: 201 });
  } catch (err) {
    return apiErrorToResponse(err);
  }
};
