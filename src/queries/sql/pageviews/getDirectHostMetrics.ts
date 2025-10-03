import clickhouse from '@/lib/clickhouse';
import { EVENT_TYPE, SESSION_COLUMNS } from '@/lib/constants';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';
import { QueryFilters } from '@/lib/types';

export interface DirectHostMetric {
  x: string | null;
  y: number;
}

export async function getDirectHostMetrics(
  websiteId: string,
  filters: QueryFilters,
  limit: number | string = 500,
): Promise<DirectHostMetric[]> {
  return runQuery({
    [PRISMA]: () => relationalQuery(websiteId, filters, limit),
    [CLICKHOUSE]: () => clickhouseQuery(websiteId, filters, limit),
  });
}

async function relationalQuery(websiteId: string, filters: QueryFilters, limit: number | string) {
  const { rawQuery, parseFilters } = prisma;
  const directFilters = { ...filters };

  // referrer 필터는 직접 조건으로 대체하므로 제거
  delete (directFilters as any).referrer;

  const requiresSessionJoin = Object.keys(directFilters).some(key =>
    SESSION_COLUMNS.includes(key as string),
  );

  const { filterQuery, cohortQuery, joinSession, params } = await parseFilters(
    websiteId,
    {
      ...directFilters,
      eventType: EVENT_TYPE.pageView,
    },
    { joinSession: requiresSessionJoin },
  );

  return rawQuery(
    `
    select coalesce(website_event.hostname, '') as x,
      count(distinct website_event.session_id) as y
    from website_event
    ${cohortQuery}
    ${joinSession}
    where website_event.website_id = {{websiteId::uuid}}
      and website_event.created_at between {{startDate}} and {{endDate}}
      and event_type = {{eventType}}
      and (
        website_event.referrer_domain is null
        or website_event.referrer_domain = ''
        or website_event.referrer_domain = website_event.hostname
      )
      ${filterQuery}
    group by 1
    order by 2 desc
    limit ${limit}
    `,
    params,
  );
}

async function clickhouseQuery(websiteId: string, filters: QueryFilters, limit: number | string) {
  const { rawQuery, parseFilters } = clickhouse;
  const directFilters = { ...filters };

  delete (directFilters as any).referrer;

  const { filterQuery, cohortQuery, params } = await parseFilters(websiteId, {
    ...directFilters,
    eventType: EVENT_TYPE.pageView,
  });

  const sql = `
    select coalesce(hostname, '') as x,
      uniq(session_id) as y
    from website_event
    ${cohortQuery}
    where website_id = {websiteId:UUID}
      and created_at between {startDate:DateTime64} and {endDate:DateTime64}
      and event_type = {eventType:UInt32}
      and (
        referrer_domain is null
        or referrer_domain = ''
        or referrer_domain = hostname
      )
      ${filterQuery}
    group by x
    order by y desc
    limit ${limit}
  `;

  return rawQuery(sql, params);
}
