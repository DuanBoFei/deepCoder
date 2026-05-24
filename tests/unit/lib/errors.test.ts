import { describe, it, expect } from 'vitest';
import {
  ToolError,
  ConfigError,
  AuthError,
  PathBoundaryError,
  ApprovalRequiredError,
} from '@/lib/errors';

describe('ToolError', () => {
  it('should create with message and code', () => {
    const err = new ToolError('File not found', 'FILE_NOT_FOUND');
    expect(err.message).toBe('File not found');
    expect(err.code).toBe('FILE_NOT_FOUND');
  });

  it('should be instanceof Error', () => {
    const err = new ToolError('Test error', 'TEST_CODE');
    expect(err).toBeInstanceOf(Error);
  });

  it('should be instanceof ToolError', () => {
    const err = new ToolError('Test error', 'TEST_CODE');
    expect(err).toBeInstanceOf(ToolError);
  });

  it('should have name "ToolError"', () => {
    const err = new ToolError('Test error', 'TEST_CODE');
    expect(err.name).toBe('ToolError');
  });
});

describe('ConfigError', () => {
  it('should create with message', () => {
    const err = new ConfigError('Missing API key');
    expect(err.message).toBe('Missing API key');
  });

  it('should be instanceof Error', () => {
    const err = new ConfigError('Missing API key');
    expect(err).toBeInstanceOf(Error);
  });

  it('should be instanceof ConfigError', () => {
    const err = new ConfigError('Missing API key');
    expect(err).toBeInstanceOf(ConfigError);
  });

  it('should have name "ConfigError"', () => {
    const err = new ConfigError('Missing API key');
    expect(err.name).toBe('ConfigError');
  });
});

describe('AuthError', () => {
  it('should create with message', () => {
    const err = new AuthError('Invalid API key');
    expect(err.message).toBe('Invalid API key');
  });

  it('should be instanceof Error', () => {
    const err = new AuthError('Invalid API key');
    expect(err).toBeInstanceOf(Error);
  });

  it('should be instanceof AuthError', () => {
    const err = new AuthError('Invalid API key');
    expect(err).toBeInstanceOf(AuthError);
  });

  it('should have name "AuthError"', () => {
    const err = new AuthError('Invalid API key');
    expect(err.name).toBe('AuthError');
  });
});

describe('PathBoundaryError', () => {
  it('should include the path that was rejected', () => {
    const err = new PathBoundaryError(
      'Path is outside workspace boundary',
      '/etc/passwd'
    );
    expect(err.message).toBe('Path is outside workspace boundary');
    expect(err.blockedPath).toBe('/etc/passwd');
  });

  it('should be instanceof Error', () => {
    const err = new PathBoundaryError('Out of bounds', '/etc/shadow');
    expect(err).toBeInstanceOf(Error);
  });

  it('should be instanceof PathBoundaryError', () => {
    const err = new PathBoundaryError('Out of bounds', '/etc/shadow');
    expect(err).toBeInstanceOf(PathBoundaryError);
  });

  it('should have name "PathBoundaryError"', () => {
    const err = new PathBoundaryError('Out of bounds', '/etc/shadow');
    expect(err.name).toBe('PathBoundaryError');
  });
});

describe('ApprovalRequiredError', () => {
  it('should include tool name and change id', () => {
    const err = new ApprovalRequiredError(
      'File write requires user approval',
      'write_file',
      'change-123'
    );
    expect(err.toolName).toBe('write_file');
    expect(err.changeId).toBe('change-123');
    expect(err.message).toBe('File write requires user approval');
  });

  it('should be instanceof Error', () => {
    const err = new ApprovalRequiredError('Approval needed', 'edit_file', 'change-456');
    expect(err).toBeInstanceOf(Error);
  });

  it('should be instanceof ApprovalRequiredError', () => {
    const err = new ApprovalRequiredError('Approval needed', 'edit_file', 'change-456');
    expect(err).toBeInstanceOf(ApprovalRequiredError);
  });

  it('should have name "ApprovalRequiredError"', () => {
    const err = new ApprovalRequiredError('Approval needed', 'edit_file', 'change-456');
    expect(err.name).toBe('ApprovalRequiredError');
  });
});
