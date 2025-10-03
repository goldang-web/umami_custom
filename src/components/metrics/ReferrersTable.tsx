import FilterLink from '@/components/common/FilterLink';
import Favicon from '@/components/common/Favicon';
import { useMessages, useNavigation } from '@/components/hooks';
import MetricsTable, { MetricsTableProps } from './MetricsTable';
import FilterButtons from '@/components/common/FilterButtons';
import thenby from 'thenby';
import { GROUPED_DOMAINS } from '@/lib/constants';
import { Flexbox, Icon, Text, Button, Icons, useToasts } from 'react-basics';
import { useState, useEffect } from 'react';
import styles from './ReferrersTable.module.css';

const DIRECT_KEY = 'direct';
const VALID_VIEWS = ['referrer', 'domain-grouped', 'domain-summary'] as const;
type ViewKey = (typeof VALID_VIEWS)[number];

const isValidView = (value: unknown): value is ViewKey => {
  return VALID_VIEWS.includes(value as ViewKey);
};

export interface ReferrersTableProps extends MetricsTableProps {
  allowFilter?: boolean;
  defaultView?: string;
}

export function ReferrersTable({
  allowFilter,
  defaultView = 'referrer',
  ...props
}: ReferrersTableProps) {
  const {
    router,
    renderUrl,
    query: { view },
  } = useNavigation();
  const { formatMessage, labels } = useMessages();
  const { showToast } = useToasts();
  const [expandedDomains, setExpandedDomains] = useState<Set<string>>(new Set());
  const [expandedDirectGroups, setExpandedDirectGroups] = useState<Set<string>>(new Set());
  const [internalView, setInternalView] = useState<ViewKey>(
    isValidView(defaultView) ? (defaultView as ViewKey) : 'referrer',
  );

  // view가 URL에 있으면 우선 사용, 없으면 defaultView 사용
  const currentView: ViewKey = isValidView(view) ? (view as ViewKey) : internalView;

  // defaultView가 변경되면 내부 상태도 업데이트
  useEffect(() => {
    if (!isValidView(view)) {
      setInternalView(isValidView(defaultView) ? (defaultView as ViewKey) : 'referrer');
    }
  }, [view, defaultView]);

  const handleSelect = (key: any) => {
    setInternalView(key);
    router.push(renderUrl({ view: key }), { scroll: false });
  };

  const buttons = [
    {
      label: formatMessage(labels.all),
      key: 'referrer',
    },
    {
      label: 'Reffer',
      key: 'domain-grouped',
    },
    {
      label: formatMessage(labels.domain),
      key: 'domain-summary',
    },
  ];

  // 리퍼러 문자열에서 도메인 추출
  const extractDomain = (referrer: string) => {
    if (!referrer || referrer === DIRECT_KEY) {
      return null;
    }

    // "domain1 → domain2/path" 형식에서 첫 번째 도메인 추출
    if (referrer.includes(' → ')) {
      return referrer.split(' → ')[0].trim();
    }

    // 일반 도메인 추출
    const match = referrer.match(/^([^/]+)/);
    return match ? match[1] : referrer;
  };

  // 도메인별로 데이터 그룹화
  const groupByDomain = (data: any[]) => {
    const domainGroups: { [key: string]: { items: any[]; total: number; bounceRate: number } } = {};

    data.forEach(item => {
      const { x: referrer, y: count, isDirect, directHostGroups, hostRemainder } = item;
      const domain = isDirect ? DIRECT_KEY : extractDomain(referrer);
      const key = domain || DIRECT_KEY;

      if (!domainGroups[key]) {
        domainGroups[key] = { items: [], total: 0, bounceRate: 0 };
      }

      if (isDirect && Array.isArray(directHostGroups) && directHostGroups.length > 0) {
        directHostGroups.forEach((group: { domain: string; visitors: number; hosts: any[] }) => {
          if (!group.domain) {
            return;
          }

          domainGroups[key].items.push({
            ...item,
            x: group.domain,
            y: group.visitors,
            isDirectGroup: true,
            directGroupKey: `${DIRECT_KEY}:${group.domain}`,
            filterId: 'host',
            displayValue: group.domain,
            childHosts: group.hosts,
          });
          domainGroups[key].total += group.visitors;
        });

        if (hostRemainder && hostRemainder > 0) {
          domainGroups[key].items.push({
            ...item,
            x: DIRECT_KEY,
            y: hostRemainder,
            displayValue: formatMessage(labels.other),
            isDirectResidual: true,
          });
          domainGroups[key].total += hostRemainder;
        }

        return;
      }

      domainGroups[key].items.push(item);
      domainGroups[key].total += count;
    });

    // 각 도메인의 평균 이탈율 계산
    Object.keys(domainGroups).forEach(domain => {
      const group = domainGroups[domain];
      const validItems = group.items.filter(item => typeof item.bounce_rate === 'number');
      if (validItems.length > 0) {
        const totalBounceRate = validItems.reduce(
          (sum, item) => sum + item.bounce_rate * item.y,
          0,
        );
        const totalVisitors = validItems.reduce((sum, item) => sum + item.y, 0);
        group.bounceRate = totalVisitors > 0 ? totalBounceRate / totalVisitors : 0;
      }
    });

    return domainGroups;
  };

  const toggleDomain = (domain: string) => {
    setExpandedDomains(prev => {
      const newSet = new Set(prev);
      if (newSet.has(domain)) {
        newSet.delete(domain);
        if (domain === DIRECT_KEY) {
          setExpandedDirectGroups(new Set());
        }
      } else {
        newSet.add(domain);
      }
      return newSet;
    });
  };

  const toggleDirectGroup = (key: string) => {
    setExpandedDirectGroups(prev => {
      const newSet = new Set(prev);
      if (newSet.has(key)) {
        newSet.delete(key);
      } else {
        newSet.add(key);
      }
      return newSet;
    });
  };

  const copyToClipboard = async (domain: string) => {
    try {
      await navigator.clipboard.writeText(domain);
      showToast({ message: `${domain} copied!`, variant: 'success' });
    } catch (err) {
      showToast({ message: 'Failed to copy', variant: 'error' });
    }
  };

  const renderLink = data => {
    const { x: referrer, isDirect, isDirectHost, displayValue, filterId } = data;
    const isDirectReferrer = isDirect || referrer === DIRECT_KEY || !referrer;
    const targetLabel = displayValue || referrer;
    const linkFilterId = filterId || 'referrer';

    if (view === 'grouped') {
      if (referrer === DIRECT_KEY) {
        return formatMessage(labels.direct);
      }

      if (referrer === '_other') {
        return `(${formatMessage(labels.other)})`;
      } else {
        return (
          <Flexbox alignItems="center" gap={10}>
            <Favicon domain={referrer} />
            {GROUPED_DOMAINS.find(({ domain }) => domain === referrer)?.name}
          </Flexbox>
        );
      }
    }

    if (currentView === 'domain-summary') {
      const domain = data.domain || data.x;
      const isDirectDomain = domain === DIRECT_KEY || !domain;
      const filterKey = data.filterId || 'referrer';
      const filterValue = data.filterValue || domain || DIRECT_KEY;
      const displayText = isDirectDomain ? formatMessage(labels.direct) : domain;

      return (
        <Flexbox alignItems="center" gap={10} justifyContent="space-between">
          <Flexbox alignItems="center" gap={10} style={{ flex: 1 }}>
            <FilterLink
              id={filterKey}
              value={filterValue}
              label={
                <Flexbox alignItems="center" gap={10}>
                  <Favicon domain={isDirectDomain ? null : domain} />
                  <Text style={{ fontWeight: 'bold' }}>{displayText}</Text>
                </Flexbox>
              }
            />
            {!isDirectDomain && domain && (
              <>
                <a
                  href={`https://${domain}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    color: 'inherit',
                    textDecoration: 'none',
                    cursor: 'pointer',
                  }}
                  onClick={e => e.stopPropagation()}
                >
                  <Icon size="sm">
                    <Icons.External />
                  </Icon>
                </a>
                <button
                  onClick={e => {
                    e.stopPropagation();
                    copyToClipboard(domain);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '4px',
                    color: 'inherit',
                  }}
                  title={`Copy ${domain}`}
                >
                  <Icon size="sm">
                    <Icons.Copy />
                  </Icon>
                </button>
              </>
            )}
          </Flexbox>
        </Flexbox>
      );
    }

    // 도메인 그룹화 뷰일 때
    if (currentView === 'domain-grouped') {
      // 도메인 행인 경우
      if (data.isDomain) {
        const isExpanded = expandedDomains.has(data.domain);
        const isDirectDomain = data.domain === DIRECT_KEY;
        const showChildrenToggle = data.canExpand;
        return (
          <Flexbox alignItems="center" gap={10} justifyContent="space-between">
            <Flexbox alignItems="center" gap={10} style={{ flex: 1 }}>
              <FilterLink
                id={linkFilterId}
                value={data.domain}
                label={
                  <Flexbox alignItems="center" gap={10}>
                    <Favicon domain={isDirectDomain ? null : data.domain} />
                    <Text style={{ fontWeight: 'bold' }}>
                      {isDirectDomain ? formatMessage(labels.direct) : data.domain}
                    </Text>
                  </Flexbox>
                }
              />
              {!isDirectDomain && (
                <>
                  <a
                    href={`https://${data.domain}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      color: 'inherit',
                      textDecoration: 'none',
                      cursor: 'pointer',
                    }}
                    onClick={e => e.stopPropagation()}
                  >
                    <Icon size="sm">
                      <Icons.External />
                    </Icon>
                  </a>
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      copyToClipboard(data.domain);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      padding: '4px',
                      color: 'inherit',
                    }}
                    title={`Copy ${data.domain}`}
                  >
                    <Icon size="sm">
                      <Icons.Copy />
                    </Icon>
                  </button>
                </>
              )}
            </Flexbox>
            {showChildrenToggle && (
              <Button
                variant="quiet"
                onClick={e => {
                  e.stopPropagation();
                  toggleDomain(data.domain);
                }}
              >
                <Icon size="sm" rotate={isExpanded ? 90 : 0}>
                  <Icons.ArrowRight />
                </Icon>
              </Button>
            )}
          </Flexbox>
        );
      }
      // 하위 항목인 경우
      else if (data.isDirectGroup) {
        const directKey = data.directGroupKey;
        const isExpanded = expandedDirectGroups.has(directKey);
        const canExpandGroup = Array.isArray(data.childHosts) && data.childHosts.length > 0;
        const copyValue = data.displayValue || data.x;

        return (
          <div className={styles.subItem}>
            <Flexbox alignItems="center" gap={10} justifyContent="space-between">
              <Flexbox alignItems="center" gap={10} style={{ flex: 1 }}>
                <FilterLink
                  id="host"
                  value={referrer}
                  label={
                    <Flexbox alignItems="center" gap={10}>
                      <Favicon domain={referrer} />
                      <Text style={{ fontWeight: 'bold' }}>{copyValue}</Text>
                    </Flexbox>
                  }
                />
                {copyValue && (
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      copyToClipboard(copyValue);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      padding: '4px',
                      color: 'inherit',
                    }}
                    title={`Copy ${copyValue}`}
                  >
                    <Icon size="sm">
                      <Icons.Copy />
                    </Icon>
                  </button>
                )}
              </Flexbox>
              {canExpandGroup && (
                <Button
                  variant="quiet"
                  onClick={e => {
                    e.stopPropagation();
                    toggleDirectGroup(directKey);
                  }}
                >
                  <Icon size="sm" rotate={isExpanded ? 90 : 0}>
                    <Icons.ArrowRight />
                  </Icon>
                </Button>
              )}
            </Flexbox>
          </div>
        );
      } else {
        const copyValue =
          data.isDirectResidual || !targetLabel || targetLabel === DIRECT_KEY ? '' : targetLabel;
        const containerClass = data.isDirectHost ? styles.subSubItem : styles.subItem;

        return (
          <div className={containerClass}>
            <Flexbox alignItems="center" gap={10} justifyContent="space-between">
              <FilterLink
                id={isDirectHost ? 'host' : linkFilterId}
                value={referrer}
                label={displayValue || referrer}
              >
                <Favicon domain={isDirectHost ? referrer : extractDomain(referrer)} />
              </FilterLink>
              {copyValue && (
                <button
                  onClick={e => {
                    e.stopPropagation();
                    copyToClipboard(copyValue);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '4px',
                    color: 'inherit',
                  }}
                  title={`Copy ${copyValue}`}
                >
                  <Icon size="sm">
                    <Icons.Copy />
                  </Icon>
                </button>
              )}
            </Flexbox>
          </div>
        );
      }
    }

    // 기본 뷰
    const domain = extractDomain(referrer);
    const displayLabel = isDirectReferrer
      ? isDirectHost && targetLabel
        ? targetLabel
        : formatMessage(labels.direct)
      : !referrer
      ? formatMessage(labels.none)
      : targetLabel;

    return (
      <FilterLink
        id={linkFilterId}
        value={referrer}
        externalUrl={!isDirectReferrer && domain ? `https://${domain}` : undefined}
        label={displayLabel}
      >
        <Favicon domain={isDirectReferrer ? (isDirectHost ? referrer : null) : domain} />
      </FilterLink>
    );
  };

  const getDomain = (x: string) => {
    for (const { domain, match } of GROUPED_DOMAINS) {
      if (Array.isArray(match) ? match.some(str => x.includes(str)) : x.includes(match)) {
        return domain;
      }
    }
    return '_other';
  };

  const groupedFilter = (data: any[]) => {
    const groups = { _other: 0 };

    for (const { x, y } of data) {
      if (x === DIRECT_KEY) {
        groups[DIRECT_KEY] = (groups[DIRECT_KEY] || 0) + +y;
        continue;
      }

      const domain = getDomain(x);
      if (!groups[domain]) {
        groups[domain] = 0;
      }
      groups[domain] += +y;
    }

    return Object.keys(groups)
      .map((key: any) => ({ x: key, y: groups[key] }))
      .sort(thenby.firstBy('y', -1));
  };

  // 도메인 그룹화 뷰를 위한 데이터 필터
  const domainGroupedFilter = (data: any[]) => {
    const grouped = groupByDomain(data);
    const result = [];

    // 도메인별로 정렬 (방문자 수 기준)
    const sortedDomains = Object.entries(grouped).sort(([, a], [, b]) => b.total - a.total);

    sortedDomains.forEach(([domain, group]) => {
      const isDirectDomain = domain === DIRECT_KEY;
      const canExpand = group.items.length > 0;

      // 도메인 행 추가
      result.push({
        x: domain,
        y: group.total,
        bounce_rate: group.bounceRate,
        isDomain: true,
        domain,
        isDirect: isDirectDomain,
        canExpand,
      });

      // 해당 도메인이 확장되어 있으면 하위 항목들 추가
      if (canExpand && expandedDomains.has(domain)) {
        // 하위 항목들도 방문자 수로 정렬
        const sortedItems = group.items.sort((a, b) => b.y - a.y);
        sortedItems.forEach(item => {
          if (item.isDirectGroup) {
            const directKey = item.directGroupKey;
            const canExpandGroup = Array.isArray(item.childHosts) && item.childHosts.length > 0;
            const isExpanded = canExpandGroup && expandedDirectGroups.has(directKey);

            result.push({
              ...item,
              isDomain: false,
              parentDomain: domain,
              canExpandGroup,
              isExpandedGroup: isExpanded,
            });

            if (canExpandGroup && isExpanded) {
              const sortedHosts = [...item.childHosts].sort((a, b) => b.visitors - a.visitors);
              sortedHosts.forEach((host: { host: string; visitors: number }) => {
                result.push({
                  x: host.host,
                  y: host.visitors,
                  bounce_rate: item.bounce_rate,
                  isDomain: false,
                  isDirect: true,
                  isDirectHost: true,
                  filterId: 'host',
                  displayValue: host.host,
                  parentDomain: domain,
                  directGroupKey: directKey,
                });
              });
            }
          } else {
            result.push({
              ...item,
              isDomain: false,
              parentDomain: domain,
            });
          }
        });
      }
    });

    return result;
  };

  const domainSummaryFilter = (data: any[]) => {
    type SummaryEntry = {
      domain: string;
      visitors: number;
      bounceSum: number;
      bounceWeight: number;
      filterId: string;
      filterValue: string;
      isDirect: boolean;
    };

    const summaryMap = new Map<string, SummaryEntry>();

    const addEntry = (
      domain: string | null | undefined,
      visitors: number,
      bounceRate: number | null | undefined,
      options: { filterId?: string; filterValue?: string; isDirect?: boolean } = {},
    ) => {
      if (!domain) {
        return;
      }

      const key = domain;
      if (!summaryMap.has(key)) {
        summaryMap.set(key, {
          domain: key,
          visitors: 0,
          bounceSum: 0,
          bounceWeight: 0,
          filterId: options.filterId || 'referrer',
          filterValue: options.filterValue || key,
          isDirect: options.isDirect ?? false,
        });
      }

      const entry = summaryMap.get(key)!;
      entry.visitors += visitors;

      if (typeof bounceRate === 'number' && !Number.isNaN(bounceRate)) {
        entry.bounceSum += bounceRate * visitors;
        entry.bounceWeight += visitors;
      }

      if (options.filterId) {
        entry.filterId = options.filterId;
      }

      if (options.filterValue) {
        entry.filterValue = options.filterValue;
      }

      if (typeof options.isDirect === 'boolean' && options.isDirect) {
        entry.isDirect = true;
      }
    };

    data.forEach((item: any) => {
      const visitors = Number(item?.y) || 0;
      const bounceRate = item?.bounce_rate;

      if (
        item?.isDirect &&
        Array.isArray(item.directHostGroups) &&
        item.directHostGroups.length > 0
      ) {
        item.directHostGroups.forEach((group: { domain: string; visitors: number }) => {
          if (!group?.domain) {
            return;
          }
          addEntry(group.domain, Number(group.visitors) || 0, bounceRate, {
            filterId: 'host',
            filterValue: group.domain,
            isDirect: true,
          });
        });

        if (item.hostRemainder && item.hostRemainder > 0) {
          addEntry(DIRECT_KEY, Number(item.hostRemainder) || 0, bounceRate, {
            filterId: 'referrer',
            filterValue: DIRECT_KEY,
            isDirect: true,
          });
        }

        return;
      }

      const domain = extractDomain(item?.x);

      if (domain) {
        addEntry(domain, visitors, bounceRate, {
          filterId: 'referrer',
          filterValue: domain,
        });
      } else if (item?.isDirect) {
        addEntry(DIRECT_KEY, visitors, bounceRate, {
          filterId: 'referrer',
          filterValue: DIRECT_KEY,
          isDirect: true,
        });
      }
    });

    return Array.from(summaryMap.values())
      .map(entry => ({
        x: entry.domain,
        y: entry.visitors,
        bounce_rate: entry.bounceWeight > 0 ? entry.bounceSum / entry.bounceWeight : null,
        domain: entry.domain,
        filterId: entry.filterId,
        filterValue: entry.filterValue,
        isDirect: entry.isDirect,
      }))
      .sort((a, b) => b.y - a.y);
  };

  return (
    <>
      <MetricsTable
        {...props}
        title={formatMessage(labels.referrers)}
        type="referrer"
        metric={formatMessage(labels.visitors)}
        dataFilter={
          currentView === 'grouped'
            ? groupedFilter
            : currentView === 'domain-grouped'
            ? domainGroupedFilter
            : currentView === 'domain-summary'
            ? domainSummaryFilter
            : undefined
        }
        renderLabel={renderLink}
      >
        {allowFilter && (
          <FilterButtons
            key={currentView}
            items={buttons}
            selectedKey={currentView}
            onSelect={handleSelect}
          />
        )}
      </MetricsTable>
    </>
  );
}

export default ReferrersTable;
