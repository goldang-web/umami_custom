import { z } from 'zod';
import { parseRequest } from '@/lib/request';
import { json, unauthorized, notFound } from '@/lib/response';
import { pagingParams } from '@/lib/schema';
import { getPageAccessEndpoint, getPageAccessLogs, resetPageAccessLogs } from '@/queries';

const dateParam = z.coerce.date({ invalid_type_error: 'Invalid date' });

const querySchema = z.object({
  ...pagingParams,
  startAt: dateParam.optional(),
  endAt: dateParam.optional(),
});

export async function GET(
  request: Request,
  { params }: { params: Promise<{ endpointId: string }> },
) {
  const { auth, query, error } = await parseRequest(request, querySchema);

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

  const { startAt, endAt, ...pageParams } = query;

  const data = await getPageAccessLogs(endpointId, {
    ...pageParams,
    startDate: startAt,
    endDate: endAt,
  });

  return json(data);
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

  await resetPageAccessLogs(endpointId);

  return json({ ok: true });
}
