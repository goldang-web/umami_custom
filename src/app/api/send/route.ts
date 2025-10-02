import { z } from 'zod';
import { isbot } from 'isbot';
import { startOfHour, startOfMonth } from 'date-fns';
import clickhouse from '@/lib/clickhouse';
import { parseRequest } from '@/lib/request';
import { badRequest, json, forbidden, serverError } from '@/lib/response';
import { fetchWebsite } from '@/lib/load';
import { getClientInfo, hasBlockedIp } from '@/lib/detect';
import { createToken, parseToken } from '@/lib/jwt';
import { secret, uuid, hash } from '@/lib/crypto';
import { COLLECTION_TYPE } from '@/lib/constants';
import { anyObjectParam, urlOrPathParam } from '@/lib/schema';
import { safeDecodeURI, safeDecodeURIComponent } from '@/lib/url';
import { createSession, saveEvent, saveSessionData } from '@/queries';
import { verifyRequest, logVerification } from '@/lib/middleware/verify';

const schema = z.object({
  type: z.enum(['event', 'identify']),
  payload: z.object({
    website: z.string().uuid(),
    data: anyObjectParam.optional(),
    hostname: z.string().max(100).optional(),
    language: z.string().max(35).optional(),
    referrer: urlOrPathParam.optional(),
    screen: z.string().max(11).optional(),
    title: z.string().optional(),
    url: urlOrPathParam.optional(),
    name: z.string().max(50).optional(),
    tag: z.string().max(50).optional(),
    ip: z.string().ip().optional(),
    userAgent: z.string().optional(),
    timestamp: z.coerce.number().int().optional(),
    id: z.string().optional(),
  }),
});

