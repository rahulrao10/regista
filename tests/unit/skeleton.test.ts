import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ChatThreadSkeleton,
  RouteSkeleton,
  SearchResultsSkeleton,
  WorkListTableRowsSkeleton,
} from "@app/ui/regista/page-skeletons";

describe("RouteSkeleton and async skeletons", () => {
  const routes: Array<{ path: string; expectedLabel: string }> = [
    { path: "/w/studio/projects", expectedLabel: "Loading projects..." },
    { path: "/w/studio/my-work", expectedLabel: "Loading my work..." },
    { path: "/w/studio/people", expectedLabel: "Loading people..." },
    { path: "/w/studio/people/u_ana", expectedLabel: "Loading profile..." },
    { path: "/w/studio/preferences", expectedLabel: "Loading settings..." },
    { path: "/w/studio/settings", expectedLabel: "Loading settings..." },
    { path: "/w/studio/new-project", expectedLabel: "Loading planner..." },
    { path: "/w/studio/p/REG/overview", expectedLabel: "Loading project overview..." },
    { path: "/w/studio/p/REG/list", expectedLabel: "Loading work list..." },
    { path: "/w/studio/p/REG/board", expectedLabel: "Loading flow board..." },
    { path: "/w/studio/p/REG/issues/REG-4", expectedLabel: "Loading issue details..." },
    { path: "/w/studio/p/REG/requirements", expectedLabel: "Loading requirements..." },
    { path: "/w/studio/p/REG/people", expectedLabel: "Loading team roster and capacity..." },
    { path: "/w/studio/p/REG/planner", expectedLabel: "Loading planner..." },
    { path: "/w/studio/p/REG/settings", expectedLabel: "Loading settings..." },
  ];

  it("renders accessible status landmarks for every Regista route", () => {
    for (const { path, expectedLabel } of routes) {
      const html = renderToStaticMarkup(
        React.createElement(RouteSkeleton, { pathname: path })
      );
      expect(html).toContain('role="status"');
      expect(html).toContain('aria-busy="true"');
      expect(html).toContain(expectedLabel);
      expect(html).toContain("regista-skeleton");
    }
  });

  it("includes project masthead placeholder only when includeMasthead is true", () => {
    const withoutMasthead = renderToStaticMarkup(
      React.createElement(RouteSkeleton, {
        pathname: "/w/studio/p/REG/list",
        includeMasthead: false,
      })
    );
    const withMasthead = renderToStaticMarkup(
      React.createElement(RouteSkeleton, {
        pathname: "/w/studio/p/REG/list",
        includeMasthead: true,
      })
    );
    expect(withMasthead.length).toBeGreaterThan(withoutMasthead.length);
    expect(withMasthead).toContain("border-b border-line bg-surface");
  });

  it("renders SearchResultsSkeleton, ChatThreadSkeleton, and table row skeletons cleanly", () => {
    const searchHtml = renderToStaticMarkup(
      React.createElement(SearchResultsSkeleton)
    );
    expect(searchHtml).toContain("Searching workspace...");
    expect(searchHtml).toContain('role="status"');

    const chatHtml = renderToStaticMarkup(
      React.createElement(ChatThreadSkeleton)
    );
    expect(chatHtml).toContain("Opening your conversation...");
    expect(chatHtml).toContain('aria-busy="true"');

    const rowsHtml = renderToStaticMarkup(
      React.createElement(
        "table",
        null,
        React.createElement(
          "tbody",
          null,
          React.createElement(WorkListTableRowsSkeleton, { rows: 3 })
        )
      )
    );
    expect((rowsHtml.match(/<tr/g) ?? []).length).toBe(3);
  });
});
