/**
 * Shared async states: loading spinner, error with retry, honest empty
 * state. No emoji — the empty state uses a small gold star mark.
 */

const StarMark = ({ className }: { className: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
    <path
      d="M12 2l2.1 7.9L22 12l-7.9 2.1L12 22l-2.1-7.9L2 12l7.9-2.1L12 2z"
      fill="currentColor"
    />
  </svg>
);

export type ErrorStateProps = {
  message: string;
  onRetry: () => void;
};

export const ErrorState = ({ message, onRetry }: ErrorStateProps) => (
  <div className="flex animate-fade-in flex-col items-center gap-4 px-6 py-14 text-center">
    <div className="flex h-16 w-16 items-center justify-center rounded-full border border-ember/40 bg-panel text-ember">
      <StarMark className="h-8 w-8" />
    </div>
    <div>
      <p className="font-display text-lg font-bold tracking-wide text-ivory">
        The stars are cloudy
      </p>
      <p className="mt-1 text-base text-muted">{message}</p>
    </div>
    <button
      type="button"
      onClick={onRetry}
      className="cursor-pointer rounded-full bg-gold px-6 py-2.5 font-display text-sm font-bold tracking-wide text-midnight shadow-md transition hover:bg-bright-gold active:scale-95"
    >
      Try again
    </button>
  </div>
);

export const LoadingState = ({ label }: { label: string }) => (
  <div className="flex animate-fade-in flex-col items-center gap-4 px-6 py-14 text-center">
    <div className="brass-spinner" aria-hidden="true" />
    <p className="text-base text-muted">{label}</p>
  </div>
);

export type EmptyStateProps = {
  title: string;
  body: string;
};

export const EmptyState = ({ title, body }: EmptyStateProps) => (
  <div className="flex animate-fade-in flex-col items-center gap-3 px-6 py-12 text-center">
    <StarMark className="h-9 w-9 text-gold" />
    <p className="font-display text-base font-bold tracking-wide text-ivory">
      {title}
    </p>
    <p className="max-w-xs text-base text-muted">{body}</p>
  </div>
);
