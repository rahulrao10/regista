import React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { FiX } from "react-icons/fi";

/** Only shortcuts that exist. */
const SHORTCUTS: Array<{ keys: string[]; does: string }> = [
  { keys: ["Ctrl / ⌘", "K"], does: "Search issues and projects" },
  { keys: ["Esc"], does: "Close a menu, panel or dialog" },
  { keys: ["Enter"], does: "Send a message to Reggie" },
  { keys: ["Shift", "Enter"], does: "Start a new line in a message to Reggie" },
];

export function ShortcutsDialog({ open, onClose, returnFocus }: { open: boolean; onClose: () => void; returnFocus: () => void }) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-background-interaction" />
        <Dialog.Content aria-describedby={undefined} onCloseAutoFocus={(event) => { event.preventDefault(); returnFocus(); }}
          className="fixed left-1/2 top-24 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 rounded-xl border border-line bg-surface p-5 text-ink shadow-dialog">
          <div className="flex items-center justify-between">
            <Dialog.Title className="text-section font-semibold">Keyboard shortcuts</Dialog.Title>
            <Dialog.Close aria-label="Close keyboard shortcuts" className="rounded p-1.5 text-muted hover:bg-surface-subtle hover:text-ink"><FiX size={18} /></Dialog.Close>
          </div>
          <dl className="mt-3 divide-y divide-line">
            {SHORTCUTS.map(({ keys, does }) => (
              <div key={does} className="flex items-center justify-between gap-4 py-2.5 text-table">
                <dt>{does}</dt>
                <dd className="flex shrink-0 gap-1">
                  {keys.map((key) => <kbd key={key} className="rounded border border-line-strong bg-surface-subtle px-1.5 py-0.5 font-sans text-meta font-medium">{key}</kbd>)}
                </dd>
              </div>
            ))}
          </dl>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
