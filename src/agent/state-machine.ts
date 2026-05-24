import type { TaskState } from '@/lib/types';

type StateEvent =
  | 'user_input'
  | 'plan_generated'
  | 'plan_approved'
  | 'plan_rejected'
  | 'plan_regenerate'
  | 'act_complete'
  | 'pause'
  | 'resume'
  | 'cancel'
  | 'api_error'
  | 'all_accepted'
  | 'retry';

const TRANSITIONS: Map<TaskState, Map<StateEvent, TaskState>> = new Map([
  [
    'idle',
    new Map<StateEvent, TaskState>([
      ['user_input', 'planning'],
    ]),
  ],
  [
    'planning',
    new Map<StateEvent, TaskState>([
      ['plan_generated', 'plan-review'],
      ['api_error', 'failed'],
    ]),
  ],
  [
    'plan-review',
    new Map<StateEvent, TaskState>([
      ['plan_approved', 'acting'],
      ['plan_rejected', 'idle'],
      ['plan_regenerate', 'planning'],
    ]),
  ],
  [
    'acting',
    new Map<StateEvent, TaskState>([
      ['pause', 'paused'],
      ['act_complete', 'diff-review'],
      ['api_error', 'failed'],
    ]),
  ],
  [
    'paused',
    new Map<StateEvent, TaskState>([
      ['resume', 'acting'],
      ['cancel', 'idle'],
    ]),
  ],
  [
    'diff-review',
    new Map<StateEvent, TaskState>([
      ['all_accepted', 'completed'],
      ['cancel', 'idle'],
    ]),
  ],
  [
    'completed',
    new Map<StateEvent, TaskState>([
      ['user_input', 'planning'],
    ]),
  ],
  [
    'failed',
    new Map<StateEvent, TaskState>([
      ['retry', 'planning'],
    ]),
  ],
]);

export class AgentStateMachine {
  private _currentState: TaskState = 'idle';

  get currentState(): TaskState {
    return this._currentState;
  }

  set currentState(state: TaskState) {
    this._currentState = state;
  }

  transition(from: TaskState, event: string): TaskState {
    if (from !== this._currentState) {
      throw new Error(
        `State mismatch: expected current state "${this._currentState}" but got "${from}"`,
      );
    }

    const stateTransitions = TRANSITIONS.get(from);
    if (!stateTransitions) {
      throw new Error(`Unknown state: "${from}"`);
    }

    const next = stateTransitions.get(event as StateEvent);
    if (!next) {
      throw new Error(
        `Invalid transition: "${from}" cannot handle event "${event}"`,
      );
    }

    this._currentState = next;
    return next;
  }

  canTransition(from: TaskState, event: string): boolean {
    const stateTransitions = TRANSITIONS.get(from);
    if (!stateTransitions) return false;
    return stateTransitions.has(event as StateEvent);
  }

  getAvailableActions(state: TaskState): string[] {
    const stateTransitions = TRANSITIONS.get(state);
    if (!stateTransitions) return [];
    return Array.from(stateTransitions.keys());
  }
}
