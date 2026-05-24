import { describe, it, expect } from 'vitest';
import { GET } from '@/api/health/route';

describe('GET /api/health', () => {
  it('returns 200 with ok:true', async () => {
    const res = await GET(new Request('http://localhost/api/health'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
  });

  it('response includes nodeVersion', async () => {
    const res = await GET(new Request('http://localhost/api/health'));
    const body = await res.json();
    expect(body.nodeVersion).toBe(process.versions.node);
  });

  it('response content-type is application/json', async () => {
    const res = await GET(new Request('http://localhost/api/health'));
    expect(res.headers.get('Content-Type')).toContain('application/json');
  });
});
