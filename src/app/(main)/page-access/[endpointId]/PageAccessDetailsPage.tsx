'use client';
import { useEffect, useMemo, useState } from 'react';
import { Button, Loading, Text } from 'react-basics';
import PageHeader from '@/components/layout/PageHeader';
import Breadcrumb from '@/components/common/Breadcrumb';
import Empty from '@/components/common/Empty';
import DataTable from '@/components/common/DataTable';
import {
  useFormat,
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
  const { formatCountry } = useFormat();
  const { user, isLoading: loginLoading } = useLogin();
  const canManage = Boolean(user?.isAdmin);
  const endpointQuery = usePageAccessEndpoint(endpointId, { enabled: canManage });
  const { data: endpoint, isLoading, error, refetch: refetchEndpoint } = endpointQuery;
  const [startInput, setStartInput] = useState('');
  const [endInput, setEndInput] = useState('');
  const [countryInput, setCountryInput] = useState('');
  const [appliedFilters, setAppliedFilters] = useState<{
    start?: string;
    end?: string;
    country?: string;
  }>({});

  const logFilters = useMemo(
    () => ({
      startAt: toStartIso(appliedFilters.start),
      endAt: toEndIso(appliedFilters.end),
      country: appliedFilters.country,
      all: 'true',
    }),
    [appliedFilters],
  );

  const logsQuery = usePageAccessLogs(endpointId, logFilters, { enabled: canManage });
  const { setParams: setLogParams, query: logsQueryState, result: logsResult } = logsQuery;

  const countryOptions = useMemo(() => {
    const options = new Set<string>();
    const rows = (logsResult?.data as Array<{ country?: string }> | undefined) ?? [];

    rows.forEach(row => {
      if (row?.country) {
        options.add(row.country.toUpperCase());
      }
    });

    if (appliedFilters.country) {
      options.add(appliedFilters.country.toUpperCase());
    }

    if (countryInput) {
      options.add(countryInput.toUpperCase());
    }

    const sorted = Array.from(options)
      .filter(Boolean)
      .sort((a, b) => formatCountry(a).localeCompare(formatCountry(b)));

    const index = sorted.findIndex(value => value.toUpperCase() === 'KR');

    if (index > 0) {
      const [korea] = sorted.splice(index, 1);
      sorted.unshift(korea);
    }

    return sorted;
  }, [logsResult?.data, appliedFilters.country, countryInput, formatCountry]);

  const countryStorageKey = `page-access-country:${endpointId}`;

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const savedCountry = window.localStorage.getItem(countryStorageKey);

    if (savedCountry && savedCountry !== 'undefined') {
      const normalized = savedCountry.toUpperCase();
      setCountryInput(normalized);
      setAppliedFilters(prev => ({ ...prev, country: normalized }));
      setLogParams(prev => ({ ...prev, page: 1 }));
    }
  }, [countryStorageKey, setLogParams]);

  const handleApplyRange = () => {
    const normalizedCountry = countryInput ? countryInput.toUpperCase() : undefined;
    const nextFilters = {
      start: startInput || undefined,
      end: endInput || undefined,
      country: normalizedCountry,
    };

    setAppliedFilters(nextFilters);
    setLogParams(prev => ({ ...prev, page: 1 }));

    if (typeof window !== 'undefined') {
      if (nextFilters.country) {
        window.localStorage.setItem(countryStorageKey, nextFilters.country);
      } else {
        window.localStorage.removeItem(countryStorageKey);
      }
    }
  };

  const handleClearRange = () => {
    setStartInput('');
    setEndInput('');
    setCountryInput('');
    setAppliedFilters({});
    setLogParams(prev => ({ ...prev, page: 1 }));

    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(countryStorageKey);
    }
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
              <label className={styles.fieldGroup}>
                <Text>{formatMessage(labels.startDate)}</Text>
                <input
                  type="date"
                  value={startInput}
                  onChange={event => setStartInput(event.target.value)}
                />
              </label>
              <label className={styles.fieldGroup}>
                <Text>{formatMessage(labels.endDate)}</Text>
                <input
                  type="date"
                  value={endInput}
                  onChange={event => setEndInput(event.target.value)}
                />
              </label>
            </div>
            <label className={styles.fieldGroup}>
              <Text>{formatMessage(labels.country)}</Text>
              <select
                value={countryInput}
                onChange={event =>
                  setCountryInput(event.target.value ? event.target.value.toUpperCase() : '')
                }
              >
                <option value="">{formatMessage(labels.all)}</option>
                {countryOptions.map(option => (
                  <option key={option} value={option}>
                    {formatCountry(option)}
                  </option>
                ))}
              </select>
            </label>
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
          allowPaging={false}
          renderEmpty={() => <Empty message={formatMessage(messages.noPageAccessLogs)} />}
        >
          {({ data }) => <PageAccessLogsTable data={data} />}
        </DataTable>
      </section>
    </div>
  );
}
