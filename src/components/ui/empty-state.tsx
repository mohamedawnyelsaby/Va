'use client';
// PATH: src/components/ui/empty-state.tsx
//
// ONE empty state for the whole app.
//
// With the catalogue closed the empty state is the normal state of the app,
// yet every page drew its own: plain grey text on hotels, a bare Cormorant
// line plus a Clear Filters button on attractions and restaurants, an icon
// box with two calls to action on bookings, and a third variation on the
// dashboard. This component is the single shape they all take; the pages keep
// their own words and pass them in.
//
// Usage per page is written down in docs/ui-states.md.

import type { ReactNode } from 'react';
import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import styles from './empty-state.module.css';

export interface EmptyStateAction {
  label: string;
  /** Navigates. Rendered as a link, so it works before hydration. */
  href?: string;
  /** Runs in place (e.g. "Clear filters"). Ignored when href is set. */
  onClick?: () => void;
  kind?: 'primary' | 'outline';
}

export interface EmptyStateProps {
  title: string;
  description?: string;
  /** 'ar' switches the display font to Cairo and the block to RTL. */
  locale?: string;
  icon?: LucideIcon;
  /** Small gold mono label above the title, e.g. 'No results'. */
  overline?: string;
  actions?: EmptyStateAction[];
  size?: 'page' | 'section' | 'compact';
  /** Fine print under the actions: a support address, a reference code. */
  footnote?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  locale = 'en',
  icon: Icon,
  overline,
  actions = [],
  size = 'section',
  footnote,
  className,
}: EmptyStateProps) {
  const isAr = locale === 'ar';

  return (
    <div
      className={[styles.empty, styles[size], isAr ? styles.ar : '', className].filter(Boolean).join(' ')}
      data-testid="empty-state"
      data-size={size}
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {overline ? <p className={styles.overline}>{overline}</p> : null}

      {Icon ? (
        <span className={styles.icon} aria-hidden="true">
          <Icon size={20} strokeWidth={1.25} />
        </span>
      ) : null}

      <h2 className={styles.title}>{title}</h2>

      {description ? <p className={styles.description}>{description}</p> : null}

      {actions.length > 0 ? (
        <div className={styles.actions}>
          {actions.map((action) => {
            const buttonClass = action.kind === 'outline' ? 'vg-btn-outline' : 'vg-btn-primary';
            return action.href ? (
              <Link
                key={action.label}
                href={action.href}
                className={buttonClass}
                style={{ textDecoration: 'none' }}
              >
                {action.label}
              </Link>
            ) : (
              <button key={action.label} type="button" className={buttonClass} onClick={action.onClick}>
                {action.label}
              </button>
            );
          })}
        </div>
      ) : null}

      {footnote ? <p className={styles.footnote}>{footnote}</p> : null}
    </div>
  );
}

export default EmptyState;
