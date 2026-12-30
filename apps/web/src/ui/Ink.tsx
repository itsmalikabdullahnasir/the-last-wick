import Link from 'next/link';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { Role } from '@lantern/shared';
import { brushStroke, hashText, tornSheet, underline } from './brushPath';
import { ROLE } from '@/art/palettes';

type Tone = 'ember' | 'gold' | 'teal' | 'blue' | 'rose';
export interface InkButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: Tone;
  size?: 'l' | 'm' | 's';
  children: ReactNode;
  label?: string;
}
/** A brush stroke you can press. Grey ink until the light, a hover or focus wets it. */
export function InkButton({ tone = 'ember', size = 'm', children, className = '', label, ...rest }: InkButtonProps) {
  const d = brushStroke(hashText(label ?? (typeof children === 'string' ? children : tone)));
  return (
    <button data-ink className={`inkbtn tone-${tone} size-${size} ${className}`} aria-label={label} {...rest}>
      <svg className="stroke dry" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true"><path d={d} /></svg>
      <svg className="stroke wet" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true"><path d={d} /></svg>
      <span className="txt">{children}</span>
    </button>
  );
}
/** Quiet text with a brushed underline. */
export function InkLink({ href, children, onClick, className = '' }: { href?: string; children: string; onClick?: () => void; className?: string }) {
  const inner = (
    <>
      {children}
      <svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true"><path d={underline(hashText(children))} /></svg>
    </>
  );
  return href ? <Link href={href} data-ink className={`inklink ${className}`}>{inner}</Link> : <button type="button" data-ink className={`inklink ${className}`} onClick={onClick}>{inner}</button>;
}
/** A torn sheet for longer reading. */
export function Sheet({ children, className = '', seed = 3 }: { children: ReactNode; className?: string; seed?: number }) {
  return (
    <div className={`sheet ${className}`}>
      <svg viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden="true"><path d={tornSheet(seed)} /></svg>
      <div className="sheet-in">{children}</div>
    </div>
  );
}
/** Role marks: a different shape for every role, so colour is never the only clue. */
export function RoleMark({ role, size = 26, dry = false }: { role: Role; size?: number; dry?: boolean }) {
  const p = { ember: 'M12 22 C5 20 4 14 7 10 C8 13 10 12 10 9 C10 6 11 3 13 1 C13 6 19 8 19 14 C19 19 16 22 12 22Z', weaver: 'M12 2.5 A9.5 9.5 0 1 1 11.9 2.5Z M12 8.4 A3.6 3.6 0 1 0 12.1 8.4Z', warden: 'M3 3.5 H21 V13 C21 18 16 21 12 23 C8 21 3 18 3 13Z', moth: 'M12 1 L22 12 L12 23 L2 12Z' }[role];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="rolemark" aria-hidden="true">
      <path d={p} fill={dry ? 'none' : ROLE[role].color} fillRule="evenodd" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
/** Display lettering in two layers: dry ink below, watercolour above. */
export function InkTitle({ children, as: Tag = 'h1', className = '' }: { children: string; as?: 'h1' | 'h2'; className?: string }) {
  return (
    <Tag className={`inktitle ${className}`} data-ink>
      <span className="dry">{children}</span>
      <span className="wet" aria-hidden="true">{children}</span>
    </Tag>
  );
}

/** Tallow's mark: a candle gone out. */
export function TallowMark() {
  return <svg className="tallowmark" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 22 C6 15 7 11 8 8 C10 7 14 7 16 8 C17 12 18 16 17 22Z M12 8 C12 5 15 5 14 2 M10 13 V15 M14 13 V15" /></svg>;
}
