import { NextResponse } from 'next/server';
import { canViewWebsite } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { unauthorized, badRequest } from '@/lib/response';
import { endOfDay, startOfDay, subDays } from 'date-fns';
import { parseISO } from 'date-fns';
import { formatInTimeZone, utcToZonedTime, zonedTimeToUtc } from 'date-fns-tz';
import { parseRequest } from '@/lib/request';

// Prisma client 직접 가져오기
const prismaClient = prisma.client;

const KST_TIMEZONE = 'Asia/Seoul';
const EPOCH_REGEX = /^\d+$/;
const HAS_OFFSET_REGEX = /([zZ]|[+-]\d{2}:?\d{2})$/;

// 문자열 형태가 제각각이어도 동일한 KST 일자 범위로 환산한다.
function normalizeDateParam(value: string, kind: 'start' | 'end'): Date {
  const trimmed = value.trim();

  if (EPOCH_REGEX.test(trimmed)) {
    const date = new Date(Number(trimmed));
    if (Number.isNaN(date.getTime())) {
      throw new Error('Invalid epoch value');
    }
    return date;
  }

  const hasTimeSeparator = trimmed.includes('T') || trimmed.includes(' ');
  const hasTimezoneOffset = HAS_OFFSET_REGEX.test(trimmed);

  if (!hasTimeSeparator) {
    const base = `${trimmed} ${kind === 'start' ? '00:00:00' : '23:59:59.999'}`;
    return zonedTimeToUtc(base, KST_TIMEZONE);
  }

  if (!hasTimezoneOffset) {
    const base = trimmed.replace('T', ' ');
    return zonedTimeToUtc(base, KST_TIMEZONE);
  }

  const parsed = parseISO(trimmed);

  if (Number.isNaN(parsed.getTime())) {
    throw new Error('Invalid ISO value');
  }

  return parsed;
}

