import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { loadApiKey } from '@/server/env-loader';

describe('loadApiKey', () => {
  const original = process.env.DEEPSEEK_API_KEY;

  beforeEach(() => {
    delete process.env.DEEPSEEK_API_KEY;
  });

  afterEach(() => {
    if (original !== undefined) {
      process.env.DEEPSEEK_API_KEY = original;
    } else {
      delete process.env.DEEPSEEK_API_KEY;
    }
  });

  it('returns the key when DEEPSEEK_API_KEY is set', () => {
    process.env.DEEPSEEK_API_KEY = 'sk-test-key-12345';
    expect(loadApiKey()).toBe('sk-test-key-12345');
  });

  it('throws ConfigError when DEEPSEEK_API_KEY is empty string', () => {
    process.env.DEEPSEEK_API_KEY = '';
    expect(() => loadApiKey()).toThrow('DEEPSEEK_API_KEY is not set');
  });

  it('throws ConfigError when DEEPSEEK_API_KEY is not set', () => {
    expect(() => loadApiKey()).toThrow('DEEPSEEK_API_KEY is not set');
  });
});
