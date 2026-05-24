import { describe, it, expect } from 'vitest';

describe('Project bootstrap', () => {
  it('should have working vitest', () => {
    expect(2 + 2).toBe(4);
  });

  it('should have jsdom environment', () => {
    expect(typeof window).toBe('object');
  });
});
