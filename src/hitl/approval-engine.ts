// DeepCoder — Approval Engine (HITL Backend)
// Manages approval sessions, timeout handling, and resolve/reject lifecycle.

export interface ApprovalRequest {
  gate: 'plan_approval' | 'file_write_approval';
  requestId: string;
  payload: PlanApprovalPayload | FileWriteApprovalPayload;
  timeout: number;
}

export interface PlanApprovalPayload {
  planId: string;
  title: string;
  steps: Array<{ index: number; description: string; estimatedTool: string; file?: string }>;
  affectedFiles: string[];
  rawMarkdown: string;
}

export interface FileWriteApprovalPayload {
  changeId: string;
  filePath: string;
  addedLines: number;
  removedLines: number;
  isBinary: boolean;
  isSensitive: boolean;
  canSkip: boolean;
}

export type ApprovalDecision = 'approved' | 'rejected' | 'modified';

export interface ApprovalResponse {
  decision: ApprovalDecision;
  applyToAll?: boolean;
  modifiedPlan?: { rawMarkdown: string };
}

export interface ApprovalSession {
  request: ApprovalRequest;
  status: 'pending' | 'approved' | 'rejected';
  resolver?: (response: ApprovalResponse) => void;
  timer?: ReturnType<typeof setTimeout>;
}

export class ApprovalEngine {
  private _sessions: Map<string, ApprovalSession>;
  private defaultTimeout: number;

  constructor(options?: { defaultTimeout?: number }) {
    this._sessions = new Map();
    this.defaultTimeout = options?.defaultTimeout ?? 300000; // 5 min default
  }

  /** Expose sessions map for testing inspection. */
  get sessions(): Map<string, ApprovalSession> {
    return this._sessions;
  }

  /**
   * Create a new approval session and return a Promise that resolves
   * when the user makes a decision or the timeout fires.
   */
  requestApproval(request: ApprovalRequest): Promise<ApprovalResponse> {
    const timeoutMs = request.timeout ?? this.defaultTimeout;

    return new Promise<ApprovalResponse>((resolve) => {
      const timer = setTimeout(() => {
        const session = this._sessions.get(request.requestId);
        if (session && session.status === 'pending') {
          session.status = 'rejected';
          resolve({ decision: 'rejected' });
        }
      }, timeoutMs);

      const session: ApprovalSession = {
        request,
        status: 'pending',
        timer,
        resolver: (response: ApprovalResponse) => {
          clearTimeout(timer);
          if (session.status === 'pending') {
            session.status =
              response.decision === 'rejected' ? 'rejected' : 'approved';
            resolve(response);
          }
        },
      };

      this._sessions.set(request.requestId, session);
    });
  }

  /**
   * Resolve a pending approval session with a user decision.
   * Throws if the session does not exist.
   */
  resolveApproval(requestId: string, response: ApprovalResponse): void {
    const session = this._sessions.get(requestId);
    if (!session) {
      throw new Error(`Session not found: ${requestId}`);
    }
    if (session.resolver) {
      session.resolver(response);
    }
  }

  /**
   * Get a specific session by requestId.
   */
  getSession(requestId: string): ApprovalSession | undefined {
    return this._sessions.get(requestId);
  }

  /**
   * Get all sessions that are currently in 'pending' status.
   */
  getPendingSessions(): ApprovalSession[] {
    const pending: ApprovalSession[] = [];
    for (const session of this._sessions.values()) {
      if (session.status === 'pending') {
        pending.push(session);
      }
    }
    return pending;
  }

  /**
   * Remove a session and clear its timer.
   * Safe to call on non-existent sessions.
   */
  clearSession(requestId: string): void {
    const session = this._sessions.get(requestId);
    if (session) {
      if (session.timer) {
        clearTimeout(session.timer);
      }
      this._sessions.delete(requestId);
    }
  }
}
