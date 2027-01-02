// 右クリックメニュー（共通）。外を押す・Esc で閉じる。矢印キーで選べる
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';

export interface MenuItem { label: string; icon?: LucideIcon; act: () => void; danger?: boolean; disabled?: boolean; sep?: boolean }
export interface MenuState { x: number; y: number; items: MenuItem[] }

export function Menu({ menu, onClose }: { menu: MenuState; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: menu.x, y: menu.y });
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({ x: Math.min(menu.x, innerWidth - r.width - 8), y: Math.min(menu.y, innerHeight - r.height - 8) });
    (el.querySelector('button:not([disabled])') as HTMLButtonElement | null)?.focus();
  }, [menu]);
  useEffect(() => {
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const bs = [...(ref.current?.querySelectorAll('button:not([disabled])') ?? [])] as HTMLButtonElement[];
      const i = bs.indexOf(document.activeElement as HTMLButtonElement);
      bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length]?.focus();
    };
    addEventListener('pointerdown', down, true); addEventListener('keydown', key, true); addEventListener('blur', onClose);
    return () => { removeEventListener('pointerdown', down, true); removeEventListener('keydown', key, true); removeEventListener('blur', onClose); };
  }, [onClose]);
  return (
    <div ref={ref} className="menu" role="menu" style={{ left: pos.x, top: pos.y }}>
      {menu.items.map((m, i) => (
        <div key={i}>
          {m.sep && <hr />}
          <button role="menuitem" className={m.danger ? 'danger' : ''} disabled={m.disabled} onClick={() => { onClose(); m.act(); }}>
            {m.icon ? <m.icon size={16} /> : <i className="ph" />}<span>{m.label}</span>
          </button>
        </div>
      ))}
    </div>
  );
}
