import { Component, type ReactNode } from 'react'

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <main role="alert" className="shell py-16">
        <h1 className="display text-4xl">The arcade couldn't load</h1>
        <button className="action mt-6" onClick={() => window.location.reload()}>
          Reload arcade
        </button>
      </main>
    )
  }
}
