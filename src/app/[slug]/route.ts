import { getPageAccessEndpointBySlug, createPageAccessLog } from '@/queries';
import { getClientInfo } from '@/lib/detect';
import {
  isReservedPageAccessSlug,
  normalizePageAccessSlug,
  isValidPageAccessSlug,
} from '@/lib/pageAccess';

function buildResponseBody(slug: string) {
  return `(() => { try { const entry = { slug: '${slug}', ts: Date.now() }; const target = window.umamiPageAccess || (window.umamiPageAccess = []); target.push(entry); } catch (err) { /* noop */ } })();`;
}

async function logRequest(slug: string, request: Request, endpointId: string) {
  try {
    const { ip, country, region, city, userAgent } = await getClientInfo(request, {});
    const referer = request.headers.get('referer');

    await createPageAccessLog({
      endpointId,
      ip: ip || null,
      country: country || null,
      region: region || null,
      city: city || null,
      userAgent: userAgent || null,
      referer: referer || null,
    });
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') {
      // eslint-disable-next-line no-console
      console.error('[page-access] Failed to log request for slug', slug, error);
    }
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug: rawSlug } = await params;
  const normalizedSlug = normalizePageAccessSlug(rawSlug);

  if (
    !normalizedSlug ||
    normalizedSlug !== rawSlug.toLowerCase() ||
    isReservedPageAccessSlug(normalizedSlug) ||
    !isValidPageAccessSlug(normalizedSlug)
  ) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const endpoint = await getPageAccessEndpointBySlug(normalizedSlug);

  if (!endpoint) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  await logRequest(normalizedSlug, request, endpoint.id);

  const body = buildResponseBody(normalizedSlug);

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      'Content-Security-Policy': "default-src 'none'; script-src 'self'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    },
  });
}

export async function HEAD(request: Request, context: { params: Promise<{ slug: string }> }) {
  const response = await GET(request, context);

  return new Response(null, {
    status: response.status,
    headers: response.headers,
  });
}
