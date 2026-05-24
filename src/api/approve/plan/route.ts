import { getSessionManager } from '@/agent/session-manager';

export interface PlanApprovalRequest {
  planId: string;
  decision: 'approved' | 'rejected' | 'modified';
  modifiedMarkdown?: string;
}

const VALID_DECISIONS = new Set(['approved', 'rejected', 'modified']);

export async function POST(request: Request): Promise<Response> {
  let body: PlanApprovalRequest;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: 'Invalid JSON body' },
      { status: 400 },
    );
  }

  const { planId, decision, modifiedMarkdown } = body;

  if (!planId || typeof planId !== 'string') {
    return Response.json(
      { error: 'planId is required' },
      { status: 400 },
    );
  }

  if (!decision || !VALID_DECISIONS.has(decision)) {
    return Response.json(
      { error: 'decision must be one of: approved, rejected, modified' },
      { status: 400 },
    );
  }

  // Resolve session manager
  let sessionManager;
  try {
    sessionManager = getSessionManager();
  } catch {
    return Response.json(
      { error: 'Failed to initialize session manager' },
      { status: 500 },
    );
  }

  // Extract taskId from planId (format: {taskId}-plan)
  const taskId = sessionManager.findTaskIdByPlanId(planId);
  if (!taskId) {
    return Response.json(
      { error: `Session not found for planId: ${planId}` },
      { status: 404 },
    );
  }

  const success = sessionManager.approvePlan(taskId, decision);

  // Handle modified plan
  if (modifiedMarkdown && decision === 'modified') {
    // Future: store modified markdown for plan re-generation
    void modifiedMarkdown;
  }

  const nextState =
    decision === 'approved'
      ? 'acting'
      : decision === 'modified'
        ? 'acting'
        : 'idle';

  if (!success) {
    return Response.json(
      { error: 'Failed to approve plan' },
      { status: 500 },
    );
  }

  return Response.json({ success: true, nextState });
}
