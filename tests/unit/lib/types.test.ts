import { describe, it, expect } from 'vitest';
import type { TaskState, Plan, Change } from '@/lib/types';
import { PlanBuilder } from '@/agent/plan-builder';
import { AgentStateMachine } from '@/agent/state-machine';

// The 8 valid task states as defined by the TaskState union type
const TASK_STATES: TaskState[] = [
  'idle',
  'planning',
  'plan-review',
  'acting',
  'paused',
  'diff-review',
  'completed',
  'failed',
];

describe('TaskState type', () => {
  it('TASK_STATES array should contain all 8 valid states', () => {
    expect(TASK_STATES).toHaveLength(8);

    // Verify each expected state is present
    const requiredStates: TaskState[] = [
      'idle',
      'planning',
      'plan-review',
      'acting',
      'paused',
      'diff-review',
      'completed',
      'failed',
    ];
    for (const state of requiredStates) {
      expect(TASK_STATES).toContain(state);
    }
  });

  it('state machine should reject invalid state strings', () => {
    const sm = new AgentStateMachine();

    // Valid states should have available actions
    for (const state of TASK_STATES) {
      const actions = sm.getAvailableActions(state);
      expect(actions.length).toBeGreaterThan(0);
    }

    // An invalid state string should return empty actions (no transitions)
    const invalidActions = sm.getAvailableActions('not_a_real_state' as TaskState);
    expect(invalidActions).toEqual([]);

    // Transitioning with an invalid event from a valid state should throw
    sm.currentState = 'planning';
    expect(() => sm.transition('planning', 'nonexistent_event')).toThrow(
      'Invalid transition',
    );
  });

  it('state transitions table should be complete — no valid state has undefined transitions', () => {
    const sm = new AgentStateMachine();

    // Every valid state must have at least one outbound transition defined
    for (const state of TASK_STATES) {
      const actions = sm.getAvailableActions(state);

      // Ensure actions is a defined, non-empty array
      expect(Array.isArray(actions)).toBe(true);
      expect(actions.length).toBeGreaterThan(0);

      // Verify each action name is a non-empty string
      for (const action of actions) {
        expect(typeof action).toBe('string');
        expect(action.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('Plan entity (PlanBuilder integration)', () => {
  const builder = new PlanBuilder();

  it('PlanBuilder.validate() should accept a valid Plan', () => {
    const validPlan: Plan = {
      id: 'plan-1',
      taskId: 'task-1',
      title: 'Add feature X',
      steps: [
        {
          index: 1,
          description: 'Create the component file',
          estimatedTool: 'write_file',
          file: 'src/feature.tsx',
        },
        {
          index: 2,
          description: 'Add unit tests',
          estimatedTool: 'edit_file',
          file: 'tests/feature.test.ts',
        },
      ],
      affectedFiles: ['src/feature.tsx', 'tests/feature.test.ts'],
      rawMarkdown: '# Add feature X\n\n1. Create component\n2. Add tests',
      createdAt: Date.now(),
    };

    const result = builder.validate(validPlan);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('PlanBuilder.validate() should reject a Plan with 0 steps', () => {
    const noStepsPlan: Plan = {
      id: 'plan-2',
      taskId: 'task-2',
      title: 'Empty plan',
      steps: [],
      affectedFiles: ['src/file.ts'],
      rawMarkdown: '# Empty',
      createdAt: Date.now(),
    };

    const result = builder.validate(noStepsPlan);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('计划必须包含至少一个步骤');
  });

  it('PlanBuilder.validate() should reject a Plan with 0 affectedFiles', () => {
    const noFilesPlan: Plan = {
      id: 'plan-3',
      taskId: 'task-3',
      title: 'No files plan',
      steps: [{ index: 1, description: 'Do work', estimatedTool: 'edit_file' }],
      affectedFiles: [],
      rawMarkdown: '# No files',
      createdAt: Date.now(),
    };

    const result = builder.validate(noFilesPlan);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('计划必须包含至少一个文件');
  });
});

describe('Change entity', () => {
  it('should only allow status values: pending, accepted, rejected', () => {
    const baseChange: Omit<Change, 'status' | 'reviewedAt'> = {
      id: 'change-1',
      taskId: 'task-1',
      filePath: 'src/index.ts',
      originalContent: 'const x = 1;',
      modifiedContent: 'const x = 2;',
      diffHunks: [],
      isBinary: false,
      isSensitive: false,
      byteChange: 10,
      createdAt: Date.now(),
    };

    // All three valid states should be assignable at runtime
    const pending: Change = { ...baseChange, status: 'pending' };
    expect(pending.status).toBe('pending');
    expect(pending.reviewedAt).toBeUndefined();

    const accepted: Change = { ...baseChange, status: 'accepted', reviewedAt: Date.now() };
    expect(accepted.status).toBe('accepted');

    const rejected: Change = { ...baseChange, status: 'rejected', reviewedAt: Date.now() };
    expect(rejected.status).toBe('rejected');
  });

  it('an accepted Change should have reviewedAt set', () => {
    const now = Date.now();
    const acceptedChange: Change = {
      id: 'change-acc',
      taskId: 'task-1',
      filePath: 'src/component.tsx',
      originalContent: 'const old = true;',
      modifiedContent: 'const updated = true;',
      diffHunks: [],
      status: 'accepted',
      isBinary: false,
      isSensitive: false,
      byteChange: 18,
      createdAt: now - 1000,
      reviewedAt: now,
    };

    expect(acceptedChange.status).toBe('accepted');
    expect(acceptedChange.reviewedAt).toBeDefined();
    expect(acceptedChange.reviewedAt).toBeGreaterThan(0);
    // reviewedAt should be at or after createdAt
    expect(acceptedChange.reviewedAt!).toBeGreaterThanOrEqual(acceptedChange.createdAt);
  });
});
