import { UseQueryOptions } from '@tanstack/react-query';
import { useApi } from '../useApi';
import { usePagedQuery } from '../usePagedQuery';
import useModified from '../useModified';

export function usePageAccessEndpoints(
  params?: Record<string, string | number>,
  options?: Partial<UseQueryOptions<any, unknown, any, any>>,
) {
  const { get } = useApi();
  const { modified } = useModified('page-access-endpoints');

  return usePagedQuery({
    queryKey: ['page-access-endpoints', { modified, ...params }],
    queryFn: (data: any) =>
      get('/page-access', {
        ...data,
        ...params,
      }),
    ...(options || {}),
  });
}

export default usePageAccessEndpoints;
