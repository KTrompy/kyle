import { Component, ReactNode } from 'react'

// Shows the error instead of a blank screen; "Try again" re-renders, "Repair" clears the cached app (index.html) and reloads.
export class Boundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null }
  static getDerivedStateFromError(err: Error) { return { err } }
  componentDidCatch(err: Error) { console.error(err) }
  render() {
    const { err } = this.state
    if (!err) return this.props.children
    return <div className="card" style={{ margin: 24, maxWidth: 520 }}>
      <h2>Something went wrong</h2>
      <p className="small sub" style={{ marginTop: 0 }}>This part of the app hit an error. Your data is safe. Send Claude a screenshot of this if it keeps happening.</p>
      <pre className="tiny" style={{ whiteSpace: 'pre-wrap', color: 'var(--accent)', margin: '0 0 14px' }}>{err.message}</pre>
      <div className="row"><button className="btn" onClick={() => this.setState({ err: null })}>Try again</button><button className="btn primary" onClick={() => (window as any).kyleRepair?.() ?? location.reload()}>Repair and reload</button></div>
    </div>
  }
}
