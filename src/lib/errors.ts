export class ToolError extends Error {
  constructor(
    message: string,
    public code: string,
  ) {
    super(message);
    this.name = 'ToolError';
  }
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
  }
}

export class PathBoundaryError extends Error {
  constructor(
    message: string,
    public blockedPath: string,
  ) {
    super(message);
    this.name = 'PathBoundaryError';
  }
}

export class ApprovalRequiredError extends Error {
  constructor(
    message: string,
    public toolName: string,
    public changeId: string,
    public diff?: unknown,
    public output?: unknown,
  ) {
    super(message);
    this.name = 'ApprovalRequiredError';
  }
}
