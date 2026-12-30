import React from 'react';

/** Shown when a page cannot load, for example after an update replaced its files or when the connection dropped. */
export class PageError extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="p-10 text-center space-y-4">
        <p className="font-bold">This page did not open.</p>
        <p className="text-sm text-muted-navy">Check the connection, then load it again.</p>
        <button className="btn btn-primary" onClick={() => window.location.reload()}>Load again</button>
      </div>
    );
  }
}
