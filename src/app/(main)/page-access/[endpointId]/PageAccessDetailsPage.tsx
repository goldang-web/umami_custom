'use client';
import { useMemo, useState } from 'react';
import { Button, Loading, Text } from 'react-basics';
import PageHeader from '@/components/layout/PageHeader';
import Breadcrumb from '@/components/common/Breadcrumb';
import Empty from '@/components/common/Empty';
import DataTable from '@/components/common/DataTable';
import {
  useLogin,
  useMessages,
  usePageAccessEndpoint,
  usePageAccessLogs,
} from '@/components/hooks';
import PageAccessScriptSnippet from './PageAccessScriptSnippet';
import PageAccessLogsTable from './PageAccessLogsTable';
import PageAccessResetLogsButton from './PageAccessResetLogsButton';
import styles from './PageAccessDetails.module.css';

function toStartIso(value?: string) {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  date.setUTCHours(0, 0, 0, 0);
  return date.toISOString();
}

function toEndIso(value?: string) {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  date.setUTCHours(23, 59, 59, 999);
  return date.toISOString();
}

interface PageAccessDetailsPageProps {
  endpointId: string;
}

export default function PageAccessDetailsPage({ endpointId }: PageAccessDetailsPageProps) {
  const { formatMessage, labels, messages } = useMessages();
  const { user, isLoading: loginLoading } = useLogin();
  const canManage = Boolean(user?.isAdmin);
  const endpointQuery = usePageAccessEndpoint(endpointId, { enabled: canManage });
  const { data: endpoint, isLoading, error, refetch: refetchEndpoint } = endpointQuery;
  const [startInput, setStartInput] = useState('');
  const [endInput, setEndInput] = useState('');
  const [appliedRange, setAppliedRange] = useState<{ start?: string; end?: string }>({});

  const logFilters = useMemo(
    () => ({
      startAt: toStartIso(appliedRange.start),
      endAt: toEndIso(appliedRange.end),
    }),
    [appliedRange],
  );

  const logsQuery = usePageAccessLogs(endpointId, logFilters, { enabled: canManage });
  const { setParams: setLogParams, query: logsQueryState } = logsQuery;

  const handleApplyRange = () => {
    setAppliedRange({
      start: startInput || undefined,
      end: endInput || undefined,
    });
    setLogParams(prev => ({ ...prev, page: 1 }));
  };

  const handleClearRange = () => {
    setStartInput('');
    setEndInput('');
    setAppliedRange({});
    setLogParams(prev => ({ ...prev, page: 1 }));
  };

  const handleLogsReset = async () => {
    await logsQueryState.refetch();
    await refetchEndpoint();
  };

  if ((loginLoading && !user) || isLoading) {
    return <Loading position="page" />;
  }

  if (!canManage) {
    return <Empty message={formatMessage(messages.accessRestricted)} />;
  }

  if (error || !endpoint) {
    return <Empty message={formatMessage(messages.pageNotFound)} />;
  }

  const breadcrumb = (
    <Breadcrumb
      data={[
        { label: formatMessage(labels.pageAccessLogs), url: '/page-access' },
        { label: endpoint.title },
      ]}
    />
  );

  const totalLogs = endpoint._count?.logs ?? 0;
  const createdAt = endpoint.createdAt ? new Date(endpoint.createdAt).toLocaleString() : '—';
  const updatedAt = endpoint.updatedAt ? new Date(endpoint.updatedAt).toLocaleString() : '—';

  return (
    <div className={styles.wrapper}>
      <PageHeader title={endpoint.title} breadcrumb={breadcrumb}>
        <PageAccessResetLogsButton endpointId={endpointId} onReset={handleLogsReset} />
      </PageHeader>
      {endpoint.description && <Text>{endpoint.description}</Text>}
      <PageAccessScriptSnippet slug={endpoint.slug} />
      <div className={styles.metaGrid}>
        <div className={styles.metaItem}>
          <span className={styles.metaLabel}>{formatMessage(labels.slug)}</span>
          <span className={styles.metaValue}>/{endpoint.slug}</span>
        </div>
        <div className={styles.metaItem}>
          <span className={styles.metaLabel}>{formatMessage(labels.logs)}</span>
          <span className={styles.metaValue}>{totalLogs}</span>
        </div>
        <div className={styles.metaItem}>
          <span className={styles.metaLabel}>{formatMessage(labels.created)}</span>
          <span className={styles.metaValue}>{createdAt}</span>
        </div>
        <div className={styles.metaItem}>
          <span className={styles.metaLabel}>{formatMessage(labels.updated)}</span>
          <span className={styles.metaValue}>{updatedAt}</span>
        </div>
        {endpoint.user?.username && (
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>{formatMessage(labels.createdBy)}</span>
            <span className={styles.metaValue}>{endpoint.user.username}</span>
          </div>
        )}
      </div>
      <section>
        <div className={styles.logsHeader}>
          <Text style={{ fontWeight: 600 }}>{formatMessage(labels.logs)}</Text>
          <div className={styles.dateFilter}>
            <div className={styles.dateInputs}>
              <label>
                <Text>{formatMessage(labels.startDate)}</Text>
                <input
                  type="date"
                  value={startInput}
                  onChange={event => setStartInput(event.target.value)}
                />
              </label>
              <label>
                <Text>{formatMessage(labels.endDate)}</Text>
                <input
                  type="date"
                  value={endInput}
                  onChange={event => setEndInput(event.target.value)}
                />
              </label>
            </div>
            <div className={styles.actions}>
              <Button variant="primary" onClick={handleApplyRange}>
                {formatMessage(labels.update)}
              </Button>
              <Button variant="secondary" onClick={handleClearRange}>
                {formatMessage(labels.reset)}
              </Button>
            </div>
          </div>
        </div>
        <DataTable
          queryResult={logsQuery}
          renderEmpty={() => <Empty message={formatMessage(messages.noPageAccessLogs)} />}
        >
          {({ data }) => <PageAccessLogsTable data={data} />}
        </DataTable>
      </section>
    </div>
  );
}
