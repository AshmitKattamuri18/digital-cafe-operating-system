import { Loader2 } from "lucide-react";

export function LoadingState({ message = "Loading…" }: { message?: string }) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <Loader2 className="size-7 animate-spin text-espresso-600" aria-hidden />
      <p className="type-body text-muted">{message}</p>
    </div>
  );
}
