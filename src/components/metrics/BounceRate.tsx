import { useMemo, useState } from 'react';
import { StatusLight } from 'react-basics';
import { useApi } from '@/components/hooks';
import styles from './BounceRate.module.css';

export function BounceRate({
  websiteId,
  startDate,
  endDate,
  refetchInterval = 60000,
}: {
  websiteId: string;
  startDate: Date;
  endDate: Date;
  refetchInterval?: number;
}) {
  const { get, useQuery } = useApi();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const { data, refetch } = useQuery({
    queryKey: ['websites:bounce', websiteId, startDate, endDate],
    queryFn: async () => {
      const startAt = startDate.getTime();
      const endAt = endDate.getTime();
      const params = new URLSearchParams({
        startAt: startAt.toString(),
        endAt: endAt.toString(),
      });
      return get(`/websites/${websiteId}/stats?${params.toString()}`);
    },
    enabled: !!websiteId,
    refetchInterval,
  });

  const bounceRate = useMemo(() => {
    if (!data) return 0;

    // 이탈율 계산: (이탈 세션 수 / 전체 방문 수) * 100
    const totalVisits = data.visits?.value || data.visits || 0;
    const bouncedSessions = data.bounces?.value || data.bounces || 0;

    if (totalVisits === 0) return 0;

    return Math.round((bouncedSessions / totalVisits) * 100);
  }, [data]);

  const handleClick = async () => {
    if (!isRefreshing && websiteId) {
      setIsRefreshing(true);
      await refetch();
      setTimeout(() => setIsRefreshing(false), 500);
    }
  };

  const getVariant = () => {
    if (bounceRate < 30) return 'success';
    if (bounceRate < 50) return 'warning';
    return 'danger';
  };

  return (
    <StatusLight
      className={styles.container}
      variant={getVariant()}
      onClick={handleClick}
      style={{
        cursor: websiteId ? 'pointer' : 'default',
        opacity: isRefreshing ? 0.7 : 1,
        transition: 'opacity 0.2s',
      }}
      title={websiteId ? '클릭하여 새로고침' : ''}
    >
      <div className={styles.text}>{isRefreshing ? '...' : `${bounceRate}%`}</div>
    </StatusLight>
  );
}

export default BounceRate;
