import React from "react";
import * as Select from "@radix-ui/react-select";
import cx from "classix";
import {
  FiAlertTriangle,
  FiArrowDown,
  FiArrowUp,
  FiCheck,
  FiCheckCircle,
  FiChevronDown,
  FiChevronsDown,
  FiChevronsUp,
  FiCircle,
  FiClock,
  FiMinus,
  FiSlash,
  FiUser,
} from "react-icons/fi";
import {
  ISSUE_PRIORITIES,
  ISSUE_PRIORITY_LABELS,
  ISSUE_STATUSES,
  ISSUE_STATUS_LABELS,
} from "@shared/contracts";
import type {
  IssuePriority,
  IssueStatus,
  ProjectMemberDetail,
  User,
} from "@shared/contracts";
import { MemberAvatar } from "./primitives";

const UNASSIGNED_VALUE = "__UNASSIGNED__";

const POPOVER_CONTENT_CLASS =
  "z-50 min-w-[var(--radix-select-trigger-width)] rounded-lg border border-line bg-surface shadow-popover";

const PRIORITY_META: Record<
  IssuePriority,
  { pillClass: string; icon: React.ReactNode }
> = {
  HIGHEST: {
    pillClass: "regista-pill-prio-highest",
    icon: <FiChevronsUp size={13} aria-hidden="true" className="shrink-0" />,
  },
  HIGH: {
    pillClass: "regista-pill-prio-high",
    icon: <FiArrowUp size={13} aria-hidden="true" className="shrink-0" />,
  },
  MEDIUM: {
    pillClass: "regista-pill-prio-medium",
    icon: <FiMinus size={13} aria-hidden="true" className="shrink-0" />,
  },
  LOW: {
    pillClass: "regista-pill-prio-low",
    icon: <FiArrowDown size={13} aria-hidden="true" className="shrink-0" />,
  },
  LOWEST: {
    pillClass: "regista-pill-prio-lowest",
    icon: <FiChevronsDown size={13} aria-hidden="true" className="shrink-0" />,
  },
};

const STATUS_META: Record<
  IssueStatus,
  { pillClass: string; icon: React.ReactNode }
> = {
  TODO: {
    pillClass: "regista-pill-stat-todo",
    icon: <FiCircle size={12} aria-hidden="true" className="shrink-0" />,
  },
  IN_PROGRESS: {
    pillClass: "regista-pill-stat-progress",
    icon: <FiClock size={12} aria-hidden="true" className="shrink-0" />,
  },
  IN_REVIEW: {
    pillClass: "regista-pill-stat-review",
    icon: <FiAlertTriangle size={12} aria-hidden="true" className="shrink-0" />,
  },
  DONE: {
    pillClass: "regista-pill-stat-done",
    icon: <FiCheckCircle size={12} aria-hidden="true" className="shrink-0" />,
  },
  CLOSED: {
    pillClass: "regista-pill-stat-closed",
    icon: <FiSlash size={12} aria-hidden="true" className="shrink-0" />,
  },
};

function UnassignedAvatar() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-dashed border-line-strong bg-surface-subtle text-muted"
    >
      <FiUser size={11} />
    </span>
  );
}

