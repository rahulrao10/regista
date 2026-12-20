import React from "react";
import cx from "classix";
import { pageInfo } from "@app/lib/page-info";
import {
  Skeleton,
  SkeletonAvatar,
  SkeletonRegion,
  SkeletonText,
} from "./skeleton";

function FilterBarSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-wrap items-center gap-2">
      <Skeleton className="h-8 min-w-[200px] flex-1 max-w-xs" />
      <Skeleton className="h-8 w-14" />
      <Skeleton className="h-8 w-28" />
      <Skeleton className="h-8 w-28" />
      <Skeleton className="h-8 w-24" />
      <Skeleton className="ml-auto hidden h-8 w-28 sm:block" />
    </div>
  );
}

export function ProjectMastheadSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="border-b border-line bg-surface px-4 pt-5 sm:px-6 lg:px-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-8 w-64 max-w-full" />
            <Skeleton className="h-5 w-14" />
          </div>
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <Skeleton className="h-9 w-28" />
      </div>
      <div className="mt-4 flex items-center gap-2 overflow-hidden pb-3">
        {Array.from({ length: 7 }).map((_, idx) => (
          <Skeleton key={idx} className="h-8 w-20 shrink-0" />
        ))}
      </div>
    </div>
  );
}

export function OverviewSkeleton() {
  return (
    <SkeletonRegion
      label="Loading project overview..."
      className="mx-auto max-w-[1440px] space-y-4 px-4 py-6 sm:px-6 lg:px-8"
    >
      {/* 4 Rolling 7d Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-lg border border-line bg-surface p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-5 w-5" />
            </div>
            <Skeleton className="h-8 w-14" />
            <Skeleton className="h-3 w-32" />
          </div>
        ))}
      </div>

      {/* Delivery Status + Planning Attention */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-lg border border-line bg-surface p-5 space-y-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-3.5 w-28" />
          </div>
          <Skeleton className="h-10 w-full" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded border border-line bg-surface-subtle p-3 space-y-8"
              >
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-9 w-10" />
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-line bg-surface p-5 space-y-4 lg:col-span-5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-5 w-20" />
          </div>
          <Skeleton className="h-3.5 w-52" />
          <div className="grid grid-cols-2 gap-2.5">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded border border-line bg-surface-subtle px-3 py-2.5 space-y-1.5"
              >
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-6 w-8" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Priority + Recent Activity */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-lg border border-line bg-surface p-5 space-y-3 lg:col-span-6">
          <Skeleton className="h-5 w-40" />
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="flex items-center gap-3">
              <Skeleton className="h-3.5 w-16 shrink-0" />
              <Skeleton className="h-2.5 flex-1 rounded-full" />
              <Skeleton className="h-3.5 w-12 shrink-0" />
            </div>
          ))}
        </div>

        <div className="rounded-lg border border-line bg-surface p-5 space-y-3 lg:col-span-6">
          <Skeleton className="h-5 w-36" />
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-3 border-b border-line pb-2.5 last:border-b-0"
            >
              <Skeleton className="h-3.5 w-3/4" />
              <Skeleton className="h-3 w-16 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </SkeletonRegion>
  );
}

