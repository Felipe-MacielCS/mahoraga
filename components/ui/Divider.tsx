// LoginForm's "or" divider. The label uses fg-2 instead of the design's fg-3,
// which fails AA as text (research.md §R2).
export function Divider({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 text-caption uppercase text-fg-2">
      <span className="h-px flex-1 bg-border-subtle" />
      {label}
      {label ? <span className="h-px flex-1 bg-border-subtle" /> : null}
    </div>
  );
}
