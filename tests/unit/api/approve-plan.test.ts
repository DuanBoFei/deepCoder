import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock session-manager before the route module is imported
vi.mock('@/agent/session-manager', () => ({
  getSessionManager: vi.fn(),
  resetSessionManager: vi.fn(),
}));

import { POST } from '@/api/approve/plan/route';
import { getSessionManager } from '@/agent/session-manager';

function makeRequest(body: unknown): Request {
  return new Request('http://localhost/api/approve/plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/approve/plan', () => {
  const mockFindTaskIdByPlanId = vi.fn();
  const mockApprovePlan = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSessionManager).mockReturnValue({
      findTaskIdByPlanId: mockFindTaskIdByPlanId,
      approvePlan: mockApprovePlan,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    // Default: return a valid taskId and approvePlan success
    mockFindTaskIdByPlanId.mockReturnValue('task-mock');
    mockApprovePlan.mockReturnValue(true);
  });

  it('returns success for approved decision', async () => {
    const res = await POST(
      makeRequest({ planId: 'task-mock-plan', decision: 'approved' }),
    );
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.nextState).toBe('acting');
    expect(mockApprovePlan).toHaveBeenCalledWith('task-mock', 'approved');
  });

  it('returns success for rejected decision', async () => {
    const res = await POST(
      makeRequest({ planId: 'task-mock-plan', decision: 'rejected' }),
    );
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.nextState).toBe('idle');
    expect(mockApprovePlan).toHaveBeenCalledWith('task-mock', 'rejected');
  });

  it('returns success for modified decision with modifiedMarkdown', async () => {
    const res = await POST(
      makeRequest({
        planId: 'task-mock-plan',
        decision: 'modified',
        modifiedMarkdown: '## Updated plan',
      }),
    );
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.nextState).toBe('acting');
    expect(mockApprovePlan).toHaveBeenCalledWith('task-mock', 'modified');
  });

  it('returns 400 for invalid decision', async () => {
    const res = await POST(
      makeRequest({ planId: 'task-mock-plan', decision: 'maybe' }),
    );
    expect(res.status).toBe(400);
    // Should not call session manager for invalid input
    expect(mockFindTaskIdByPlanId).not.toHaveBeenCalled();
  });

  it('returns 400 for missing planId', async () => {
    const res = await POST(makeRequest({ decision: 'approved' }));
    expect(res.status).toBe(400);
    expect(mockFindTaskIdByPlanId).not.toHaveBeenCalled();
  });

  it('returns 404 when session not found for planId', async () => {
    mockFindTaskIdByPlanId.mockReturnValue(undefined);

    const res = await POST(
      makeRequest({ planId: 'unknown-plan', decision: 'approved' }),
    );
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toContain('Session not found');
  });
});
