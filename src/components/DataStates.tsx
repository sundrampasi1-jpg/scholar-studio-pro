import { Loader2, Inbox, WifiOff } from "lucide-react";
import type { ReactNode } from "react";

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" /> {label}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="surface-card flex flex-col items-center gap-2 px-6 py-12 text-center">
      <Inbox className="h-8 w-8 text-muted-foreground" />
      <p className="font-medium">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const errorRecord =
    error && typeof error === "object"
      ? (error as { message?: unknown; details?: unknown; hint?: unknown; code?: unknown })
      : null;
  const message =
    error instanceof Error
      ? error.message
      : typeof errorRecord?.message === "string"
        ? errorRecord.message
        : typeof error === "string"
          ? error
          : "An unknown error occurred.";
  const diagnostics = [
    typeof errorRecord?.details === "string" ? errorRecord.details : null,
    typeof errorRecord?.hint === "string" ? errorRecord.hint : null,
    typeof errorRecord?.code === "string" ? `Code: ${errorRecord.code}` : null,
  ].filter(Boolean);

  return (
    <div className="surface-card flex flex-col items-center gap-2 px-6 py-10 text-center">
      <WifiOff className="h-7 w-7 text-destructive" />
      <p className="font-medium">Couldn't load this</p>
      <p className="max-w-sm break-words text-sm text-muted-foreground">{message}</p>
      {diagnostics.length > 0 && (
        <p className="max-w-sm break-words text-xs text-muted-foreground">
          {diagnostics.join(" · ")}
        </p>
      )}
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-2 rounded-md border border-input px-3 py-1.5 text-sm hover:bg-accent"
        >
          Try again
        </button>
      )}
    </div>
  );
}
