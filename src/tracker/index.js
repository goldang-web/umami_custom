(window => {
  const {
    screen: { width, height },
    navigator: { language, doNotTrack: ndnt, msDoNotTrack: msdnt },
    location,
    document,
    history,
    top,
    doNotTrack,
  } = window;
  const { currentScript, referrer } = document;
  if (!currentScript) return;

  const { hostname, href, origin } = location;
  const localStorage = href.startsWith('data:') ? undefined : window.localStorage;

  const _data = 'data-';
  const _false = 'false';
  const _true = 'true';
  const attr = currentScript.getAttribute.bind(currentScript);
  const website = attr(_data + 'website-id');
  const hostUrl = attr(_data + 'host-url');
  const beforeSend = attr(_data + 'before-send');
  const tag = attr(_data + 'tag') || undefined;
  const autoTrack = attr(_data + 'auto-track') !== _false;
  const dnt = attr(_data + 'do-not-track') === _true;
  const excludeSearch = attr(_data + 'exclude-search') === _true;
  const excludeHash = attr(_data + 'exclude-hash') === _true;
  const domain = attr(_data + 'domains') || '';
  const domains = domain.split(',').map(n => n.trim());
  const host =
    hostUrl || '__COLLECT_API_HOST__' || currentScript.src.split('/').slice(0, -1).join('/');
  const endpoint = `${host.replace(/\/$/, '')}__COLLECT_API_ENDPOINT__`;
  const screen = `${width}x${height}`;
  const eventRegex = /data-umami-event-([\w-_]+)/;
  const eventNameAttribute = _data + 'umami-event';
  const delayDuration = 300;

  /* Helper functions */

  // Session management with localStorage
  const SESSION_KEY = '_umami_session';
  const SESSION_DURATION = 30 * 60 * 1000; // 30 minutes

  const sessionData = {
    get() {
      try {
        if (!localStorage) return null;
        const data = localStorage.getItem(SESSION_KEY);
        if (!data) return null;

        const session = JSON.parse(data);
        // Check if session expired (30 minutes)
        if (session.timestamp && Date.now() - session.timestamp > SESSION_DURATION) {
          localStorage.removeItem(SESSION_KEY);
          return null;
        }
        return session;
      } catch {
        return null;
      }
    },
    set(data) {
      try {
        if (!localStorage) return;
        localStorage.setItem(
          SESSION_KEY,
          JSON.stringify({
            ...data,
            timestamp: Date.now(),
          }),
        );
      } catch {
        // Silently ignore storage errors
      }
    },
    clear() {
      try {
        if (!localStorage) return;
        localStorage.removeItem(SESSION_KEY);
      } catch {
        // Silently ignore storage errors
      }
    },
  };

  const getPayload = () => {
    const session = sessionData.get();

    // 세션이 없거나 만료된 경우, 현재 referrer가 첫 referrer
    if (!session && currentRef && !currentRef.startsWith(origin)) {
      sessionData.set({
        sessionId: Math.random().toString(36).substring(2),
        firstReferrer: currentRef,
      });
    }

    const finalSession = sessionData.get();

    return {
      website,
      screen,
      language,
      title: document.title,
      hostname,
      url: currentUrl,
      referrer: currentRef,
      tag,
      id: identity ? identity : undefined,
      sessionId: finalSession?.sessionId,
      sessionReferrer: finalSession?.firstReferrer, // 세션의 첫 리퍼러
    };
  };

  const hasDoNotTrack = () => {
    const dnt = doNotTrack || ndnt || msdnt;
    return dnt === 1 || dnt === '1' || dnt === 'yes';
  };

  /* Event handlers */

  const handlePush = (_state, _title, url) => {
    if (!url) return;

    const prevUrl = currentUrl;
    const newUrl = new URL(url, location.href);

    if (excludeSearch) newUrl.search = '';
    if (excludeHash) newUrl.hash = '';
    currentUrl = newUrl.toString();

    // prevUrl이 있고 같은 origin인 경우 referrer를 빈 문자열로 설정
    if (prevUrl) {
      try {
        const prevUrlObj = new URL(prevUrl, location.href);
        if (prevUrlObj.origin === newUrl.origin) {
          currentRef = '';
        } else {
          currentRef = prevUrl;
        }
      } catch {
        currentRef = prevUrl;
      }
    } else {
      currentRef = referrer;
    }

    if (currentUrl !== prevUrl) {
      setTimeout(track, delayDuration);
    }
  };

  const handlePathChanges = () => {
    const hook = (_this, method, callback) => {
      const orig = _this[method];
      return (...args) => {
        callback.apply(null, args);
        return orig.apply(_this, args);
      };
    };

    history.pushState = hook(history, 'pushState', handlePush);
    history.replaceState = hook(history, 'replaceState', handlePush);
  };

  const handleClicks = () => {
    const trackElement = async el => {
      const eventName = el.getAttribute(eventNameAttribute);
      if (eventName) {
        const eventData = {};

        el.getAttributeNames().forEach(name => {
          const match = name.match(eventRegex);
          if (match) eventData[match[1]] = el.getAttribute(name);
        });

        return track(eventName, eventData);
      }
    };
    const onClick = async e => {
      const el = e.target;
      const parentElement = el.closest('a,button');
      if (!parentElement) return trackElement(el);

      const { href, target } = parentElement;
      if (!parentElement.getAttribute(eventNameAttribute)) return;

      if (parentElement.tagName === 'BUTTON') {
        return trackElement(parentElement);
      }
      if (parentElement.tagName === 'A' && href) {
        const external =
          target === '_blank' ||
          e.ctrlKey ||
          e.shiftKey ||
          e.metaKey ||
          (e.button && e.button === 1);
        if (!external) e.preventDefault();
        return trackElement(parentElement).then(() => {
          if (!external) {
            (target === '_top' ? top.location : location).href = href;
          }
        });
      }
    };
    document.addEventListener('click', onClick, true);
  };

  /* Tracking functions */

  const trackingDisabled = () =>
    disabled ||
    !website ||
    (localStorage && localStorage.getItem('umami.disabled')) ||
    (domain && !domains.includes(hostname)) ||
    (dnt && hasDoNotTrack());

  const send = async (payload, type = 'event') => {
    if (trackingDisabled()) return;

    const callback = window[beforeSend];

    if (typeof callback === 'function') {
      payload = callback(type, payload);
    }

    if (!payload) return;

    try {
      const res = await fetch(endpoint, {
        keepalive: true,
        method: 'POST',
        body: JSON.stringify({ type, payload }),
        headers: {
          'Content-Type': 'application/json',
          ...(typeof cache !== 'undefined' && { 'x-umami-cache': cache }),
        },
        credentials: 'omit',
      });

      const data = await res.json();
      if (data) {
        disabled = !!data.disabled;
        cache = data.cache;

        // Update session info from server
        if (data.sessionId) {
          const session = sessionData.get() || {};
          session.sessionId = data.sessionId;

          // Only set firstReferrer if not already set
          if (!session.firstReferrer && currentRef && !currentRef.startsWith(origin)) {
            session.firstReferrer = currentRef;
          }

          sessionData.set(session);
        }
      }
    } catch (e) {
      /* no-op */
    }
  };

  const init = () => {
    if (!initialized) {
      initialized = true;
      track();
      handlePathChanges();
      handleClicks();
    }
  };

  const track = (name, data) => {
    if (typeof name === 'string') return send({ ...getPayload(), name, data });
    if (typeof name === 'object') return send({ ...name });
    if (typeof name === 'function') return send(name(getPayload()));
    return send(getPayload());
  };

  const identify = (id, data) => {
    if (typeof id === 'string') {
      identity = id;
    }

    cache = '';
    sessionData.clear(); // Clear session on identify to start fresh
    return send(
      {
        ...getPayload(),
        data: typeof id === 'object' ? id : data,
      },
      'identify',
    );
  };

  /* Start */

  if (!window.umami) {
    window.umami = {
      track,
      identify,
    };
  }

  let currentUrl = href;
  // 초기 referrer 설정 (같은 도메인인 경우 빈 문자열)
  let currentRef = referrer && referrer.startsWith(origin) ? '' : referrer;
  let initialized = false;
  let disabled = false;
  let cache;
  let identity;

  if (autoTrack && !trackingDisabled()) {
    if (document.readyState === 'complete') {
      init();
    } else {
      document.addEventListener('readystatechange', init, true);
    }
  }
})(window);
