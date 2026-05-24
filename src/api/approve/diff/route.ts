import { getSessionManager } from '@/agent/session-manager';

export interface DiffApprovalRequest {
  changeId: string;
  decision: 'accepted' | 'rejected';
  applyToAll?: boolean;
}

const VALID_DECISIONS = new Set(['accepted', 'rejected']);

export async function POST(request: Request): Promise<Response> {
  let body: DiffApprovalRequest;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: 'Invalid JSON body' },
      { status: 400 },
    );
  }

  const { changeId, decision, applyToAll } = body;

  if (!changeId || typeof changeId !== 'string') {
    return Response.json(
      { error: 'changeId is required' },
      { status: 400 },
    );
  }

  if (!decision || !VALID_DECISIONS.has(decision)) {
    return Response.json(
      { error: 'decision must be one of: accepted, rejected' },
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

  // Extract taskId from changeId
  const taskId = sessionManager.findTaskIdByChangeId(changeId);
  if (!taskId) {
    return Response.json(
      { error: `Session not found for changeId: ${changeId}` },
      { status: 404 },
    );
  }

  const success = sessionManager.approveDiff(taskId, changeId, decision, applyToAll);

  if (!success) {
    return Response.json(
      { error: 'Failed to process diff approval' },
      { status: 500 },
    );
  }

  return Response.json({
    success: true,
    writtenToDisk: decision === 'accepted',
    ...(applyToAll !== undefined ? { applyToAll } : {}),
  });
}
