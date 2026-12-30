export function StudioLoadingFallback() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="flex min-h-[240px] items-center justify-center rounded-2xl border border-[var(--line)] bg-[var(--card)] p-6 text-sm text-[var(--mut)]"
    >
      <span className="inline-flex items-center gap-2">
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--line)] border-t-[var(--primary)]"
        />
        در حال بارگذاری…
      </span>
    </div>
  );
}
