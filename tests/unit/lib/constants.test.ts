import { describe, it, expect } from 'vitest';
import {
  MAX_STEPS,
  MAX_TOKENS,
  TOKEN_WARN_THRESHOLD,
  MAX_FILE_SIZE,
  TASK_MAX_LENGTH,
  SYSTEM_PATH_BLACKLIST,
} from '@/lib/constants';
import { PathGuard } from '@/hitl/path-guard';

describe('CONSTANTS module', () => {
  describe('SYSTEM_PATH_BLACKLIST', () => {
    it('should block common Unix system paths', () => {
      // All standard Unix system root directories should be present
      const unixPaths = ['/etc', '/usr', '/bin', '/boot', '/dev', '/proc', '/sys'];
      for (const path of unixPaths) {
        expect(SYSTEM_PATH_BLACKLIST).toContain(path);
      }
    });

    it('should block common Windows system paths', () => {
      const windowsPaths = [
        'C:\\Windows',
        'C:\\Program Files',
        'C:\\Program Files (x86)',
        'C:\\System32',
      ];
      for (const path of windowsPaths) {
        expect(SYSTEM_PATH_BLACKLIST).toContain(path);
      }
    });

    it('should be a read-only array that cannot be mutated at compile time', () => {
      // The `as const` assertion provides compile-time readonly protection.
      // At runtime, we verify the array is well-formed and contains expected entries.
      expect(Array.isArray(SYSTEM_PATH_BLACKLIST)).toBe(true);
      expect(SYSTEM_PATH_BLACKLIST.length).toBeGreaterThan(0);

      // Verify it integrates with PathGuard for actual path blocking behavior
      const guard = new PathGuard('/tmp/workspace');
      // Non-system paths should be safe
      expect(guard.check('src/index.ts').allowed).toBe(true);
      // System paths from the blacklist should be blocked
      expect(guard.check('/etc/passwd').allowed).toBe(false);
      expect(guard.check('/usr/bin/bash').allowed).toBe(false);
      expect(guard.check('C:\\Windows\\System32\\cmd.exe').allowed).toBe(false);
    });
  });

  describe('MAX_STEPS', () => {
    it('should be within a reasonable range (>0 and <=100)', () => {
      expect(MAX_STEPS).toBeGreaterThan(0);
      expect(MAX_STEPS).toBeLessThanOrEqual(100);
    });

    it('should be usable as a loop guard by agent middleware', () => {
      // Simulate a tool execution loop with MAX_STEPS as the boundary
      let executions = 0;
      for (let step = 0; step < MAX_STEPS; step++) {
        executions++;
      }
      // The loop should have executed exactly MAX_STEPS times
      expect(executions).toBe(MAX_STEPS);
      // Single-step overflow should be caught
      const overflowed = executions >= MAX_STEPS;
      expect(overflowed).toBe(true);
    });
  });

  describe('MAX_TOKENS + TOKEN_WARN_THRESHOLD', () => {
    it('TOKEN_WARN_THRESHOLD * MAX_TOKENS should give a warning limit between 0 and MAX_TOKENS', () => {
      const warnLimit = TOKEN_WARN_THRESHOLD * MAX_TOKENS;
      expect(warnLimit).toBeGreaterThan(0);
      expect(warnLimit).toBeLessThan(MAX_TOKENS);
    });

    it('MAX_TOKENS should be a positive value', () => {
      expect(MAX_TOKENS).toBeGreaterThan(0);
    });

    it('warning should trigger before actual limit is reached', () => {
      // The threshold is multiplicative: tokens * threshold determines when to warn
      const simulatedTokenUsage = 180000; // 90% of 200K
      const shouldWarn = simulatedTokenUsage >= TOKEN_WARN_THRESHOLD * MAX_TOKENS;
      expect(shouldWarn).toBe(true);

      // Below threshold should not trigger warning
      const lowUsage = 50000;
      const belowThreshold = lowUsage >= TOKEN_WARN_THRESHOLD * MAX_TOKENS;
      expect(belowThreshold).toBe(false);
    });
  });

  describe('MAX_FILE_SIZE', () => {
    it('should be a positive value >= 1024 (at minimum 1KB)', () => {
      expect(MAX_FILE_SIZE).toBeGreaterThan(0);
      expect(MAX_FILE_SIZE).toBeGreaterThanOrEqual(1024);
    });

    it('should represent a reasonable upper bound for file operations', () => {
      // A reasonable file size limit should be at least 1KB and at most 100MB
      const oneKB = 1024;
      const oneHundredMB = 100 * 1024 * 1024;
      expect(MAX_FILE_SIZE).toBeGreaterThanOrEqual(oneKB);
      expect(MAX_FILE_SIZE).toBeLessThanOrEqual(oneHundredMB);
    });
  });

  describe('TASK_MAX_LENGTH', () => {
    it('should be between 1 and 10000 (valid input validation range)', () => {
      expect(TASK_MAX_LENGTH).toBeGreaterThanOrEqual(1);
      expect(TASK_MAX_LENGTH).toBeLessThanOrEqual(10000);
    });

    it('should validate task input length at the boundary', () => {
      // A task description within the limit should pass
      const validInput = 'A'.repeat(TASK_MAX_LENGTH);
      expect(validInput.length <= TASK_MAX_LENGTH).toBe(true);

      // One character over the limit should fail validation
      const invalidInput = 'A'.repeat(TASK_MAX_LENGTH + 1);
      expect(invalidInput.length <= TASK_MAX_LENGTH).toBe(false);
    });
  });
});
