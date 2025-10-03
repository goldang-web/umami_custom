import { expect } from '@jest/globals';
import { verifyRequest } from '../middleware/verify';

function createRequest(origin?: string, referer?: string) {
  const headers: Record<string, string> = {};

  if (origin) {
    headers['origin'] = origin;
  }

  if (referer) {
    headers['referer'] = referer;
  }

  return new Request('https://umami.test/api/send', {
    method: 'POST',
    headers,
  });
}

describe('verifyRequest allowed domains', () => {
  const originalAllowedHostPatterns = process.env.ALLOWED_HOST_PATTERNS;

  afterEach(() => {
    process.env.ALLOWED_HOST_PATTERNS = originalAllowedHostPatterns;
  });

  test('allows subdomains when base domain is configured', () => {
    const request = createRequest('https://wejoifwe.nonsensekeys.space');
    const result = verifyRequest(request, 'nonsensekeys.space');

    expect(result.allowed).toBe(true);
    expect(result.hostname).toBe('wejoifwe.nonsensekeys.space');
  });

  test('ignores ALLOWED_HOST_PATTERNS when allowed domains are provided', () => {
    process.env.ALLOWED_HOST_PATTERNS = 'wejoifwe.nonsensekeys.space';

    const request = createRequest('https://wejoifwe.nonsensekeys.space');
    const result = verifyRequest(request, 'otherdomain.space');

    expect(result.allowed).toBe(false);
    expect(result.patterns).toEqual(['otherdomain.space']);
  });
});
