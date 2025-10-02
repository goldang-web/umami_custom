import { useMemo, useState } from 'react';
import { StatusLight } from 'react-basics';
import { useApi } from '@/components/hooks';
import { useMessages } from '@/components/hooks';
import styles from './ActiveUsers.module.css';

export function ActiveUsers({
  websiteId,
  value,
  refetchInterval = 60000,
}: {
  websiteId: string;
  value?: number;
  refetchInterval?: number;
}) {
  const { formatMessage, messages } = useMessages();
  const { get, useQuery } = useApi();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const { data, refetch } = useQuery({
    queryKey: ['websites:active', websiteId],
    queryFn: () => get(`/websites/${websiteId}/active`),
    enabled: !!websiteId,
    refetchInterval,
  });

  const count = useMemo(() => {
    if (websiteId) {
      return data?.visitors || 0;
    }

    return value !== undefined ? value : 0;
  }, [data, value, websiteId]);

  const handleClick = async () => {
    if (!isRefreshing && websiteId) {
      setIsRefreshing(true);
      await refetch();
      setTimeout(() => setIsRefreshing(false), 500);
    }
  };

  if (count === 0) {
    return null;
  }

  return (
    <StatusLight
      className={styles.container}
      variant="success"
      onClick={handleClick}
      style={{
        cursor: websiteId ? 'pointer' : 'default',
        opacity: isRefreshing ? 0.7 : 1,
        transition: 'opacity 0.2s',
      }}
      title={websiteId ? '클릭하여 새로고침' : ''}
    >
      <div className={styles.text}>
        {isRefreshing ? '...' : formatMessage(messages.activeUsers, { x: count })}
      </div>
    </StatusLight>
  );
}

export default ActiveUsers;
