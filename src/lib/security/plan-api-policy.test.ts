// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { classifyApi, isProtectedPage } from '@/lib/security/api-policy';

describe('the planner on the API policy', () => {
  it('lets a signed-out visitor ask whether the planner is on', () => {
    expect(classifyApi('/api/plan/status', 'GET')).toBe('public');
  });

  it('does not let a signed-out visitor build a plan any more', () => {
    // The planner spends the owner's provider key, the same rule the chat
    // follows since #19. The route answers 401 itself as well; this is the
    // gate in front of it.
    expect(classifyApi('/api/plan/generate', 'POST')).toBe('protected');
  });

  it('does not open anything else about plans', () => {
    expect(classifyApi('/api/plan/generate', 'GET')).toBe('protected');
    expect(classifyApi('/api/plan/list', 'GET')).toBe('protected');
    expect(classifyApi('/api/plan/save', 'POST')).toBe('protected');
    expect(classifyApi('/api/plan/abc123/edit', 'POST')).toBe('protected');
    expect(classifyApi('/api/plan/abc123', 'PATCH')).toBe('protected');
    expect(classifyApi('/api/plan/abc123', 'DELETE')).toBe('protected');
  });

  it('keeps /plan readable without a session, so the form and the trips list can render', () => {
    expect(isProtectedPage('/plan')).toBe(false);
    expect(isProtectedPage('/plan/abc123')).toBe(false);
    // the owner check happens in the page and the API, not in middleware
    expect(isProtectedPage('/favorites')).toBe(true);
  });
});
