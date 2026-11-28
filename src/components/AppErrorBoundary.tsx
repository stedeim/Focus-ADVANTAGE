import { Component, type ReactNode } from 'react';

export class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="min-h-screen bg-navy-dark text-white flex flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-bold">Something interrupted Focus Advantage</h1>
      <p>Your saved data has not been cleared. Reload the app to try again.</p>
      <button className="gold-button" onClick={() => window.location.reload()}>Reload app</button>
    </main>;
  }
}
