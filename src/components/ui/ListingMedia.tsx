'use client';
// PATH: src/components/ui/ListingMedia.tsx
//
// A listing's own photo, or a designed placeholder when it has none.
//
// The catalogue pages used to fall back to a stock Unsplash photo, so a hotel
// with no image was shown a photograph of a different property. A listing with
// no photo now renders an empty state instead: no <Image>, no borrowed
// picture, and the label says there is no photo.

import Image from 'next/image';
import type { CSSProperties } from 'react';
import { ImageOff } from 'lucide-react';
import { VG } from '@/lib/tokens';

export type ListingMediaVariant = 'hero' | 'card' | 'thumb';

interface ListingMediaProps {
  /** The listing's own photo. Empty / null / undefined renders the placeholder. */
  src?: string | null;
  /** The listing's name, used as the photo's alt text. */
  alt: string;
  variant?: ListingMediaVariant;
  sizes?: string;
  /** Goes to <Image> only: hover and scale classes belong to the photo, not the placeholder. */
  className?: string;
  imageStyle?: CSSProperties;
  priority?: boolean;
}

const LAYOUT: Record<ListingMediaVariant, { ring: number; icon: number; label: boolean; note: boolean; paddingBottom: string }> = {
  hero:  { ring: 92, icon: 32, label: true,  note: true,  paddingBottom: '10%' },
  card:  { ring: 58, icon: 22, label: true,  note: false, paddingBottom: '18%' },
  thumb: { ring: 34, icon: 15, label: false, note: false, paddingBottom: '0' },
};

export function ListingMedia({ src, alt, variant = 'card', sizes, className, imageStyle, priority }: ListingMediaProps) {
  const photo = typeof src === 'string' && src.trim() !== '' ? src : null;

  if (!photo) {
    const { ring, icon, label, note, paddingBottom } = LAYOUT[variant];
    // With a label the visible text says it; the icon-only thumb needs a name.
    const name = label ? {} : { role: 'img', 'aria-label': `No photo available for ${alt}` };
    return (
      <div
        data-testid="listing-media-empty"
        {...name}
        style={{
          position: 'absolute', inset: 0,
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          gap: label ? '0.7rem' : 0,
          padding: `0 1.25rem ${paddingBottom}`,
          boxSizing: 'border-box',
          background: 'radial-gradient(120% 90% at 50% 0%, var(--vg-gold-dim) 0%, transparent 68%), var(--vg-bg-surface)',
          border: '1px solid var(--vg-border)',
          overflow: 'hidden',
        }}
      >
        <span
          aria-hidden="true"
          style={{
            width: ring, height: ring, borderRadius: '50%',
            border: '1px solid var(--vg-gold-border)',
            background: 'var(--vg-gold-dim)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--vg-gold)', flexShrink: 0,
          }}
        >
          <ImageOff size={icon} strokeWidth={1.25} />
        </span>
        {label && (
          <>
            <span aria-hidden="true" style={{ width: variant === 'hero' ? '46px' : '28px', height: '1px', background: 'var(--vg-gold-border)' }} />
            <span
              style={{
                fontFamily: 'var(--font-space-mono)',
                fontSize: VG.font.micro,
                letterSpacing: VG.tracking.normal,
                textTransform: 'uppercase',
                color: 'var(--vg-text-3)',
                textAlign: 'center',
              }}
            >
              No photo
            </span>
            {note && (
              <span
                style={{
                  fontFamily: 'var(--font-dm-sans)',
                  fontSize: VG.font.small,
                  color: 'var(--vg-text-3)',
                  textAlign: 'center',
                  maxWidth: '34ch',
                }}
              >
                This listing has no photographs yet.
              </span>
            )}
          </>
        )}
      </div>
    );
  }

  return (
    <Image
      src={photo}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      className={className}
      style={imageStyle}
    />
  );
}
