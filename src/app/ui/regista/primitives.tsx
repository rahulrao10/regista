import React from "react";
import cx from "classix";
import {
  FiAlertCircle,
  FiAlertTriangle,
  FiArrowDown,
  FiArrowUp,
  FiBookmark,
  FiCheckCircle,
  FiChevronsDown,
  FiChevronsUp,
  FiCircle,
  FiClock,
  FiCornerDownRight,
  FiCpu,
  FiLayers,
  FiMinus,
  FiSlash,
  FiSquare,
  FiStar,
} from "react-icons/fi";
import {
  ISSUE_PRIORITY_LABELS,
  ISSUE_STATUS_LABELS,
  ISSUE_TYPE_LABELS,
} from "@shared/contracts";
import type {
  EffectiveRole,
  IssuePriority,
  IssueStatus,
  IssueType,
  PlanRunStatus,
} from "@shared/contracts";

export function TypeIcon({
  type,
  showLabel = false,
  className,
}: {
  type: IssueType;
  showLabel?: boolean;
  className?: string;
}) {
  const iconMap: Record<IssueType, { icon: React.ReactNode; color: string }> = {
    EPIC: { icon: <FiLayers size={14} aria-hidden="true" />, color: "text-info" },
    STORY: { icon: <FiBookmark size={14} aria-hidden="true" />, color: "text-brand" },
    TASK: { icon: <FiSquare size={14} aria-hidden="true" />, color: "text-status-progress" },
    BUG: { icon: <FiAlertCircle size={14} aria-hidden="true" />, color: "text-danger" },
    FEATURE: { icon: <FiStar size={14} aria-hidden="true" />, color: "text-caution" },
    SUBTASK: {
      icon: <FiCornerDownRight size={14} aria-hidden="true" />,
      color: "text-muted",
    },
  };
  const cfg = iconMap[type];
  return (
    <span
      className={cx("relative inline-flex items-center gap-1.5", cfg.color, className)}
      title={ISSUE_TYPE_LABELS[type]}
    >
      {cfg.icon}
      {showLabel ? (
        <span className="text-meta font-medium text-ink">
          {ISSUE_TYPE_LABELS[type]}
        </span>
      ) : (
        <span className="sr-only">{ISSUE_TYPE_LABELS[type]}</span>
      )}
    </span>
  );
}

export function StatusBadge({
  status,
  className,
}: {
  status: IssueStatus;
  className?: string;
}) {
  const styles: Record<IssueStatus, { bg: string; text: string; icon: React.ReactNode }> = {
    TODO: {
      bg: "bg-status-todo-bg",
      text: "text-status-todo",
      icon: <FiCircle size={11} aria-hidden="true" />,
    },
    IN_PROGRESS: {
      bg: "bg-status-progress-bg",
      text: "text-status-progress",
      icon: <FiClock size={11} aria-hidden="true" />,
    },
    IN_REVIEW: {
      bg: "bg-status-review-bg",
      text: "text-status-review",
      icon: <FiAlertTriangle size={11} aria-hidden="true" />,
    },
    DONE: {
      bg: "bg-status-done-bg",
      text: "text-status-done",
      icon: <FiCheckCircle size={11} aria-hidden="true" />,
    },
    CLOSED: {
      bg: "bg-status-closed-bg",
      text: "text-status-closed",
      icon: <FiSlash size={11} aria-hidden="true" />,
    },
  };
  const s = styles[status];
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded px-2 py-0.5 text-meta font-medium",
        s.bg,
        s.text,
        className
      )}
    >
      {s.icon}
      <span>{ISSUE_STATUS_LABELS[status]}</span>
    </span>
  );
}

export function PriorityBadge({
  priority,
  compact = false,
  className,
}: {
  priority: IssuePriority;
  compact?: boolean;
  className?: string;
}) {
  const map: Record<
    IssuePriority,
    { icon: React.ReactNode; color: string; weight: string }
  > = {
    HIGHEST: {
      icon: <FiChevronsUp size={13} aria-hidden="true" />,
      color: "text-danger",
      weight: "font-semibold",
    },
    HIGH: {
      icon: <FiArrowUp size={13} aria-hidden="true" />,
      color: "text-caution",
      weight: "font-semibold",
    },
    MEDIUM: {
      icon: <FiMinus size={13} aria-hidden="true" />,
      color: "text-ink",
      weight: "font-medium",
    },
    LOW: {
      icon: <FiArrowDown size={13} aria-hidden="true" />,
      color: "text-info",
      weight: "font-normal",
    },
    LOWEST: {
      icon: <FiChevronsDown size={13} aria-hidden="true" />,
      color: "text-muted",
      weight: "font-normal",
    },
  };
  const cfg = map[priority];
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 whitespace-nowrap text-meta",
        cfg.color,
        cfg.weight,
        className
      )}
      title={`Priority: ${ISSUE_PRIORITY_LABELS[priority]}`}
    >
      {cfg.icon}
      <span>{compact ? ISSUE_PRIORITY_LABELS[priority] : ISSUE_PRIORITY_LABELS[priority]}</span>
    </span>
  );
}

