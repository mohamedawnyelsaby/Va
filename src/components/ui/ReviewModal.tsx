'use client';
// PATH: src/components/ui/ReviewModal.tsx
//
// Every string here comes from the translations module (row 4 of the Phase 1
// review): the modal was hardcoded English, so an Arabic visitor wrote their
// review in an English form. Each star is now named ("3 out of 5 stars") and
// the star glyph is hidden from the accessible name (row 9).
import { useState } from 'react';
import { X } from 'lucide-react';
import { VG, monoLabel } from '@/lib/tokens';
import { useToast } from '@/components/ui/use-toast';
import { t } from '@/lib/i18n/translations';

interface ReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  itemId: string;
  itemName: string;
  itemType: 'hotel' | 'attraction' | 'restaurant';
  /** Page language: every string in the modal is read from it. */
  locale: string;
}

export function ReviewModal({ isOpen, onClose, itemId, itemName, itemType, locale }: ReviewModalProps) {
  const c = t(locale).reviewModal;
  const { toast } = useToast();
  const [rating, setRating] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) {return null;}

  const handleSubmit = async () => {
    if (!rating) { toast({ title: c.selectRating, variant: 'destructive' }); return; }
    if (comment.length < 10) { toast({ title: c.commentTooShort, variant: 'destructive' }); return; }

    setLoading(true);
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId, itemType, rating, title, comment }),
      });
      const data = await res.json();
      // FE-15: the server's validation message is not a sentence for a person -
      // it names a schema path and a bound. The localized failure copy is.
      if (!res.ok) {throw new Error(c.submitFailed);}
      toast({ title: c.success, variant: 'success' });
      onClose();
      setRating(0); setTitle(''); setComment('');
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : c.genericError, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box',
    background: 'var(--vg-bg-surface)', border: '1px solid var(--vg-border)',
    padding: '0.75rem 0.9rem', fontFamily: 'var(--app-font, var(--font-ar))',
    fontSize: VG.font.body, color: 'var(--vg-text)', outline: 'none',
    transition: 'border-color 0.2s',
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 8000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}
      onClick={onClose}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(3,2,10,0.8)' }} />
      <div style={{ position: 'relative', zIndex: 1, background: 'var(--vg-bg-card)', border: '1px solid var(--vg-gold-border)', width: '100%', maxWidth: '480px' }}
        onClick={e => e.stopPropagation()}>
        <div style={{ height: '2px', background: 'linear-gradient(to right, var(--vg-gold), var(--vg-gold-2))' }} />
        <div style={{ padding: '1.8rem' }}>

          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem' }}>
            <div>
              <div className="vg-overline" style={{ marginBottom: '0.5rem' }}>{c.title}</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.3rem', fontWeight: 300, color: 'var(--vg-text)' }}>{itemName}</div>
            </div>
            <button type="button" onClick={onClose} aria-label={c.close} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--vg-text-3)', padding: '0.25rem', minWidth: '44px', minHeight: '44px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <X size={18} aria-hidden />
            </button>
          </div>

          {/* Stars: each one is a named control, the glyph itself is decoration. */}
          <div style={{ marginBottom: '1.2rem' }}>
            <div style={{ ...monoLabel, display: 'block', marginBottom: '0.5rem' }}>{c.rating}</div>
            <div style={{ display: 'flex', gap: '0.3rem' }}>
              {[1,2,3,4,5].map(s => (
                <button key={s} type="button" onClick={() => setRating(s)} onMouseEnter={() => setHovered(s)} onMouseLeave={() => setHovered(0)}
                  aria-label={c.starTemplate.replace('{n}', String(s))}
                  aria-pressed={rating === s}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.2rem', minWidth: '44px', minHeight: '44px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.6rem', color: s <= (hovered || rating) ? 'var(--vg-star)' : 'var(--vg-border)', transition: 'color 0.15s' }}>
                  <span aria-hidden>★</span>
                </button>
              ))}
            </div>
          </div>

          {/* Title */}
          <div style={{ marginBottom: '1rem' }}>
            <label style={{ ...monoLabel, display: 'block', marginBottom: '0.5rem' }}>{c.titleOptional}</label>
            <input value={title} onChange={e => setTitle(e.target.value)} placeholder={c.titlePlaceholder} style={inputStyle}
              minLength={3} maxLength={120} aria-describedby="review-title-hint"
              onFocus={e => e.target.style.borderColor = 'var(--vg-gold-border)'}
              onBlur={e => e.target.style.borderColor = 'var(--vg-border)'} />
            <div id="review-title-hint" style={{ ...monoLabel, marginTop: '0.3rem', fontSize: '0.55rem', color: 'var(--vg-text-3)' }}>
              {c.titleHint}
            </div>
          </div>

          {/* Comment */}
          <div style={{ marginBottom: '1.5rem' }}>
            <label style={{ ...monoLabel, display: 'block', marginBottom: '0.5rem' }}>{c.comment}</label>
            <textarea value={comment} onChange={e => setComment(e.target.value)} placeholder={c.commentPlaceholder} rows={4} maxLength={2000}
              style={{ ...inputStyle, resize: 'vertical', minHeight: '100px' }}
              onFocus={e => e.target.style.borderColor = 'var(--vg-gold-border)'}
              onBlur={e => e.target.style.borderColor = 'var(--vg-border)'} />
            <div style={{ ...monoLabel, marginTop: '0.3rem', fontSize: '0.55rem', color: comment.length < 10 ? 'var(--red)' : 'var(--vg-text-3)' }}>
              {c.charsTemplate.replace('{count}', String(comment.length))}
            </div>
          </div>

          <button onClick={handleSubmit} disabled={loading} className="vg-btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '0.9rem', opacity: loading ? 0.6 : 1 }}>
            {loading ? c.submitting : c.submit}
          </button>
        </div>
      </div>
    </div>
  );
}