// Vercel Serverless 최적화
export const runtime = 'nodejs';
export const maxDuration = 10;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  try {
    const { websiteId } = await params;

    // 인증 확인
    const { auth, error } = await parseRequest(request);

    if (error) {
      return error();
    }

    if (!(await canViewWebsite(auth, websiteId))) {
      return unauthorized();
    }
    const { searchParams } = new URL(request.url);
    // 쿼리 파라미터
    const page = Number(searchParams.get('page') || '1');
    const limit = Number(searchParams.get('limit') || '50');
    const offset = (page - 1) * limit;
    const search = searchParams.get('search') || '';
    const countryFilter = searchParams.get('country') || '';
    const getCountries = searchParams.get('getCountries') === 'true';

    // 날짜 파라미터 처리 (startDate, endDate가 제공되면 사용, 아니면 기본값)
    let startDate: Date;
    let endDate: Date;

    const startParam = searchParams.get('startDate');
    const endParam = searchParams.get('endDate');

    if (startParam && endParam) {
      try {
        startDate = normalizeDateParam(startParam, 'start');
        endDate = normalizeDateParam(endParam, 'end');
      } catch (error) {
        return badRequest('Invalid date range');
      }
    } else {
      // 기본값: 최근 7일 (KST 기준)
      const now = new Date();
      const nowInKst = utcToZonedTime(now, KST_TIMEZONE);
      endDate = zonedTimeToUtc(endOfDay(nowInKst), KST_TIMEZONE);
      startDate = zonedTimeToUtc(startOfDay(subDays(nowInKst, 7)), KST_TIMEZONE);
    }

    // 국가 목록만 요청한 경우
    if (getCountries) {
      const countries = await prismaClient.$queryRaw<any[]>`
        SELECT DISTINCT s.country as code, COUNT(*) as count
        FROM session s
        INNER JOIN session_data sd ON s.session_id = sd.session_id
        WHERE s.website_id = ${websiteId}::uuid
          AND sd.data_key = 'client_ip'
          AND sd.created_at BETWEEN ${startDate} AND ${endDate}
          AND s.country IS NOT NULL
        GROUP BY s.country
        ORDER BY count DESC
      `;

      return NextResponse.json({ countries });
    }

    // IP별 방문자 경로 데이터 조회
    let visitorFlows;

    if (search) {
      // 검색어가 있는 경우 - 상세 경로까지 검색
      const searchPattern = `%${search.toLowerCase()}%`;
      visitorFlows = await prismaClient.$queryRaw<any[]>`
        WITH ip_sessions AS (
          -- IP별 세션 정보 가져오기
          SELECT DISTINCT
            sd1.session_id,
            sd1.created_at,
            sd1.string_value as client_ip,
            COALESCE(sd2.string_value, 'direct') as initial_referrer,
            COALESCE(sd3.string_value, sd1.created_at::text) as first_seen,
            s.country as country_code
          FROM session_data sd1
          LEFT JOIN session_data sd2 ON sd1.session_id = sd2.session_id 
            AND sd2.website_id = ${websiteId}::uuid
            AND sd2.data_key = 'initial_referrer'
          LEFT JOIN session_data sd3 ON sd1.session_id = sd3.session_id 
            AND sd3.website_id = ${websiteId}::uuid
            AND sd3.data_key = 'first_seen'
          LEFT JOIN session s ON sd1.session_id = s.session_id
          WHERE sd1.website_id = ${websiteId}::uuid
            AND sd1.data_key = 'client_ip'
            AND sd1.created_at BETWEEN ${startDate} AND ${endDate}
        ),
        page_views AS (
          -- 페이지 뷰 정보 가져오기
          SELECT 
            pv.session_id,
            pv.created_at,
            pv.url_path,
            pv.hostname,
            pv.referrer_domain,
            pv.page_title
          FROM website_event pv
          WHERE pv.website_id = ${websiteId}::uuid
            AND pv.created_at BETWEEN ${startDate} AND ${endDate}
            AND pv.event_type = 1
        ),
        aggregated AS (
          -- IP별로 집계
          SELECT 
            ips.client_ip,
            ips.initial_referrer,
            MAX(ips.country_code) as country_code,
            DATE(MIN(ips.created_at)) as visit_date,
            MIN(ips.created_at) as first_visit,
            MAX(pv.created_at) as last_activity,
            COUNT(DISTINCT ips.session_id) as session_count,
            COUNT(pv.url_path) as page_count,
            STRING_AGG(pv.url_path, ' → ' ORDER BY pv.created_at) as path_summary,
            (
              SELECT pv2.url_path 
              FROM page_views pv2 
              WHERE pv2.session_id = ANY(ARRAY_AGG(ips.session_id))
              ORDER BY pv2.created_at DESC 
              LIMIT 1
            ) as last_page,
            -- 실제 referrer 도메인과 현재 도메인 정보 추가
            (
              SELECT pv2.referrer_domain
              FROM page_views pv2 
              WHERE pv2.session_id = ANY(ARRAY_AGG(ips.session_id))
              ORDER BY pv2.created_at ASC
              LIMIT 1
            ) as actual_referrer_domain,
            (
              SELECT pv2.hostname
              FROM page_views pv2 
              WHERE pv2.session_id = ANY(ARRAY_AGG(ips.session_id))
                AND COALESCE(pv2.hostname, '') <> ''
              ORDER BY pv2.created_at ASC
              LIMIT 1
            ) as landing_hostname,
            ARRAY_AGG(
              json_build_object(
                'session_id', ips.session_id,
                'path', pv.url_path,
                'title', pv.page_title,
                'timestamp', pv.created_at,
                'referrer', pv.referrer_domain
              ) ORDER BY pv.created_at
            ) as detailed_paths
          FROM ip_sessions ips
          LEFT JOIN page_views pv ON ips.session_id = pv.session_id
          WHERE ips.client_ip IS NOT NULL
          GROUP BY ips.client_ip, ips.initial_referrer
          -- 검색 조건 추가 - 상세 경로에서 하나라도 매치되면 표시
          HAVING 
            LOWER(ips.client_ip) LIKE ${searchPattern}
            OR LOWER(ips.initial_referrer) LIKE ${searchPattern}
            OR LOWER(STRING_AGG(pv.url_path, ' ')) LIKE ${searchPattern}
            OR LOWER(STRING_AGG(pv.page_title, ' ')) LIKE ${searchPattern}
            OR LOWER(STRING_AGG(pv.referrer_domain, ' ')) LIKE ${searchPattern}
        )
        SELECT 
          client_ip,
          initial_referrer,
          country_code,
          actual_referrer_domain,
          landing_hostname,
          visit_date,
          first_visit,
          last_activity,
          session_count,
          page_count,
          CASE 
            WHEN LENGTH(path_summary) > 50 
            THEN SUBSTRING(path_summary FROM 1 FOR 47) || '...'
            ELSE path_summary
          END as path_summary,
          last_page,
          detailed_paths
        FROM aggregated
        ORDER BY visit_date DESC, last_activity DESC
        LIMIT ${limit}
        OFFSET ${offset}
      `;
    } else if (countryFilter) {
      // 국가 필터만 있는 경우
      visitorFlows = await prismaClient.$queryRaw<any[]>`
        WITH ip_sessions AS (
          -- IP별 세션 정보 가져오기
          SELECT DISTINCT
            sd1.session_id,
            sd1.created_at,
            sd1.string_value as client_ip,
            COALESCE(sd2.string_value, 'direct') as initial_referrer,
            COALESCE(sd3.string_value, sd1.created_at::text) as first_seen,
            s.country as country_code
          FROM session_data sd1
          LEFT JOIN session_data sd2 ON sd1.session_id = sd2.session_id 
            AND sd2.website_id = ${websiteId}::uuid
            AND sd2.data_key = 'initial_referrer'
          LEFT JOIN session_data sd3 ON sd1.session_id = sd3.session_id 
            AND sd3.website_id = ${websiteId}::uuid
            AND sd3.data_key = 'first_seen'
          LEFT JOIN session s ON sd1.session_id = s.session_id
          WHERE sd1.website_id = ${websiteId}::uuid
            AND sd1.data_key = 'client_ip'
            AND sd1.created_at BETWEEN ${startDate} AND ${endDate}
            AND s.country = ${countryFilter}
        ),
        page_views AS (
          -- 페이지 뷰 정보 가져오기
          SELECT 
            pv.session_id,
            pv.created_at,
            pv.url_path,
            pv.hostname,
            pv.referrer_domain,
            pv.page_title
          FROM website_event pv
          WHERE pv.website_id = ${websiteId}::uuid
            AND pv.created_at BETWEEN ${startDate} AND ${endDate}
            AND pv.event_type = 1
        ),
        aggregated AS (
          -- IP별로 집계
          SELECT 
            ips.client_ip,
            ips.initial_referrer,
            MAX(ips.country_code) as country_code,
            DATE(MIN(ips.created_at)) as visit_date,
            MIN(ips.created_at) as first_visit,
            MAX(pv.created_at) as last_activity,
            COUNT(DISTINCT ips.session_id) as session_count,
            COUNT(pv.url_path) as page_count,
            STRING_AGG(pv.url_path, ' → ' ORDER BY pv.created_at) as path_summary,
            (
              SELECT pv2.url_path 
              FROM page_views pv2 
              WHERE pv2.session_id = ANY(ARRAY_AGG(ips.session_id))
              ORDER BY pv2.created_at DESC 
              LIMIT 1
            ) as last_page,
            -- 실제 referrer 도메인과 현재 도메인 정보 추가
            (
              SELECT pv2.referrer_domain
              FROM page_views pv2 
              WHERE pv2.session_id = ANY(ARRAY_AGG(ips.session_id))
              ORDER BY pv2.created_at ASC
              LIMIT 1
            ) as actual_referrer_domain,
            (
              SELECT pv2.hostname
              FROM page_views pv2 
              WHERE pv2.session_id = ANY(ARRAY_AGG(ips.session_id))
                AND COALESCE(pv2.hostname, '') <> ''
              ORDER BY pv2.created_at ASC
              LIMIT 1
            ) as landing_hostname,
            ARRAY_AGG(
              json_build_object(
                'session_id', ips.session_id,
                'path', pv.url_path,
                'title', pv.page_title,
                'timestamp', pv.created_at,
                'referrer', pv.referrer_domain
              ) ORDER BY pv.created_at
            ) as detailed_paths
          FROM ip_sessions ips
          LEFT JOIN page_views pv ON ips.session_id = pv.session_id
          WHERE ips.client_ip IS NOT NULL
          GROUP BY ips.client_ip, ips.initial_referrer
        )
        SELECT 
          client_ip,
          initial_referrer,
          country_code,
          actual_referrer_domain,
          landing_hostname,
          visit_date,
          first_visit,
          last_activity,
          session_count,
          page_count,
          CASE 
            WHEN LENGTH(path_summary) > 50 
            THEN SUBSTRING(path_summary FROM 1 FOR 47) || '...'
            ELSE path_summary
          END as path_summary,
          last_page,
          detailed_paths
        FROM aggregated
        ORDER BY visit_date DESC, last_activity DESC
        LIMIT ${limit}
        OFFSET ${offset}
      `;
    } else {
      // 필터가 없는 경우 (기존 쿼리)
      visitorFlows = await prismaClient.$queryRaw<any[]>`
        WITH ip_sessions AS (
          -- IP별 세션 정보 가져오기
          SELECT DISTINCT
            sd1.session_id,
            sd1.created_at,
            sd1.string_value as client_ip,
            COALESCE(sd2.string_value, 'direct') as initial_referrer,
            COALESCE(sd3.string_value, sd1.created_at::text) as first_seen,
            s.country as country_code
          FROM session_data sd1
          LEFT JOIN session_data sd2 ON sd1.session_id = sd2.session_id 
            AND sd2.website_id = ${websiteId}::uuid
            AND sd2.data_key = 'initial_referrer'
          LEFT JOIN session_data sd3 ON sd1.session_id = sd3.session_id 
            AND sd3.website_id = ${websiteId}::uuid
            AND sd3.data_key = 'first_seen'
          LEFT JOIN session s ON sd1.session_id = s.session_id
          WHERE sd1.website_id = ${websiteId}::uuid
            AND sd1.data_key = 'client_ip'
            AND sd1.created_at BETWEEN ${startDate} AND ${endDate}
      ),
      page_views AS (
        -- 페이지 뷰 정보 가져오기
        SELECT 
          pv.session_id,
          pv.created_at,
          pv.url_path,
          pv.hostname,
          pv.referrer_domain,
          pv.page_title
        FROM website_event pv
        WHERE pv.website_id = ${websiteId}::uuid
          AND pv.created_at BETWEEN ${startDate} AND ${endDate}
          AND pv.event_type = 1
      ),
      aggregated AS (
        -- IP별로 집계
        SELECT 
          ips.client_ip,
          ips.initial_referrer,
          MAX(ips.country_code) as country_code,
          DATE(MIN(ips.created_at)) as visit_date,
          MIN(ips.created_at) as first_visit,
          MAX(pv.created_at) as last_activity,
          COUNT(DISTINCT ips.session_id) as session_count,
          COUNT(pv.url_path) as page_count,
          STRING_AGG(pv.url_path, ' → ' ORDER BY pv.created_at) as path_summary,
          (
            SELECT pv2.url_path 
            FROM page_views pv2 
            WHERE pv2.session_id = ANY(ARRAY_AGG(ips.session_id))
            ORDER BY pv2.created_at DESC 
            LIMIT 1
          ) as last_page,
          -- 실제 referrer 도메인과 현재 도메인 정보 추가
          (
            SELECT pv2.referrer_domain
            FROM page_views pv2 
            WHERE pv2.session_id = ANY(ARRAY_AGG(ips.session_id))
            ORDER BY pv2.created_at ASC
            LIMIT 1
          ) as actual_referrer_domain,
          (
            SELECT pv2.hostname
            FROM page_views pv2 
            WHERE pv2.session_id = ANY(ARRAY_AGG(ips.session_id))
              AND COALESCE(pv2.hostname, '') <> ''
            ORDER BY pv2.created_at ASC
            LIMIT 1
          ) as landing_hostname,
          ARRAY_AGG(
            json_build_object(
              'session_id', ips.session_id,
              'path', pv.url_path,
              'title', pv.page_title,
              'timestamp', pv.created_at,
              'referrer', pv.referrer_domain
            ) ORDER BY pv.created_at
          ) as detailed_paths
        FROM ip_sessions ips
        LEFT JOIN page_views pv ON ips.session_id = pv.session_id
        WHERE ips.client_ip IS NOT NULL
        GROUP BY ips.client_ip, ips.initial_referrer
      )
      SELECT 
        client_ip,
        initial_referrer,
        country_code,
        actual_referrer_domain,
        landing_hostname,
        visit_date,
        first_visit,
        last_activity,
        session_count,
        page_count,
        CASE 
          WHEN LENGTH(path_summary) > 50 
          THEN SUBSTRING(path_summary FROM 1 FOR 47) || '...'
          ELSE path_summary
        END as path_summary,
        last_page,
        detailed_paths
      FROM aggregated
      ORDER BY visit_date DESC, last_activity DESC
      LIMIT ${limit}
      OFFSET ${offset}
    `;
    }

    // 검색어가 있으면 필터링 - 서버에서 이미 처리됨 (SQL WHERE 절에서)

    // Process visitor flows result

    // 총 개수 가져오기 (페이지네이션용)
    const countResult = await prismaClient.$queryRaw<any[]>`
      SELECT COUNT(DISTINCT sd.string_value) as total
      FROM session_data sd
      WHERE sd.website_id = ${websiteId}::uuid
        AND sd.data_key = 'client_ip'
        AND sd.created_at BETWEEN ${startDate} AND ${endDate}
    `;
    const total = Number(countResult[0]?.total || 0);
    const totalPages = Math.ceil(total / limit);

    // website 정보 가져오기
    const website = await prismaClient.website.findUnique({
      where: { id: websiteId },
      select: { domain: true },
    });

    // 응답 데이터 포맷팅
    const formattedData = visitorFlows.map(flow => {
      const firstVisitDate = flow.first_visit ? new Date(flow.first_visit) : null;
      const visitDate = firstVisitDate
        ? formatInTimeZone(firstVisitDate, KST_TIMEZONE, 'yyyy-MM-dd')
        : flow.visit_date
        ? formatInTimeZone(new Date(flow.visit_date), KST_TIMEZONE, 'yyyy-MM-dd')
        : formatInTimeZone(new Date(), KST_TIMEZONE, 'yyyy-MM-dd');
      const visitTime = firstVisitDate
        ? formatInTimeZone(firstVisitDate, KST_TIMEZONE, 'HH:mm:ss')
        : flow.first_visit
        ? formatInTimeZone(new Date(flow.first_visit), KST_TIMEZONE, 'HH:mm:ss')
        : '';

      return {
        date: visitDate,
        firstVisitTime: visitTime,
        ip: flow.client_ip,
        country: flow.country_code || 'unknown',
        referrer: flow.initial_referrer || 'direct',
        actualReferrer: flow.actual_referrer_domain,
        currentDomain: flow.landing_hostname || website?.domain || '',
        pathSummary: flow.path_summary || '/',
        lastPage: flow.last_page || '/',
        sessionCount: flow.session_count,
        pageCount: flow.page_count,
        duration: flow.last_activity
          ? Math.round(
              (new Date(flow.last_activity).getTime() - new Date(flow.first_visit).getTime()) /
                1000 /
                60,
            )
          : 0,
        detailedPaths: flow.detailed_paths || [],
        // Modal에서 필요한 추가 필드
        firstVisit: flow.first_visit,
        lastActivity: flow.last_activity,
        // 브라우저, OS, 디바이스 정보는 세션 데이터에서 가져와야 함 (추후 구현)
        browser: 'Chrome', // 임시값
        os: 'Windows', // 임시값
        device: 'Desktop', // 임시값
      };
    });

    // Vercel 캐싱 헤더 설정
    const response = NextResponse.json({
      data: formattedData,
      pagination: {
        page,
        pageSize: limit,
        total,
        totalPages,
      },
    });

    // CDN 캐싱 설정 (5분)
    response.headers.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=60');

    return response;
  } catch (error) {
    // Error: Failed to fetch visitor flows
    return badRequest('Failed to fetch visitor flows');
  }
}