export function AssigneeCellControl({
  issueKey,
  owner,
  eligibleMembers,
  canEdit,
  onChange,
}: {
  issueKey: string;
  owner: User | null | undefined;
  eligibleMembers: ProjectMemberDetail[];
  canEdit: boolean;
  onChange: (userId: string) => void;
}) {
  const triggerContent = owner ? (
    <span className="inline-flex min-w-0 items-center gap-2 text-table text-ink">
      <MemberAvatar
        initials={owner.initials}
        name={owner.name}
        color={owner.avatarColor}
        src={owner.avatarUrl}
        size="xs"
      />
      <span className="truncate">{owner.name}</span>
    </span>
  ) : (
    <span className="inline-flex min-w-0 items-center gap-2 text-table text-muted">
      <UnassignedAvatar />
      <span className="truncate">Unassigned</span>
    </span>
  );

  if (!canEdit) {
    return <div className="inline-flex items-center py-0.5">{triggerContent}</div>;
  }

  return (
    <Select.Root
      value={owner?.id ?? UNASSIGNED_VALUE}
      onValueChange={(next) =>
        onChange(next === UNASSIGNED_VALUE ? "" : next)
      }
    >
      <Select.Trigger
        aria-label={`Assignee for ${issueKey}`}
        className="inline-flex min-w-[136px] max-w-[172px] items-center justify-between gap-1.5 rounded border border-transparent bg-transparent px-1.5 py-1 text-left transition-colors hover:border-line-strong hover:bg-surface-subtle/60 focus-visible:border-brand"
      >
        <Select.Value>{triggerContent}</Select.Value>
        <Select.Icon asChild>
          <FiChevronDown size={13} className="shrink-0 text-muted" aria-hidden="true" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          position="popper"
          align="start"
          sideOffset={4}
          className={cx(POPOVER_CONTENT_CLASS, "max-w-[240px]")}
        >
          <Select.Viewport className="max-h-64 p-1">
            <Select.Item
              value={UNASSIGNED_VALUE}
              textValue="Unassigned"
              className="flex cursor-pointer select-none items-center justify-between gap-2 rounded px-2 py-1.5 text-table text-muted outline-none data-[highlighted]:bg-surface-subtle data-[highlighted]:text-ink"
            >
              <span className="inline-flex items-center gap-2">
                <UnassignedAvatar />
                <Select.ItemText>Unassigned</Select.ItemText>
              </span>
              <Select.ItemIndicator>
                <FiCheck size={13} className="text-brand" aria-hidden="true" />
              </Select.ItemIndicator>
            </Select.Item>

            {eligibleMembers.map((m) => (
              <Select.Item
                key={m.userId}
                value={m.userId}
                textValue={m.user.name}
                className="flex cursor-pointer select-none items-center justify-between gap-2 rounded px-2 py-1.5 text-table text-ink outline-none data-[highlighted]:bg-surface-subtle"
              >
                <span className="inline-flex min-w-0 items-center gap-2">
                  <MemberAvatar
                    initials={m.user.initials}
                    name={m.user.name}
                    color={m.user.avatarColor}
                    src={m.user.avatarUrl}
                    size="xs"
                  />
                  <span className="truncate">
                    <Select.ItemText>{m.user.name}</Select.ItemText>
                  </span>
                </span>
                <Select.ItemIndicator>
                  <FiCheck size={13} className="shrink-0 text-brand" aria-hidden="true" />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}

export function PriorityCellControl({
  issueKey,
  priority,
  canEdit,
  onChange,
}: {
  issueKey: string;
  priority: IssuePriority;
  canEdit: boolean;
  onChange: (next: IssuePriority) => void;
}) {
  const current = PRIORITY_META[priority];

  if (!canEdit) {
    return (
      <span
        className={cx(
          "inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-2 py-0.5 text-meta font-medium text-ink",
          current.pillClass
        )}
      >
        {current.icon}
        <span>{ISSUE_PRIORITY_LABELS[priority]}</span>
      </span>
    );
  }

  return (
    <Select.Root
      value={priority}
      onValueChange={(next) => onChange(next as IssuePriority)}
    >
      <Select.Trigger
        aria-label={`Priority for ${issueKey}`}
        className={cx(
          "inline-flex min-w-[100px] items-center justify-between gap-1.5 whitespace-nowrap rounded border px-2 py-1 text-meta font-medium text-ink transition-[filter] hover:brightness-[0.97] dark:hover:brightness-110",
          current.pillClass
        )}
      >
        <Select.Value>
          <span className="inline-flex items-center gap-1.5">
            {current.icon}
            <span>{ISSUE_PRIORITY_LABELS[priority]}</span>
          </span>
        </Select.Value>
        <Select.Icon asChild>
          <FiChevronDown size={13} className="shrink-0 opacity-75" aria-hidden="true" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          position="popper"
          align="start"
          sideOffset={4}
          className={POPOVER_CONTENT_CLASS}
        >
          <Select.Viewport className="space-y-1 p-1.5">
            {ISSUE_PRIORITIES.map((p) => {
              const meta = PRIORITY_META[p];
              return (
                <Select.Item
                  key={p}
                  value={p}
                  textValue={ISSUE_PRIORITY_LABELS[p]}
                  className={cx(
                    "flex cursor-pointer select-none items-center justify-between gap-2 rounded border px-2 py-1 text-meta font-medium text-ink outline-none transition-[filter] data-[highlighted]:brightness-[0.95] dark:data-[highlighted]:brightness-110",
                    meta.pillClass
                  )}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {meta.icon}
                    <Select.ItemText>{ISSUE_PRIORITY_LABELS[p]}</Select.ItemText>
                  </span>
                  <Select.ItemIndicator>
                    <FiCheck size={13} aria-hidden="true" />
                  </Select.ItemIndicator>
                </Select.Item>
              );
            })}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}

export function StatusCellControl({
  issueKey,
  status,
  canEdit,
  onChange,
}: {
  issueKey: string;
  status: IssueStatus;
  canEdit: boolean;
  onChange: (next: IssueStatus) => void;
}) {
  const current = STATUS_META[status];

  if (!canEdit) {
    return (
      <span
        className={cx(
          "inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-2 py-0.5 text-meta font-medium text-ink",
          current.pillClass
        )}
      >
        {current.icon}
        <span>{ISSUE_STATUS_LABELS[status]}</span>
      </span>
    );
  }

  return (
    <Select.Root
      value={status}
      onValueChange={(next) => onChange(next as IssueStatus)}
    >
      <Select.Trigger
        aria-label={`Status for ${issueKey}`}
        className={cx(
          "inline-flex min-w-[112px] items-center justify-between gap-1.5 whitespace-nowrap rounded border px-2 py-1 text-meta font-medium text-ink transition-[filter] hover:brightness-[0.97] dark:hover:brightness-110",
          current.pillClass
        )}
      >
        <Select.Value>
          <span className="inline-flex items-center gap-1.5">
            {current.icon}
            <span>{ISSUE_STATUS_LABELS[status]}</span>
          </span>
        </Select.Value>
        <Select.Icon asChild>
          <FiChevronDown size={13} className="shrink-0 opacity-75" aria-hidden="true" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          position="popper"
          align="start"
          sideOffset={4}
          className={POPOVER_CONTENT_CLASS}
        >
          <Select.Viewport className="space-y-1 p-1.5">
            {ISSUE_STATUSES.map((st) => {
              const meta = STATUS_META[st];
              return (
                <Select.Item
                  key={st}
                  value={st}
                  textValue={ISSUE_STATUS_LABELS[st]}
                  className={cx(
                    "flex cursor-pointer select-none items-center justify-between gap-2 rounded border px-2 py-1 text-meta font-medium text-ink outline-none transition-[filter] data-[highlighted]:brightness-[0.95] dark:data-[highlighted]:brightness-110",
                    meta.pillClass
                  )}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {meta.icon}
                    <Select.ItemText>{ISSUE_STATUS_LABELS[st]}</Select.ItemText>
                  </span>
                  <Select.ItemIndicator>
                    <FiCheck size={13} aria-hidden="true" />
                  </Select.ItemIndicator>
                </Select.Item>
              );
            })}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
