// ARCHITECTURE §5. Shared so the console can pre-check before asking the server.

export const SUBDOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/

export const RESERVED_SUBDOMAINS: readonly string[] = [
  'www', 'admin', 'api', 'ops', 'static', 'assets', 'media', 'cdn', 'mail', 'smtp', 'imap', 'pop', 'ftp',
  'dev', 'test', 'staging', 'demo', 'app', 'help', 'support', 'status', 'docs', 'blog', 'console',
  'dashboard', 'login', 'auth', 'account', 'root', 'system', 'official', 'service', 'ns1', 'ns2',
]

export type SubdomainFormatError = 'format' | 'reserved'

/** Format and reserved-word check only; availability and sensitive words are server-side. */
export function checkSubdomainFormat(name: string): SubdomainFormatError | null {
  if (!SUBDOMAIN_RE.test(name) || name.includes('--')) return 'format'
  if (RESERVED_SUBDOMAINS.includes(name)) return 'reserved'
  return null
}
