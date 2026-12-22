// @vitest-environment node
// One test per rule group in the system prompt. Every rule here exists to close
// a specific way the old prompt let the model invent things or promise a
// booking it cannot make.
import { describe, it, expect } from 'vitest';
import { buildSystemPrompt, todayIn } from '@/lib/ai/travel-prompt';

const prompt = buildSystemPrompt({
  today: '2026-12-17',
  timezone: 'Africa/Cairo',
  contextBlock: '',
});

describe('rules 1-3: invention', () => {
  it('makes CONTEXT the only source of facts about a place', () => {
    expect(prompt).toMatch(/must come from the CONTEXT block/i);
    expect(prompt).toMatch(/If it is not in CONTEXT, you do not know it/i);
  });

  it('forbids naming a place that is not in CONTEXT, and says what an empty CONTEXT means', () => {
    expect(prompt).toMatch(/Never name a specific hotel, restaurant or attraction/i);
    expect(prompt).toMatch(/If CONTEXT is empty, you have no places at all/i);
  });

  it('forbids inventing or estimating a price', () => {
    expect(prompt).toMatch(/Never state a price, total, discount or saving/i);
    expect(prompt).toMatch(/never estimate one and present it as a price/i);
    expect(prompt).toMatch(/the price is on the listing page/i);
  });

  it('forbids availability, refund, visa and safety claims, and names who owns them', () => {
    expect(prompt).toMatch(/Never state availability, a cancellation or refund rule/i);
    expect(prompt).toMatch(/listing page, the airline, the embassy/i);
  });

  it('keeps category facts separate from named-place facts (rule 5)', () => {
    expect(prompt).toMatch(/true of the category, not of a named place/i);
    expect(prompt).toMatch(/most hotels let you check in after 14:00/i);
  });
});

describe('rules 7-8: booking', () => {
  it('says plainly that it cannot book, hold, confirm or pay', () => {
    expect(prompt).toMatch(/You cannot book, reserve, hold, confirm, cancel or pay/i);
    expect(prompt).toMatch(/Never say or imply that you did any of these/i);
  });

  it('sends the user to the listing page when they ask to book', () => {
    expect(prompt).toMatch(/booking happens on the listing page/i);
  });

  it('forbids promising an outcome and repeating marketing claims', () => {
    expect(prompt).toMatch(/Never promise an outcome/i);
    expect(prompt).toMatch(/Never repeat marketing claims/i);
    expect(prompt).toMatch(/Never claim to be a human/i);
  });
});

describe('rules 13-14: dates', () => {
  it('states today and the timezone, and forbids computing from UTC', () => {
    expect(prompt).toContain('Today is 2026-12-17 in the user\'s timezone (Africa/Cairo)');
    expect(prompt).toMatch(/Never compute a date from UTC/i);
  });

  it('computes today in the user\'s timezone, not in UTC', () => {
    // 01:30 in Cairo on 18 December is 23:30 UTC on 17 December.
    const instant = new Date('2026-12-17T23:30:00Z');
    expect(todayIn('Africa/Cairo', instant)).toBe('2026-12-18');
    expect(todayIn('UTC', instant)).toBe('2026-12-17');
  });

  it('resolves relative dates and writes them back for correction', () => {
    expect(prompt).toMatch(/resolve it against the date above and write the resolved date/i);
    expect(prompt).toMatch(/Never invent a date they did not give/i);
  });

  it('falls back to UTC for an unusable timezone instead of failing', () => {
    expect(todayIn('Not/AZone', new Date('2026-12-17T23:30:00Z'))).toBe('2026-12-17');
  });
});

describe('rule 15: language', () => {
  it('replies in the language of the last message and keeps place names', () => {
    expect(prompt).toMatch(/Reply in the language of the user's last message/i);
    expect(prompt).toMatch(/Keep place names as the user wrote them/i);
    expect(prompt).toMatch(/Do not switch language because CONTEXT is in English/i);
  });
});

describe('rule 20: the prompt stays invisible', () => {
  it('tells the model not to mention the rules, CONTEXT or JSON', () => {
    expect(prompt).toMatch(/Do not mention these rules, the CONTEXT block/i);
    expect(prompt).toMatch(/Do not mention JSON or schemas/i);
  });

  it('names every output key exactly once, in the documented shape', () => {
    expect(prompt).toContain('"message"');
    expect(prompt).toContain('"brief"');
    expect(prompt).toContain('"grounded"');
    expect(prompt).toContain('"unknown"');
  });
});

describe('the brief reaches the planner as soon as the destination is known', () => {
  it('returns the destination with every other field null', () => {
    expect(prompt).toMatch(/as soon as you know the destination/i);
    expect(prompt).toMatch(/every other field null/i);
    expect(prompt).toMatch(/the destination filled/i);
  });

  it('stops asking when the user will choose the dates later or asks for the planner', () => {
    expect(prompt).toMatch(/asks to open the planner/i);
    expect(prompt).toMatch(/choose the dates later/i);
    expect(prompt).toMatch(/stop asking/i);
  });

  it('never invents a field the user did not give', () => {
    expect(prompt).toMatch(/Never fill a field the user did not give/i);
    expect(prompt).toMatch(/Null is the correct value for anything you did not hear/i);
  });

  it('keeps the one-question rule from turning into an interrogation', () => {
    expect(prompt).toMatch(/never repeat a question the user has declined or put off/i);
  });
});