export async function POST(request: Request) {
  try {
    // 환경변수 디버깅
    if (process.env.NODE_ENV === 'development' || process.env.DEBUG_DOMAIN_CHECK === 'true') {
      // eslint-disable-next-line no-console
      console.log('[API] ALLOWED_HOST_PATTERNS from env:', process.env.ALLOWED_HOST_PATTERNS);
    }

    // 도메인 검증
    const verificationResult = verifyRequest(request);
    logVerification(verificationResult);

    if (!verificationResult.allowed) {
      if (process.env.NODE_ENV === 'development' || process.env.DEBUG_DOMAIN_CHECK === 'true') {
        // eslint-disable-next-line no-console
        console.log('[API] Request blocked:', verificationResult.reason);
      }
      return forbidden(verificationResult.reason);
    }

    const { body, error } = await parseRequest(request, schema, { skipAuth: true });

    if (error) {
      return error();
    }

    const { type, payload } = body;

    const {
      website: websiteId,
      hostname,
      screen,
      language,
      url,
      referrer,
      name,
      data,
      title,
      tag,
      timestamp,
      id,
    } = payload;

    // Cache check - 세션 리퍼러 정보 포함
    let cache: {
      websiteId: string;
      sessionId: string;
      visitId: string;
      iat: number;
      sessionReferrer?: string; // 세션 최초 리퍼러 저장
    } | null = null;
    const cacheHeader = request.headers.get('x-umami-cache');

    if (cacheHeader) {
      const result = await parseToken(cacheHeader, secret());

      if (result) {
        cache = result;
      }
    }

    // Find website
    if (!cache?.websiteId) {
      const website = await fetchWebsite(websiteId);

      if (!website) {
        return badRequest('Website not found.');
      }
    }

    // Client info
    const { ip, userAgent, device, browser, os, country, region, city } = await getClientInfo(
      request,
      payload,
    );

    // Bot check
    if (!process.env.DISABLE_BOT_CHECK && isbot(userAgent)) {
      return json({ beep: 'boop' });
    }

    // IP block
    if (hasBlockedIp(ip)) {
      return forbidden();
    }

    const createdAt = timestamp ? new Date(timestamp * 1000) : new Date();
    const now = Math.floor(new Date().getTime() / 1000);

    const sessionSalt = hash(startOfMonth(createdAt).toUTCString());
    const visitSalt = hash(startOfHour(createdAt).toUTCString());

    const sessionId = id ? uuid(websiteId, id) : uuid(websiteId, ip, userAgent, sessionSalt);

    // Create a session if not found
    if (!clickhouse.enabled && !cache?.sessionId) {
      await createSession(
        {
          id: sessionId,
          websiteId,
          browser,
          os,
          device,
          screen,
          language,
          country,
          region,
          city,
          distinctId: id,
        },
        { skipDuplicates: true },
      );
    }

    // IP별 방문자 추적을 위한 SessionData 저장
    // 세션 생성 여부와 관계없이 IP 정보 저장
    if (!clickhouse.enabled && type === COLLECTION_TYPE.event) {
      const clientIp =
        request.headers.get('x-forwarded-for')?.split(',')[0] ||
        request.headers.get('x-real-ip') ||
        ip;

      const initialReferrer = referrer || cache?.sessionReferrer || 'direct';

      // 디버깅 로그
      if (process.env.NODE_ENV === 'development' || process.env.DEBUG_DOMAIN_CHECK === 'true') {
        // eslint-disable-next-line no-console
        console.log('[DEBUG] Saving IP tracking data:', {
          websiteId,
          sessionId,
          clientIp,
          initialReferrer,
          type,
        });
      }

      // IP 정보 저장 (매번 업데이트)
      try {
        await saveSessionData({
          websiteId,
          sessionId,
          sessionData: {
            client_ip: clientIp,
            initial_referrer: initialReferrer,
            first_seen: new Date().toISOString(),
          },
        });
      } catch (error) {
        // eslint-disable-next-line no-console
        console.error('[DEBUG] Error saving IP tracking data:', error);
      }
    }

    // Visit info
    let visitId = cache?.visitId || uuid(sessionId, visitSalt);
    let iat = cache?.iat || now;

    // Expire visit after 30 minutes
    if (!timestamp && now - iat > 1800) {
      visitId = uuid(sessionId, visitSalt);
      iat = now;
    }

    if (type === COLLECTION_TYPE.event) {
      const base = hostname ? `https://${hostname}` : 'https://localhost';
      const currentUrl = new URL(url, base);

      let urlPath =
        currentUrl.pathname === '/undefined' ? '' : currentUrl.pathname + currentUrl.hash;
      const urlQuery = currentUrl.search.substring(1);
      const urlDomain = currentUrl.hostname.replace(/^www./, '');

      let referrerPath: string;
      let referrerQuery: string;
      let referrerDomain: string;

      // UTM Params
      const utmSource = currentUrl.searchParams.get('utm_source');
      const utmMedium = currentUrl.searchParams.get('utm_medium');
      const utmCampaign = currentUrl.searchParams.get('utm_campaign');
      const utmContent = currentUrl.searchParams.get('utm_content');
      const utmTerm = currentUrl.searchParams.get('utm_term');

      // Click IDs
      const gclid = currentUrl.searchParams.get('gclid');
      const fbclid = currentUrl.searchParams.get('fbclid');
      const msclkid = currentUrl.searchParams.get('msclkid');
      const ttclid = currentUrl.searchParams.get('ttclid');
      const lifatid = currentUrl.searchParams.get('li_fat_id');
      const twclid = currentUrl.searchParams.get('twclid');

      if (process.env.REMOVE_TRAILING_SLASH) {
        urlPath = urlPath.replace(/\/(?=(#.*)?$)/, '');
      }

      // 디버깅 로그 추가
      if (process.env.NODE_ENV === 'development' || process.env.DEBUG_DOMAIN_CHECK === 'true') {
        // eslint-disable-next-line no-console
        console.log('[DEBUG] Referrer processing:', {
          referrer,
          hostname,
          urlDomain,
          urlPath,
          base,
        });
      }

      // 클라이언트에서 보낸 세션 정보 처리
      const clientSessionId = payload.sessionId as string | undefined;
      const clientSessionReferrer = payload.sessionReferrer as string | undefined;

      // 세션별 리퍼러 관리
      let sessionReferrer = clientSessionReferrer || cache?.sessionReferrer;

      if (process.env.NODE_ENV === 'development' || process.env.DEBUG_DOMAIN_CHECK === 'true') {
        // eslint-disable-next-line no-console
        console.log('[DEBUG] Session & Referrer processing:', {
          clientSessionId,
          clientSessionReferrer,
          cacheSessionReferrer: cache?.sessionReferrer,
          referrer,
          hostname: hostname || urlDomain,
        });
      }

      // 클라이언트가 보낸 세션 리퍼러가 있으면 사용
      if (clientSessionReferrer) {
        try {
          const referrerUrl = new URL(clientSessionReferrer, base);
          referrerPath = referrerUrl.pathname;
          referrerQuery = referrerUrl.search.substring(1);

          if (referrerUrl.hostname !== 'localhost') {
            const sourceHost = referrerUrl.hostname.replace(/^www\./, '');
            const targetHost = hostname || urlDomain;
            const targetPath = urlPath === '/' ? '' : urlPath;

            // "출처 → 목적지" 형식으로 표시
            referrerDomain = `${sourceHost} → ${targetHost}${targetPath}`;
            sessionReferrer = referrerDomain;

            if (
              process.env.NODE_ENV === 'development' ||
              process.env.DEBUG_DOMAIN_CHECK === 'true'
            ) {
              // eslint-disable-next-line no-console
              // eslint-disable-next-line no-console
              console.log('[DEBUG] Using client session referrer:', {
                clientSessionReferrer,
                referrerDomain,
              });
            }
          }
        } catch (error) {
          // eslint-disable-next-line no-console
          console.error(
            '[DEBUG] Error parsing client session referrer:',
            clientSessionReferrer,
            error,
          );
        }
      } else if (!cache?.sessionReferrer && sessionReferrer === undefined) {
        // 세션 최초 접속 - 리퍼러 설정
        if (referrer) {
          const referrerUrl = new URL(referrer, base);
          referrerPath = referrerUrl.pathname;
          referrerQuery = referrerUrl.search.substring(1);

          if (referrerUrl.hostname !== 'localhost') {
            const sourceHost = referrerUrl.hostname.replace(/^www\./, '');
            const targetHost = hostname || urlDomain;
            const targetPath = urlPath === '/' ? '' : urlPath;

            // 같은 도메인이 아닌 경우에만 기록
            if (sourceHost !== targetHost) {
              referrerDomain = `${sourceHost} → ${targetHost}${targetPath}`;
              sessionReferrer = referrerDomain;
            } else {
              // 같은 도메인인 경우 기록하지 않음
              referrerDomain = undefined;
              referrerPath = undefined;
              referrerQuery = undefined;
              sessionReferrer = '';
            }

            if (
              process.env.NODE_ENV === 'development' ||
              process.env.DEBUG_DOMAIN_CHECK === 'true'
            ) {
              // eslint-disable-next-line no-console
              console.log('[DEBUG] First external referrer:', {
                referrer,
                referrerDomain,
              });
            }
          }
        } else {
          // Direct 트래픽 - 기록하지 않음
          referrerDomain = undefined;
          referrerPath = undefined;
          referrerQuery = undefined;

          sessionReferrer = '';
        }
      } else {
        // 이미 캐시에 세션 리퍼러가 있는 경우 사용
        if (cache.sessionReferrer && cache.sessionReferrer !== '') {
          referrerDomain = cache.sessionReferrer;
        } else {
          // 빈 문자열이면 기록하지 않음
          referrerDomain = undefined;
          referrerPath = undefined;
          referrerQuery = undefined;
        }

        if (process.env.NODE_ENV === 'development' || process.env.DEBUG_DOMAIN_CHECK === 'true') {
          // eslint-disable-next-line no-console
          console.log('[DEBUG] Using cached session referrer:', cache.sessionReferrer);
        }
      }

      await saveEvent({
        websiteId,
        sessionId,
        visitId,
        createdAt,

        // Page
        pageTitle: safeDecodeURIComponent(title),
        hostname: hostname || urlDomain,
        urlPath: safeDecodeURI(urlPath),
        urlQuery,
        referrerPath: safeDecodeURI(referrerPath),
        referrerQuery,
        referrerDomain,

        // Session
        distinctId: id,
        browser,
        os,
        device,
        screen,
        language,
        country,
        region,
        city,

        // Events
        eventName: name,
        eventData: data,
        tag,

        // UTM
        utmSource,
        utmMedium,
        utmCampaign,
        utmContent,
        utmTerm,

        // Click IDs
        gclid,
        fbclid,
        msclkid,
        ttclid,
        lifatid,
        twclid,
      });
    }

    if (type === COLLECTION_TYPE.identify) {
      if (data) {
        await saveSessionData({
          websiteId,
          sessionId,
          sessionData: data,
          distinctId: id,
          createdAt,
        });
      }
    }

    // 세션 리퍼러 정보를 캐시 토큰에 포함
    // 세션 최초 접속 시에만 sessionReferrer를 설정, 이후에는 기존 값 유지
    const tokenPayload: any = {
      websiteId,
      sessionId: (payload.sessionId as string) || sessionId, // 클라이언트 세션 ID 우선 사용
      visitId,
      iat,
    };

    // sessionReferrer가 위에서 설정되었을 경우만 토큰에 포함
    const finalSessionReferrer = (payload.sessionReferrer as string) || cache?.sessionReferrer;
    if (finalSessionReferrer !== undefined) {
      tokenPayload.sessionReferrer = finalSessionReferrer || '';
    }
    // sessionReferrer가 토큰에 없으면 다음 요청 시 undefined로 처리됨

    const token = createToken(tokenPayload, secret());

    // Return session ID to client for consistency
    return json({
      cache: token,
      sessionId: (payload.sessionId as string) || sessionId,
      visitId,
    });
  } catch (e) {
    return serverError(e);
  }
}
