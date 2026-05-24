import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  ApprovalMiddleware,
  type ApprovalContext,
} from '@/agent/middlewares/approval-middleware';
import type { ApprovalEngine, ApprovalRequest, ApprovalResponse } from '@/hitl/approval-engine';
import type { AgentStateMachine } from '@/agent/state-machine';

describe('ApprovalMiddleware', () => {
  let mockEngine: ApprovalEngine;
  let mockStateMachine: AgentStateMachine;
  let middleware: ApprovalMiddleware;
  let context: ApprovalContext;

  beforeEach(() => {
    // Mock ApprovalEngine
    mockEngine = {
      requestApproval: vi.fn(),
      resolveApproval: vi.fn(),
      getSession: vi.fn(),
      getPendingSessions: vi.fn().mockReturnValue([]),
      clearSession: vi.fn(),
    } as unknown as ApprovalEngine;

    // Mock AgentStateMachine
    mockStateMachine = {
      currentState: 'plan-review',
      transition: vi.fn().mockImplementation((from: string, event: string) => {
        return event === 'plan_approved'
          ? 'acting'
          : event === 'plan_rejected'
            ? 'idle'
            : 'plan-review';
      }),
      canTransition: vi.fn(),
      getAvailableActions: vi.fn(),
    } as unknown as AgentStateMachine;

    middleware = new ApprovalMiddleware(mockEngine, mockStateMachine);

    context = {
      taskId: 'task-1',
      state: { currentState: 'plan-review' },
      plan: {
        id: 'plan-1',
        title: 'Test Plan',
        steps: [
          { index: 0, description: 'Read file', estimatedTool: 'read_file', file: '/test/a.ts' },
          { index: 1, description: 'Edit file', estimatedTool: 'write_file', file: '/test/b.ts' },
        ],
        affectedFiles: ['/test/a.ts', '/test/b.ts'],
        rawMarkdown: '# Test Plan\n\nPlan content here.',
      },
      pendingChanges: [
        {
          changeId: 'change-1',
          filePath: '/test/a.ts',
          addedLines: 5,
          removedLines: 2,
          isBinary: false,
          isSensitive: false,
        },
        {
          changeId: 'change-2',
          filePath: '/test/b.ts',
          addedLines: 10,
          removedLines: 0,
          isBinary: false,
          isSensitive: false,
        },
      ],
    };
  });

  describe('requestPlanApproval', () => {
    it('should call stateMachine.transition with plan_approved on approval', async () => {
      const approvalResponse: ApprovalResponse = { decision: 'approved' };
      vi.mocked(mockEngine.requestApproval).mockResolvedValueOnce(approvalResponse);

      const result = await middleware.requestPlanApproval(context);

      expect(mockEngine.requestApproval).toHaveBeenCalledTimes(1);
      const call = vi.mocked(mockEngine.requestApproval).mock.calls[0][0] as ApprovalRequest;
      expect(call.gate).toBe('plan_approval');
      expect(call.payload).toHaveProperty('planId', 'plan-1');
      expect(call.payload).toHaveProperty('rawMarkdown', '# Test Plan\n\nPlan content here.');

      expect(mockStateMachine.transition).toHaveBeenCalledWith('plan-review', 'plan_approved');
      expect(result.decision).toBe('approved');
    });

    it('should call stateMachine.transition with plan_rejected on rejection', async () => {
      const approvalResponse: ApprovalResponse = { decision: 'rejected' };
      vi.mocked(mockEngine.requestApproval).mockResolvedValueOnce(approvalResponse);

      const result = await middleware.requestPlanApproval(context);

      expect(mockEngine.requestApproval).toHaveBeenCalledTimes(1);
      expect(mockStateMachine.transition).toHaveBeenCalledWith('plan-review', 'plan_rejected');
      expect(result.decision).toBe('rejected');
    });

    it('should handle modified plan response', async () => {
      const approvalResponse: ApprovalResponse = {
        decision: 'modified',
        modifiedPlan: { rawMarkdown: '# Modified Plan' },
      };
      vi.mocked(mockEngine.requestApproval).mockResolvedValueOnce(approvalResponse);

      const result = await middleware.requestPlanApproval(context);

      expect(mockEngine.requestApproval).toHaveBeenCalledTimes(1);
      expect(mockStateMachine.transition).toHaveBeenCalledWith('plan-review', 'plan_approved');
      expect(result.decision).toBe('modified');
      expect(result.modifiedPlan?.rawMarkdown).toBe('# Modified Plan');
    });

    it('should use taskId for the approval requestId', async () => {
      const approvalResponse: ApprovalResponse = { decision: 'approved' };
      vi.mocked(mockEngine.requestApproval).mockResolvedValueOnce(approvalResponse);

      await middleware.requestPlanApproval(context);

      const call = vi.mocked(mockEngine.requestApproval).mock.calls[0][0] as ApprovalRequest;
      expect(call.requestId).toContain('task-1');
    });
  });

  describe('requestFileWriteApproval', () => {
    it('should create approval for first change on single file approval', async () => {
      const approvalResponse: ApprovalResponse = { decision: 'approved' };
      vi.mocked(mockEngine.requestApproval).mockResolvedValueOnce(approvalResponse);

      const changes = context.pendingChanges.slice(0, 1);
      const result = await middleware.requestFileWriteApproval(context, changes);

      expect(mockEngine.requestApproval).toHaveBeenCalledTimes(1);
      const call = vi.mocked(mockEngine.requestApproval).mock.calls[0][0] as ApprovalRequest;
      expect(call.gate).toBe('file_write_approval');
      expect(call.payload).toHaveProperty('changeId', 'change-1');
      expect(call.payload).toHaveProperty('filePath', '/test/a.ts');

      expect(result.decision).toBe('approved');
    });

    it('should return applyToAll response for all changes', async () => {
      const approvalResponse: ApprovalResponse = { decision: 'approved', applyToAll: true };
      vi.mocked(mockEngine.requestApproval).mockResolvedValueOnce(approvalResponse);

      const result = await middleware.requestFileWriteApproval(context, context.pendingChanges);

      expect(mockEngine.requestApproval).toHaveBeenCalledTimes(1);
      expect(result.applyToAll).toBe(true);
      expect(result.decision).toBe('approved');
    });

    it('should pass rejection through', async () => {
      const approvalResponse: ApprovalResponse = { decision: 'rejected' };
      vi.mocked(mockEngine.requestApproval).mockResolvedValueOnce(approvalResponse);

      const changes = context.pendingChanges.slice(0, 1);
      const result = await middleware.requestFileWriteApproval(context, changes);

      expect(result.decision).toBe('rejected');
    });

    it('should return the first change approval result', async () => {
      const approvalResponse: ApprovalResponse = { decision: 'approved', applyToAll: false };
      vi.mocked(mockEngine.requestApproval).mockResolvedValueOnce(approvalResponse);

      const result = await middleware.requestFileWriteApproval(context, context.pendingChanges);

      // When applyToAll is false, the result is returned as-is
      expect(result.applyToAll).toBe(false);
    });
  });

  describe('getPendingApprovals', () => {
    it('should delegate to engine.getPendingSessions', () => {
      const mockSessions = [
        { request: { requestId: 'req-1' }, status: 'pending' as const },
        { request: { requestId: 'req-2' }, status: 'pending' as const },
      ];
      vi.mocked(mockEngine.getPendingSessions).mockReturnValue(mockSessions as any);

      const result = middleware.getPendingApprovals();

      expect(mockEngine.getPendingSessions).toHaveBeenCalledTimes(1);
      expect(result).toHaveLength(2);
      expect(result[0].request.requestId).toBe('req-1');
    });

    it('should return empty array when no pending', () => {
      vi.mocked(mockEngine.getPendingSessions).mockReturnValue([]);

      const result = middleware.getPendingApprovals();

      expect(result).toEqual([]);
    });
  });
});