export function PointsChip({
  points,
  className,
}: {
  points: number | null;
  className?: string;
}) {
  const isEstimated = points !== null && points !== undefined;
  return (
    <span
      className={cx(
        "inline-flex items-center rounded border px-1.5 py-0.5 font-sans text-meta font-medium tabular-nums",
        isEstimated
          ? "border-line-strong bg-surface text-ink"
          : "border-dashed border-line bg-surface-subtle text-muted",
        className
      )}
      title={isEstimated ? `${points} story points` : "Unestimated"}
    >
      {isEstimated ? `${points} pts` : "—"}
    </span>
  );
}

export function BlockedBadge({
  blockerKeys,
  className,
}: {
  blockerKeys?: string[];
  className?: string;
}) {
  const tip =
    blockerKeys && blockerKeys.length > 0
      ? `Blocked by ${blockerKeys.join(", ")}`
      : "Blocked by unresolved dependency";
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded bg-danger-bg px-1.5 py-0.5 text-meta font-medium text-danger",
        className
      )}
      title={tip}
    >
      <FiAlertTriangle size={11} aria-hidden="true" />
      <span>Blocked</span>
    </span>
  );
}

export function ProvenanceBadge({
  runId,
  className,
}: {
  runId: string | null;
  className?: string;
}) {
  if (!runId) return null;
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded bg-info-bg px-1.5 py-0.5 text-meta font-medium text-info",
        className
      )}
      title={`Generated by approved Planner run ${runId}`}
    >
      <FiCpu size={11} aria-hidden="true" />
      <span>Planned</span>
    </span>
  );
}

export function PlanStatusBadge({ status }: { status: PlanRunStatus }) {
  const styles: Record<PlanRunStatus, string> = {
    QUEUED: "bg-surface-subtle text-muted",
    CHECKING: "bg-info-bg text-info",
    NEEDS_INPUT: "bg-caution-bg text-caution",
    PLANNING: "bg-info-bg text-info",
    VALIDATING: "bg-info-bg text-info",
    REVIEW: "bg-brand-tint text-brand",
    PUBLISHING: "bg-brand-tint text-brand",
    PUBLISHED: "bg-success-bg text-success",
    FAILED: "bg-danger-bg text-danger",
    CANCELED: "bg-status-closed-bg text-status-closed",
  };
  return (
    <span
      className={cx(
        "inline-flex items-center rounded px-2 py-0.5 text-meta font-semibold uppercase tracking-wide",
        styles[status]
      )}
    >
      {status.replace("_", " ")}
    </span>
  );
}

export function RolePill({ role }: { role: EffectiveRole | string }) {
  return (
    <span className="inline-flex items-center rounded border border-line bg-surface-subtle px-2 py-0.5 font-sans text-meta font-semibold text-ink">
      {role}
    </span>
  );
}

function getContrastInk(hex: string): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return "#FFFFFF";
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return "#FFFFFF";
  return r * 0.299 + g * 0.587 + b * 0.114 > 155 ? "#171726" : "#FFFFFF";
}

export function MemberAvatar({
  initials,
  name,
  color,
  src,
  size = "sm",
}: {
  initials: string;
  name: string;
  color: string;
  src?: string;
  size?: "xs" | "sm" | "md" | "lg";
}) {
  const dims =
    size === "xs"
      ? "h-5 w-5 text-[10px]"
      : size === "lg"
        ? "h-16 w-16 text-section"
        : size === "md"
          ? "h-8 w-8 text-meta"
          : "h-6 w-6 text-[11px]";
  return (
    <span
      className={cx(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold",
        dims
      )}
      style={{
        backgroundColor: color || "var(--regista-brand)",
        color: color ? getContrastInk(color) : "var(--regista-brand-on)",
      }}
      title={name}
      aria-label={name}
    >
      {initials}
      {/* With an empty alt, a photo that fails to load shows nothing and the initials stay visible. */}
      {src ? <img src={src} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" /> : null}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-line-strong bg-surface px-6 py-12 text-center">
      <h3 className="text-section font-semibold text-ink">{title}</h3>
      <p className="mt-1.5 max-w-md text-body text-muted">{description}</p>
      {action ? <div className="mt-5 flex flex-wrap gap-3">{action}</div> : null}
    </div>
  );
}

export function ErrorBanner({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-3 rounded-lg border border-danger bg-danger-bg px-4 py-3 text-body text-danger"
    >
      <div className="flex items-start gap-2.5">
        <FiAlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          className="text-meta font-semibold underline"
        >
          Dismiss
        </button>
      ) : null}
    </div>
  );
}
