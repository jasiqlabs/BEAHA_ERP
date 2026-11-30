/** Shared technical configuration. Never echo environment values. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export function requireDatabaseUrl(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0 || value !== value.trim()) {
    throw new ConfigError('Configure the required database connection.');
  }
  try {
    const url = new URL(value);
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname ||
        !url.username || !url.pathname || url.pathname === '/' || url.hash ||
        [...url.searchParams.keys()].some((key) => !['sslmode'].includes(key))) {
      throw new Error();
    }
    const modes = url.searchParams.getAll('sslmode');
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (modes.length > 1 || (modes.length === 1 && !['verify-full', 'disable'].includes(modes[0])) ||
        (!loopback && modes[0] !== 'verify-full')) {
      throw new Error();
    }
    return value;
  } catch {
    throw new ConfigError('Configure a valid PostgreSQL database connection.');
  }
}

export function requireNode24(version: string): void {
  if (!/^24\.[0-9]+\.[0-9]+$/.test(version)) throw new ConfigError('Use the approved Node.js 24 runtime.');
}

/** Use the server-reported effective role, not the connection string's username. */
export function requireMigrationRole(role: unknown): void {
  if (role !== 'beaha_migrator') throw new ConfigError('Use only the authorized migration database role.');
}

export function loadApiConfig(env: Readonly<Record<string, string | undefined>>) {
  if (env.BEAHA_MIGRATION_DATABASE_URL || env.BEAHA_OPERATOR_DATABASE_URL) {
    throw new ConfigError('Use a separate restricted database connection for the API.');
  }
  const databaseUrl = requireDatabaseUrl(env.BEAHA_DATABASE_URL);
  const portText = env.BEAHA_PORT ?? '3000';
  if (!/^[0-9]{1,5}$/.test(portText) || Number(portText) < 1 || Number(portText) > 65535) {
    throw new ConfigError('Configure a valid API port.');
  }
  const host = env.BEAHA_BIND_HOST ?? '127.0.0.1';
  if (!['127.0.0.1', '::1', '0.0.0.0', '::'].includes(host)) {
    throw new ConfigError('Configure an approved API bind address.');
  }
  return Object.freeze({ databaseUrl, port: Number(portText), host });
}
