export const PAGE_ACCESS_SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;

export const PAGE_ACCESS_RESERVED_SLUGS = new Set(
  [
    '',
    'api',
    'actions',
    'login',
    'logout',
    'share',
    'sso',
    'me',
    'websites',
    'reports',
    'dashboard',
    'settings',
    'teams',
    'profile',
    'page-access',
    'assets',
    '_next',
    'favicon.ico',
    'robots.txt',
    'manifest.json',
  ].map(value => value.toLowerCase()),
);

export function normalizePageAccessSlug(value: string) {
  if (!value) {
    return '';
  }

  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function isReservedPageAccessSlug(slug: string) {
  return PAGE_ACCESS_RESERVED_SLUGS.has(slug);
}

export function isValidPageAccessSlug(slug: string) {
  return PAGE_ACCESS_SLUG_REGEX.test(slug) && !isReservedPageAccessSlug(slug);
}
