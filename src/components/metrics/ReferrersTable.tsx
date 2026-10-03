import FilterLink from '@/components/common/FilterLink';
import Favicon from '@/components/common/Favicon';
import { useMessages, useNavigation } from '@/components/hooks';
import MetricsTable, { MetricsTableProps } from './MetricsTable';
import FilterButtons from '@/components/common/FilterButtons';
import thenby from 'thenby';
import { GROUPED_DOMAINS } from '@/lib/constants';
import { displayDomain } from '@/lib/domain';
import { Flexbox, Icon, Text, Icons, useToasts } from 'react-basics';
import { useState, useEffect, MouseEvent } from 'react';
import styles from './ReferrersTable.module.css';

const DIRECT_KEY = 'direct';
const DIRECT_LABEL = '직접유입';
const VALID_VIEWS = ['referrer', 'domain-grouped', 'domain-summary'] as const;
type ViewKey = (typeof VALID_VIEWS)[number];

const COMMON_SECOND_LEVEL_TLDS = new Set([
  'co.uk',
  'org.uk',
  'ac.uk',
  'gov.uk',
  'co.kr',
  'or.kr',
  'go.kr',
  'co.jp',
  'or.jp',
  'go.jp',
  'com.au',
  'com.br',
  'com.cn',
  'com.tw',
  'com.hk',
  'com.sg',
]);

const isValidView = (value: unknown): value is ViewKey => {
  return VALID_VIEWS.includes(value as ViewKey);
};

const getRootDomain = (hostname: string | null | undefined): string => {
  if (!hostname) {
    return '';
  }

  const lowerHost = hostname.toLowerCase();

  if (lowerHost === 'localhost' || /^(\d{1,3}\.){3}\d{1,3}$/.test(lowerHost)) {
    return lowerHost;
  }

  const parts = lowerHost.split('.');

  if (parts.length <= 2) {
    return lowerHost;
  }

  const lastTwo = parts.slice(-2).join('.');

  if (COMMON_SECOND_LEVEL_TLDS.has(lastTwo)) {
    return parts.slice(-3).join('.');
  }

  return lastTwo;
};

