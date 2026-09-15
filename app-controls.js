(() => {
  'use strict';

  const ROOT_ID = 'bithash-app-scrollbar';
  const STYLE_ID = 'bithash-app-controls-style';
  const MIN_THUMB_PX = 44;
  const DESKTOP_QUERY = '(pointer: fine) and (min-width: 769px)';

  const canUseCustomScrollbar = () => {
    try { return window.matchMedia?.(DESKTOP_QUERY).matches === true; } catch (_) { return false; }
  };

  function installStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      /* The document scrollbar is visually owned by BitHash. The native
         scrollbar remains only as an invisible scrolling primitive underneath
         the application control, which avoids browser/OS chrome leaking through. */
      html, body {
        scrollbar-color: transparent transparent !important;
        scrollbar-width: auto !important;
      }
      html::-webkit-scrollbar,
      body::-webkit-scrollbar {
        width: 16px !important;
        height: 16px !important;
      }
      html::-webkit-scrollbar-track,
      body::-webkit-scrollbar-track,
      html::-webkit-scrollbar-corner,
      body::-webkit-scrollbar-corner {
        background: transparent !important;
        border: 0 !important;
      }
      html::-webkit-scrollbar-thumb,
      body::-webkit-scrollbar-thumb,
      html::-webkit-scrollbar-button,
      body::-webkit-scrollbar-button {
        background: transparent !important;
        border: 0 !important;
        box-shadow: none !important;
      }

      #${ROOT_ID} {
        --bh-scrollbar-width: 10px;
        position: fixed;
        top: 0;
        right: 0;
        bottom: 0;
        width: 18px;
        box-sizing: border-box;
        z-index: 2147483647;
        opacity: .92;
        pointer-events: auto;
        user-select: none;
        -webkit-user-select: none;
        touch-action: none;
        background: var(--bg-primary, var(--background, Canvas));
        border-left: 1px solid color-mix(in srgb, currentColor 7%, transparent);
      }
      #${ROOT_ID}[data-hidden="true"] { display: none !important; }
      #${ROOT_ID}:hover,
      #${ROOT_ID}[data-dragging="true"],
      #${ROOT_ID}:focus-within { opacity: 1; }
      #${ROOT_ID} .bh-scroll-track {
        position: absolute;
        top: 5px;
        right: 2px;
        bottom: 5px;
        left: 2px;
        border-radius: 999px;
      }
      #${ROOT_ID} .bh-scroll-thumb {
        position: absolute;
        top: 0;
        left: 50%;
        width: var(--bh-scrollbar-width);
        min-height: ${MIN_THUMB_PX}px;
        transform: translateX(-50%);
        border-radius: 999px;
        background: rgba(170, 178, 190, .68);
        box-shadow: 0 0 0 1px rgba(255,255,255,.08), 0 2px 8px rgba(0,0,0,.28);
        cursor: grab;
      }
      #${ROOT_ID}:hover .bh-scroll-thumb { background: rgba(190, 198, 210, .92); }
      #${ROOT_ID}[data-dragging="true"] .bh-scroll-thumb {
        background: rgba(255, 180, 0, .98);
        cursor: grabbing;
        width: 11px;
      }
      @media (prefers-reduced-motion: reduce) {
        #${ROOT_ID}, #${ROOT_ID} .bh-scroll-thumb { transition: none; }
      }
      @media (pointer: coarse), (max-width: 768px) {
        #${ROOT_ID} { display: none !important; }
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function installScrollbar() {
    if (!canUseCustomScrollbar() || document.getElementById(ROOT_ID)) return;
    installStyles();

    const root = document.createElement('div');
    root.id = ROOT_ID;
    root.setAttribute('role', 'scrollbar');
    root.setAttribute('aria-label', 'BitHash page scroll');
    root.setAttribute('aria-orientation', 'vertical');
    root.tabIndex = 0;

    const track = document.createElement('div');
    track.className = 'bh-scroll-track';
    const thumb = document.createElement('div');
    thumb.className = 'bh-scroll-thumb';
    track.appendChild(thumb);
    root.appendChild(track);
    document.body.appendChild(root);

    let dragging = false;
    let dragStartY = 0;
    let dragStartScrollTop = 0;
    let metrics = null;
    let frame = 0;

    const getMetrics = () => {
      const scrollingElement = document.scrollingElement || document.documentElement;
      const viewport = window.innerHeight || scrollingElement.clientHeight || 1;
      const scrollHeight = Math.max(scrollingElement.scrollHeight, document.body?.scrollHeight || 0);
      const maxScroll = Math.max(0, scrollHeight - viewport);
      const trackHeight = Math.max(1, track.clientHeight);
      const thumbHeight = maxScroll > 0
        ? Math.max(MIN_THUMB_PX, Math.min(trackHeight, trackHeight * (viewport / scrollHeight)))
        : trackHeight;
      const travel = Math.max(0, trackHeight - thumbHeight);
      return { viewport, scrollHeight, maxScroll, trackHeight, thumbHeight, travel };
    };

    const getScrollTop = () => (document.scrollingElement || document.documentElement).scrollTop || window.scrollY || 0;

    const setScrollTop = top => {
      const scrollingElement = document.scrollingElement || document.documentElement;
      scrollingElement.scrollTop = top;
    };

    const render = () => {
      frame = 0;
      metrics = getMetrics();
      const { maxScroll, thumbHeight, travel } = metrics;
      root.dataset.hidden = maxScroll <= 0 || !canUseCustomScrollbar() ? 'true' : 'false';
      thumb.style.height = `${thumbHeight}px`;
      const progress = maxScroll > 0 ? Math.min(1, Math.max(0, getScrollTop() / maxScroll)) : 0;
      thumb.style.transform = `translate(-50%, ${travel * progress}px)`;
      root.setAttribute('aria-valuemin', '0');
      root.setAttribute('aria-valuemax', String(Math.round(maxScroll)));
      root.setAttribute('aria-valuenow', String(Math.round(getScrollTop())));
    };

    const scheduleRender = () => {
      if (!frame) frame = requestAnimationFrame(render);
    };

    const onPointerDown = event => {
      if (event.button !== 0) return;
      metrics = getMetrics();
      const rect = track.getBoundingClientRect();
      const thumbRect = thumb.getBoundingClientRect();
      const localY = event.clientY - rect.top;
      const thumbTop = thumbRect.top - rect.top;

      if (localY >= thumbTop && localY <= thumbTop + thumbRect.height) {
        dragging = true;
        dragStartY = event.clientY;
        dragStartScrollTop = getScrollTop();
        root.dataset.dragging = 'true';
        root.setPointerCapture?.(event.pointerId);
        event.preventDefault();
        return;
      }

      const target = localY < thumbTop ? getScrollTop() - metrics.viewport : getScrollTop() + metrics.viewport;
      setScrollTop(Math.max(0, Math.min(metrics.maxScroll, target)));
      event.preventDefault();
    };

    const onPointerMove = event => {
      if (!dragging) return;
      metrics ||= getMetrics();
      if (metrics.travel <= 0) return;
      const delta = event.clientY - dragStartY;
      const next = dragStartScrollTop + delta * (metrics.maxScroll / metrics.travel);
      setScrollTop(Math.max(0, Math.min(metrics.maxScroll, next)));
      event.preventDefault();
    };

    const stopDragging = event => {
      if (!dragging) return;
      dragging = false;
      delete root.dataset.dragging;
      try { if (event?.pointerId != null) root.releasePointerCapture?.(event.pointerId); } catch (_) {}
      scheduleRender();
    };

    const onWheel = event => {
      if (root.dataset.hidden === 'true') return;
      setScrollTop(Math.max(0, Math.min(metrics?.maxScroll ?? getMetrics().maxScroll, getScrollTop() + event.deltaY)));
      event.preventDefault();
    };

    const onKeyDown = event => {
      metrics ||= getMetrics();
      const page = metrics.viewport * .9;
      let next = null;
      switch (event.key) {
        case 'ArrowUp': next = getScrollTop() - 48; break;
        case 'ArrowDown': next = getScrollTop() + 48; break;
        case 'PageUp': next = getScrollTop() - page; break;
        case 'PageDown': next = getScrollTop() + page; break;
        case 'Home': next = 0; break;
        case 'End': next = metrics.maxScroll; break;
        default: return;
      }
      setScrollTop(Math.max(0, Math.min(metrics.maxScroll, next)));
      event.preventDefault();
    };

    root.addEventListener('pointerdown', onPointerDown);
    root.addEventListener('pointermove', onPointerMove);
    root.addEventListener('pointerup', stopDragging);
    root.addEventListener('pointercancel', stopDragging);
    root.addEventListener('wheel', onWheel, { passive: false });
    root.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', scheduleRender, { passive: true });
    window.addEventListener('resize', scheduleRender, { passive: true });

    const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(scheduleRender) : null;
    resizeObserver?.observe(document.documentElement);
    resizeObserver?.observe(document.body);

    window.addEventListener('beforeunload', () => resizeObserver?.disconnect(), { once: true });
    render();
  }

  function init() {
    installStyles();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installScrollbar, { once: true });
    else installScrollbar();
  }

  init();
})();
