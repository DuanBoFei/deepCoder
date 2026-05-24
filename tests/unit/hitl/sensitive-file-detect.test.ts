import { describe, it, expect } from 'vitest';
import { detectSensitive } from '@/hitl/sensitive-file-detect';

describe('detectSensitive', () => {
  it('should detect .env file', () => {
    const result = detectSensitive('.env');
    expect(result.isSensitive).toBe(true);
  });

  it('should detect .secret file', () => {
    const result = detectSensitive('.secret');
    expect(result.isSensitive).toBe(true);
  });

  it('should detect .pem certificate files', () => {
    const result = detectSensitive('key.pem');
    expect(result.isSensitive).toBe(true);
  });

  it('should detect files with "credentials" in name', () => {
    const result = detectSensitive('aws-credentials.json');
    expect(result.isSensitive).toBe(true);
  });

  it('should detect files with "privatekey" in name', () => {
    const result = detectSensitive('my-privatekey.pem');
    expect(result.isSensitive).toBe(true);
  });

  it('should not flag normal .ts files', () => {
    const result = detectSensitive('src/app.ts');
    expect(result.isSensitive).toBe(false);
  });

  it('should not flag .gitignore', () => {
    const result = detectSensitive('.gitignore');
    expect(result.isSensitive).toBe(false);
  });

  it('should detect .env.local', () => {
    const result = detectSensitive('.env.local');
    expect(result.isSensitive).toBe(true);
  });

  it('should provide reason when sensitive', () => {
    const result = detectSensitive('.env');
    expect(result.reason).toBeDefined();
    expect(typeof result.reason).toBe('string');
  });
});
