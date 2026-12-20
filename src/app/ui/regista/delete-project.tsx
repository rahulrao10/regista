import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { Form, useNavigation } from "@remix-run/react";
import { useState } from "react";
import { FiTrash2 } from "react-icons/fi";
import type { Project } from "@shared/contracts";

/** Permanent, so the user types the project key to confirm. */
export function DeleteProject({ project, error }: { project: Project; error?: string }) {
  const [typed, setTyped] = useState("");
  const navigation = useNavigation();
  const deleting = navigation.formData?.get("_intent") === "delete";
  const confirmed = typed.trim().toUpperCase() === project.key;

  return (
    <section className="rounded-lg border border-danger bg-surface p-5">
      <h2 className="text-section font-semibold text-danger">Delete project</h2>
      <p className="mt-1 text-body text-muted">Permanently removes this project and everything in it. To keep its history, archive it instead.</p>
      <AlertDialog.Root onOpenChange={() => setTyped("")}>
        <AlertDialog.Trigger className="mt-4 inline-flex items-center gap-2 rounded border border-danger bg-danger-bg px-4 py-2 text-body font-semibold text-danger hover:opacity-90">
          <FiTrash2 aria-hidden="true" size={15} />
          Delete project
        </AlertDialog.Trigger>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-50 bg-background-interaction" />
          <AlertDialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-line bg-surface p-6 text-ink shadow-dialog">
            <AlertDialog.Title className="text-section font-semibold">Delete {project.name}?</AlertDialog.Title>
            <AlertDialog.Description className="mt-2 text-body text-muted">
              Its issues, comments, requirements, plans and planning chats will be deleted for everyone. You can&rsquo;t undo this.
            </AlertDialog.Description>
            <Form method="post" className="mt-5">
              <input type="hidden" name="_intent" value="delete" />
              <label htmlFor="delete-key" className="block text-table font-medium">
                Type <span className="font-sans font-semibold tabular-nums">{project.key}</span> to confirm
              </label>
              <input id="delete-key" name="confirmKey" value={typed} onChange={(event) => setTyped(event.target.value)}
                autoComplete="off" spellCheck={false} disabled={deleting}
                className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 font-sans text-body text-ink tabular-nums" />
              {error && <p role="alert" className="mt-2 text-table text-danger">{error}</p>}
              <div className="mt-6 flex justify-end gap-2">
                <AlertDialog.Cancel disabled={deleting} className="rounded border border-line-strong px-4 py-2 text-body font-medium hover:bg-surface-subtle">Cancel</AlertDialog.Cancel>
                <button type="submit" disabled={!confirmed || deleting}
                  className="rounded border border-danger bg-danger-bg px-4 py-2 text-body font-semibold text-danger hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
                  {deleting ? "Deleting…" : "Delete project"}
                </button>
              </div>
            </Form>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </section>
  );
}
