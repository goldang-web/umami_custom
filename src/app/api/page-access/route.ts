import { z } from 'zod';
import { parseRequest } from '@/lib/request';
import { json, unauthorized, badRequest } from '@/lib/response';
import { pagingParams } from '@/lib/schema';
import {
  createPageAccessEndpoint,
  getPageAccessEndpointBySlug,
  getPageAccessEndpoints,
} from '@/queries';
import {
  isReservedPageAccessSlug,
  isValidPageAccessSlug,
  normalizePageAccessSlug,
} from '@/lib/pageAccess';

const createSchema = z.object({
  title: z.string().min(1).max(255),
  description: z.string().max(1000).optional(),
  slug: z.string().min(1).max(255),
});

export async function GET(request: Request) {
  const schema = z.object({
    ...pagingParams,
  });

  const { auth, query, error } = await parseRequest(request, schema);

  if (error) {
    return error();
  }

  if (!auth?.user?.isAdmin) {
    return unauthorized();
  }

  const { page, pageSize, search, orderBy, sortDescending } = query;

  const data = await getPageAccessEndpoints(
    {},
    {
      page,
      pageSize,
      search,
      orderBy,
      sortDescending,
    },
  );

  return json(data);
}

export async function POST(request: Request) {
  const { auth, body, error } = await parseRequest(request, createSchema);

  if (error) {
    return error();
  }

  if (!auth?.user?.isAdmin) {
    return unauthorized();
  }

  const title = body.title.trim();
  const description = body.description?.trim() || null;
  const slug = normalizePageAccessSlug(body.slug);

  if (!slug || isReservedPageAccessSlug(slug) || !isValidPageAccessSlug(slug)) {
    return badRequest('Invalid slug.');
  }

  const existing = await getPageAccessEndpointBySlug(slug);

  if (existing) {
    return badRequest('Slug already in use.');
  }

  const endpoint = await createPageAccessEndpoint({
    title,
    description,
    slug,
    createdBy: auth.user.id,
  });

  return json(endpoint);
}
