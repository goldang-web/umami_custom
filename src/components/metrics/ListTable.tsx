import Empty from '@/components/common/Empty';
import { useMessages } from '@/components/hooks';
import { formatLongCurrency, formatLongNumber } from '@/lib/format';
import { animated, config, useSpring } from '@react-spring/web';
import classNames from 'classnames';
import { ReactNode } from 'react';
import { FixedSizeList } from 'react-window';
import styles from './ListTable.module.css';

const ITEM_SIZE = 30;

export interface ListTableProps {
  data?: any[];
  title?: string;
  metric?: string;
  className?: string;
  renderLabel?: (row: any, index: number) => ReactNode;
  renderChange?: (row: any, index: number) => ReactNode;
  animate?: boolean;
  virtualize?: boolean;
  showPercentage?: boolean;
  itemCount?: number;
  currency?: string;
  showBounceRate?: boolean;
}

export function ListTable({
  data = [],
  title,
  metric,
  className,
  renderLabel,
  renderChange,
  animate = true,
  virtualize = false,
  showPercentage = true,
  itemCount = 10,
  currency,
  showBounceRate = false,
}: ListTableProps) {
  const { formatMessage, labels } = useMessages();

  const getRow = (row: { x: any; y: any; z: any; bounce_rate?: number }, index: number) => {
    const { x: label, y: value, z: percent, bounce_rate } = row;
    const rawKey = row?.key ?? row?.id ?? row?.x ?? label;
    const rowKey = typeof rawKey === 'string' && rawKey.length > 0 ? rawKey : `row-${index}`;

    return (
      <AnimatedRow
        key={rowKey}
        label={renderLabel ? renderLabel(row, index) : label ?? formatMessage(labels.unknown)}
        value={value}
        percent={percent}
        bounceRate={bounce_rate}
        animate={animate && !virtualize}
        showPercentage={showPercentage}
        showBounceRate={showBounceRate}
        change={renderChange ? renderChange(row, index) : null}
        currency={currency}
      />
    );
  };

  const Row = ({ index, style }) => {
    return <div style={style}>{getRow(data[index], index)}</div>;
  };

  return (
    <div className={classNames(styles.table, className)}>
      <div className={styles.header}>
        <div className={styles.title}>{title}</div>
        <div className={styles.metric}>{metric}</div>
        <div className={styles.percentHeader}></div>
        {showBounceRate && <div className={styles.bounceHeader}>이탈율</div>}
      </div>
      <div className={styles.body}>
        {data?.length === 0 && <Empty className={styles.empty} />}
        {virtualize && data.length > 0 ? (
          <FixedSizeList
            width="100%"
            height={itemCount * ITEM_SIZE}
            itemCount={data.length}
            itemSize={ITEM_SIZE}
          >
            {Row}
          </FixedSizeList>
        ) : (
          data.map(getRow)
        )}
      </div>
    </div>
  );
}

const AnimatedRow = ({
  label,
  value = 0,
  percent,
  bounceRate,
  change,
  animate,
  showPercentage = true,
  showBounceRate = false,
  currency,
}) => {
  const props = useSpring({
    width: percent,
    y: value,
    from: { width: 0, y: 0 },
    config: animate ? config.default : { duration: 0 },
  });

  // 이탈율에 따른 색상 결정
  const getBounceRateColor = (rate: number) => {
    if (rate < 30) return '#10b981'; // 좋음 (녹색)
    if (rate < 70) return '#f59e0b'; // 보통 (노란색)
    return '#ef4444'; // 나쁨 (빨간색)
  };

  return (
    <div className={styles.row}>
      <div className={styles.label}>{label}</div>
      <div className={styles.value}>
        {change}
        <animated.div title={props?.y as any}>
          {currency
            ? props.y?.to(n => formatLongCurrency(n, currency))
            : props.y?.to(formatLongNumber)}
        </animated.div>
      </div>
      {showPercentage && (
        <div className={styles.percent}>
          <animated.div className={styles.bar} style={{ width: props.width.to(n => `${n}%`) }} />
          <animated.span className={styles.percentText}>
            {props.width.to(n => `${n?.toFixed?.(0)}%`)}
          </animated.span>
        </div>
      )}
      {showBounceRate && (
        <div className={styles.bounceRate}>
          {bounceRate !== undefined && bounceRate !== null ? (
            <span
              style={{
                fontSize: '0.875rem',
                color: getBounceRateColor(Number(bounceRate)),
                fontWeight: 500,
              }}
            >
              {Number(bounceRate).toFixed(1)}%
            </span>
          ) : (
            <span>-</span>
          )}
        </div>
      )}
    </div>
  );
};

export default ListTable;
