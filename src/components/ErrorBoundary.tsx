import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed && typeof parsed.error === 'string') {
        readable = parsed.error;
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, message: readable };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Flick ErrorBoundary caught error:', error, info);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#111111] text-[#171717] dark:text-[#F5F5F5] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-6 space-y-4 shadow-sm">
            <div className="flex items-center gap-3 text-[#171717] dark:text-[#F5F5F5]">
              <AlertTriangle className="w-6 h-6 shrink-0 text-[#777777] dark:text-[#BFC0C0]" />
              <h1 className="font-serif text-xl font-semibold text-[#171717] dark:text-[#F5F5F5]">
                Something went wrong
              </h1>
            </div>
            <p className="text-sm text-[#777777] dark:text-[#9E9E9E] leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#2E2E2E] dark:hover:bg-[#E5E5E5] transition-colors cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
              <span>Reload Flick</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