export function WorkListTableRowsSkeleton({
  rows = 8,
  visibleCols,
}: {
  rows?: number;
  visibleCols?: {
    assignee?: boolean;
    priority?: boolean;
    storyPoints?: boolean;
    status?: boolean;
    dueDate?: boolean;
    blocked?: boolean;
    resolution?: boolean;
    updatedAt?: boolean;
  };
}) {
  const cols = {
    assignee: visibleCols?.assignee ?? true,
    priority: visibleCols?.priority ?? true,
    storyPoints: visibleCols?.storyPoints ?? true,
    status: visibleCols?.status ?? true,
    dueDate: visibleCols?.dueDate ?? true,
    blocked: visibleCols?.blocked ?? true,
    resolution: visibleCols?.resolution ?? false,
    updatedAt: visibleCols?.updatedAt ?? false,
  };
  const titleWidths = ["w-56", "w-64", "w-48", "w-60", "w-52", "w-44", "w-64", "w-52"];

  return (
    <>
      {Array.from({ length: rows }).map((_, idx) => (
        <tr key={idx} aria-hidden="true" className="border-b border-line">
          <td className="sticky left-0 z-10 min-w-[240px] max-w-[360px] bg-surface px-3 py-3">
            <div className="flex items-center gap-2">
              <Skeleton className="h-3.5 w-3.5 shrink-0" />
              <Skeleton className="h-3.5 w-12 shrink-0" />
              <Skeleton className={cx("h-3.5 max-w-full", titleWidths[idx % titleWidths.length])} />
            </div>
          </td>
          {cols.assignee ? (
            <td className="whitespace-nowrap px-2 py-2.5">
              <div className="flex items-center gap-2">
                <SkeletonAvatar size="xs" />
                <Skeleton className="h-3.5 w-20" />
              </div>
            </td>
          ) : null}
          {cols.priority ? (
            <td className="whitespace-nowrap px-2 py-2.5">
              <Skeleton className="h-6 w-24" />
            </td>
          ) : null}
          {cols.storyPoints ? (
            <td className="whitespace-nowrap px-2 py-2.5">
              <Skeleton className="h-5 w-10" />
            </td>
          ) : null}
          {cols.status ? (
            <td className="whitespace-nowrap px-2 py-2.5">
              <Skeleton className="h-6 w-28" />
            </td>
          ) : null}
          {cols.dueDate ? (
            <td className="whitespace-nowrap px-2 py-2.5">
              <Skeleton className="h-3.5 w-20" />
            </td>
          ) : null}
          {cols.blocked ? (
            <td className="whitespace-nowrap px-2.5 py-2.5">
              <Skeleton className="h-4 w-10" />
            </td>
          ) : null}
          {cols.resolution ? (
            <td className="whitespace-nowrap px-3 py-2.5">
              <Skeleton className="h-3.5 w-16" />
            </td>
          ) : null}
          {cols.updatedAt ? (
            <td className="whitespace-nowrap px-3 py-2.5">
              <Skeleton className="h-3.5 w-20" />
            </td>
          ) : null}
        </tr>
      ))}
    </>
  );
}

export function WorkListSkeleton() {
  return (
    <SkeletonRegion
      label="Loading work list..."
      className="px-4 py-5 sm:px-6 lg:px-8"
    >
      <FilterBarSkeleton />
      <div className="mt-4 overflow-hidden rounded-lg border border-line bg-surface">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="border-b border-line bg-surface-subtle">
              <tr aria-hidden="true">
                <th className="px-3 py-3"><Skeleton className="h-3.5 w-24" /></th>
                <th className="px-2 py-3"><Skeleton className="h-3.5 w-16" /></th>
                <th className="px-2 py-3"><Skeleton className="h-3.5 w-14" /></th>
                <th className="px-2 py-3"><Skeleton className="h-3.5 w-12" /></th>
                <th className="px-2 py-3"><Skeleton className="h-3.5 w-14" /></th>
                <th className="px-2 py-3"><Skeleton className="h-3.5 w-10" /></th>
                <th className="px-2.5 py-3"><Skeleton className="h-3.5 w-14" /></th>
              </tr>
            </thead>
            <tbody>
              <WorkListTableRowsSkeleton rows={8} />
            </tbody>
          </table>
        </div>
        <div
          aria-hidden="true"
          className="flex items-center justify-between border-t border-line bg-surface-subtle px-4 py-3"
        >
          <Skeleton className="h-3.5 w-44" />
          <Skeleton className="h-6 w-32" />
        </div>
      </div>
    </SkeletonRegion>
  );
}

const BOARD_LANE_ACCENTS = [
  "border-t-status-todo",
  "border-t-status-progress",
  "border-t-status-review",
  "border-t-status-done",
  "border-t-status-closed",
];

