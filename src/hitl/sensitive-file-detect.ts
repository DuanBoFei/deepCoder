import path from 'path';

export interface SensitiveFileResult {
  isSensitive: boolean;
  reason?: string;
}

const SENSITIVE_PATTERNS: RegExp[] = [
  /\.env(\..*)?$/,         // .env, .env.local, .env.production
  /\.secret$/,
  /\.pem$/,
  /credential/i,
  /privatekey/i,
  /\.key$/,
  /\.pfx$/,
  /\.p12$/,
];

export function detectSensitive(filePath: string): SensitiveFileResult {
  const basename = path.basename(filePath);
  for (const pattern of SENSITIVE_PATTERNS) {
    if (pattern.test(basename)) {
      return {
        isSensitive: true,
        reason: `Sensitive file detected: ${basename} (matched pattern: ${pattern})`,
      };
    }
  }
  return {
    isSensitive: false,
  };
}
