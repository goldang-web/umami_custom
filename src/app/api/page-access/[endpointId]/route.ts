import { z } from 'zod';
import { parseRequest } from '@/lib/request';
import { json, unauthorized, notFound, badRequest } from '@/lib/response';
import {
  getPageAccessEndpoint,
  getPageAccessEndpointBySlug,
  softDeletePageAccessEndpoint,
  updatePageAccessEndpoint,
} from '@/queries';
import {
  isReservedPageAccessSlug,
  isValidPageAccessSlug,
  normalizePageAccessSlug,
} from '@/lib/pageAccess';

const updateSchema = z.object({
  title: z.string().min(1).max(255).optional(),
  description: z.string().max(1000).nullable().optional(),
  slug: z.string().min(1).max(255).optional(),
});

export async function GET(
  request: Request,
  { params }: { params: Promise<{ endpointId: string }> },
) {
  const { auth, error } = await parseRequest(request);

  if (error) {
    return error();
  }

  if (!auth?.user?.isAdmin) {
    return unauthorized();
  }

  const { endpointId } = await params;

  const endpoint = await getPageAccessEndpoint(endpointId);

  if (!endpoint) {
    return notFound();
  }

  return json(endpoint);
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ endpointId: string }> },
) {
  const { auth, body, error } = await parseRequest(request, updateSchema);

  if (error) {
    return error();
  }

  if (!auth?.user?.isAdmin) {
    return unauthorized();
  }

  const { endpointId } = await params;
  const endpoint = await getPageAccessEndpoint(endpointId);

  if (!endpoint) {
    return notFound();
  }

  const data: any = {};

  if (body.title !== undefined) {
    data.title = body.title.trim();
  }

  if (body.description !== undefined) {
    const description = body.description?.trim();
    data.description = description ? description : null;
  }

  if (body.slug !== undefined) {
    const normalizedSlug = normalizePageAccessSlug(body.slug);

    if (
      !normalizedSlug ||
      isReservedPageAccessSlug(normalizedSlug) ||
      !isValidPageAccessSlug(normalizedSlug)
    ) {
      return badRequest('Invalid slug.');
    }

    const existing = await getPageAccessEndpointBySlug(normalizedSlug);

    if (existing && existing.id !== endpointId) {
      return badRequest('Slug already in use.');
    }

    data.slug = normalizedSlug;
  }

  if (Object.keys(data).length === 0) {
    return json(endpoint);
  }

  await updatePageAccessEndpoint(endpointId, data);
  const updated = await getPageAccessEndpoint(endpointId);

  return json(updated);
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ endpointId: string }> },
) {
  const { auth, error } = await parseRequest(request);

  if (error) {
    return error();
  }

  if (!auth?.user?.isAdmin) {
    return unauthorized();
  }

  const { endpointId } = await params;
  const endpoint = await getPageAccessEndpoint(endpointId);

  if (!endpoint) {
    return notFound();
  }

  await softDeletePageAccessEndpoint(endpointId);

  return json({ ok: true });
}
