import { NextResponse } from 'next/server';
import { getWebsiteVisitorPath } from '@/queries/sql/visitors/getWebsiteVisitorPath';

export async function GET(request, { params }) {
  const { websiteId } = await params;
  const { searchParams } = new URL(request.url);
  const ip = searchParams.get('ip');

  if (!ip) {
    return NextResponse.json({ error: 'IP address is required' }, { status: 400 });
  }

  try {
    const visitorPath = await getWebsiteVisitorPath(websiteId, ip);

    // 캐시 헤더 추가 (1분 캐시)
    return NextResponse.json(visitorPath, {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=30',
      },
    });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch visitor path' }, { status: 500 });
  }
}
