import path from 'path';
import { SYSTEM_PATH_BLACKLIST } from '@/lib/constants';

export interface PathGuardCheckResult {
  allowed: boolean;
  reason?: string;
  blockedPath: string;
  isOutOfBounds: boolean;
  isSystemPath: boolean;
  isSymlinkEscape: boolean;
}

export class PathGuard {
  private resolvedWorkspace: string;
  private workspacePrefix: string;

  constructor(private workspaceRoot: string) {
    // Pre-compute resolved workspace for boundary checks
    this.resolvedWorkspace = path.normalize(path.resolve(this.workspaceRoot));
    this.workspacePrefix = this.resolvedWorkspace.endsWith(path.sep)
      ? this.resolvedWorkspace
      : this.resolvedWorkspace + path.sep;
  }

  check(filePath: string): PathGuardCheckResult {
    // Resolve to absolute path for consistent checks
    const resolved = path.resolve(this.workspaceRoot, filePath);
    const normalized = path.normalize(resolved);

    // Check workspace boundary
    const inBounds = normalized === this.resolvedWorkspace
      || normalized.startsWith(this.workspacePrefix);

    // Check system paths on the resolved absolute path
    const sysPath = this.isSystemPath(normalized);

    if (sysPath || !inBounds) {
      return {
        allowed: false,
        reason: sysPath
          ? `System path blocked: ${normalized}`
          : `Path is outside workspace: ${normalized}`,
        blockedPath: filePath,
        isOutOfBounds: !inBounds,
        isSystemPath: sysPath,
        isSymlinkEscape: !inBounds,
      };
    }

    return {
      allowed: true,
      blockedPath: filePath,
      isOutOfBounds: false,
      isSystemPath: false,
      isSymlinkEscape: false,
    };
  }

  isSystemPath(filePath: string): boolean {
    let normalized = path.normalize(filePath).toLowerCase();
    // Strip drive letter prefix on Windows, preserving the leading separator
    // (e.g., "d:\etc\shadow" -> "\etc\shadow")
    const driveMatch = normalized.match(/^[a-z]:/i);
    if (driveMatch) {
      normalized = normalized.slice(driveMatch[0].length);
    }

    for (const entry of SYSTEM_PATH_BLACKLIST) {
      let normalizedEntry = path.normalize(entry).toLowerCase();
      // Also strip drive letter from blacklist entries (C:\Windows -> \Windows)
      const entryDriveMatch = normalizedEntry.match(/^[a-z]:/i);
      if (entryDriveMatch) {
        normalizedEntry = normalizedEntry.slice(entryDriveMatch[0].length);
      }
      if (normalized === normalizedEntry || normalized.startsWith(normalizedEntry + path.sep)) {
        return true;
      }
    }
    return false;
  }
}
