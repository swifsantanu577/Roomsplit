import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  override render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && typeof parsed.error === 'string') {
          friendly = `Database access error (${parsed.operationType}): ${parsed.error}`;
        }
      } catch {
        // non-JSON error message
      }

      return (
        <div className="min-h-screen roomsplit-backdrop flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#10131C] border border-white/10 p-6 space-y-4">
            <h1 className="font-display text-xl font-semibold text-white">Something went wrong</h1>
            <p className="text-sm text-zinc-400 leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 rounded-xl bg-teal-500 text-zinc-950 font-semibold text-sm hover:bg-teal-400 transition-colors cursor-pointer"
            >
              Reload RoomSplit
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
