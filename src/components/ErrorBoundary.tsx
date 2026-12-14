import { AlertTriangle, RotateCcw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
  onReset?: () => void;
  resetKey?: string | null;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "An unexpected error occurred.",
    };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Kept 100% offline — never reports errors externally
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: "" });
    }
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-red-200 bg-white p-6 text-center space-y-3 dark:border-red-900/60 dark:bg-zinc-900">
        <AlertTriangle className="mx-auto h-7 w-7 text-red-500" strokeWidth={1.75} />
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          This tool ran into an unexpected error
        </h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 break-words">
          {this.state.message}
        </p>
        <button
          type="button"
          onClick={() => {
            this.setState({ hasError: false, message: "" });
            this.props.onReset?.();
          }}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-500"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Recover Workspace</span>
        </button>
      </div>
    );
  }
}

