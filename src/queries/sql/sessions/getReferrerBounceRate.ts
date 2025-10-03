import clickhouse from '@/lib/clickhouse';
import { EVENT_TYPE } from '@/lib/constants';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';
import { QueryFilters } from '@/lib/types';

export async function getReferrerBounceRate(
  ...args: [
    websiteId: string,
    filters: QueryFilters,
    limit?: number | string,
    offset?: number | string,
  ]
) {
  return runQuery({
    [PRISMA]: () => relationalQuery(...args),
    [CLICKHOUSE]: () => clickhouseQuery(...args),
  });
}

async function relationalQuery(
  websiteId: string,
  filters: QueryFilters,
  limit: number | string = 500,
  offset: number | string = 0,
) {
  const { parseFilters, rawQuery } = prisma;
  const { filterQuery, params } = await parseFilters(websiteId, {
    ...filters,
    eventType: EVENT_TYPE.pageView,
  });

  // 세션별로 한 번만 계산하도록 수정 - 첫 번째 referrer만 사용
  return rawQuery(
    `
    WITH session_pages AS (
      SELECT 
        session_id,
        -- 세션의 첫 번째 referrer 정보만 사용 (시간순)
        (array_agg(
          CASE 
            WHEN referrer_domain IS NOT NULL AND referrer_query IS NOT NULL THEN
              CASE
                WHEN SUBSTRING(referrer_query FROM 'https?://([^/]+)') IS NOT NULL 
                 AND SUBSTRING(referrer_query FROM 'https?://([^/]+)') != ''
                 AND SUBSTRING(referrer_query FROM 'https?://([^/]+)') != referrer_domain THEN
                  CONCAT(referrer_domain, ' → ', SUBSTRING(referrer_query FROM 'https?://([^/]+)'))
                ELSE
                  referrer_domain
              END
            WHEN referrer_domain IS NOT NULL THEN
              referrer_domain
            WHEN referrer_query IS NOT NULL THEN
              COALESCE(NULLIF(SUBSTRING(referrer_query FROM 'https?://([^/]+)'), ''), referrer_query)
            ELSE NULL
          END 
          ORDER BY created_at
        ))[1] as first_referrer,
        COUNT(DISTINCT url_path) as page_count
      FROM website_event
      WHERE website_id = {{websiteId::uuid}}
        AND created_at BETWEEN {{startDate}} AND {{endDate}}
        AND event_type = {{eventType}}
        ${filterQuery}
      GROUP BY session_id
    ),
    bounce_stats AS (
      SELECT
        COALESCE(first_referrer, 'direct') as referrer,
        COUNT(*) as total_sessions,
        COUNT(CASE WHEN page_count = 1 THEN 1 END) as bounced_sessions
      FROM session_pages
      GROUP BY COALESCE(first_referrer, 'direct')
    )
    SELECT 
      referrer as x,
      total_sessions as y,
      ROUND(
        CASE 
          WHEN total_sessions > 0 
          THEN bounced_sessions::numeric * 100.0 / total_sessions
          ELSE 0 
        END, 1
      ) as bounce_rate
    FROM bounce_stats
    ORDER BY total_sessions DESC
    LIMIT ${limit}
    OFFSET ${offset}
    `,
    params,
  );
}

async function clickhouseQuery(
  websiteId: string,
  filters: QueryFilters,
  limit: number | string = 500,
  offset: number | string = 0,
): Promise<{ x: string; y: number; bounce_rate: number }[]> {
  const { parseFilters, rawQuery } = clickhouse;
  const { filterQuery, params } = await parseFilters(websiteId, {
    ...filters,
    eventType: EVENT_TYPE.pageView,
  });

  const sql = `
    WITH session_pages AS (
      SELECT 
        session_id,
        -- 세션의 첫 번째 referrer만 사용 (시간순)
        argMin(
          CASE 
            WHEN referrer_domain IS NOT NULL AND referrer_query IS NOT NULL THEN
              CASE
                WHEN extract(referrer_query, 'https?://([^/]+)') != '' 
                 AND extract(referrer_query, 'https?://([^/]+)') != referrer_domain THEN
                  concat(referrer_domain, ' → ', extract(referrer_query, 'https?://([^/]+)'))
                ELSE
                  referrer_domain
              END
            WHEN referrer_domain IS NOT NULL THEN
              referrer_domain
            WHEN referrer_query IS NOT NULL AND extract(referrer_query, 'https?://([^/]+)') != '' THEN
              extract(referrer_query, 'https?://([^/]+)')
            ELSE 'direct'
          END,
          created_at
        ) as first_referrer,
        uniqExact(url_path) as page_count
      FROM website_event
      WHERE website_id = {websiteId:UUID}
        AND created_at between {startDate:DateTime64} and {endDate:DateTime64}
        AND event_type = {eventType:UInt32}
        ${filterQuery}
      GROUP BY session_id
    ),
    bounce_stats AS (
      SELECT
        first_referrer as referrer,
        uniq(session_id) as total_sessions,
        uniqIf(session_id, page_count = 1) as bounced_sessions
      FROM session_pages
      GROUP BY first_referrer
    )
    SELECT 
      referrer as x,
      total_sessions as y,
      round(if(total_sessions > 0, bounced_sessions * 100.0 / total_sessions, 0), 1) as bounce_rate
    FROM bounce_stats
    ORDER BY total_sessions DESC
    LIMIT ${limit}
    OFFSET ${offset}
  `;

  return rawQuery(sql, params);
}
