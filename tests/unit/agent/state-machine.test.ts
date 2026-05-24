import { describe, it, expect, beforeEach } from 'vitest';
import { AgentStateMachine } from '@/agent/state-machine';
import type { TaskState } from '@/lib/types';

describe('AgentStateMachine', () => {
  let sm: AgentStateMachine;

  beforeEach(() => {
    sm = new AgentStateMachine();
  });

  describe('initial state', () => {
    it('should start in idle state', () => {
      expect(sm.currentState).toBe('idle');
    });
  });

  describe('valid transitions', () => {
    it('idle → planning on user_input', () => {
      const next = sm.transition('idle', 'user_input');
      expect(next).toBe('planning');
    });

    it('planning → plan-review on plan_generated', () => {
      sm.currentState = 'planning';
      expect(sm.transition('planning', 'plan_generated')).toBe('plan-review');
    });

    it('plan-review → acting on plan_approved', () => {
      sm.currentState = 'plan-review';
      expect(sm.transition('plan-review', 'plan_approved')).toBe('acting');
    });

    it('acting → paused on pause', () => {
      sm.currentState = 'acting';
      expect(sm.transition('acting', 'pause')).toBe('paused');
    });

    it('paused → acting on resume', () => {
      sm.currentState = 'paused';
      expect(sm.transition('paused', 'resume')).toBe('acting');
    });

    it('acting → diff-review on act_complete', () => {
      sm.currentState = 'acting';
      expect(sm.transition('acting', 'act_complete')).toBe('diff-review');
    });

    it('diff-review → completed on all_accepted', () => {
      sm.currentState = 'diff-review';
      expect(sm.transition('diff-review', 'all_accepted')).toBe('completed');
    });

    // Rejection flows
    it('plan-review → idle on plan_rejected', () => {
      sm.currentState = 'plan-review';
      expect(sm.transition('plan-review', 'plan_rejected')).toBe('idle');
    });

    it('plan-review → planning on plan_regenerate', () => {
      sm.currentState = 'plan-review';
      expect(sm.transition('plan-review', 'plan_regenerate')).toBe('planning');
    });

    // Cancel flows
    it('paused → idle on cancel', () => {
      sm.currentState = 'paused';
      expect(sm.transition('paused', 'cancel')).toBe('idle');
    });

    it('diff-review → idle on cancel', () => {
      sm.currentState = 'diff-review';
      expect(sm.transition('diff-review', 'cancel')).toBe('idle');
    });

    // Error flow
    it('planning → failed on api_error', () => {
      sm.currentState = 'planning';
      expect(sm.transition('planning', 'api_error')).toBe('failed');
    });

    it('acting → failed on api_error', () => {
      sm.currentState = 'acting';
      expect(sm.transition('acting', 'api_error')).toBe('failed');
    });

    // Recovery
    it('failed → planning on retry', () => {
      sm.currentState = 'failed';
      expect(sm.transition('failed', 'retry')).toBe('planning');
    });
  });

  describe('invalid transitions', () => {
    it('idle → acting should throw', () => {
      expect(() => sm.transition('idle', 'plan_approved')).toThrow();
    });

    it('planning → acting should throw (must go through plan-review)', () => {
      sm.currentState = 'planning';
      expect(() => sm.transition('planning', 'plan_approved')).toThrow();
    });

    it('idle → completed should throw', () => {
      expect(() => sm.transition('idle', 'all_accepted')).toThrow();
    });
  });

  describe('canTransition', () => {
    it('should return true for valid transition', () => {
      expect(sm.canTransition('idle', 'user_input')).toBe(true);
    });

    it('should return false for invalid transition', () => {
      expect(sm.canTransition('idle', 'plan_approved')).toBe(false);
    });
  });

  describe('getAvailableActions', () => {
    it('should list actions for idle state', () => {
      const actions = sm.getAvailableActions('idle');
      expect(actions).toContain('user_input');
    });

    it('should list pause/cancel for acting state', () => {
      const actions = sm.getAvailableActions('acting');
      expect(actions).toContain('pause');
      expect(actions).not.toContain('user_input');
    });
  });
});
