import { Prisma, PageAccessEndpoint, PageAccessLog } from '@prisma/client';
import prisma from '@/lib/prisma';
import { PageParams, PageResult } from '@/lib/types';

export async function getPageAccessEndpoints(
  criteria: Prisma.PageAccessEndpointFindManyArgs = {},
  pageParams: PageParams = {},
): Promise<PageResult<PageAccessEndpoint[]>> {
  const { search } = pageParams || {};

  const include =
    criteria.include ||
    ({
      _count: {
        select: {
          logs: true,
        },
      },
      user: {
        select: {
          id: true,
          username: true,
        },
      },
    } as Prisma.PageAccessEndpointInclude);

  const where: Prisma.PageAccessEndpointWhereInput = {
    deletedAt: null,
    ...criteria.where,
    ...prisma.getSearchParameters(search, [
      { title: 'contains' },
      { slug: 'contains' },
      { description: 'contains' },
    ]),
  } as Prisma.PageAccessEndpointWhereInput;

  return prisma.pagedQuery(
    'pageAccessEndpoint',
    {
      ...criteria,
      include,
      where,
      orderBy: criteria.orderBy || [
        {
          updatedAt: 'desc',
        },
      ],
    },
    pageParams,
  );
}

export async function getPageAccessEndpoint(endpointId: string) {
  return prisma.client.pageAccessEndpoint.findFirst({
    where: {
      id: endpointId,
      deletedAt: null,
    },
    include: {
      user: {
        select: {
          id: true,
          username: true,
        },
      },
      _count: {
        select: {
          logs: true,
        },
      },
    },
  });
}

export async function getPageAccessEndpointBySlug(slug: string) {
  return prisma.client.pageAccessEndpoint.findFirst({
    where: {
      slug,
      deletedAt: null,
    },
    include: {
      user: {
        select: {
          id: true,
          username: true,
        },
      },
      _count: {
        select: {
          logs: true,
        },
      },
    },
  });
}

export async function createPageAccessEndpoint(
  data: Prisma.PageAccessEndpointUncheckedCreateInput,
) {
  return prisma.client.pageAccessEndpoint.create({
    data,
  });
}

export async function updatePageAccessEndpoint(
  endpointId: string,
  data: Prisma.PageAccessEndpointUncheckedUpdateInput,
) {
  return prisma.client.pageAccessEndpoint.update({
    where: { id: endpointId },
    data,
  });
}

export async function softDeletePageAccessEndpoint(endpointId: string) {
  return prisma.client.pageAccessEndpoint.update({
    where: { id: endpointId },
    data: {
      deletedAt: new Date(),
    },
  });
}

export async function createPageAccessLog(data: Prisma.PageAccessLogUncheckedCreateInput) {
  return prisma.client.pageAccessLog.create({
    data,
  });
}

export async function getPageAccessLogs(
  endpointId: string,
  filters: PageParams & { startDate?: Date; endDate?: Date; country?: string; all?: boolean } = {},
): Promise<PageResult<PageAccessLog[]>> {
  const { startDate, endDate, search, country, all, ...pageParams } = filters;

  const where: Prisma.PageAccessLogWhereInput = {
    endpointId,
    ...prisma.getSearchParameters(search, [
      { ip: 'contains' },
      { country: 'contains' },
      { region: 'contains' },
      { city: 'contains' },
      { referer: 'contains' },
      { userAgent: 'contains' },
    ]),
    ...(country
      ? {
          country: {
            equals: country,
            mode: 'insensitive',
          },
        }
      : {}),
    ...(startDate || endDate
      ? {
          createdAt: {
            ...(startDate && { gte: startDate }),
            ...(endDate && { lte: endDate }),
          },
        }
      : {}),
  };

  if (all) {
    const data = await prisma.client.pageAccessLog.findMany({
      where,
      orderBy: [
        {
          createdAt: 'desc',
        },
      ],
    });

    return {
      data,
      count: data.length,
      page: 1,
      pageSize: data.length || 0,
      orderBy: 'createdAt',
      sortDescending: true,
    };
  }

  return prisma.pagedQuery(
    'pageAccessLog',
    {
      where,
      orderBy: [
        {
          createdAt: 'desc',
        },
      ],
    },
    {
      ...pageParams,
      search,
      orderBy: 'createdAt',
      sortDescending: true,
    },
  );
}

export async function resetPageAccessLogs(endpointId: string) {
  return prisma.client.pageAccessLog.deleteMany({
    where: {
      endpointId,
    },
  });
}
