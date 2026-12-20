import React from "react";
import { EmptyState } from "./primitives";

export function LoadProblem({ page, message }: { page: string; message: string }) {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <h1 className="text-page font-semibold text-ink">{page}</h1>
      <div className="mt-6">
        <EmptyState
          title={`${page} couldn't be loaded`}
          description={message}
          action={<button type="button" onClick={() => window.location.reload()} className="rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover">Retry</button>}
        />
      </div>
    </div>
  );
}
