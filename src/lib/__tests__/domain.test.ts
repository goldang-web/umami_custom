import { displayDomain, normalizeAllowedDomains, normalizeDomain } from '../domain';

describe('domain utilities', () => {
  test('converts a Korean domain to Punycode', () => {
    expect(normalizeDomain('남성전문몰.com')).toBe('xn--q20b73qwlai1rupj.com');
  });

  test('converts Punycode to a Korean display domain', () => {
    expect(displayDomain('xn--q20b73qwlai1rupj.com')).toBe('남성전문몰.com');
  });

  test('converts Punycode embedded in a URL or referral path', () => {
    expect(displayDomain('https://xn--q20b73qwlai1rupj.com/path')).toBe(
      'https://남성전문몰.com/path',
    );
    expect(displayDomain('direct → xn--q20b73qwlai1rupj.com')).toBe('direct → 남성전문몰.com');
  });

  test('normalizes wildcard allowed domains', () => {
    expect(normalizeAllowedDomains('*.남성전문몰.com\nshop.example.com')).toBe(
      '*.xn--q20b73qwlai1rupj.com,shop.example.com',
    );
  });
});
