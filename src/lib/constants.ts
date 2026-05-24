export const MAX_STEPS = 25;
export const MAX_TOKENS = 200000;
export const TOKEN_WARN_THRESHOLD = 0.9;
export const SEARCH_MAX_RESULTS = 500;
export const MAX_FILE_SIZE = 1048576; // 1MB in bytes
export const TASK_MAX_LENGTH = 2000;
export const PLAN_TIMEOUT_MS = 300000; // 5 minutes
export const SANDBOX_TIMEOUT_MS = 30000; // 30 seconds
export const HEARTBEAT_INTERVAL_MS = 10000; // 10 seconds

export const SYSTEM_PATH_BLACKLIST = [
  '/etc',
  '/usr',
  '/bin',
  '/boot',
  '/dev',
  '/proc',
  '/sys',
  'C:\\Windows',
  'C:\\Program Files',
  'C:\\Program Files (x86)',
  'C:\\System32',
] as const;