export function BoardSkeleton() {
  const cardCounts = [3, 2, 2, 1, 2];
  return (
    <SkeletonRegion
      label="Loading flow board..."
      className="flex min-h-full min-w-0 flex-col px-4 py-5 sm:px-6 lg:px-8"
    >
      <FilterBarSkeleton />
      <div className="mt-5 flex flex-1 gap-3 overflow-x-auto pb-4">
        {BOARD_LANE_ACCENTS.map((accent, laneIdx) => (
          <div
            key={laneIdx}
            aria-hidden="true"
            className={cx(
              "flex w-[296px] shrink-0 flex-col rounded-lg border border-t-4 border-line bg-surface-subtle",
              accent
            )}
          >
            <div className="flex items-center justify-between px-3 py-3">
              <div className="flex items-center gap-2">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 w-6" />
              </div>
              <Skeleton className="h-3.5 w-10" />
            </div>
            <div className="flex-1 space-y-2.5 px-2.5 pb-3">
              {Array.from({ length: cardCounts[laneIdx] }).map((_, cardIdx) => (
                <div
                  key={cardIdx}
                  className="rounded-lg border border-line bg-surface p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-3.5 w-16" />
                    <Skeleton className="h-3.5 w-14" />
                  </div>
                  <SkeletonText lines={2} widths={["w-full", "w-3/4"]} />
                  <div className="flex items-center justify-between border-t border-line pt-2.5">
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-5 w-10" />
                      <Skeleton className="h-3.5 w-16" />
                    </div>
                    <SkeletonAvatar size="xs" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

export function IssueDetailSkeleton() {
  return (
    <SkeletonRegion
      label="Loading issue details..."
      className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Skeleton className="h-4 w-12" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-10" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-8 w-20" />
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <div className="rounded-lg border border-line bg-surface p-5 space-y-4">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-20 w-full" />
            <div className="flex justify-end">
              <Skeleton className="h-9 w-28" />
            </div>
          </div>
          <div className="rounded-lg border border-line bg-surface p-5 space-y-3">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </div>

        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-lg border border-line bg-surface p-5 space-y-3">
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-5 w-24" />
            </div>
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
          <div className="rounded-lg border border-line bg-surface p-5 space-y-3">
            <Skeleton className="h-4 w-28" />
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="space-y-1.5">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-8 w-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </SkeletonRegion>
  );
}

export function ProjectsSkeleton() {
  return (
    <SkeletonRegion
      label="Loading projects..."
      className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-9 w-32" />
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-9 w-full max-w-sm" />
        <Skeleton className="h-5 w-40" />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="flex flex-col justify-between rounded-lg border border-line bg-surface p-5"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Skeleton className="h-5 w-14" />
                <Skeleton className="h-4 w-14" />
              </div>
              <Skeleton className="h-6 w-3/4" />
              <SkeletonText lines={2} />
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-line pt-3">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-3.5 w-24" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

export function MyWorkListRowsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-hidden="true" className="divide-y divide-line">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Skeleton className="h-5 w-10 shrink-0" />
            <Skeleton className="h-4 w-4 shrink-0" />
            <Skeleton className="h-4 w-14 shrink-0" />
            <Skeleton className="h-4 w-64 max-w-full" />
          </div>
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-5 w-12" />
            <Skeleton className="h-7 w-24" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MyWorkSkeleton() {
  return (
    <SkeletonRegion
      label="Loading my work..."
      className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-9 w-full max-w-xs" />
      </div>

      <div className="space-y-2 rounded-lg border border-line bg-surface p-4">
        <Skeleton className="h-3.5 w-28" />
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-lg border border-line bg-surface p-4 space-y-2"
          >
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-7 w-10" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {[0, 1].map((idx) => (
            <div key={idx} className="rounded-lg border border-line bg-surface">
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <Skeleton className="h-5 w-36" />
                <Skeleton className="h-5 w-8" />
              </div>
              <MyWorkListRowsSkeleton rows={3} />
            </div>
          ))}
        </div>
        <div className="space-y-3 rounded-lg border border-line bg-surface p-4 lg:col-span-4">
          <Skeleton className="h-5 w-36" />
          {[0, 1, 2].map((idx) => <Skeleton key={idx} className="h-4 w-full" />)}
        </div>
      </div>
    </SkeletonRegion>
  );
}

export function RequirementsSkeleton() {
  return (
    <SkeletonRegion
      label="Loading requirements..."
      className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-3">
          <div className="rounded-lg border border-line bg-surface p-4 space-y-3">
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-7 w-16" />
            </div>
            {Array.from({ length: 3 }).map((_, idx) => (
              <Skeleton key={idx} className="h-12 w-full" />
            ))}
          </div>
        </div>
        <div className="rounded-lg border border-line bg-surface p-5 space-y-4 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-7 w-24" />
          </div>
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
        <div className="rounded-lg border border-line bg-surface p-4 space-y-3 lg:col-span-3">
          <Skeleton className="h-4 w-36" />
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-16 w-full" />
          ))}
        </div>
      </div>
    </SkeletonRegion>
  );
}

export function PeopleSkeleton() {
  return (
    <SkeletonRegion
      label="Loading team roster and capacity..."
      className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6 lg:px-8"
    >
      <div className="space-y-2">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="space-y-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-lg border border-line bg-surface p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <SkeletonAvatar size="md" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3 w-48" />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-7 w-28" />
                <Skeleton className="h-7 w-32" />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 border-t border-line pt-4 lg:grid-cols-2">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

export function DirectorySkeleton() {
  return (
    <SkeletonRegion label="Loading people..." className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div className="space-y-2"><Skeleton className="h-8 w-32" /><Skeleton className="h-4 w-64 max-w-full" /></div>
      <div className="flex flex-wrap gap-3"><Skeleton className="h-9 w-full max-w-xs" /><Skeleton className="h-9 w-36" /><Skeleton className="h-9 w-32" /></div>
      <div className="divide-y divide-line rounded-lg border border-line bg-surface">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="flex items-center gap-3 px-4 py-3">
            <SkeletonAvatar size="md" />
            <div className="space-y-1.5"><Skeleton className="h-4 w-36" /><Skeleton className="h-3 w-24" /></div>
            <Skeleton className="ml-auto hidden h-5 w-64 md:block" />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

export function ProfileSkeleton() {
  return (
    <SkeletonRegion label="Loading profile..." className="mx-auto max-w-[1200px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex items-center gap-4">
        <Skeleton className="h-16 w-16 rounded-full" />
        <div className="space-y-2"><Skeleton className="h-8 w-48" /><Skeleton className="h-4 w-40" /></div>
      </div>
      <Skeleton className="h-8 w-72 max-w-full" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8"><Skeleton className="h-28 w-full" /><Skeleton className="h-44 w-full" /></div>
        <Skeleton className="h-36 w-full lg:col-span-4" />
      </div>
    </SkeletonRegion>
  );
}

export function PlannerSkeleton() {
  return (
    <SkeletonRegion
      label="Loading planner..."
      className="mx-auto flex w-full max-w-[49rem] flex-1 flex-col justify-between gap-6 px-4 py-6 sm:px-6"
    >
      <div className="space-y-6">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <Skeleton className="h-5 w-52" />
          <Skeleton className="h-7 w-32" />
        </div>
        <div className="flex justify-end">
          <Skeleton className="h-14 w-3/4 rounded-lg" />
        </div>
        <div className="rounded-lg border border-line bg-surface p-4 space-y-3">
          <Skeleton className="h-4 w-24" />
          <SkeletonText lines={3} />
          <div className="grid grid-cols-1 gap-2 pt-2 sm:grid-cols-2">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        </div>
      </div>
      <div className="rounded-lg border border-line bg-surface p-3">
        <Skeleton className="h-12 w-full" />
      </div>
    </SkeletonRegion>
  );
}

export function SettingsSkeleton() {
  return (
    <SkeletonRegion
      label="Loading settings..."
      className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 lg:px-8"
    >
      <div className="space-y-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      {Array.from({ length: 2 }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-lg border border-line bg-surface p-5 space-y-4"
        >
          <Skeleton className="h-5 w-40" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
          <Skeleton className="h-20 w-full" />
          <div className="flex justify-end">
            <Skeleton className="h-9 w-28" />
          </div>
        </div>
      ))}
    </SkeletonRegion>
  );
}

export function SearchResultsSkeleton() {
  return (
    <SkeletonRegion label="Searching workspace..." className="space-y-4 p-1">
      <div className="space-y-1.5">
        <Skeleton className="ml-2 h-3 w-16" />
        {Array.from({ length: 2 }).map((_, idx) => (
          <div key={idx} className="flex items-center gap-2.5 px-2.5 py-2">
            <Skeleton className="h-5 w-12 shrink-0" />
            <Skeleton className="h-4 w-44" />
          </div>
        ))}
      </div>
      <div className="space-y-1.5">
        <Skeleton className="ml-2 h-3 w-20" />
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-3 px-2.5 py-2"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Skeleton className="h-4 w-4 shrink-0" />
              <Skeleton className="h-4 w-14 shrink-0" />
              <Skeleton className="h-4 w-56 max-w-full" />
            </div>
            <Skeleton className="h-5 w-20 shrink-0" />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

export function ChatThreadSkeleton() {
  return (
    <SkeletonRegion
      label="Opening your conversation..."
      className="flex-1 space-y-5 px-4 py-5"
    >
      <div className="flex justify-end">
        <Skeleton className="h-11 w-3/4 rounded-lg" />
      </div>
      <div className="space-y-2.5">
        <Skeleton className="h-3.5 w-16" />
        <SkeletonText lines={3} widths={["w-full", "w-11/12", "w-2/3"]} />
      </div>
      <div className="flex flex-wrap gap-2 pt-2">
        <Skeleton className="h-9 w-40 rounded-lg" />
        <Skeleton className="h-9 w-48 rounded-lg" />
      </div>
    </SkeletonRegion>
  );
}

/**
 * Dispatches the screen-accurate skeleton matching the target pathname.
 * Keeps Project Masthead intact when navigating between sibling project tabs
 * (`includeMasthead = false`), and includes a masthead skeleton when switching
 * into a different project (`includeMasthead = true`).
 */
export function RouteSkeleton({
  pathname,
  includeMasthead = false,
}: {
  pathname: string;
  includeMasthead?: boolean;
}) {
  const info = pageInfo(pathname);

  let body: React.ReactNode;
  switch (info.section) {
    case "overview":
      body = <OverviewSkeleton />;
      break;
    case "list":
      body = <WorkListSkeleton />;
      break;
    case "board":
      body = <BoardSkeleton />;
      break;
    case "issue":
      body = <IssueDetailSkeleton />;
      break;
    case "projects":
      body = <ProjectsSkeleton />;
      break;
    case "my-work":
      body = <MyWorkSkeleton />;
      break;
    case "requirements":
      body = <RequirementsSkeleton />;
      break;
    case "people":
      body = <PeopleSkeleton />;
      break;
    case "directory":
      body = <DirectorySkeleton />;
      break;
    case "person":
      body = <ProfileSkeleton />;
      break;
    case "planner":
    case "new-project":
    case "chat":
      body = <PlannerSkeleton />;
      break;
    case "preferences":
    case "settings":
    case "project-settings":
      body = <SettingsSkeleton />;
      break;
    default:
      body = <OverviewSkeleton />;
      break;
  }

  if (!includeMasthead) {
    return <>{body}</>;
  }

  return (
    <div className="flex min-h-full flex-col">
      <ProjectMastheadSkeleton />
      <div className="min-w-0 flex-1">{body}</div>
    </div>
  );
}
