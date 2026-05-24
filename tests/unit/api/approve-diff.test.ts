import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock session-manager before the route module is imported
vi.mock('@/agent/session-manager', () => ({
  getSessionManager: vi.fn(),
  resetSessionManager: vi.fn(),
}));

import { POST } from '@/api/approve/diff/route';
import { getSessionManager } from '@/agent/session-manager';

function makeRequest(body: unknown): Request {
  return new Request('http://localhost/api/approve/diff', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/approve/diff', () => {
  const mockFindTaskIdByChangeId = vi.fn();
  const mockApproveDiff = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSessionManager).mockReturnValue({
      findTaskIdByChangeId: mockFindTaskIdByChangeId,
      approveDiff: mockApproveDiff,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    // Default: return a valid taskId and approveDiff success
    mockFindTaskIdByChangeId.mockReturnValue('task-mock');
    mockApproveDiff.mockReturnValue(true);
  });

  it('returns writtenToDisk:true for accepted decision', async () => {
    const res = await POST(
      makeRequest({ changeId: 'task-mock-ch-1', decision: 'accepted' }),
    );
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.writtenToDisk).toBe(true);
    expect(mockApproveDiff).toHaveBeenCalledWith(
      'task-mock',
      'task-mock-ch-1',
      'accepted',
      undefined,
    );
  });

  it('returns writtenToDisk:false for rejected decision', async () => {
    const res = await POST(
      makeRequest({ changeId: 'task-mock-ch-2', decision: 'rejected' }),
    );
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.writtenToDisk).toBe(false);
    expect(mockApproveDiff).toHaveBeenCalledWith(
      'task-mock',
      'task-mock-ch-2',
      'rejected',
      undefined,
    );
  });

  it('returns applyToAll in response when provided', async () => {
    const res = await POST(
      makeRequest({
        changeId: 'task-mock-ch-3',
        decision: 'accepted',
        applyToAll: true,
      }),
    );
    const body = await res.json();
    expect(body.applyToAll).toBe(true);
    expect(mockApproveDiff).toHaveBeenCalledWith(
      'task-mock',
      'task-mock-ch-3',
      'accepted',
      true,
    );
  });

  it('returns 400 for invalid decision', async () => {
    const res = await POST(
      makeRequest({ changeId: 'task-mock-ch-4', decision: 'maybe' }),
    );
    expect(res.status).toBe(400);
    // Should not call session manager for invalid input
    expect(mockFindTaskIdByChangeId).not.toHaveBeenCalled();
  });

  it('returns 400 for missing changeId', async () => {
    const res = await POST(makeRequest({ decision: 'accepted' }));
    expect(res.status).toBe(400);
    expect(mockFindTaskIdByChangeId).not.toHaveBeenCalled();
  });

  it('returns 404 when session not found for changeId', async () => {
    mockFindTaskIdByChangeId.mockReturnValue(undefined);

    const res = await POST(
      makeRequest({ changeId: 'unknown-ch-1', decision: 'accepted' }),
    );
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toContain('Session not found');
  });
});
