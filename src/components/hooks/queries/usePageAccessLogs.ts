import { UseQueryOptions } from '@tanstack/react-query';
import { useApi } from '../useApi';
import { usePagedQuery } from '../usePagedQuery';

export function usePageAccessLogs(
  endpointId: string,
  filters: Record<string, string | number | undefined> = {},
  options?: Partial<UseQueryOptions<any, unknown, any, any>>,
) {
  const { get } = useApi();
  const { enabled, ...rest } = options || {};
  const isEnabled = enabled ?? true;

  return usePagedQuery({
    queryKey: ['page-access-logs', { endpointId, ...filters }],
    queryFn: (params: any) =>
      get(`/page-access/${endpointId}/logs`, {
        ...params,
        ...filters,
      }),
    enabled: !!endpointId && isEnabled,
    ...(rest || {}),
  });
}

export default usePageAccessLogs;
