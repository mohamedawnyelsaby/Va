// PATH: src/components/ui/loading-state.tsx
//
// ONE waiting state for the whole app.
//
// Before this file each route invented its own: a lucide spinner on Tailwind
// tokens (src/app/loading.tsx), a bespoke border ring in the search page's
// Suspense fallback, plain "Loading hotels..." text on the list pages, and
// four hand-written skeleton sets (src/components/ui/vg-skeleton.tsx plus
// copies inside cities and attractions). None was wrong on its own, but the
// app changed appearance every time it waited.
//
// LoadingState keeps one vocabulary: a gold hairline ring for short waits, and
// skeleton shapes that mirror the page that is arriving for content-heavy
// routes. Colours and fonts come only from the existing tokens, so light/dark
// and Arabic/RTL need no extra rules.
//
// Route files use it through <RouteLoading variant=... /> (route-loading.tsx),
// which reads the locale from the URL.

import type { CSSProperties } from 'react';
import styles from './loading-state.module.css';

export type LoadingVariant = 'spinner' | 'cards' | 'list' | 'detail' | 'stats' | 'chat';

export interface LoadingStateProps {
  variant?: LoadingVariant;
  /** 'ar' renders the Arabic label. Anything else renders English. */
  locale?: string;
  /** Override the default label, e.g. 'Loading hotels...'. */
  label?: string;
  /** Number of shapes. Each variant has a sensible default. */
  count?: number;
  className?: string;
}

const DEFAULT_COUNT: Record<Exclude<LoadingVariant, 'spinner'>, number> = {
  cards: 6,
  list: 5,
  detail: 1,
  stats: 3,
  chat: 3,
};

const LABEL = { en: 'Loading', ar: 'جاري التحميل...' } as const;

function cx(...parts: Array<string | false | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/** One skeleton block. The shimmer is a CSS animation, so reduced motion stops it. */
function Block({ width, height, className }: { width?: string; height?: string; className?: string }) {
  const style: CSSProperties = {};
  if (width) {
    style.width = width;
  }
  if (height) {
    style.height = height;
  }
  return <div className={cx(styles.skel, className)} style={style} data-testid="loading-skeleton" />;
}

function Cards({ count }: { count: number }) {
  return (
    <div className={styles.grid} data-testid="loading-cards">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={styles.card} data-testid="loading-card">
          <Block className={styles.thumb} />
          <div className={styles.cardBody}>
            <Block width="72%" className={styles.lineLg} />
            <Block width="48%" className={styles.line} />
            <div className={styles.cardFoot}>
              <Block width="74px" className={styles.lineLg} />
              <Block width="58px" className={styles.line} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function List({ count }: { count: number }) {
  return (
    <div className={styles.list} data-testid="loading-list">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={styles.row} data-testid="loading-row">
          <Block className={styles.rowIcon} />
          <div className={styles.rowBody}>
            <Block width="62%" className={styles.line} />
            <Block width="38%" className={styles.line} />
          </div>
          <div className={styles.rowEnd}>
            <Block width="60px" className={styles.lineLg} />
            <Block width="44px" className={styles.line} />
          </div>
        </div>
      ))}
    </div>
  );
}

function Detail() {
  return (
    <div className={styles.detail} data-testid="loading-detail">
      <div className={styles.detailMain}>
        <Block className={styles.hero} />
        <div className={styles.detailBody}>
          <Block width="58%" className={styles.lineLg} />
          <Block width="34%" className={styles.line} />
          <Block width="86%" className={styles.line} />
          <Block width="78%" className={styles.line} />
          <Block width="64%" className={styles.line} />
        </div>
      </div>
      <div className={styles.detailSide}>
        <Block width="70%" className={styles.lineLg} />
        <Block width="100%" className={styles.line} />
        <Block width="88%" className={styles.line} />
        <Block height="46px" />
      </div>
    </div>
  );
}

function Stats({ count }: { count: number }) {
  return (
    <div className={styles.statsWrap}>
      <div className={styles.stats} data-testid="loading-stats">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className={styles.stat} data-testid="loading-stat">
            <div className={styles.statTop}>
              <Block width="88px" className={styles.line} />
              <Block width="14px" height="14px" />
            </div>
            <Block className={styles.statNum} />
          </div>
        ))}
      </div>
      <List count={2} />
    </div>
  );
}

function Chat({ count }: { count: number }) {
  return (
    <div className={styles.chat} data-testid="loading-chat">
      {Array.from({ length: count }).map((_, i) => {
        const isUser = i % 2 === 1;
        return (
          <div
            key={i}
            className={cx(styles.bubbleRow, isUser && styles.bubbleRowEnd)}
            data-testid="loading-bubble"
          >
            {!isUser && <Block className={styles.avatar} />}
            <Block className={cx(styles.bubble, isUser && styles.bubbleShort)} />
          </div>
        );
      })}
    </div>
  );
}

export function LoadingState({
  variant = 'spinner',
  locale = 'en',
  label,
  count,
  className,
}: LoadingStateProps) {
  const text = label ?? (locale === 'ar' ? LABEL.ar : LABEL.en);
  const shapes = count ?? (variant === 'spinner' ? 0 : DEFAULT_COUNT[variant]);

  return (
    <div
      className={cx(styles.wrap, variant === 'spinner' && styles.centerWrap, className)}
      data-testid="loading-state"
      data-variant={variant}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={text}
    >
      {variant === 'spinner' ? (
        <div className={styles.center}>
          <div className={styles.ring} aria-hidden="true" />
          <p className={styles.label}>{text}</p>
        </div>
      ) : (
        <div className={styles.panel}>
          <p className={styles.srOnly}>{text}</p>
          {variant === 'cards' && <Cards count={shapes} />}
          {variant === 'list' && <List count={shapes} />}
          {variant === 'detail' && <Detail />}
          {variant === 'stats' && <Stats count={shapes} />}
          {variant === 'chat' && <Chat count={shapes} />}
        </div>
      )}
    </div>
  );
}

export default LoadingState;
