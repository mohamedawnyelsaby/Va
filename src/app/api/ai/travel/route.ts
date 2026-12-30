// src/app/api/ai/travel/route.ts
// 🧠 Logy AI — Global Multilingual Travel Assistant

import { NextRequest, NextResponse } from 'next/server';

import { z } from 'zod';
import { writeBudgetAudit } from '@/lib/ai/budget-audit';
import { logger } from '@/lib/logger';
import { safeError } from '@/lib/log-redact';
import { FETCH_TIMEOUT_MS, GEMINI_MODELS, GEMINI_TIMEOUT_MS } from '@/lib/ai/travel-timeouts';
import { buildSystemPrompt, todayIn } from '@/lib/ai/travel-prompt';
import { getSession } from '@/lib/auth/session';
import { checkRateLimit } from '@/lib/rate-limit';
import {
  AI_MAX_OUTPUT_TOKENS,
  chargeAiBudget,
  chargeAiUserBudget,
  refundAiBudget,
  refundAiUserBudget,
} from '@/lib/ai/daily-ceiling';
import { captureException, captureMessage } from '@/lib/monitoring/sentry';
import { MAX_TRIP_DAYS, daysBetween } from '@/lib/plan/schema';

// SECURITY / COST FIXES
// - Rate limited (this endpoint spends paid Gemini / OpenAI / RapidAPI quota
//   and used to be completely open).
// - Signed in: it spends the owner's provider key, so a visitor signs in with
//   Pi first.
// - Checked in this order: rate limit, body, sign-in, then the budget. It used
//   to charge the day's budget BEFORE validating the body, so ~200 anonymous
//   POSTs with an empty body spent the whole day without one provider call and
//   every real user got 429 ai_budget_exhausted until UTC midnight. A request
//   refused after the charge now gives the charge back.
// - Input validated & capped: message length, history length, and roles are
//   restricted to user/assistant (a client could previously inject arbitrary
//   roles / huge histories).
// - The Gemini key travels in a header, not in the URL (URLs end up in logs).
// - Every outbound request has a timeout.
// - LLM-produced search params are validated before reaching RapidAPI.
// - Model names are configurable via env instead of hardcoded, so a
//   deprecated/retired model (Gemini has retired several `-latest` and
//   preview aliases before) doesn't silently take the whole assistant down
//   until someone notices and redeploys.
// - When every provider fails, this is now reported to Sentry instead of
//   only logging locally — previously the user just saw a generic "I am a
//   bit busy" message forever with nobody alerted.

export const maxDuration = 60;

const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

const requestSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  // The browser's IANA timezone, so "today" and relative dates are computed
  // where the user is. Optional: the route also reads Vercel's header.
  timezone: z.string().max(64).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      })
    )
    .max(20)
    .default([]),
});

interface ChatMessage {
  role: string;
  content: string;
}

interface AiResponse {
  message: string;
  action: 'chat' | 'search_hotels';
  brief?: unknown;
}

/** What the assistant understood about the trip, and nothing it did not hear. */
interface TravelBrief {
  destination: string;
  startDate: string | null;
  endDate: string | null;
  adults: number | null;
  budget: { amount: number; currency: string } | null;
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// The model's brief, field by field. A field it got wrong is dropped instead of
// failing the whole reply: the traveller still gets the answer, and the planner
// asks for whatever is missing.
const briefFromModel = z.object({
  destination: z.string().trim().max(80).nullish().catch(null),
  startDate: isoDate.nullish().catch(null),
  endDate: isoDate.nullish().catch(null),
  adults: z.number().finite().nullish().catch(null),
  budget: z
    .object({ amount: z.number().finite().positive().max(1_000_000), currency: z.string().trim().length(3) })
    .nullish()
    .catch(null),
});

/**
 * The brief as the chat page can use it. Dates the planner would refuse - a trip
 * over MAX_TRIP_DAYS, or an end before a start - are dropped rather than
 * shortened, so the planner asks for dates instead of planning a length the
 * traveller never chose. MAX_TRIP_DAYS is the one constant the prompt, this
 * route and the planner all read.
 */
function readBrief(value: unknown): TravelBrief | null {
  const parsed = briefFromModel.safeParse(value);
  if (!parsed.success) {return null;}

  const destination = parsed.data.destination?.trim() ?? '';
  if (!destination) {return null;}

  const start = parsed.data.startDate ?? null;
  const end = parsed.data.endDate ?? null;
  const datesUsable = start !== null && end !== null && end >= start && daysBetween(start, end) <= MAX_TRIP_DAYS;
  const adults =
    typeof parsed.data.adults === 'number' ? Math.min(12, Math.max(1, Math.round(parsed.data.adults))) : null;

  return {
    destination,
    startDate: datesUsable ? start : null,
    endDate: datesUsable ? end : null,
    adults,
    budget: parsed.data.budget
      ? { amount: parsed.data.budget.amount, currency: parsed.data.budget.currency.toUpperCase() }
      : null,
  };
}

export async function POST(request: NextRequest) {
  const limited = await checkRateLimit(request, 'ai');
  if (limited) {return limited;}

  // Order matters: a request that cannot run must not touch the day's budget.
  // The body is validated first, then the caller is identified, and only then
  // is anything charged (see the header: charging first let an empty body spend
  // the whole day without one provider call).
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  const { message, history } = parsed.data;

  // This endpoint spends the owner's provider key, so it is for signed-in
  // people only. A visitor signs in with Pi and comes back.
  const session = await getSession().catch(() => null);
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json(
      {
        success: false,
        error: 'sign_in_required',
        message: 'Sign in with Pi to use the travel assistant.',
      },
      { status: 401 }
    );
  }

