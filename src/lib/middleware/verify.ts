import { NextRequest } from 'next/server';

/**
 * 도메인 검증 미들웨어
 * ALLOWED_HOST_PATTERNS 환경변수에서 허용된 도메인 패턴을 읽어 검증
 */

function parsePatterns(value?: string | null): string[] {
  if (!value) {
    return [];
  }

  return value
    .split(/[\r\n,]+/)
    .map(pattern => pattern.trim())
    .filter(Boolean);
}

/**
 * 와일드카드 패턴을 정규표현식으로 변환
 * @param pattern - 와일드카드 패턴 (예: *.mt8282.com)
 * @returns 정규표현식
 */
function patternToRegex(pattern: string): RegExp {
  // 특수문자를 이스케이프하고 *를 .*로 변환
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`, 'i');
}

/**
 * 환경변수에서 허용된 호스트 패턴 목록 가져오기
 * @returns 허용된 패턴 목록
 */
function getAllowedPatterns(): string[] {
  const patterns = process.env.ALLOWED_HOST_PATTERNS;

  if (!patterns) {
    // 환경변수가 설정되지 않은 경우 빈 배열 (모든 도메인 차단)
    return [];
  }

  // 쉼표 또는 줄바꿈으로 구분된 패턴들을 배열로 변환 (공백 제거)
  return parsePatterns(patterns);
}

/**
 * 호스트가 허용된 패턴과 일치하는지 확인
 * @param hostname - 확인할 호스트명
 * @param allowedDomains - Website별 허용된 도메인 목록 (쉼표 또는 줄바꿈 구분)
 * @returns 허용 여부
 */
export function isAllowedHost(hostname: string, allowedDomains?: string): boolean {
  // Website별 허용 도메인이 있으면 우선 사용, 없으면 환경변수 사용
  const patterns = allowedDomains ? parsePatterns(allowedDomains) : getAllowedPatterns();

  // 디버깅 로그 (NODE_ENV 체크)
  if (process.env.NODE_ENV === 'development' || process.env.DEBUG_DOMAIN_CHECK === 'true') {
    // eslint-disable-next-line no-console
    console.log('[isAllowedHost] Checking hostname:', hostname);
    // eslint-disable-next-line no-console
    console.log('[isAllowedHost] Against patterns:', patterns);
  }

  // 패턴이 비어있으면 모든 도메인 허용 (기본값)
  if (patterns.length === 0) {
    if (process.env.NODE_ENV === 'development' || process.env.DEBUG_DOMAIN_CHECK === 'true') {
      // eslint-disable-next-line no-console
      console.log('[isAllowedHost] No patterns configured, allowing all');
    }
    return true;
  }

  // 각 패턴과 대조
  for (const pattern of patterns) {
    // 와일드카드(*) 포함 여부 확인
    if (pattern.includes('*')) {
      const regex = patternToRegex(pattern);
      if (regex.test(hostname)) {
        if (process.env.NODE_ENV === 'development' || process.env.DEBUG_DOMAIN_CHECK === 'true') {
          // eslint-disable-next-line no-console
          console.log('[isAllowedHost] Matched wildcard pattern:', pattern);
        }
        return true;
      }
    } else {
      // 정확한 일치 확인 (대소문자 무시)
      if (hostname.toLowerCase() === pattern.toLowerCase()) {
        if (process.env.NODE_ENV === 'development' || process.env.DEBUG_DOMAIN_CHECK === 'true') {
          // eslint-disable-next-line no-console
          console.log('[isAllowedHost] Exact match found:', pattern);
        }
        return true;
      }

      // 서브도메인 체크: pattern이 "example.com"이고 hostname이 "sub.example.com"인 경우
      // pattern이 메인 도메인이면 모든 서브도메인 허용
      const subdomainCheck = '.' + pattern.toLowerCase();
      if (hostname.toLowerCase().endsWith(subdomainCheck)) {
        if (process.env.NODE_ENV === 'development' || process.env.DEBUG_DOMAIN_CHECK === 'true') {
          // eslint-disable-next-line no-console
          console.log('[isAllowedHost] Subdomain match found:', {
            hostname,
            pattern,
            subdomainCheck,
            endsWith: hostname.toLowerCase().endsWith(subdomainCheck),
          });
        }
        return true;
      }
    }
  }

  if (process.env.NODE_ENV === 'development' || process.env.DEBUG_DOMAIN_CHECK === 'true') {
    // eslint-disable-next-line no-console
    console.log('[isAllowedHost] No match found, denying access');
  }
  return false;
}

/**
 * Request의 Origin 또는 Referer에서 호스트 검증
 * @param request - NextRequest 객체
 * @param allowedDomains - Website별 허용된 도메인 목록
 * @returns 검증 결과
 */
export function verifyRequest(
  request: Request | NextRequest,
  allowedDomains?: string,
): {
  allowed: boolean;
  hostname?: string;
  reason?: string;
} {
  // 디버깅용 로그
  if (process.env.NODE_ENV === 'development' || process.env.DEBUG_DOMAIN_CHECK === 'true') {
    // eslint-disable-next-line no-console
    console.log('[verifyRequest] ALLOWED_HOST_PATTERNS:', process.env.ALLOWED_HOST_PATTERNS);
    // eslint-disable-next-line no-console
    console.log('[verifyRequest] Parsed patterns:', getAllowedPatterns());
  }

  // Origin 헤더 확인 (CORS 요청)
  const origin = request.headers.get('origin');
  if (origin) {
    try {
      const url = new URL(origin);
      if (process.env.NODE_ENV === 'development' || process.env.DEBUG_DOMAIN_CHECK === 'true') {
        // eslint-disable-next-line no-console
        console.log('[verifyRequest] Checking origin hostname:', url.hostname);
      }
      const allowed = isAllowedHost(url.hostname, allowedDomains);
      if (process.env.NODE_ENV === 'development' || process.env.DEBUG_DOMAIN_CHECK === 'true') {
        // eslint-disable-next-line no-console
        console.log('[verifyRequest] Origin allowed?', allowed);
      }
      return {
        allowed,
        hostname: url.hostname,
        reason: allowed
          ? undefined
          : `Origin hostname '${url.hostname}' is not in allowed patterns`,
      };
    } catch (e) {
      return {
        allowed: false,
        reason: 'Invalid origin URL',
      };
    }
  }

  // Referer 헤더 확인 (일반 요청)
  const referer = request.headers.get('referer');
  if (referer) {
    try {
      const url = new URL(referer);
      if (process.env.NODE_ENV === 'development' || process.env.DEBUG_DOMAIN_CHECK === 'true') {
        // eslint-disable-next-line no-console
        console.log('[verifyRequest] Checking referer hostname:', url.hostname);
      }
      const allowed = isAllowedHost(url.hostname, allowedDomains);
      if (process.env.NODE_ENV === 'development' || process.env.DEBUG_DOMAIN_CHECK === 'true') {
        // eslint-disable-next-line no-console
        console.log('[verifyRequest] Referer allowed?', allowed);
      }
      return {
        allowed,
        hostname: url.hostname,
        reason: allowed
          ? undefined
          : `Referer hostname '${url.hostname}' is not in allowed patterns`,
      };
    } catch (e) {
      return {
        allowed: false,
        reason: 'Invalid referer URL',
      };
    }
  }

  // Origin과 Referer가 모두 없는 경우
  // 직접 API 호출이거나 서버 사이드 요청일 가능성
  // 이 경우 STRICT_MODE 환경변수로 제어
  const strictMode = process.env.STRICT_DOMAIN_CHECK === 'true';

  if (strictMode) {
    return {
      allowed: false,
      reason: 'No origin or referer header found in strict mode',
    };
  }

  // 기본적으로는 허용 (backward compatibility)
  return {
    allowed: true,
    reason: 'No origin or referer header, allowed in non-strict mode',
  };
}

/**
 * 디버그 로깅 (개발 환경에서만)
 */
export function logVerification(result: ReturnType<typeof verifyRequest>) {
  if (process.env.NODE_ENV === 'development' || process.env.DEBUG_DOMAIN_CHECK === 'true') {
    // eslint-disable-next-line no-console
    console.log('[Domain Verification]', {
      allowed: result.allowed,
      hostname: result.hostname,
      reason: result.reason,
      patterns: getAllowedPatterns(),
    });
  }
}
