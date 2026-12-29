import React from 'react';

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="tv-card p-6 max-w-md text-center space-y-3">
          <h1 className="text-lg font-bold text-slate-900">This screen could not be shown</h1>
          <p className="text-sm text-slate-600">
            The app may have just been updated, or the connection dropped while loading. Reloading usually fixes it.
          </p>
          <p className="text-xs text-slate-400 break-words">{this.state.error.message}</p>
          <button type="button" onClick={() => window.location.reload()} className="tv-btn-primary px-4 py-2 rounded-xl text-sm font-semibold">
            Reload
          </button>
        </div>
      </div>
    );
  }
}
