import { ConfigError } from '@/lib/errors';

export function loadApiKey(): string {
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key || key.trim() === '') {
    throw new ConfigError(
      'DEEPSEEK_API_KEY is not set. Please add it to your .env file.',
    );
  }
  return key.trim();
}
