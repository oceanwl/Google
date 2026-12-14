import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  {children: React.ReactNode},
  ErrorBoundaryState
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#F2F2F7] px-6 text-center text-neutral-900">
          <h1 className="font-display text-xl font-bold">Unable to load Google</h1>
          <p className="mt-2 max-w-sm text-sm text-neutral-600">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 min-h-[44px] rounded-xl bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white"
          >
            Reload App
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
