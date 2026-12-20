import React, { useEffect, useState } from "react";
import { ISSUE_STATUS_LABELS } from "@shared/contracts";
import type { ActivityEvent, IssueStatus } from "@shared/contracts";

const ACTION_TEXT: Record<string, string> = {
  ISSUE_CREATED: "created", ISSUE_UPDATED: "updated", ISSUE_MOVED: "moved", ISSUE_ARCHIVED: "archived", ISSUE_RESTORED: "restored",
  COMMENT_ADDED: "commented on", DEPENDENCIES_UPDATED: "changed what blocks", PLAN_PUBLISHED_ISSUE: "created from a plan",
};

export function describeChange({ action, diffs }: ActivityEvent): string {
  const status = diffs.find(({ field }) => field === "status")?.after;
  if (status && status in ISSUE_STATUS_LABELS) return `set ${ISSUE_STATUS_LABELS[status as IssueStatus]} on`;
  return ACTION_TEXT[action] ?? action.toLowerCase().replace(/_/g, " ");
}

export function ChangeTime({ at }: { at: string }) {
  // The local time is only known in the browser.
  const [label, setLabel] = useState(at.slice(0, 10));
  useEffect(() => setLabel(new Date(at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })), [at]);
  return <time dateTime={at} className="shrink-0 text-[11px] text-muted tabular-nums">{label}</time>;
}
