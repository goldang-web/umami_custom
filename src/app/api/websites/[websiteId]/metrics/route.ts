import { z } from 'zod';
import thenby from 'thenby';
import { canViewWebsite } from '@/lib/auth';
import {
  SESSION_COLUMNS,
  EVENT_COLUMNS,
  FILTER_COLUMNS,
  OPERATORS,
  SEARCH_DOMAINS,
  SOCIAL_DOMAINS,
  EMAIL_DOMAINS,
  SHOPPING_DOMAINS,
  VIDEO_DOMAINS,
  PAID_AD_PARAMS,
} from '@/lib/constants';
import { getRequestFilters, getRequestDateRange, parseRequest } from '@/lib/request';
import { json, unauthorized, badRequest } from '@/lib/response';
import {
  getPageviewMetrics,
  getSessionMetrics,
  getEventMetrics,
  getChannelMetrics,
  getReferrerBounceRate,
  getDirectHostMetrics,
} from '@/queries';
import { filterParams } from '@/lib/schema';

const COMMON_SECOND_LEVEL_TLDS = new Set([
  'co.uk',
  'org.uk',
  'ac.uk',
  'gov.uk',
  'co.kr',
  'or.kr',
  'go.kr',
  'co.jp',
  'or.jp',
  'go.jp',
  'com.au',
  'com.br',
  'com.cn',
  'com.tw',
  'com.hk',
  'com.sg',
]);

function getRootDomain(hostname: string): string {
  if (!hostname) {
    return '';
  }

  const lowerHost = hostname.toLowerCase();

  if (lowerHost === 'localhost' || /^(\d{1,3}\.){3}\d{1,3}$/.test(lowerHost)) {
    return lowerHost;
  }

  const parts = lowerHost.split('.');

  if (parts.length <= 2) {
    return lowerHost;
  }

  const lastTwo = parts.slice(-2).join('.');

  if (COMMON_SECOND_LEVEL_TLDS.has(lastTwo)) {
    return parts.slice(-3).join('.');
  }

  return lastTwo;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const schema = z.object({
    type: z.string(),
    startAt: z.coerce.number().int(),
    endAt: z.coerce.number().int(),
    limit: z.coerce.number().optional(),
    offset: z.coerce.number().optional(),
    search: z.string().optional(),
    ...filterParams,
  });

  const { auth, query, error } = await parseRequest(request, schema);

  if (error) {
    return error();
  }

  const { websiteId } = await params;
  const { type, limit, offset, search } = query;

  if (!(await canViewWebsite(auth, websiteId))) {
    return unauthorized();
  }

  const { startDate, endDate } = await getRequestDateRange(query);
  const column = FILTER_COLUMNS[type] || type;
  const filters = {
    ...(await getRequestFilters(query)),
    startDate,
    endDate,
  };

  if (search) {
    filters[type] = {
      name: type,
      column,
      operator: OPERATORS.contains,
      value: search,
    };
  }

  if (SESSION_COLUMNS.includes(type)) {
    const data = await getSessionMetrics(websiteId, type, filters, limit, offset);

    if (type === 'language') {
      const combined = {};

      for (const { x, y } of data) {
        const key = String(x).toLowerCase().split('-')[0];

        if (combined[key] === undefined) {
          combined[key] = { x: key, y };
        } else {
          combined[key].y += y;
        }
      }

      return json(Object.values(combined));
    }

    return json(data);
  }

  // 레퍼럴 타입인 경우 이탈율 데이터도 함께 가져오기
  if (type === 'referrer') {
    const [data, bounceData, directHostData] = await Promise.all([
      getPageviewMetrics(websiteId, type, filters, limit, offset),
      getReferrerBounceRate(websiteId, filters, limit, offset),
      getDirectHostMetrics(websiteId, filters, limit ?? 500),
    ]);

    // bounce_rate 데이터를 Map으로 변환 - referrer 문자열을 키로 사용
    const bounceMap = new Map(bounceData.map((item: any) => [item.x, item.bounce_rate]));

    const hostEntries = directHostData
      .filter((item: any) => item.x)
      .map((item: any) => ({
        host: String(item.x),
        visitors: Number(item.y) || 0,
      }));

    const hostGroupsMap = new Map<
      string,
      { domain: string; visitors: number; hosts: { host: string; visitors: number }[] }
    >();

    hostEntries.forEach(entry => {
      const root = getRootDomain(entry.host) || entry.host;

      if (!hostGroupsMap.has(root)) {
        hostGroupsMap.set(root, { domain: root, visitors: 0, hosts: [] });
      }

      const group = hostGroupsMap.get(root)!;
      group.visitors += entry.visitors;
      group.hosts.push({ host: entry.host, visitors: entry.visitors });
    });

    const directHostGroups = Array.from(hostGroupsMap.values()).map(group => ({
      domain: group.domain,
      visitors: group.visitors,
      hosts: group.hosts.sort((a, b) => b.visitors - a.visitors),
    }));

    // 원본 데이터에 bounce_rate와 direct 플래그 추가
    const dataWithBounce = data.map((item: any) => {
      const referrerKey = item.x || 'direct';
      const bounceRate = bounceMap.has(referrerKey) ? Number(bounceMap.get(referrerKey)) : null;
      const visitors = Number(item.y) || 0;

      return {
        ...item,
        x: referrerKey,
        bounce_rate: bounceRate,
        y: visitors,
        isDirect: referrerKey === 'direct',
      };
    });

    if (directHostGroups.length > 0) {
      const directIndex = dataWithBounce.findIndex(item => item.isDirect);

      if (directIndex !== -1) {
        const directItem = dataWithBounce[directIndex];
        const totalHostVisitors = directHostGroups.reduce((sum, item) => sum + item.visitors, 0);
        const remainder = directItem.y - totalHostVisitors;

        dataWithBounce[directIndex] = {
          ...directItem,
          directHostGroups,
          hostRemainder: remainder > 0 ? remainder : 0,
        };
      }
    }

    return json(dataWithBounce);
  }

  if (EVENT_COLUMNS.includes(type)) {
    let data;

    if (type === 'event') {
      data = await getEventMetrics(websiteId, type, filters, limit, offset);
    } else {
      data = await getPageviewMetrics(websiteId, type, filters, limit, offset);
    }

    return json(data);
  }

  if (type === 'channel') {
    const data = await getChannelMetrics(websiteId, filters);

    const channels = getChannels(data);

    return json(
      Object.keys(channels)
        .map(key => ({ x: key, y: channels[key] }))
        .sort(thenby.firstBy('y', -1)),
    );
  }

  return badRequest();
}