const parseHostname = (value: string | null | undefined): string => {
  if (!value) {
    return '';
  }

  const trimmed = value.trim();

  if (!trimmed) {
    return '';
  }

  try {
    const url = trimmed.includes('://') ? new URL(trimmed) : new URL(`https://${trimmed}`);
    return url.hostname;
  } catch (err) {
    const sanitized = trimmed.replace(/^\/+/, '');
    return sanitized.split('/')[0] || '';
  }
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
  const [expandedSummaryDomains, setExpandedSummaryDomains] = useState<Set<string>>(new Set());
  const [expandedSummarySources, setExpandedSummarySources] = useState<Set<string>>(new Set());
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

  useEffect(() => {
    if (currentView !== 'domain-summary') {
      setExpandedSummaryDomains(new Set());
      setExpandedSummarySources(new Set());
    }
  }, [currentView]);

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

  const toggleSummaryDomain = (domain: string) => {
    setExpandedSummaryDomains(prev => {
      const next = new Set(prev);
      if (next.has(domain)) {
        next.delete(domain);
        setExpandedSummarySources(prevSources => {
          const filtered = new Set(
            Array.from(prevSources).filter(key => !key.startsWith(`${domain}:`)),
          );
          return filtered;
        });
      } else {
        next.add(domain);
      }
      return next;
    });
  };

  const toggleSummarySource = (domain: string, sourceKey: string) => {
    const key = `${domain}:${sourceKey}`;
    setExpandedSummarySources(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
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

  const renderToggleControl = ({
    isExpanded,
    canExpand,
    onToggle,
    expandLabel,
    collapseLabel,
  }: {
    isExpanded: boolean;
    canExpand: boolean;
    onToggle: (event: MouseEvent<HTMLButtonElement>) => void;
    expandLabel: string;
    collapseLabel: string;
  }) => {
    if (!canExpand) {
      return <span className={styles.togglePlaceholder} aria-hidden="true" />;
    }

    return (
      <button
        type="button"
        className={styles.toggleButton}
        onClick={event => {
          event.stopPropagation();
          onToggle(event);
        }}
        aria-label={isExpanded ? collapseLabel : expandLabel}
      >
        <Icon size="sm">{isExpanded ? <Icons.Minus /> : <Icons.Plus />}</Icon>
      </button>
    );
  };

  const renderLink = data => {
    const { x: referrer, isDirect, isDirectHost, displayValue, filterId } = data;
    const isDirectReferrer = isDirect || referrer === DIRECT_KEY || !referrer;
    const targetLabel = displayValue || referrer;
    const linkFilterId = filterId || 'referrer';

    if (view === 'grouped') {
      if (referrer === DIRECT_KEY) {
        return DIRECT_LABEL;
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
      if (data.isSummaryDomain) {
        const domain = data.domain;
        const domainLabel = displayDomain(domain);
        const isExpanded = expandedSummaryDomains.has(domain);
        const canExpand = data.canExpand;

        return (
          <div className={styles.treeRow}>
            <div className={styles.treeRowContent}>
              {renderToggleControl({
                isExpanded,
                canExpand,
                onToggle: () => toggleSummaryDomain(domain),
                expandLabel: `${domainLabel} 도메인 펼치기`,
                collapseLabel: `${domainLabel} 도메인 접기`,
              })}
              <FilterLink
                id="host"
                value={domain}
                label={
                  <Flexbox alignItems="center" gap={10}>
                    <Favicon domain={domain} />
                    <Text style={{ fontWeight: 'bold' }}>{domainLabel}</Text>
                  </Flexbox>
                }
              />
            </div>
            <div className={styles.treeRowActions}>
              <a
                href={`https://${domain}`}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.iconButton}
                onClick={e => e.stopPropagation()}
                aria-label={`${domainLabel} 새 창으로 열기`}
              >
                <Icon size="sm">
                  <Icons.External />
                </Icon>
              </a>
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  copyToClipboard(domainLabel);
                }}
                className={styles.iconButton}
                title={`Copy ${domainLabel}`}
                aria-label={`${domainLabel} 복사`}
              >
                <Icon size="sm">
                  <Icons.Copy />
                </Icon>
              </button>
            </div>
          </div>
        );
      }

      if (data.isSummarySource) {
        const domain = data.domain;
        const sourceKey = data.sourceKey;
        const isExpanded = expandedSummarySources.has(`${domain}:${sourceKey}`);
        const canExpand = data.canExpand;
        const isDirectSource = data.isDirectSource;
        const label = isDirectSource ? DIRECT_LABEL : displayDomain(data.sourceLabel);
        const filterKey = data.filterId || 'referrer';
        const filterValue = data.filterValue || data.sourceLabel;

        return (
          <div className={styles.subItem}>
            <div className={styles.treeRow}>
              <div className={styles.treeRowContent}>
                {renderToggleControl({
                  isExpanded,
                  canExpand,
                  onToggle: () => toggleSummarySource(domain, sourceKey),
                  expandLabel: `${label} 소스 펼치기`,
                  collapseLabel: `${label} 소스 접기`,
                })}
                <FilterLink
                  id={filterKey}
                  value={filterValue}
                  label={
                    <Flexbox alignItems="center" gap={10}>
                      <Favicon domain={isDirectSource ? null : data.sourceLabel} />
                      <Text style={{ fontWeight: 'bold' }}>{label}</Text>
                    </Flexbox>
                  }
                />
              </div>
              <div className={styles.treeRowActions}>
                {!isDirectSource && data.sourceLabel && (
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      copyToClipboard(label);
                    }}
                    className={styles.iconButton}
                    title={`Copy ${label}`}
                    aria-label={`${label} 복사`}
                  >
                    <Icon size="sm">
                      <Icons.Copy />
                    </Icon>
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      }

      if (data.isSummaryHost) {
        const label = data.hostLabel || data.x;
        const displayLabel = displayDomain(label);

        return (
          <div className={styles.subSubItem}>
            <div className={styles.treeRow}>
              <div className={styles.treeRowContent}>
                {renderToggleControl({
                  isExpanded: false,
                  canExpand: false,
                  onToggle: () => undefined,
                  expandLabel: 'host-toggle',
                  collapseLabel: 'host-toggle',
                })}
                <FilterLink id="host" value={label} label={displayLabel}>
                  <Favicon domain={label} />
                </FilterLink>
              </div>
              <div className={styles.treeRowActions}>
                <button
                  type="button"
                  onClick={e => {
                    e.stopPropagation();
                    copyToClipboard(displayLabel);
                  }}
                  className={styles.iconButton}
                  title={`Copy ${displayLabel}`}
                  aria-label={`${displayLabel} 복사`}
                >
                  <Icon size="sm">
                    <Icons.Copy />
                  </Icon>
                </button>
              </div>
            </div>
          </div>
        );
      }
    }

    // 도메인 그룹화 뷰일 때
    if (currentView === 'domain-grouped') {
      // 도메인 행인 경우
      if (data.isDomain) {
        const isExpanded = expandedDomains.has(data.domain);
        const isDirectDomain = data.domain === DIRECT_KEY;
        const domainLabel = isDirectDomain ? DIRECT_LABEL : displayDomain(data.domain);
        const showChildrenToggle = data.canExpand;
        return (
          <div className={styles.treeRow}>
            <div className={styles.treeRowContent}>
              {renderToggleControl({
                isExpanded,
                canExpand: showChildrenToggle,
                onToggle: () => toggleDomain(data.domain),
                expandLabel: `${domainLabel} 도메인 펼치기`,
                collapseLabel: `${domainLabel} 도메인 접기`,
              })}
              <FilterLink
                id={linkFilterId}
                value={data.domain}
                label={
                  <Flexbox alignItems="center" gap={10}>
                    <Favicon domain={isDirectDomain ? null : data.domain} />
                    <Text style={{ fontWeight: 'bold' }}>{domainLabel}</Text>
                  </Flexbox>
                }
              />
            </div>
            <div className={styles.treeRowActions}>
              {!isDirectDomain && (
                <>
                  <a
                    href={`https://${data.domain}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.iconButton}
                    onClick={e => e.stopPropagation()}
                    aria-label={`${domainLabel} 새 창으로 열기`}
                  >
                    <Icon size="sm">
                      <Icons.External />
                    </Icon>
                  </a>
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      copyToClipboard(domainLabel);
                    }}
                    className={styles.iconButton}
                    title={`Copy ${domainLabel}`}
                    aria-label={`${domainLabel} 복사`}
                  >
                    <Icon size="sm">
                      <Icons.Copy />
                    </Icon>
                  </button>
                </>
              )}
            </div>
          </div>
        );
      }
      // 하위 항목인 경우
      else if (data.isDirectGroup) {
        const directKey = data.directGroupKey;
        const isExpanded = expandedDirectGroups.has(directKey);
        const canExpandGroup = Array.isArray(data.childHosts) && data.childHosts.length > 0;
        const copyValue = displayDomain(data.displayValue || data.x);

        return (
          <div className={styles.subItem}>
            <div className={styles.treeRow}>
              <div className={styles.treeRowContent}>
                {renderToggleControl({
                  isExpanded,
                  canExpand: canExpandGroup,
                  onToggle: () => toggleDirectGroup(directKey),
                  expandLabel: `${copyValue} 호스트 펼치기`,
                  collapseLabel: `${copyValue} 호스트 접기`,
                })}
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
              </div>
              <div className={styles.treeRowActions}>
                {copyValue && (
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      copyToClipboard(copyValue);
                    }}
                    className={styles.iconButton}
                    title={`Copy ${copyValue}`}
                    aria-label={`${copyValue} 복사`}
                  >
                    <Icon size="sm">
                      <Icons.Copy />
                    </Icon>
                  </button>
                )}
              </div>
            </div>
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
                label={displayDomain(displayValue || referrer)}
              >
                <Favicon domain={isDirectHost ? referrer : extractDomain(referrer)} />
              </FilterLink>
              {copyValue && (
                <button
                  type="button"
                  className={styles.iconButton}
                  onClick={e => {
                    e.stopPropagation();
                    copyToClipboard(displayDomain(copyValue));
                  }}
                  title={`Copy ${displayDomain(copyValue)}`}
                  aria-label={`${displayDomain(copyValue)} 복사`}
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
        ? displayDomain(targetLabel)
        : DIRECT_LABEL
      : !referrer
      ? formatMessage(labels.none)
      : displayDomain(targetLabel);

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
    type HostEntry = { host: string; visitors: number };
    type SourceEntry = {
      key: string;
      label: string;
      visitors: number;
      bounceSum: number;
      bounceWeight: number;
      filterId?: string;
      filterValue?: string;
      isDirect: boolean;
      hosts: Map<string, HostEntry>;
    };
    type DirectHostGroup = {
      domain: string;
      visitors: number;
      hosts: { host: string; visitors: number }[];
    };
    type DomainEntry = {
      domain: string;
      visitors: number;
      bounceSum: number;
      bounceWeight: number;
      sources: Map<string, SourceEntry>;
    };

    const domainMap = new Map<string, DomainEntry>();
    const directDomainSet = new Set<string>();

    // 직접 유입 도메인 목록 선별 (중복 계산 방지용)
    data.forEach((item: any) => {
      if (!item?.isDirect || !Array.isArray(item?.directHostGroups)) {
        return;
      }

      item.directHostGroups.forEach((group: DirectHostGroup) => {
        const domainName = (group?.domain || '').trim().toLowerCase();

        if (domainName) {
          directDomainSet.add(domainName);
        }
      });
    });

    const addDomainVisitors = (entry: DomainEntry, visitors: number, bounceRate: number | null) => {
      entry.visitors += visitors;
      if (typeof bounceRate === 'number' && !Number.isNaN(bounceRate)) {
        entry.bounceSum += bounceRate * visitors;
        entry.bounceWeight += visitors;
      }
    };

    const addSourceVisitors = (entry: SourceEntry, visitors: number, bounceRate: number | null) => {
      entry.visitors += visitors;
      if (typeof bounceRate === 'number' && !Number.isNaN(bounceRate)) {
        entry.bounceSum += bounceRate * visitors;
        entry.bounceWeight += visitors;
      }
    };

    const addHostVisitors = (entry: SourceEntry, host: string, visitors: number) => {
      if (!host) {
        return;
      }
      if (!entry.hosts.has(host)) {
        entry.hosts.set(host, { host, visitors: 0 });
      }
      const hostEntry = entry.hosts.get(host)!;
      hostEntry.visitors += visitors;
    };

    const ensureDomainEntry = (domain: string): DomainEntry | null => {
      if (!domain) {
        return null;
      }
      if (!domainMap.has(domain)) {
        domainMap.set(domain, {
          domain,
          visitors: 0,
          bounceSum: 0,
          bounceWeight: 0,
          sources: new Map(),
        });
      }
      return domainMap.get(domain)!;
    };

    const ensureSourceEntry = (
      domainEntry: DomainEntry,
      key: string,
      label: string,
      options: { filterId?: string; filterValue?: string; isDirect?: boolean } = {},
    ): SourceEntry => {
      if (!domainEntry.sources.has(key)) {
        domainEntry.sources.set(key, {
          key,
          label,
          visitors: 0,
          bounceSum: 0,
          bounceWeight: 0,
          filterId: options.filterId,
          filterValue: options.filterValue,
          isDirect: options.isDirect ?? false,
          hosts: new Map(),
        });
      }

      const sourceEntry = domainEntry.sources.get(key)!;
      sourceEntry.label = label || sourceEntry.label;

      if (options.filterId) {
        sourceEntry.filterId = options.filterId;
      }

      if (options.filterValue) {
        sourceEntry.filterValue = options.filterValue;
      }

      if (typeof options.isDirect === 'boolean') {
        sourceEntry.isDirect = options.isDirect;
      }

      return sourceEntry;
    };

    data.forEach((item: any) => {
      const visitors = Number(item?.y) || 0;
      const bounceRate = typeof item?.bounce_rate === 'number' ? Number(item.bounce_rate) : null;

      if (
        item?.isDirect &&
        Array.isArray(item.directHostGroups) &&
        item.directHostGroups.length > 0
      ) {
        item.directHostGroups.forEach((group: DirectHostGroup) => {
          if (!group?.domain) {
            return;
          }

          const domainKey = group.domain.trim();
          const domainEntry = ensureDomainEntry(domainKey);

          if (!domainEntry) {
            return;
          }

          const groupVisitors = Number(group.visitors) || 0;
          addDomainVisitors(domainEntry, groupVisitors, bounceRate);

          const sourceEntry = ensureSourceEntry(domainEntry, DIRECT_KEY, DIRECT_LABEL, {
            filterId: 'referrer',
            filterValue: DIRECT_KEY,
            isDirect: true,
          });

          addSourceVisitors(sourceEntry, groupVisitors, bounceRate);

          if (Array.isArray(group.hosts)) {
            group.hosts.forEach((hostItem: { host: string; visitors: number }) => {
              const hostName = hostItem?.host;
              const hostVisitors = Number(hostItem?.visitors) || 0;
              addHostVisitors(sourceEntry, hostName, hostVisitors);
            });
          }
        });

        return;
      }

      if (typeof item?.x !== 'string') {
        return;
      }

      const referrer = item.x;

      if (!referrer.includes(' → ')) {
        return;
      }

      const [sourcePartRaw, targetPartRaw] = referrer.split(' → ');
      const sourceHost = parseHostname(sourcePartRaw);
      const sourceRoot = getRootDomain(sourceHost) || sourceHost || sourcePartRaw?.trim();
      const sourceDomainKey = (sourceRoot || '').trim();
      const normalizedSourceRoot = sourceDomainKey.toLowerCase();
      const sourceKey = sourceDomainKey || 'unknown';
      const sourceLabel = sourceDomainKey || sourcePartRaw?.trim() || '기타';

      const targetHost = parseHostname(targetPartRaw);
      const targetRoot = getRootDomain(targetHost) || targetHost || targetPartRaw?.trim();
      const targetDomainKey = (targetRoot || '').trim();
      const normalizedTargetRoot = targetDomainKey.toLowerCase();

      if (!targetDomainKey) {
        return;
      }

      // self-referral(리퍼러=랜딩) 케이스는 direct 항목으로 취급한다.
      if (normalizedSourceRoot && normalizedSourceRoot === normalizedTargetRoot) {
        if (directDomainSet.has(normalizedTargetRoot)) {
          return;
        }

        const directDomainEntry = ensureDomainEntry(targetDomainKey);

        if (!directDomainEntry) {
          return;
        }

        addDomainVisitors(directDomainEntry, visitors, bounceRate);

        const directSourceEntry = ensureSourceEntry(directDomainEntry, DIRECT_KEY, DIRECT_LABEL, {
          filterId: 'referrer',
          filterValue: DIRECT_KEY,
          isDirect: true,
        });

        addSourceVisitors(directSourceEntry, visitors, bounceRate);

        if (targetHost) {
          addHostVisitors(directSourceEntry, targetHost, visitors);
        }

        return;
      }

      const domainEntry = ensureDomainEntry(targetDomainKey);

      if (!domainEntry) {
        return;
      }

      addDomainVisitors(domainEntry, visitors, bounceRate);

      const sourceEntry = ensureSourceEntry(domainEntry, sourceKey, sourceLabel, {
        filterId: 'referrer',
        filterValue: sourcePartRaw?.trim() || sourceLabel,
      });

      addSourceVisitors(sourceEntry, visitors, bounceRate);

      if (targetHost) {
        addHostVisitors(sourceEntry, targetHost, visitors);
      }
    });

    const result: any[] = [];

    const sortedDomains = Array.from(domainMap.values()).sort((a, b) => b.visitors - a.visitors);

    sortedDomains.forEach(domainEntry => {
      const domainBounce =
        domainEntry.bounceWeight > 0 ? domainEntry.bounceSum / domainEntry.bounceWeight : null;

      result.push({
        x: domainEntry.domain,
        y: domainEntry.visitors,
        bounce_rate: domainBounce,
        isSummaryDomain: true,
        domain: domainEntry.domain,
        canExpand: domainEntry.sources.size > 0,
      });

      if (domainEntry.sources.size > 0 && expandedSummaryDomains.has(domainEntry.domain)) {
        const sortedSources = Array.from(domainEntry.sources.values()).sort(
          (a, b) => b.visitors - a.visitors,
        );

        sortedSources.forEach(sourceEntry => {
          const sourceBounce =
            sourceEntry.bounceWeight > 0 ? sourceEntry.bounceSum / sourceEntry.bounceWeight : null;
          const sourceKey = sourceEntry.key;
          const expansionKey = `${domainEntry.domain}:${sourceKey}`;

          result.push({
            x: sourceEntry.label,
            y: sourceEntry.visitors,
            bounce_rate: sourceBounce,
            isSummarySource: true,
            domain: domainEntry.domain,
            sourceKey,
            sourceLabel: sourceEntry.label,
            filterId: sourceEntry.filterId,
            filterValue: sourceEntry.filterValue,
            canExpand: sourceEntry.hosts.size > 0,
            isDirectSource: sourceEntry.isDirect,
          });

          if (sourceEntry.hosts.size > 0 && expandedSummarySources.has(expansionKey)) {
            const sortedHosts = Array.from(sourceEntry.hosts.values()).sort(
              (a, b) => b.visitors - a.visitors,
            );

            sortedHosts.forEach(hostEntry => {
              result.push({
                x: hostEntry.host,
                y: hostEntry.visitors,
                bounce_rate: sourceBounce,
                isSummaryHost: true,
                domain: domainEntry.domain,
                sourceKey,
                hostLabel: hostEntry.host,
              });
            });
          }
        });
      }
    });

    return result;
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
