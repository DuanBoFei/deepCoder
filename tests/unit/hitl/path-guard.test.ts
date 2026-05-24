import { describe, it, expect, beforeEach } from 'vitest';
import { PathGuard } from '@/hitl/path-guard';
import path from 'path';

describe('PathGuard', () => {
  const workspaceRoot = '/home/user/project';
  let guard: PathGuard;

  beforeEach(() => { guard = new PathGuard(workspaceRoot); });

  describe('check', () => {
    it('should allow a file inside workspace', () => {
      const result = guard.check(path.join(workspaceRoot, 'src/app.ts'));
      expect(result.allowed).toBe(true);
    });

    it('should block a file outside workspace', () => {
      const result = guard.check('/home/user/other/secret.txt');
      expect(result.allowed).toBe(false);
      expect(result.reason).toBeDefined();
      expect(result.isOutOfBounds).toBe(true);
    });

    it('should block system paths (Unix)', () => {
      const result = guard.check('/etc/passwd');
      expect(result.allowed).toBe(false);
      expect(result.isSystemPath).toBe(true);
    });

    it('should block system paths (Windows)', () => {
      const result = guard.check('C:\\Windows\\System32\\evil.exe');
      expect(result.allowed).toBe(false);
      expect(result.isSystemPath).toBe(true);
    });

    it('should detect symlink escape (parent dir traversal inside workspace)', () => {
      const result = guard.check(path.join(workspaceRoot, '../../../etc/shadow'));
      expect(result.allowed).toBe(false);
      expect(result.isOutOfBounds).toBe(true);
    });

    it('should allow workspace root file', () => {
      const result = guard.check(path.join(workspaceRoot, 'README.md'));
      expect(result.allowed).toBe(true);
    });

    it('should block path exactly matching system path', () => {
      const guardWin = new PathGuard('D:\\project');
      const result = guardWin.check('C:\\Program Files\\app\\config');
      expect(result.allowed).toBe(false);
    });

    it('should include blockedPath in result', () => {
      const result = guard.check('/usr/bin/evil');
      expect(result.blockedPath).toBe('/usr/bin/evil');
    });

    // Edge cases
    it('should normalize paths before checking', () => {
      const result = guard.check(path.join(workspaceRoot, 'node_modules', '..', 'src', 'app.ts'));
      expect(result.allowed).toBe(true);
    });

    it('should handle relative paths as inside workspace', () => {
      const result = guard.check('src/app.ts');
      expect(result.allowed).toBe(true);
    });
  });

  describe('isSystemPath', () => {
    it('should detect Unix system paths', () => {
      expect(guard.isSystemPath('/etc/nginx.conf')).toBe(true);
      expect(guard.isSystemPath('/usr/local/bin/tool')).toBe(true);
      expect(guard.isSystemPath('/home/user/project')).toBe(false);
    });
  });
});
