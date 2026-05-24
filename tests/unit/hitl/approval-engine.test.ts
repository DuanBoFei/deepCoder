import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  ApprovalEngine,
  type ApprovalRequest,
  type PlanApprovalPayload,
  type FileWriteApprovalPayload,
} from '@/hitl/approval-engine';

describe('ApprovalEngine', () => {
  let engine: ApprovalEngine;

  beforeEach(() => {
    engine = new ApprovalEngine({ defaultTimeout: 5000 });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function createPlanRequest(requestId: string, overrides?: Partial<ApprovalRequest>): ApprovalRequest {
    const payload: PlanApprovalPayload = {
      planId: 'plan-1',
      title: 'Test Plan',
      steps: [{ index: 0, description: 'Step 1', estimatedTool: 'read_file' }],
      affectedFiles: ['/test/file.ts'],
      rawMarkdown: '# Test Plan',
    };
    return {
      gate: 'plan_approval',
      requestId,
      payload,
      timeout: 5000,
      ...overrides,
    };
  }

  function createFileWriteRequest(requestId: string, overrides?: Partial<ApprovalRequest>): ApprovalRequest {
    const payload: FileWriteApprovalPayload = {
      changeId: 'change-1',
      filePath: '/test/file.ts',
      addedLines: 10,
      removedLines: 2,
      isBinary: false,
      isSensitive: false,
      canSkip: false,
    };
    return {
      gate: 'file_write_approval',
      requestId,
      payload,
      timeout: 5000,
      ...overrides,
    };
  }

  describe('requestApproval', () => {
    it('should create a session and return a Promise', () => {
      const request = createPlanRequest('req-1');
      const result = engine.requestApproval(request);
      expect(result).toBeInstanceOf(Promise);

      const session = engine.getSession('req-1');
      expect(session).toBeDefined();
      expect(session!.status).toBe('pending');
      expect(session!.request).toBe(request);
    });

    it('should handle file_write_approval gate', () => {
      const request = createFileWriteRequest('req-fw');
      const result = engine.requestApproval(request);
      expect(result).toBeInstanceOf(Promise);

      const session = engine.getSession('req-fw');
      expect(session).toBeDefined();
      expect(session!.request.gate).toBe('file_write_approval');
    });
  });

  describe('resolveApproval', () => {
    it('should resolve the Promise with the decision', async () => {
      const request = createPlanRequest('req-1');
      const promise = engine.requestApproval(request);

      engine.resolveApproval('req-1', { decision: 'approved' });

      const result = await promise;
      expect(result.decision).toBe('approved');
    });

    it('should update session status to approved', async () => {
      const request = createPlanRequest('req-1');
      const promise = engine.requestApproval(request);

      engine.resolveApproval('req-1', { decision: 'approved' });
      await promise;

      const session = engine.getSession('req-1');
      expect(session!.status).toBe('approved');
    });

    it('should update session status to rejected', async () => {
      const request = createPlanRequest('req-1');
      const promise = engine.requestApproval(request);

      engine.resolveApproval('req-1', { decision: 'rejected' });
      await promise;

      const session = engine.getSession('req-1');
      expect(session!.status).toBe('rejected');
    });

    it('should set status to approved for modified decision', async () => {
      const request = createPlanRequest('req-1');
      const promise = engine.requestApproval(request);

      engine.resolveApproval('req-1', {
        decision: 'modified',
        modifiedPlan: { rawMarkdown: '# Modified' },
      });
      await promise;

      const session = engine.getSession('req-1');
      expect(session!.status).toBe('approved');
    });

    it('should handle applyToAll flag in response', async () => {
      const request = createPlanRequest('req-1');
      const promise = engine.requestApproval(request);

      engine.resolveApproval('req-1', { decision: 'approved', applyToAll: true });

      const result = await promise;
      expect(result.decision).toBe('approved');
      expect(result.applyToAll).toBe(true);
    });

    it('should handle modified plan response', async () => {
      const request = createPlanRequest('req-1');
      const promise = engine.requestApproval(request);

      engine.resolveApproval('req-1', {
        decision: 'modified',
        modifiedPlan: { rawMarkdown: '# Modified Plan' },
      });

      const result = await promise;
      expect(result.decision).toBe('modified');
      expect(result.modifiedPlan?.rawMarkdown).toBe('# Modified Plan');
    });

    it('should throw for non-existent requestId', () => {
      expect(() => {
        engine.resolveApproval('nonexistent', { decision: 'approved' });
      }).toThrow(/Session not found/);
    });
  });

  describe('timeout', () => {
    it('should auto-reject after timeout period', async () => {
      vi.useFakeTimers();

      const request = createPlanRequest('req-1', { timeout: 1000 });
      const promise = engine.requestApproval(request);

      vi.advanceTimersByTime(1500);

      const result = await promise;
      expect(result.decision).toBe('rejected');

      const session = engine.getSession('req-1');
      expect(session).toBeDefined();
      expect(session!.status).toBe('rejected');

      vi.useRealTimers();
    });

    it('should not reject if resolved before timeout', async () => {
      vi.useFakeTimers();

      const request = createPlanRequest('req-1', { timeout: 5000 });
      const promise = engine.requestApproval(request);

      vi.advanceTimersByTime(1000);
      engine.resolveApproval('req-1', { decision: 'approved' });

      const result = await promise;
      expect(result.decision).toBe('approved');

      vi.useRealTimers();
    });

    it('should use defaultTimeout when not specified in request', async () => {
      vi.useFakeTimers();

      const engine2 = new ApprovalEngine({ defaultTimeout: 3000 });
      const request = createPlanRequest('req-1');
      // Remove explicit timeout so default is used
      const requestNoTimeout = { ...request };
      delete (requestNoTimeout as Partial<ApprovalRequest>).timeout;

      const promise = engine2.requestApproval(requestNoTimeout);

      // Should not fire at 2000ms (default is 3000)
      vi.advanceTimersByTime(2000);
      const sessionBefore = engine2.getSession('req-1');
      expect(sessionBefore!.status).toBe('pending');

      // Should fire at 3500ms
      vi.advanceTimersByTime(1500);
      const result = await promise;
      expect(result.decision).toBe('rejected');

      vi.useRealTimers();
    });
  });

  describe('getPendingSessions', () => {
    it('should return only pending sessions', () => {
      const pendingEngine = new ApprovalEngine({ defaultTimeout: 10000 });
      pendingEngine.requestApproval(createPlanRequest('req-1'));
      pendingEngine.requestApproval(createPlanRequest('req-2'));

      expect(pendingEngine.getPendingSessions()).toHaveLength(2);

      pendingEngine.resolveApproval('req-1', { decision: 'approved' });

      expect(pendingEngine.getPendingSessions()).toHaveLength(1);
      expect(pendingEngine.getPendingSessions()[0].request.requestId).toBe('req-2');
    });

    it('should return empty array when no sessions', () => {
      expect(engine.getPendingSessions()).toEqual([]);
    });
  });

  describe('clearSession', () => {
    it('should remove session and clear its timer', () => {
      vi.useFakeTimers();
      engine.requestApproval(createPlanRequest('req-1'));
      expect(engine.getSession('req-1')).toBeDefined();

      engine.clearSession('req-1');
      expect(engine.getSession('req-1')).toBeUndefined();
      vi.useRealTimers();
    });

    it('should not throw for non-existent session', () => {
      expect(() => engine.clearSession('nonexistent')).not.toThrow();
    });
  });

  describe('getSession', () => {
    it('should return undefined for non-existent session', () => {
      expect(engine.getSession('nonexistent')).toBeUndefined();
    });
  });

  describe('multiple concurrent sessions', () => {
    it('should handle concurrent sessions independently', async () => {
      const p1 = engine.requestApproval(createPlanRequest('req-1'));
      const p2 = engine.requestApproval(createPlanRequest('req-2'));

      expect(engine.getSession('req-1')).toBeDefined();
      expect(engine.getSession('req-2')).toBeDefined();
      expect(engine.getPendingSessions()).toHaveLength(2);

      // Resolve first
      engine.resolveApproval('req-1', { decision: 'approved' });
      const result1 = await p1;
      expect(result1.decision).toBe('approved');

      // Second should still be pending
      expect(engine.getPendingSessions()).toHaveLength(1);
      expect(engine.getSession('req-2')!.status).toBe('pending');

      // Resolve second
      engine.resolveApproval('req-2', { decision: 'rejected' });
      const result2 = await p2;
      expect(result2.decision).toBe('rejected');

      expect(engine.getPendingSessions()).toHaveLength(0);
    });
  });
});
