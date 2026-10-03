import { toASCII, toUnicode } from 'punycode/';

function mapDomainLabels(value: string, convert: (label: string) => string): string {
  return value
    .split('.')
    .map(label => (label === '*' ? label : convert(label)))
    .join('.');
}

/**
 * 사용자 입력 도메인을 저장과 비교에 사용할 ASCII(Punycode) 형식으로 정규화합니다.
 */
export function normalizeDomain(value: string): string {
  return mapDomainLabels(value.trim().toLowerCase().replace(/\.$/, ''), toASCII);
}

/**
 * ASCII(Punycode) 도메인을 사용자가 읽을 수 있는 Unicode 형식으로 표시합니다.
 */
export function displayDomain(value: string): string {
  const trimmed = value.trim();

  if (!trimmed.toLowerCase().includes('xn--')) {
    return trimmed;
  }

  try {
    return trimmed.replace(/xn--[a-z0-9-]+/gi, label => toUnicode(label));
  } catch {
    return trimmed;
  }
}

/**
 * 콤마 또는 줄바꿈으로 구분된 허용 도메인 목록을 Punycode로 정규화합니다.
 */
export function normalizeAllowedDomains(value?: string | null): string | null {
  if (!value) {
    return null;
  }

  const domains = value
    .split(/[\r\n,]+/)
    .map(domain => normalizeDomain(domain))
    .filter(Boolean);

  return domains.length > 0 ? domains.join(',') : null;
}
