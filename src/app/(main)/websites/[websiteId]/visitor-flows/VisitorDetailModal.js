'use client';

import { useState, useEffect, useRef } from 'react';
import { Button, Text, Loading } from 'react-basics';
import styles from './VisitorDetailModal.module.css';
import { formatDistance } from 'date-fns';
import { ko } from 'date-fns/locale';
import { displayDomain } from '@/lib/domain';

export default function VisitorDetailModal({ isOpen, onClose, visitorData, websiteId }) {
  const [detailedPath, setDetailedPath] = useState([]);
  const [loading, setLoading] = useState(false);
  const abortControllerRef = useRef(null);
  const cacheRef = useRef(new Map());

  useEffect(() => {
    if (isOpen && visitorData) {
      // 캐시 확인
      const cacheKey = `${websiteId}-${visitorData.ip}`;
      const cachedData = cacheRef.current.get(cacheKey);

      if (cachedData && Date.now() - cachedData.timestamp < 60000) {
        // 1분 캐시
        setDetailedPath(cachedData.data);
      } else {
        fetchDetailedPath();
      }
    }

    return () => {
      // 컴포넌트 언마운트 시 요청 취소
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [isOpen, visitorData]);

  const fetchDetailedPath = async () => {
    if (!visitorData?.ip) {
      return;
    }

    // 이전 요청 취소
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    // 새 AbortController 생성
    abortControllerRef.current = new AbortController();

    setLoading(true);
    try {
      const url = `/api/websites/${websiteId}/visitor-path?ip=${encodeURIComponent(
        visitorData.ip,
      )}`;

      const response = await fetch(url, {
        signal: abortControllerRef.current.signal,
        // 타임아웃 설정
        headers: {
          'Cache-Control': 'max-age=60',
        },
      });

      if (!response.ok) {
        // 404나 500 에러일 때 조용히 처리
        if (response.status === 404) {
          // 방문 기록이 없을 수 있음
          setDetailedPath([]);
        } else {
          // 서버 에러지만 사용자에게 영향을 주지 않도록 처리
          setDetailedPath([]);
        }
        return;
      }

      const data = await response.json();
      setDetailedPath(data || []);

      // 캐시에 저장
      const cacheKey = `${websiteId}-${visitorData.ip}`;
      cacheRef.current.set(cacheKey, {
        data: data || [],
        timestamp: Date.now(),
      });

      // 캐시 크기 제한 (최대 10개)
      if (cacheRef.current.size > 10) {
        const firstKey = cacheRef.current.keys().next().value;
        cacheRef.current.delete(firstKey);
      }
    } catch (error) {
      // AbortError는 무시
      if (error.name !== 'AbortError') {
        // 네트워크 에러 등의 경우 조용히 처리
        setDetailedPath([]);
      }
    } finally {
      setLoading(false);
    }
  };

  const calculateStayTime = (currentTime, nextTime) => {
    if (!nextTime) {
      // 마지막 페이지인 경우
      return '마지막 페이지';
    }
    const current = new Date(currentTime);
    const next = new Date(nextTime);
    const diffMs = next - current;
    const diffSec = Math.floor(diffMs / 1000);

    if (diffSec < 60) {
      return `${diffSec}초`;
    } else if (diffSec < 3600) {
      const minutes = Math.floor(diffSec / 60);
      const seconds = diffSec % 60;
      return `${minutes}분 ${seconds}초`;
    } else {
      const hours = Math.floor(diffSec / 3600);
      const minutes = Math.floor((diffSec % 3600) / 60);
      return `${hours}시간 ${minutes}분`;
    }
  };

  const formatTime = dateString => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('ko-KR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  if (!isOpen) return null;

  // Modal backdrop 클릭 핸들러
  const handleBackdropClick = e => {
    // 모달 내용을 클릭한 경우가 아닌 경우에만 닫기
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={handleBackdropClick}
    >
      <div className={styles.modalWrapper} onClick={e => e.stopPropagation()}>
        <div className={styles.modalContent}>
          <div className={styles.header}>
            <Text size="lg" className={styles.title}>
              방문자 상세 경로
            </Text>
            <Button variant="quiet" onClick={onClose}>
              ✕
            </Button>
          </div>

          {visitorData && (
            <div className={styles.visitorInfo}>
              <div className={styles.infoRow}>
                <span className={styles.label}>IP 주소:</span>
                <span className={styles.value}>{visitorData.ip}</span>
              </div>
              <div className={styles.infoRow}>
                <span className={styles.label}>브라우저:</span>
                <span className={styles.value}>{visitorData.browser}</span>
              </div>
              <div className={styles.infoRow}>
                <span className={styles.label}>운영체제:</span>
                <span className={styles.value}>{visitorData.os}</span>
              </div>
              <div className={styles.infoRow}>
                <span className={styles.label}>디바이스:</span>
                <span className={styles.value}>{visitorData.device}</span>
              </div>
              {visitorData.firstVisit && (
                <div className={styles.infoRow}>
                  <span className={styles.label}>첫 방문:</span>
                  <span className={styles.value}>
                    {formatDistance(new Date(visitorData.firstVisit), new Date(), {
                      addSuffix: true,
                      locale: ko,
                    })}
                  </span>
                </div>
              )}
              {visitorData.lastActivity && (
                <div className={styles.infoRow}>
                  <span className={styles.label}>마지막 활동:</span>
                  <span className={styles.value}>
                    {formatDistance(new Date(visitorData.lastActivity), new Date(), {
                      addSuffix: true,
                      locale: ko,
                    })}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className={styles.pathSection}>
            <Text size="md" className={styles.sectionTitle}>
              방문 경로
            </Text>

            {loading ? (
              <div className={styles.loadingContainer}>
                <Loading />
              </div>
            ) : (
              <div className={styles.pathTimeline}>
                {detailedPath.map((event, index) => (
                  <div key={event.id} className={styles.timelineItem}>
                    <div className={styles.timelineMarker}>
                      <div className={styles.markerDot} />
                      {index < detailedPath.length - 1 && <div className={styles.markerLine} />}
                    </div>

                    <div className={styles.timelineContent}>
                      <div className={styles.pageInfo}>
                        <div className={styles.pageTitle}>{event.pageTitle || event.urlPath}</div>
                        <div className={styles.pageUrl}>{event.urlPath}</div>
                      </div>

                      <div className={styles.timeInfo}>
                        <div className={styles.visitTime}>{formatTime(event.createdAt)}</div>
                        {index < detailedPath.length - 1 && (
                          <div className={styles.stayTime}>
                            체류:{' '}
                            {calculateStayTime(event.createdAt, detailedPath[index + 1]?.createdAt)}
                          </div>
                        )}
                      </div>

                      {event.referrerDomain && (
                        <div className={styles.referrer}>
                          리퍼러: {displayDomain(event.referrerDomain)}
                        </div>
                      )}

                      {event.eventData && (
                        <div className={styles.eventData}>
                          {Object.entries(event.eventData).map(([key, value]) => (
                            <div key={key} className={styles.eventDataItem}>
                              <span className={styles.eventKey}>{key}:</span>
                              <span className={styles.eventValue}>{value}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={styles.footer}>
            <div className={styles.summary}>
              <div className={styles.summaryItem}>
                <span className={styles.summaryLabel}>총 페이지뷰:</span>
                <span className={styles.summaryValue}>{detailedPath.length}</span>
              </div>
              {detailedPath.length > 0 && (
                <div className={styles.summaryItem}>
                  <span className={styles.summaryLabel}>총 체류 시간:</span>
                  <span className={styles.summaryValue}>
                    {(() => {
                      const first = new Date(detailedPath[0]?.createdAt);
                      const last = new Date(detailedPath[detailedPath.length - 1]?.createdAt);
                      const diffMs = last - first;
                      const diffMin = Math.floor(diffMs / 60000);
                      return diffMin > 0 ? `${diffMin}분` : '1분 미만';
                    })()}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
