import type { ShouldRevalidateFunction } from "@remix-run/react";

/** For layouts that don't read the query string: changing a filter shouldn't reload them. */
export const ignoreFilterChanges: ShouldRevalidateFunction = ({ currentUrl, nextUrl, formMethod, defaultShouldRevalidate }) => {
  const navigating = !formMethod || formMethod.toUpperCase() === "GET";
  if (navigating && currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search) return false;
  return defaultShouldRevalidate;
};
