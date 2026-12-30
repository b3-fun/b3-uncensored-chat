import { Component, type ReactNode } from 'react'

/** Shows something plain when its children can't be drawn. */
export class Fallback extends Component<{ plain: ReactNode; children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  render() {
    return this.state.failed ? this.props.plain : this.props.children
  }
}
