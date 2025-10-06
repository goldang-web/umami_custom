import { GridTable, GridColumn } from 'react-basics';
import { useFormat, useMessages } from '@/components/hooks';
import TypeIcon from '@/components/common/TypeIcon';
import styles from './PageAccessLogsTable.module.css';

interface PageAccessLogsTableProps {
  data: any[];
}

function resolveDevice(userAgent?: string) {
  if (!userAgent) {
    return undefined;
  }

  const value = userAgent.toLowerCase();

  if (/ipad|tablet/.test(value)) {
    return 'tablet';
  }

  if (/mobile|iphone|ipod|android.*mobile|blackberry|phone/.test(value)) {
    return 'mobile';
  }

  if (/android/.test(value) && !/tv/.test(value)) {
    return 'tablet';
  }

  if (/smart-tv|tv|playstation|xbox/.test(value)) {
    return 'desktop';
  }

  return 'desktop';
}

function formatTimestamp(value?: string) {
  if (!value) {
    return '—';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');

  return `${year}/${month}/${day} ${hours}:${minutes}`;
}

export default function PageAccessLogsTable({ data = [] }: PageAccessLogsTableProps) {
  const { formatCountry, formatCity, formatDevice } = useFormat();
  const { formatMessage, labels } = useMessages();

  if (!data?.length) {
    return null;
  }

  return (
    <GridTable data={data}>
      <GridColumn name="createdAt" label={formatMessage(labels.created)}>
        {row => formatTimestamp(row.createdAt)}
      </GridColumn>
      <GridColumn name="ip" label={formatMessage(labels.ipAddress)}>
        {row => row.ip || '—'}
      </GridColumn>
      <GridColumn name="referer" label={formatMessage(labels.referrer)}>
        {row => (row.referer ? <span className={styles.referer}>{row.referer}</span> : '—')}
      </GridColumn>
      <GridColumn name="location" label={formatMessage(labels.country)}>
        {row => (row.country ? formatCountry(row.country) : '—')}
      </GridColumn>
      <GridColumn name="city" label={formatMessage(labels.city)}>
        {row => (row.city ? formatCity(row.city, row.country) : '—')}
      </GridColumn>
      <GridColumn name="userAgent" label={formatMessage(labels.userAgent)}>
        {row => {
          if (!row.userAgent) {
            return '—';
          }

          const device = resolveDevice(row.userAgent);

          return (
            <div className={styles.userAgentCell}>
              {device && (
                <span className={styles.deviceTag}>
                  <TypeIcon type="device" value={device} />
                  {formatDevice(device)}
                </span>
              )}
              <span className={styles.userAgent}>{row.userAgent}</span>
            </div>
          );
        }}
      </GridColumn>
    </GridTable>
  );
}