function getChannels(data: { domain: string; query: string; visitors: number }[]) {
  const channels = {
    direct: 0,
    referral: 0,
    affiliate: 0,
    email: 0,
    sms: 0,
    organicSearch: 0,
    organicSocial: 0,
    organicShopping: 0,
    organicVideo: 0,
    paidAds: 0,
    paidSearch: 0,
    paidSocial: 0,
    paidShopping: 0,
    paidVideo: 0,
  };

  const match = (value: string) => {
    return (str: string | RegExp) => {
      return typeof str === 'string' ? value?.includes(str) : (str as RegExp).test(value);
    };
  };

  for (const { domain, query, visitors } of data) {
    if (!domain && !query) {
      channels.direct += Number(visitors);
    }

    const prefix = /utm_medium=(.*cp.*|ppc|retargeting|paid.*)/.test(query) ? 'paid' : 'organic';

    if (PAID_AD_PARAMS.some(match(query))) {
      channels.paidAds += Number(visitors);
    } else if (/utm_medium=(referral|app|link)/.test(query)) {
      channels.referral += Number(visitors);
    } else if (/utm_medium=affiliate/.test(query)) {
      channels.affiliate += Number(visitors);
    } else if (/utm_(source|medium)=sms/.test(query)) {
      channels.sms += Number(visitors);
    } else if (SEARCH_DOMAINS.some(match(domain)) || /utm_medium=organic/.test(query)) {
      channels[`${prefix}Search`] += Number(visitors);
    } else if (
      SOCIAL_DOMAINS.some(match(domain)) ||
      /utm_medium=(social|social-network|social-media|sm|social network|social media)/.test(query)
    ) {
      channels[`${prefix}Social`] += Number(visitors);
    } else if (EMAIL_DOMAINS.some(match(domain)) || /utm_medium=(.*e[-_ ]?mail.*)/.test(query)) {
      channels.email += Number(visitors);
    } else if (
      SHOPPING_DOMAINS.some(match(domain)) ||
      /utm_campaign=(.*(([^a-df-z]|^)shop|shopping).*)/.test(query)
    ) {
      channels[`${prefix}Shopping`] += Number(visitors);
    } else if (VIDEO_DOMAINS.some(match(domain)) || /utm_medium=(.*video.*)/.test(query)) {
      channels[`${prefix}Video`] += Number(visitors);
    }
  }

  return channels;
}
