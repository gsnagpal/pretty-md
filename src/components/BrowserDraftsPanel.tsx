import { FileText, HardDrive, X } from "lucide-react";
import type { BrowserDraft } from "../lib/browserDrafts";

export interface BrowserDraftsPanelProps {
  enabled: boolean;
  drafts: BrowserDraft[];
  error: string | null;
  onEnable: () => void;
  onDisableAndClear: () => void;
  onOpenDraft: (draft: BrowserDraft) => void;
  onDeleteDraft: (id: string) => void;
}

export function BrowserDraftsPanel({
  enabled,
  drafts,
  error,
  onEnable,
  onDisableAndClear,
  onOpenDraft,
  onDeleteDraft,
}: BrowserDraftsPanelProps) {
  return (
    <section aria-label="Browser drafts">
      <div className="flex items-center gap-2 text-sm font-medium text-text">
        <HardDrive size={14} aria-hidden="true" className="text-accent" />
        Browser drafts
      </div>
      <p className="mt-1 text-[13px] leading-relaxed text-muted">
        {enabled ? "Drafts are saved in this browser on this device. Clearing site data removes them." : "Keep drafts in this browser to pick up where you left off."}
        {" "}Download Markdown to keep a separate copy.
      </p>

      {error && <p role="alert" className="mt-2 text-[13px] text-muted">{error}</p>}

      <button
        type="button"
        onClick={enabled || drafts.length > 0 ? onDisableAndClear : onEnable}
        className="mt-3 rounded-md border bg-surface px-2.5 py-1.5 text-[12px] font-medium text-text transition-colors hover:bg-elevated"
      >
        {enabled || drafts.length > 0 ? "Turn off and clear drafts" : "Keep drafts in this browser"}
      </button>

      {drafts.length > 0 && (
        <ul className="mt-3 max-h-52 overflow-auto rounded-lg border bg-surface/50">
          {drafts.map((draft) => (
            <li key={draft.id} className="flex items-center border-b last:border-b-0">
              <button
                type="button"
                onClick={() => onOpenDraft(draft)}
                className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2.5 text-left text-[13px] hover:bg-elevated"
                title={draft.name}
              >
                <FileText size={14} aria-hidden="true" className="shrink-0 text-muted" />
                <span className="truncate">{draft.name}</span>
              </button>
              <button
                type="button"
                onClick={() => onDeleteDraft(draft.id)}
                aria-label={`Delete browser draft ${draft.name}`}
                className="mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded text-muted hover:bg-elevated hover:text-text"
              >
                <X size={13} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
