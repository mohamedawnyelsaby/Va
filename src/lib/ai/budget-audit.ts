// src/lib/ai/budget-audit.ts
//
// The AI budget reservation trail. A function killed at maxDuration never reaches
// its refund, so the reservation is written before the provider call and released
// when the budget goes back: a reservation with no release is a request that died
// holding the day's budget, and a sweep can find it (DATA-2).
//
// Never throws. A reservation that cannot be written must not fail a request the
// person is waiting for.
import { prisma } from '@/lib/db';

export type BudgetAuditAction = 'ai_budget_reserved' | 'ai_budget_released';

export async function writeBudgetAudit(
  action: BudgetAuditAction,
  entityId: string,
  cost: number
): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        action,
        entityType: 'ai',
        entityId,
        changes: JSON.stringify({ cost, at: new Date().toISOString() }),
      },
    });
  } catch {
    // Swallowed on purpose: the audit row is for later, the answer is for now.
  }
}
