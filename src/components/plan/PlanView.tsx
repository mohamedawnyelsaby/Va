'use client';
// PATH: src/components/plan/PlanView.tsx
// The days of a plan. Read-only on a shared page; with controls on the
// traveller's own page.
//
// Every control here maps to one edit the server understands, and every one of
// them says what happened: the row changes, or a sentence explains why it could
// not. Nothing is a button that does nothing.

import { useState, type ReactNode } from 'react';
import type { PlanDocument, PlanItem, TimeOfDay } from '@/lib/plan/schema';
import { TIME_OF_DAY } from '@/lib/plan/schema';
import { planAmount } from '@/lib/plan/display';
import { planWords } from './words';
import s from './plan.module.css';

export interface EditOutcome {
  ok: boolean;
  error?: string;
  detail?: string;
}

interface Props {
  plan: PlanDocument;
  locale: string;
  editable?: boolean;
  onEdit?: (op: Record<string, unknown>) => Promise<EditOutcome>;
}

function formatDay(iso: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(
      new Date(`${iso}T00:00:00`)
    );
  } catch {
    return iso;
  }
}

function amount(value: number, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value);
  } catch {
    return String(Math.round(value));
  }
}

export function PlanView({ plan, locale, editable = false, onEdit }: Props) {
  // The words are built here, from the locale, rather than handed in: a page
  // that renders this from the server cannot pass an object that contains
  // functions across the server/client boundary.
  const words = planWords(locale);
  const [openItem, setOpenItem] = useState<string | null>(null);
  const [openDay, setOpenDay] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ key: string; text: string } | null>(null);
  const [replaceText, setReplaceText] = useState('');
  const [addText, setAddText] = useState('');
  const [moveTo, setMoveTo] = useState<number>(1);
  const [timeValue, setTimeValue] = useState<TimeOfDay>('morning');

  const explain = (outcome: EditOutcome): string => {
    switch (outcome.error) {
      case 'duplicate_item':
        return words.duplicateItem(outcome.detail ?? '');
      case 'day_full':
        return words.dayFull;
      case 'ai_timeout':
        return words.timeout;
      case 'ai_malformed':
        return words.malformed;
      case 'ai_unavailable':
        return words.notConfigured;
      case 'ai_busy':
        return words.retry;
      default:
        return words.editFailed;
    }
  };

  async function run(key: string, op: Record<string, unknown>) {
    if (!onEdit) {return;}
    setBusy(key);
    setError(null);
    try {
      const outcome = await onEdit(op);
      if (!outcome.ok) {
        setError({ key, text: explain(outcome) });
        return;
      }
      setOpenItem(null);
      setOpenDay(null);
      setReplaceText('');
      setAddText('');
    } finally {
      setBusy(null);
    }
  }

  // Two numbers, each isolated: inside an Arabic sentence the bidi algorithm
  // would otherwise throw the duration to the other end of the line.
  const meta = (item: PlanItem): ReactNode => {
    const parts: ReactNode[] = [];
    if (item.durationMin) {
      parts.push(
        <bdi key="duration">
          {amount(item.durationMin, locale)} {words.minute}
        </bdi>
      );
    }
    if (item.cost) {
      // Pi only: the stored unit may be fiat on an older plan, and planAmount()
      // converts it with the same rates the server charges with. Printing the
      // unit is what put a dollar figure under a card that says costs are in Pi.
      parts.push(
        <bdi key="cost">
          ≈ {planAmount(item.cost.amount, item.cost.unit)}
        </bdi>
      );
    }
    if (parts.length === 0) {return null;}
    return parts.map((part, index) => (
      <span key={index}>
        {index > 0 ? ' · ' : null}
        {part}
      </span>
    ));
  };

  return (
    <div>
      {plan.days.map((day) => (
        <section key={day.dayNumber} className={s.day}>
          <header className={s.dayHead}>
            <span className={s.dayLabel}>
              {words.day} {day.dayNumber}
            </span>
            <span className={s.dayDate}>{formatDay(day.date, locale)}</span>
            {day.area ? <span className={s.area}>{day.area}</span> : null}
          </header>

          {day.items.length === 0 ? (
            <p className={s.emptyDay}>{words.nothingPlanned}</p>
          ) : (
            <ul className={s.items}>
              {day.items.map((item) => {
                const key = `item:${item.id}`;
                const open = openItem === item.id;
                return (
                  <li key={item.id} className={s.item}>
                    <div className={s.itemHead}>
                      <span className={s.time}>{words[item.timeOfDay]}</span>
                      <div className={s.itemBody}>
                        <span className={s.itemTitle}>{item.title}</span>
                        {meta(item) ? <span className={s.itemMeta}>{meta(item)}</span> : null}
                        {item.note ? <span className={s.itemMeta}>{item.note}</span> : null}
                      </div>
                      {editable ? (
                        <button
                          type="button"
                          className={s.more}
                          aria-expanded={open}
                          aria-label={`${words.replace} ${item.title}`}
                          onClick={() => {
                            setOpenItem(open ? null : item.id);
                            setError(null);
                            setReplaceText('');
                            setMoveTo(day.dayNumber);
                            setTimeValue(item.timeOfDay);
                          }}
                        >
                          ⋯
                        </button>
                      ) : null}
                    </div>

                    {editable && open ? (
                      <div className={s.panel}>
                        <div className={s.row}>
                          <button
                            type="button"
                            className={`${s.btn} ${s.btnDanger}`}
                            disabled={busy === key}
                            onClick={() => run(key, { op: 'item.remove', itemId: item.id })}
                          >
                            {busy === key ? words.saving : words.remove}
                          </button>
                        </div>

                        <div className={s.row}>
                          <input
                            className={s.field}
                            value={replaceText}
                            maxLength={200}
                            placeholder={words.replacePlaceholder}
                            onChange={(event) => setReplaceText(event.target.value)}
                          />
                          <button
                            type="button"
                            className={`${s.btn} ${s.btnGold}`}
                            disabled={busy === key}
                            onClick={() =>
                              run(key, {
                                op: 'item.replace',
                                itemId: item.id,
                                instruction: replaceText.trim() || undefined,
                              })
                            }
                          >
                            {words.replace}
                          </button>
                        </div>

                        <div className={s.row}>
                          <span className={s.label}>{words.moveTo}</span>
                          <select
                            className={s.field}
                            value={moveTo}
                            onChange={(event) => setMoveTo(Number(event.target.value))}
                          >
                            {plan.days.map((option) => (
                              <option key={option.dayNumber} value={option.dayNumber}>
                                {words.day} {option.dayNumber} · {formatDay(option.date, locale)}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className={s.btn}
                            disabled={busy === key || moveTo === day.dayNumber}
                            onClick={() => run(key, { op: 'item.move', itemId: item.id, toDayNumber: moveTo })}
                          >
                            {words.move}
                          </button>
                        </div>

                        <div className={s.row}>
                          <span className={s.label}>{words.time}</span>
                          <select
                            className={s.field}
                            value={timeValue}
                            onChange={(event) => setTimeValue(event.target.value as TimeOfDay)}
                          >
                            {TIME_OF_DAY.map((slot) => (
                              <option key={slot} value={slot}>
                                {words[slot]}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className={s.btn}
                            disabled={busy === key || timeValue === item.timeOfDay}
                            onClick={() => run(key, { op: 'item.time', itemId: item.id, timeOfDay: timeValue })}
                          >
                            {words.setTime}
                          </button>
                        </div>

                        {error && error.key === key ? <p className={s.error}>{error.text}</p> : null}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}

          {editable ? (
            <div className={s.dayActions}>
              <button
                type="button"
                className={s.textBtn}
                disabled={busy === `day:${day.dayNumber}`}
                onClick={() => run(`day:${day.dayNumber}`, { op: 'day.regenerate', dayNumber: day.dayNumber })}
              >
                {busy === `day:${day.dayNumber}` ? words.building : words.regenerateDay}
              </button>

              {openDay === day.dayNumber ? (
                <div className={s.row} style={{ flex: 1 }}>
                  <input
                    className={s.field}
                    value={addText}
                    maxLength={200}
                    placeholder={words.addPlaceholder}
                    onChange={(event) => setAddText(event.target.value)}
                  />
                  <button
                    type="button"
                    className={`${s.btn} ${s.btnGold}`}
                    disabled={busy === `add:${day.dayNumber}`}
                    onClick={() =>
                      run(`add:${day.dayNumber}`, {
                        op: 'item.add',
                        dayNumber: day.dayNumber,
                        instruction: addText.trim() || undefined,
                      })
                    }
                  >
                    {words.add}
                  </button>
                  <button type="button" className={s.btn} onClick={() => setOpenDay(null)}>
                    {words.cancel}
                  </button>
                </div>
              ) : (
                <button type="button" className={s.textBtn} onClick={() => { setOpenDay(day.dayNumber); setError(null); }}>
                  {words.addToDay}
                </button>
              )}

              {day.items.length > 4 ? <p className={s.hint}>{words.dayFullHint}</p> : null}
              {error && error.key === `day:${day.dayNumber}` ? <p className={s.error}>{error.text}</p> : null}
              {error && error.key === `add:${day.dayNumber}` ? <p className={s.error}>{error.text}</p> : null}
            </div>
          ) : null}
        </section>
      ))}
    </div>
  );
}
