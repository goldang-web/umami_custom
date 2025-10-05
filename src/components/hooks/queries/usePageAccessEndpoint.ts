import { UseQueryOptions } from '@tanstack/react-query';
import { useApi } from '../useApi';

export function usePageAccessEndpoint(
  endpointId?: string,
  options?: Partial<UseQueryOptions<any, unknown, any, any>>,
) {
  const { get, useQuery } = useApi();
  const { enabled, ...rest } = options || {};
  const isEnabled = enabled ?? true;

  return useQuery({
    queryKey: ['page-access-endpoint', { endpointId }],
    queryFn: () => get(`/page-access/${endpointId}`),
    enabled: !!endpointId && isEnabled,
    ...rest,
  });
}

export default usePageAccessEndpoint;
