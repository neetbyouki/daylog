// パネルの中で描けなくなったとき（ホワイトボードなど）、そのパネルだけ「表示失敗」にする（PC画面ぜんぶは止めない）
import { Component, type ReactNode } from 'react';
import { reportError } from './errors';

export class Boundary extends Component<{ children: ReactNode; name: string }, { err: string | null }> {
  state = { err: null as string | null };
  static getDerivedStateFromError(e: Error) { return { err: e?.message || 'エラー' }; }
  componentDidCatch(e: Error) { reportError('render:' + this.props.name, e?.message, e?.stack); }
  render() {
    if (!this.state.err) return this.props.children;
    return <div className="bd-msg"><span>表示失敗（{this.state.err.slice(0, 80)}）</span><button className="btn-sub" onClick={() => this.setState({ err: null })}>再表示</button></div>;
  }
}
