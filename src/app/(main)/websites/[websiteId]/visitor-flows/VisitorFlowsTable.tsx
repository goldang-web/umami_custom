'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { endOfDay, format, startOfDay } from 'date-fns';
import { LoadingButton, TextField } from 'react-basics';
import useApi from '@/components/hooks/useApi';
import { useLocale, useCountryNames, useMessages } from '@/components/hooks';
import TypeIcon from '@/components/common/TypeIcon';
import VisitorDetailModal from './VisitorDetailModal';
import ReferrersTable from '@/components/metrics/ReferrersTable';
import ActiveUsers from '@/components/metrics/ActiveUsers';
import DateFilter from '@/components/input/DateFilter';
import { parseDateRange } from '@/lib/date';
import styles from './VisitorFlowsTable.module.css';
import { displayDomain } from '@/lib/domain';

const FILTER_STORAGE_KEY = 'visitorFlowsFilters';
const FILTER_STORAGE_VERSION = 1;

export default function VisitorFlowsTable({ websiteId }: { websiteId: string }) {
  const { get } = useApi();
  const { locale } = useLocale();
  const { countryNames } = useCountryNames(locale);
  const { formatMessage, labels } = useMessages();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedFlow, setSelectedFlow] = useState<any>(null);
  const [showModal, setShowModal] = useState(false);
  const [, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [countries, setCountries] = useState<any[]>([]);
  const [selectedCountry, setSelectedCountry] = useState<string>('');
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isInitialized, setIsInitialized] = useState(false);
  const [excludeShortVisits, setExcludeShortVisits] = useState(false);

  // 정렬 상태 추가
  const [sortField, setSortField] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // 날짜 필터 (기본값: 오늘)
  const [dateRange, setDateRange] = useState('today');
  const [startDate, setStartDate] = useState(startOfDay(new Date()));
  const [endDate, setEndDate] = useState(endOfDay(new Date()));

  // 검색 필터 - 입력값과 실제 검색값을 분리
  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  // Intersection Observer를 위한 ref
  const observerTarget = useRef<HTMLDivElement>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);

  // 국가 목록 가져오기
  const fetchCountries = useCallback(async () => {
    try {
      // 한국 시간을 yyyy-MM-dd 형식으로 전송
      const params = new URLSearchParams({
        getCountries: 'true',
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
      });
      const result = await get(`/websites/${websiteId}/visitor-flows?${params.toString()}`);
      if (result?.countries) {
        setCountries(result.countries);
      }
    } catch (error) {
      // Failed to fetch countries
    }
  }, [get, websiteId, startDate, endDate]);

  const fetchVisitorFlows = useCallback(
    async (pageNum: number, isLoadMore: boolean = false) => {
      if (!hasMore && isLoadMore) return;

      try {
        if (isLoadMore) {
          setLoadingMore(true);
        } else if (pageNum === 1) {
          setLoading(true);
        }

        // 쿼리 파라미터 구성 - 한국 시간 전송
        const params = new URLSearchParams({
          page: pageNum.toString(),
          limit: '50',
          startDate: startDate.toISOString(),
          endDate: endDate.toISOString(),
        });

        if (searchTerm) {
          params.append('search', searchTerm);
        }

        if (selectedCountry) {
          params.append('country', selectedCountry);
        }

        const result = await get(`/websites/${websiteId}/visitor-flows?${params.toString()}`);

        const newData = result.data || [];

        if (isLoadMore) {
          // 기존 데이터에 추가
          setData(prev => [...prev, ...newData]);
        } else {
          // 새로운 데이터로 교체
          setData(newData);
        }

        // 더 불러올 데이터가 있는지 확인
        const totalPages = result.pagination?.totalPages || 1;
        setHasMore(pageNum < totalPages);

        if (initialLoading) {
          setInitialLoading(false);
        }
      } catch (error) {
        // Error fetching visitor flows
        if (!isLoadMore) {
          setData([]);
        }
        if (initialLoading) {
          setInitialLoading(false);
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [get, websiteId, hasMore, initialLoading, searchTerm, startDate, endDate, selectedCountry],
  );

  // 로컬스토리지에서 필터 복원
  useEffect(() => {
    if (isInitialized) {
      return;
    }

    if (typeof window === 'undefined') {
      setIsInitialized(true);
      return;
    }

    try {
      const storedValue = window.localStorage.getItem(FILTER_STORAGE_KEY);

      if (!storedValue) {
        setIsInitialized(true);
        return;
      }

      const stored = JSON.parse(storedValue);

      if (stored.version !== FILTER_STORAGE_VERSION) {
        window.localStorage.removeItem(FILTER_STORAGE_KEY);
        setIsInitialized(true);
        return;
      }

      if (typeof stored.searchTerm === 'string') {
        setSearchTerm(stored.searchTerm);
        setSearchInput(stored.searchInput ?? stored.searchTerm);
      }

      if (typeof stored.selectedCountry === 'string') {
        setSelectedCountry(stored.selectedCountry);
      }

      if (typeof stored.excludeShortVisits === 'boolean') {
        setExcludeShortVisits(stored.excludeShortVisits);
      }

      if (stored.dateRange || stored.startDate || stored.endDate) {
        window.localStorage.removeItem(FILTER_STORAGE_KEY);
      }
    } catch (error) {
      window.localStorage.removeItem(FILTER_STORAGE_KEY);
    } finally {
      setIsInitialized(true);
    }
  }, [isInitialized, locale]);

  // 필터 상태 로컬스토리지 저장
  useEffect(() => {
    if (!isInitialized || typeof window === 'undefined') {
      return;
    }

    const payload: Record<string, any> = {
      version: FILTER_STORAGE_VERSION,
      searchTerm,
      searchInput,
      selectedCountry,
      excludeShortVisits,
    };

    window.localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(payload));
  }, [searchTerm, searchInput, selectedCountry, excludeShortVisits, isInitialized]);

  // 초기 로드 및 검색/필터 변경 시
  useEffect(() => {
    if (!isInitialized) {
      return;
    }

    setPage(1);
    setData([]);
    setHasMore(true);
    fetchVisitorFlows(1, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate, searchTerm, selectedCountry, isInitialized]);

  // 국가 목록 로드
  useEffect(() => {
    if (!isInitialized) {
      return;
    }

    fetchCountries();
  }, [fetchCountries, isInitialized]);

  // Intersection Observer 설정
  useEffect(() => {
    if (observerRef.current) {
      observerRef.current.disconnect();
    }

    observerRef.current = new IntersectionObserver(
      entries => {
        // 검색어가 있을 때는 무한 스크롤 비활성화
        if (entries[0].isIntersecting && hasMore && !loadingMore && !searchTerm) {
          setPage(prev => {
            const nextPage = prev + 1;
            fetchVisitorFlows(nextPage, true);
            return nextPage;
          });
        }
      },
      { threshold: 0.1 },
    );

    if (observerTarget.current) {
      observerRef.current.observe(observerTarget.current);
    }

    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasMore, loadingMore, searchTerm]);

  // 컴포넌트 언마운트 시 정리
  useEffect(() => {
    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
    };
  }, []);

  // 현재 시간 업데이트 (1분마다)
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 60000); // 1분마다 업데이트

    return () => clearInterval(timer);
  }, []);

  const handleRowClick = (flow: any) => {
    setSelectedFlow(flow);
    setShowModal(true);
  };

  // ESC 키로 모달 닫기
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showModal) {
        setShowModal(false);
      }
    };

    if (showModal) {
      document.addEventListener('keydown', handleEsc);
    }

    return () => {
      document.removeEventListener('keydown', handleEsc);
    };
  }, [showModal]);

  // IP 마스킹 제거 - 전체 IP 표시
  const formatIP = (ip: string) => {
    return ip;
  };

  const formatDuration = (minutes: number) => {
    if (minutes < 1) return '<1분';
    if (minutes < 60) return `${minutes}분`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}시간 ${mins}분`;
  };

  const filteredData = useMemo(() => {
    if (!excludeShortVisits) {
      return data;
    }

    return data.filter(flow => {
      const durationValue = Number(flow?.duration);
      if (Number.isNaN(durationValue)) {
        return true;
      }
      return durationValue >= 1;
    });
  }, [data, excludeShortVisits]);

  const isFilteredResultEmpty = excludeShortVisits && filteredData.length === 0 && data.length > 0;

  const formatRelativeTimeLabel = useCallback(
    (value?: string | Date | null) => {
      if (!value) {
        return '';
      }

      const target = new Date(value);

      if (Number.isNaN(target.getTime())) {
        return '';
      }

      const diffMs = currentTime.getTime() - target.getTime();

      if (diffMs <= 0) {
        return '방금 전';
      }

      const totalMinutes = Math.floor(diffMs / 60000);

      if (totalMinutes < 1) {
        return '방금 전';
      }

      if (totalMinutes < 60) {
        return `${totalMinutes}분 전`;
      }

      const totalHours = Math.floor(totalMinutes / 60);
      const minutes = totalMinutes % 60;

      if (totalHours < 24) {
        return minutes === 0 ? `${totalHours}시간 전` : `${totalHours}시간 ${minutes}분 전`;
      }

      const totalDays = Math.floor(totalHours / 24);
      const hours = totalHours % 24;

      if (totalDays < 7) {
        return hours === 0 ? `${totalDays}일 전` : `${totalDays}일 ${hours}시간 전`;
      }

      const totalWeeks = Math.floor(totalDays / 7);
      const days = totalDays % 7;

      if (totalWeeks < 5) {
        return days === 0 ? `${totalWeeks}주 전` : `${totalWeeks}주 ${days}일 전`;
      }

      const totalMonths = Math.floor(totalDays / 30);

      if (totalMonths < 12) {
        const remainingDays = totalDays % 30;
        return remainingDays === 0
          ? `${totalMonths}개월 전`
          : `${totalMonths}개월 ${remainingDays}일 전`;
      }

      const totalYears = Math.floor(totalDays / 365);

      if (totalYears === 0) {
        return `${totalDays}일 전`;
      }

      return `${totalYears}년 이상 전`;
    },
    [currentTime],
  );

  // 검색 실행 함수 (버튼 클릭 또는 엔터키)
  const executeSearch = useCallback(() => {
    // 검색어 설정만 하고, useEffect가 자동으로 검색을 트리거함
    setSearchTerm(searchInput);
  }, [searchInput]);

  // 검색어 입력 핸들러
  const handleSearchInput = useCallback((value: string) => {
    setSearchInput(value);
  }, []);

  // 검색어 초기화
  const clearSearch = useCallback(() => {
    setSearchInput('');
    setSearchTerm('');
  }, []);

  // 엔터키 핸들러
  const handleSearchKeyPress = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        executeSearch();
      }
    },
    [executeSearch],
  );

  const handleDateChange = useCallback((value: string) => {
    const parsed = parseDateRange(value);

    if (parsed && parsed.startDate && parsed.endDate) {
      setStartDate(startOfDay(parsed.startDate));
      setEndDate(endOfDay(parsed.endDate));
      setDateRange(value);
      setPage(1);
      setData([]);
      setHasMore(true);
    }
  }, []);

  const handleStartDateInputChange = useCallback(
    (value: string) => {
      if (!value) {
        return;
      }

      const nextStartRaw = new Date(value);

      if (Number.isNaN(nextStartRaw.getTime())) {
        return;
      }

      const nextStart = startOfDay(nextStartRaw);
      let nextEnd = endDate;

      if (nextStart.getTime() > endDate.getTime()) {
        nextEnd = endOfDay(nextStartRaw);
        setEndDate(nextEnd);
      }

      setStartDate(nextStart);
      setDateRange(`range:${nextStart.getTime()}:${nextEnd.getTime()}`);
    },
    [endDate],
  );

  const handleEndDateInputChange = useCallback(
    (value: string) => {
      if (!value) {
        return;
      }

      const nextEndRaw = new Date(value);

      if (Number.isNaN(nextEndRaw.getTime())) {
        return;
      }

      const nextEnd = endOfDay(nextEndRaw);
      let nextStart = startDate;

      if (startDate.getTime() > nextEnd.getTime()) {
        nextStart = startOfDay(nextEndRaw);
        setStartDate(nextStart);
      }

      setEndDate(nextEnd);
      setDateRange(`range:${nextStart.getTime()}:${nextEnd.getTime()}`);
    },
    [startDate],
  );

  const resetFilters = useCallback(() => {
    const today = new Date();
    const todayStart = startOfDay(today);
    const todayEnd = endOfDay(today);

    setSearchInput('');
    setSearchTerm('');
    setSelectedCountry('');
    setExcludeShortVisits(false);
    setDateRange('today');
    setStartDate(todayStart);
    setEndDate(todayEnd);
    setPage(1);
    setData([]);
    setHasMore(true);

    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(FILTER_STORAGE_KEY);
    }
  }, []);

  // 국가 클릭 핸들러
  const handleCountryClick = useCallback(
    (countryCode: string) => {
      if (selectedCountry === countryCode) {
        setSelectedCountry(''); // 이미 선택된 국가 클릭 시 필터 해제
      } else {
        setSelectedCountry(countryCode);
      }
    },
    [selectedCountry],
  );

  // 국가 필터 변경 핸들러
  const handleCountryFilterChange = useCallback((value: string) => {
    setSelectedCountry(value);
  }, []);

  const handleDurationFilterChange = useCallback((checked: boolean) => {
    setExcludeShortVisits(checked);
  }, []);

  // 정렬 처리 함수
  const handleSort = useCallback(
    (field: string) => {
      let newOrder: 'asc' | 'desc' = 'desc';
      if (sortField === field) {
        newOrder = sortOrder === 'desc' ? 'asc' : 'desc';
      }
      setSortField(field);
      setSortOrder(newOrder);

      const sortedData = [...data].sort((a, b) => {
        let aValue = a[field];
        let bValue = b[field];

        if (field === 'date') {
          aValue = new Date(aValue).getTime();
          bValue = new Date(bValue).getTime();
        } else if (field === 'duration' || field === 'pageCount') {
          aValue = Number(aValue);
          bValue = Number(bValue);
        }

        if (newOrder === 'asc') {
          return aValue > bValue ? 1 : -1;
        } else {
          return aValue < bValue ? 1 : -1;
        }
      });

      setData(sortedData);
    },
    [data, sortField, sortOrder],
  );

  // 유입 경로 포맷 함수 (중복 호스트 제거)
  const formatReferrer = (flow: any) => {
    const directLabelRaw = formatMessage(labels.direct);
    const directLabel = directLabelRaw && directLabelRaw !== 'Direct' ? directLabelRaw : '직접유입';

    const appendSegments = (list: string[], value?: string | null) => {
      if (!value || value === 'null') {
        return;
      }

      const parts = value.includes('→')
        ? value.split('→').map(part => part.trim())
        : [value.trim()];

      parts.filter(Boolean).forEach(part => {
        const displayPart = displayDomain(part);
        if (list.length === 0 || list[list.length - 1] !== displayPart) {
          list.push(displayPart);
        }
      });
    };

    const segments: string[] = [];

    if (flow.actualReferrer && flow.actualReferrer !== 'null') {
      appendSegments(segments, flow.actualReferrer);
    } else if (flow.referrer && flow.referrer !== 'direct') {
      appendSegments(segments, flow.referrer);
    } else {
      appendSegments(segments, directLabel);
    }

    appendSegments(segments, flow.currentDomain);

    return segments.length > 0 ? segments.join(' → ') : directLabel;
  };

  // 초기 로딩 시에만 전체 로딩 스피너 표시
  if (initialLoading) {
    return (
      <div className={styles.loading}>
        <LoadingButton isLoading />
      </div>
    );
  }

  return (
    <>
      <div className={styles.container}>
        <div className={styles.header}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '20px',
            }}
          >
            <div>
              <h2>방문자 경로 추적</h2>
              <div style={{ fontSize: '12px', color: 'var(--base600)', marginTop: '4px' }}>
                현재 시간: {format(currentTime, 'yyyy-MM-dd HH:mm:ss')} (Local)
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <DateFilter
                value={dateRange}
                startDate={startDate}
                endDate={endDate}
                onChange={handleDateChange}
                showAllTime={true}
                alignment="end"
              />
              <ActiveUsers websiteId={websiteId} refetchInterval={30000} />
            </div>
          </div>
          <p>
            IP별로 방문자의 이동 경로를 확인할 수 있습니다
            {selectedCountry && (
              <span style={{ marginLeft: '10px', color: 'var(--primary400)' }}>
                (현재 {countryNames[selectedCountry.toUpperCase()] || selectedCountry}만 표시 중)
              </span>
            )}
          </p>
        </div>

        {/* 레퍼럴 통계 섹션 */}
        <div style={{ marginBottom: '40px' }}>
          <ReferrersTable
            websiteId={websiteId}
            params={{
              startAt: new Date(startDate).getTime(),
              endAt: new Date(endDate).getTime(),
            }}
            allowFilter={true}
            defaultView="domain-grouped"
          />
        </div>

        {/* 필터 섹션 추가 */}
        <div className={styles.filters}>
          <div className={`${styles.filterGroup} ${styles.dateFilterGroup}`}>
            <span className={styles.filterLabel}>날짜 범위</span>
            <div className={styles.dateFilters}>
              <input
                type="date"
                value={format(startDate, 'yyyy-MM-dd')}
                max={format(endDate, 'yyyy-MM-dd')}
                onChange={e => handleStartDateInputChange(e.target.value)}
                className={styles.dateInput}
              />
              <span className={styles.dateSeparator}>~</span>
              <input
                type="date"
                value={format(endDate, 'yyyy-MM-dd')}
                min={format(startDate, 'yyyy-MM-dd')}
                onChange={e => handleEndDateInputChange(e.target.value)}
                className={styles.dateInput}
              />
            </div>
          </div>

          <div className={`${styles.filterGroup} ${styles.countryFilter}`}>
            <span className={styles.filterLabel}>국가</span>
            <select
              value={selectedCountry}
              onChange={e => handleCountryFilterChange(e.target.value)}
              className={styles.countrySelect}
            >
              <option value="">모든 국가</option>
              {countries.map(country => (
                <option key={country.code} value={country.code}>
                  {countryNames[country.code?.toUpperCase()] || country.code} ({country.count})
                </option>
              ))}
            </select>
          </div>

          <div className={`${styles.filterGroup} ${styles.searchFilter}`}>
            <span className={styles.filterLabel}>검색</span>
            <div className={styles.searchWrapper}>
              <TextField
                value={searchInput}
                onChange={e => handleSearchInput(e.target.value)}
                onKeyPress={handleSearchKeyPress}
                placeholder="IP, 페이지, 리퍼러 검색"
                className={styles.searchInput}
              />
              {searchInput && (
                <button className={styles.clearButton} onClick={clearSearch} title="검색어 지우기">
                  ✕
                </button>
              )}
              <button
                className={styles.searchButton}
                onClick={executeSearch}
                disabled={!searchInput || loading}
              >
                {loading && searchTerm ? '검색 중...' : '검색'}
              </button>
              <button className={styles.resetButton} onClick={resetFilters} disabled={loading}>
                초기화
              </button>
            </div>
            {searchTerm && (
              <div className={styles.searchInfo}>&quot;{searchTerm}&quot; 검색 결과</div>
            )}
            <label className={styles.durationFilter}>
              <input
                type="checkbox"
                checked={excludeShortVisits}
                onChange={e => handleDurationFilterChange(e.target.checked)}
              />
              <span>체류 1분 이상만 보기</span>
            </label>
          </div>
        </div>

        <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th onClick={() => handleSort('date')} className={styles.sortable}>
                  날짜 {sortField === 'date' && (sortOrder === 'desc' ? '▼' : '▲')}
                </th>
                <th onClick={() => handleSort('country')} className={styles.sortable}>
                  국가 {sortField === 'country' && (sortOrder === 'desc' ? '▼' : '▲')}
                </th>
                <th onClick={() => handleSort('ip')} className={styles.sortable}>
                  IP {sortField === 'ip' && (sortOrder === 'desc' ? '▼' : '▲')}
                </th>
                <th onClick={() => handleSort('referrer')} className={styles.sortable}>
                  유입 경로 {sortField === 'referrer' && (sortOrder === 'desc' ? '▼' : '▲')}
                </th>
                <th>마지막 페이지</th>
                <th onClick={() => handleSort('duration')} className={styles.sortable}>
                  체류 시간 {sortField === 'duration' && (sortOrder === 'desc' ? '▼' : '▲')}
                </th>
                <th onClick={() => handleSort('pageCount')} className={styles.sortable}>
                  페이지 수 {sortField === 'pageCount' && (sortOrder === 'desc' ? '▼' : '▲')}
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredData.length === 0 ? (
                <tr>
                  <td colSpan={7} className={styles.noData}>
                    {isFilteredResultEmpty
                      ? '체류 시간 1분 이상 조건을 만족하는 데이터가 없습니다'
                      : '데이터가 없습니다'}
                  </td>
                </tr>
              ) : (
                filteredData.map((flow, index) => {
                  const firstVisitRelative = formatRelativeTimeLabel(
                    flow.firstVisit ?? flow.firstVisitAt ?? flow.date,
                  );
                  const lastActivityRelative = formatRelativeTimeLabel(
                    flow.lastActivity ?? flow.lastActivityAt,
                  );

                  return (
                    <tr
                      key={`${flow.ip}-${flow.date}-${index}`}
                      onClick={() => handleRowClick(flow)}
                      className={styles.clickable}
                    >
                      <td className={styles.dateCell}>
                        <span className={styles.dateText}>
                          {format(new Date(flow.date), 'MM-dd')}
                        </span>
                        {flow.firstVisitTime && (
                          <span className={styles.timeText}>{flow.firstVisitTime}</span>
                        )}
                        {(firstVisitRelative || lastActivityRelative) && (
                          <div className={styles.relativeTimes}>
                            {firstVisitRelative && (
                              <span className={styles.relativeItem}>
                                첫 방문 {firstVisitRelative}
                              </span>
                            )}
                            {lastActivityRelative && (
                              <span className={styles.relativeItem}>
                                마지막 활동 {lastActivityRelative}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className={styles.country}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            cursor: 'pointer',
                            opacity: selectedCountry && selectedCountry !== flow.country ? 0.5 : 1,
                          }}
                          onClick={e => {
                            e.stopPropagation();
                            handleCountryClick(flow.country);
                          }}
                          title="클릭하여 이 국가만 보기"
                        >
                          <TypeIcon type="country" value={flow.country?.toLowerCase()} />
                          <span>
                            {countryNames[flow.country?.toUpperCase()] ||
                              flow.country ||
                              '알 수 없음'}
                          </span>
                        </div>
                      </td>
                      <td className={styles.ip}>{formatIP(flow.ip)}</td>
                      <td className={styles.referrer}>{formatReferrer(flow)}</td>
                      <td className={styles.lastPage}>{flow.lastPage}</td>
                      <td>{formatDuration(flow.duration)}</td>
                      <td>{flow.pageCount}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* 무한 스크롤 트리거 - 검색어가 없을 때만 표시 */}
        {!loading && !searchTerm && (
          <div
            ref={observerTarget}
            className={styles.scrollTrigger}
            style={{ height: '20px', margin: '20px 0' }}
          >
            {loadingMore && (
              <div className={styles.loadingMore}>
                <LoadingButton isLoading />
                <span>더 불러오는 중...</span>
              </div>
            )}
            {!loadingMore && !hasMore && filteredData.length > 0 && (
              <div className={styles.endMessage}>모든 데이터를 불러왔습니다</div>
            )}
          </div>
        )}

        {/* 검색 결과 표시 */}
        {searchTerm && !loading && filteredData.length === 0 && (
          <div className={styles.noSearchResults}>
            &quot;{searchTerm}&quot;에 대한 검색 결과가 없습니다
          </div>
        )}

        {/* 검색 중일 때 로딩 표시 */}
        {loading && searchTerm && filteredData.length === 0 && (
          <div className={styles.searchOverlay}>
            <LoadingButton isLoading />
            <span>검색 중...</span>
          </div>
        )}
      </div>

      <VisitorDetailModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        visitorData={selectedFlow}
        websiteId={websiteId}
      />
    </>
  );
}
