import { GridTable, GridColumn } from 'react-basics';
import { useFormat, useLocale, useMessages } from '@/components/hooks';
import styles from './PageAccessLogsTable.module.css';

interface PageAccessLogsTableProps {
  data: any[];
}

export default function PageAccessLogsTable({ data = [] }: PageAccessLogsTableProps) {
  const { formatCountry, formatRegion, formatCity } = useFormat();
  const { locale } = useLocale();
  const { formatMessage, labels } = useMessages();

  if (!data?.length) {
    return null;
  }

  return (
    <GridTable data={data}>
      <GridColumn name="createdAt" label={formatMessage(labels.created)}>
        {row => (row.createdAt ? new Date(row.createdAt).toLocaleString(locale) : '—')}
      </GridColumn>
      <GridColumn name="ip" label={formatMessage(labels.ipAddress)}>
        {row => row.ip || '—'}
      </GridColumn>
      <GridColumn name="location" label={formatMessage(labels.country)}>
        {row => (row.country ? formatCountry(row.country) : '—')}
      </GridColumn>
      <GridColumn name="region" label={formatMessage(labels.region)}>
        {row => (row.region ? formatRegion(row.region) : '—')}
      </GridColumn>
      <GridColumn name="city" label={formatMessage(labels.city)}>
        {row => (row.city ? formatCity(row.city, row.country) : '—')}
      </GridColumn>
      <GridColumn name="referer" label={formatMessage(labels.referrer)}>
        {row => (row.referer ? <span className={styles.referer}>{row.referer}</span> : '—')}
      </GridColumn>
      <GridColumn name="userAgent" label={formatMessage(labels.userAgent)}>
        {row => (row.userAgent ? <span className={styles.userAgent}>{row.userAgent}</span> : '—')}
      </GridColumn>
    </GridTable>
  );
}
