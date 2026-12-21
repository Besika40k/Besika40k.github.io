import type { CSSProperties } from 'react';
import serpentUrl from '@/assets/serpent.svg';
import s from './Serpent.module.scss';

interface SerpentProps {
  className?: string;
}

/** The ouroboros from the rsschool-cv site, recoloured through currentColor. */
export function Serpent({ className }: SerpentProps) {
  return (
    <span
      className={[s.serpent, className].filter(Boolean).join(' ')}
      style={{ '--art': `url(${serpentUrl})` } as CSSProperties}
      aria-hidden="true"
    >
      <span className={s.art} />
    </span>
  );
}
