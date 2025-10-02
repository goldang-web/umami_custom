import prisma from '@/lib/prisma';

export async function getWebsiteVisitorPath(websiteId: string, ip: string) {
  // IP 주소로 해당 방문자의 최근 세션 찾기 (최적화: 최근 24시간 이내만)
  const twentyFourHoursAgo = new Date();
  twentyFourHoursAgo.setHours(twentyFourHoursAgo.getHours() - 24);

  const sessionData = await prisma.client.sessionData.findMany({
    where: {
      websiteId,
      dataKey: 'client_ip',
      stringValue: ip,
      createdAt: {
        gte: twentyFourHoursAgo,
      },
    },
    select: {
      sessionId: true,
    },
    take: 10, // 최대 10개 세션만
  });

  const sessionIds = sessionData.map(sd => sd.sessionId);

  if (sessionIds.length === 0) {
    return [];
  }

  // 해당 세션들의 이벤트를 시간순으로 가져오기 (최적화: 인덱스 활용, 제한된 수)
  const events = await prisma.client.websiteEvent.findMany({
    where: {
      websiteId,
      sessionId: {
        in: sessionIds,
      },
      eventType: 1, // pageview
    },
    select: {
      id: true,
      sessionId: true,
      urlPath: true,
      pageTitle: true,
      referrerDomain: true,
      createdAt: true,
      eventData: true,
    },
    orderBy: {
      createdAt: 'desc', // 최신 순으로 변경
    },
    take: 100, // 최대 100개 이벤트만
  });

  // 이벤트 데이터 포맷팅 (최신 순을 다시 오래된 순으로 정렬)
  const sortedEvents = events.sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );

  return sortedEvents.map(event => {
    let parsedEventData = null;
    if (event.eventData) {
      try {
        parsedEventData =
          typeof event.eventData === 'string' ? JSON.parse(event.eventData) : event.eventData;
      } catch (e) {
        parsedEventData = null;
      }
    }

    return {
      ...event,
      eventData: parsedEventData,
    };
  });
}