  // A hard ceiling on the day's output tokens, shared by every caller. The
  // per-IP limit above cannot bound a rotating-IP flood, and every request
  // here spends the owner's provider key. It fails closed and says why.
  const budget = await chargeAiBudget('travel');
  if (!budget.allowed) {
    return NextResponse.json(
      {
        success: false,
        error: 'ai_budget_exhausted',
        message: `The app's daily AI budget (${budget.ceiling} output tokens) is used up. It resets at ${budget.resetAt.toISOString()}. This is a spending cap, not an outage.`,
        resetAt: budget.resetAt.toISOString(),
        limit: budget.ceiling,
      },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.max(1, Math.ceil((budget.resetAt.getTime() - Date.now()) / 1000))),
        },
      }
    );
  }

  // A second ceiling, per person, so one signed-in account cannot spend the
  // shared day on its own. This request never ran, so the shared charge it just
  // took goes back.
  const userBudget = await chargeAiUserBudget('travel', userId);
  if (!userBudget.allowed) {
    await refundAiBudget('travel');
    return NextResponse.json(
      {
        success: false,
        error: 'ai_user_budget_exhausted',
        message: `Your daily AI budget (${userBudget.ceiling} output tokens) is used up. It resets at ${userBudget.resetAt.toISOString()}; the shared budget is untouched.`,
        resetAt: userBudget.resetAt.toISOString(),
        limit: userBudget.ceiling,
      },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.max(1, Math.ceil((userBudget.resetAt.getTime() - Date.now()) / 1000))),
        },
      }
    );
  }

  // A function killed at maxDuration never reaches the refund below, and the day's
  // budget is spent with nothing to find. The reservation is written before the
  // provider call and released when the budget goes back, so a reservation with
  // no release is a request that died holding the day's budget (DATA-2).
  const reservationId = `travel:${userId}:${crypto.randomUUID()}`;
  await writeBudgetAudit('ai_budget_reserved', reservationId, AI_MAX_OUTPUT_TOKENS.travel);

  // Both charges are held from here. Anything that ends this request without an
  // answer gives them back, so a refusal never costs the day's budget.
  let keepsCharge = false;

  try {
    const messages = [...history, { role: 'user', content: message }];

    const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
    
    // Either provider is enough: the model loop below simply yields no Gemini
    // models without a key, and the OpenAI branch runs. Refusing here when
    // OpenAI was configured answered 500 for every message (DATA-11).
    if (!GEMINI_API_KEY && !process.env.OPENAI_API_KEY) {
      return NextResponse.json({ error: 'AI not configured', message: 'AI service not available' }, { status: 500 });
    }

    // The user's timezone, not UTC: a date computed in UTC is a day behind for
    // anyone east of Greenwich after midnight. Vercel sets the header; the
    // client may send its own; UTC is the last resort and is named as such.
    const timezone =
      (request.headers.get('x-vercel-ip-timezone') || parsed.data.timezone || 'UTC').slice(0, 64);
    const today = todayIn(timezone);
    const systemPrompt = buildSystemPrompt({ today, timezone, contextBlock: '' });

    // Build Gemini messages
    const geminiMessages = messages.map((m: ChatMessage) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: typeof m.content === 'string' ? m.content : JSON.stringify(m.content) }],
    }));

    const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
    let aiText = '{}';
    
    // Try Gemini first, fallback to OpenAI
    let geminiSuccess = false;
    const geminiErrors: string[] = [];

    for (const model of GEMINI_MODELS) {
      // A timeout or network error used to throw straight out of this loop and
      // fail the request with a 500 -- the next model and the OpenAI fallback
      // were never tried. Treat it like any other per-model failure.
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: 'POST',
            signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY ?? '' },
            body: JSON.stringify({
              system_instruction: { parts: [{ text: systemPrompt }] },
              contents: geminiMessages,
              generationConfig: { maxOutputTokens: 1000, temperature: 0.7 },
            }),
          }
        );

        if (res.status === 429) {geminiErrors.push(`${model}: rate limited`); continue;}

        const data = await res.json();
        if (data.error) {geminiErrors.push(`${model}: ${data.error?.message || 'unknown error'}`); continue;}

        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) { aiText = text; geminiSuccess = true; break; }
        geminiErrors.push(`${model}: empty response`);
      } catch (err) {
        const reason = err instanceof Error ? err.name || err.message : String(err);
        geminiErrors.push(`${model}: ${reason}`);
        logger.warn(`[ai/travel] Gemini ${model} failed (${reason}), trying next provider`);
      }
    }

    let openAiError: string | undefined;

    // Fallback to OpenAI if Gemini failed
    if (!geminiSuccess && OPENAI_API_KEY) {
      logger.log('Falling back to OpenAI...');
      try {
        const oaiRes = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${OPENAI_API_KEY}`,
          },
          body: JSON.stringify({
            model: OPENAI_MODEL,
            max_tokens: 1000,
            messages: [
              { role: 'system', content: systemPrompt },
              ...messages.map((m: ChatMessage) => ({
                role: m.role === 'assistant' ? 'assistant' : 'user',
                content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content),
              })),
            ],
          }),
        });
        const oaiData = await oaiRes.json();
        const oaiText = oaiData.choices?.[0]?.message?.content;
        if (oaiText) {aiText = oaiText;}
        else {
          openAiError = oaiData.error?.message || 'empty response';
          logger.error('OpenAI error:', safeError(oaiData.error));
        }
      } catch (err) {
        openAiError = err instanceof Error ? err.message : String(err);
        logger.error('OpenAI request failed:', safeError(err));
      }
    }

    if (aiText === '{}' || !aiText) {
      // Every configured provider failed (or none are configured beyond the
      // required GEMINI_API_KEY) — this needs a human, not just a log line.
      const summary = [
        `Gemini: ${geminiErrors.length ? geminiErrors.join('; ') : 'no models attempted'}`,
        OPENAI_API_KEY ? `OpenAI: ${openAiError || 'not attempted'}` : 'OpenAI: not configured',
      ].join(' | ');
      logger.error('[ai/travel] All providers failed:', summary);
      captureMessage(`Logy AI: all providers failed — ${summary}`, 'error');

      return NextResponse.json({
        success: false,
        error: 'AI_UNAVAILABLE',
        message: 'Travel assistant unavailable. Please try again.',
      }, { status: 503 });
    }
    
    const aiText2 = aiText;

    let aiResponse: AiResponse = { message: '', action: 'chat' };
    try {
      const jsonMatch = aiText2.match(/\{[\s\S]*\}/);
      aiResponse = jsonMatch ? JSON.parse(jsonMatch[0]) : { message: aiText2, action: 'chat' };
    } catch {
      aiResponse = { message: aiText2, action: 'chat' };
    }

    // This assistant no longer searches hotels. It used to call Booking.com
    // through RapidAPI, which is not a contract we have: it returned real prices
    // and availability for properties we cannot sell, and it spent a paid API
    // call for anyone who asked, signed in or not. The action stays in the
    // response shape (an empty list) so clients do not have to change.
    const hotels: unknown[] = [];

    // It answered, so it keeps the charge.
    keepsCharge = true;
    return NextResponse.json({
      success: true,
      message: aiResponse.message,
      action: aiResponse.action ?? 'chat',
      brief: readBrief(aiResponse.brief),
      hotels,
      history: [...messages, { role: 'assistant', content: JSON.stringify(aiResponse) }],
    });

  } catch (err) {
    logger.error('AI Travel error:', safeError(err));
    captureException(err instanceof Error ? err : new Error(String(err)), { context: 'ai/travel route' });
    return NextResponse.json({
      error: 'AI error',
      message: 'Sorry, an error occurred. Please try again.',
    }, { status: 500 });
  } finally {
    // Refused after the charge: no answer was produced, so the day's budget and
    // the person's are both put back. This covers the missing-key 500, the
    // every-provider-failed 503 and anything thrown in between.
    if (!keepsCharge) {
      await refundAiBudget('travel');
      await refundAiUserBudget('travel', userId);
      await writeBudgetAudit('ai_budget_released', reservationId, AI_MAX_OUTPUT_TOKENS.travel);
    }
  }
}
