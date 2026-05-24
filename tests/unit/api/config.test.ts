import { describe, it, expect, afterEach } from 'vitest';
import { GET } from '@/api/config/route';

describe('GET /api/config', () => {
  const original = process.env.DEEPSEEK_API_KEY;

  afterEach(() => {
    if (original !== undefined) {
      process.env.DEEPSEEK_API_KEY = original;
    } else {
      delete process.env.DEEPSEEK_API_KEY;
    }
  });

  it('returns configured:false when no API key', async () => {
    delete process.env.DEEPSEEK_API_KEY;
    const res = await GET(new Request('http://localhost/api/config'));
    const body = await res.json();
    expect(body.configured).toBe(false);
  });

  it('returns configured:true when API key is set', async () => {
    process.env.DEEPSEEK_API_KEY = 'sk-test';
    const res = await GET(new Request('http://localhost/api/config'));
    const body = await res.json();
    expect(body.configured).toBe(true);
  });

  it('never exposes the key in response', async () => {
    process.env.DEEPSEEK_API_KEY = 'sk-secret-123';
    const res = await GET(new Request('http://localhost/api/config'));
    const body = await res.json();
    expect(JSON.stringify(body)).not.toContain('sk-secret-123');
  });

  it('returns model field', async () => {
    const res = await GET(new Request('http://localhost/api/config'));
    const body = await res.json();
    expect(body.model).toBeDefined();
    expect(typeof body.model).toBe('string');
  });
});
