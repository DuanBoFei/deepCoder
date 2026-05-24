import { loadApiKey } from '@/server/env-loader';

export async function GET(_request: Request): Promise<Response> {
  let configured = false;
  try {
    loadApiKey();
    configured = true;
  } catch {
    // Key not set
  }

  return Response.json({
    configured,
    model: process.env.MODEL_NAME ?? 'deepseek-chat',
  });
}
