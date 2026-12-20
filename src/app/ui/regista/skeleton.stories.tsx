import type { Meta, StoryObj } from "@storybook/react";
import {
  BoardSkeleton,
  ChatThreadSkeleton,
  IssueDetailSkeleton,
  OverviewSkeleton,
  SearchResultsSkeleton,
  WorkListSkeleton,
} from "./page-skeletons";

const meta: Meta = {
  title: "Regista/Skeletons",
  parameters: {
    layout: "fullscreen",
  },
};

export default meta;

export const Overview: StoryObj = {
  render: () => <OverviewSkeleton />,
};

export const WorkList: StoryObj = {
  render: () => <WorkListSkeleton />,
};

export const Board: StoryObj = {
  render: () => <BoardSkeleton />,
};

export const IssueDetail: StoryObj = {
  render: () => <IssueDetailSkeleton />,
};

export const SearchResults: StoryObj = {
  render: () => (
    <div className="mx-auto my-8 max-w-xl rounded-xl border border-line bg-surface p-3 shadow-dialog">
      <SearchResultsSkeleton />
    </div>
  ),
};

export const ChatThread: StoryObj = {
  render: () => (
    <div className="mx-auto my-8 flex h-[480px] w-96 flex-col rounded-lg border border-line bg-surface">
      <ChatThreadSkeleton />
    </div>
  ),
};
