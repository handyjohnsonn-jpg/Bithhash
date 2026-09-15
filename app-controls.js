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
      html, body { scrollbar-width: none; }
      html::-webkit-scrollbar, body::-webkit-scrollbar { width: 0 !important; height: 0 !important; display: none !important; }
      #${ROOT_ID} {
        --bh-scrollbar-width: 10px;
        position: fixed;
        top: 0;
        right: 0;
        bottom: 0;
        width: 14px;
        padding: 5px 2px;
        box-sizing: border-box;
        z-index: 2147483000;
        opacity: .72;
        pointer-events: auto;
        transition: opacity .16s ease;
        user-select: none;
        -webkit-user-select: none;
        touch-action: none;
      }
      #${ROOT_ID}:hover, #${ROOT_ID}[data-dragging="true"], #${ROOT_ID}:focus-within { opacity: 1; }
      #${ROOT_ID} .bh-scroll-track {
        position: absolute;
        inset: 5px 2px;
        border-radius: 999px;
        background: transparent;
      }
      #${ROOT_ID} .bh-scroll-thumb {
        position: absolute;
        top: 0;
        left: 50%;
        width: var(--bh-scrollbar-width);
        min-height: ${MIN_THUMB_PX}px;
        transform: translateX(-50%);
        border-radius: 999px;
        background: rgba(170, 178, 190, .62);
        box-shadow: 0 0 0 1px rgba(255,255,255,.06), 0 2px 8px rgba(0,0,0,.28);
        cursor: grab;
        transition: background .12s ease, width .12s ease;
      }
      #${ROOT_ID}:hover .bh-scroll-thumb { background: rgba(190, 198, 210, .86); }
      #${ROOT_ID}[data-dragging="true"] .bh-scroll-thumb { background: rgba(255, 180, 0, .96); cursor: grabbing; width: 11px; }
      @media (prefers-reduced-motion: reduce) {
        #${ROOT_ID}, #${ROOT_ID} .bh-scroll-thumb { transition: none; }
      }
      @media (pointer: coarse), (max-width: 768px) {
        #${ROOT_ID} { display: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  function installScrollbar() {
    if (!canUseCustomScrollbar() || document.getElementById(ROOT_ID)) return;
    installStyles();

    const root = document.createElement('div');
    root.id = ROOT_ID;
    root.setAttribute('role', 'scrollbar');
    root.setAttribute('aria-label', 'Page scroll position');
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
      const doc = document.documentElement;
      const viewport = window.innerHeight || doc.clientHeight || 1;
      const scrollHeight = Math.max(doc.scrollHeight, document.body?.scrollHeight || 0);
      const maxScroll = Math.max(0, scrollHeight - viewport);
      const trackHeight = Math.max(1, track.clientHeight);
      const thumbHeight = maxScroll > 0
        ? Math.max(MIN_THUMB_PX, Math.min(trackHeight, trackHeight * (viewport / scrollHeight)))
        : trackHeight;
      const travel = Math.max(0, trackHeight - thumbHeight);
      return { viewport, scrollHeight, maxScroll, trackHeight, thumbHeight, travel };
    };

    const render = () => {
      frame = 0;
      metrics = getMetrics();
      const { maxScroll, thumbHeight, travel } = metrics;
      root.style.display = maxScroll > 0 && canUseCustomScrollbar() ? '' : 'none';
      thumb.style.height = `${thumbHeight}px`;
      const progress = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
      thumb.style.transform = `translate(-50%, ${travel * progress}px)`;
      root.setAttribute('aria-valuemin', '0');
      root.setAttribute('aria-valuemax', String(Math.round(maxScroll)));
      root.setAttribute('aria-valuenow', String(Math.round(window.scrollY)));
    };

    const scheduleRender = () => {
      if (!frame) frame = requestAnimationFrame(render);
    };

    const scrollToRatio = ratio => {
      metrics ||= getMetrics();
      window.scrollTo({ top: Math.max(0, Math.min(1, ratio)) * metrics.maxScroll, behavior: 'auto' });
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
        dragStartScrollTop = window.scrollY;
        root.dataset.dragging = 'true';
        root.setPointerCapture?.(event.pointerId);
        event.preventDefault();
        return;
      }

      const target = localY < thumbTop ? window.scrollY - metrics.viewport : window.scrollY + metrics.viewport;
      window.scrollTo({ top: Math.max(0, Math.min(metrics.maxScroll, target)), behavior: 'auto' });
      event.preventDefault();
    };

    const onPointerMove = event => {
      if (!dragging) return;
      metrics ||= getMetrics();
      if (metrics.travel <= 0) return;
      const delta = event.clientY - dragStartY;
      const next = dragStartScrollTop + delta * (metrics.maxScroll / metrics.travel);
      window.scrollTo({ top: Math.max(0, Math.min(metrics.maxScroll, next)), behavior: 'auto' });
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
      if (!root.matches(':hover')) return;
      window.scrollBy({ top: event.deltaY, left: 0, behavior: 'auto' });
      event.preventDefault();
    };

    const onKeyDown = event => {
      metrics ||= getMetrics();
      const page = metrics.viewport * .9;
      let next = null;
      switch (event.key) {
        case 'ArrowUp': next = window.scrollY - 48; break;
        case 'ArrowDown': next = window.scrollY + 48; break;
        case 'PageUp': next = window.scrollY - page; break;
        case 'PageDown': next = window.scrollY + page; break;
        case 'Home': next = 0; break;
        case 'End': next = metrics.maxScroll; break;
        default: return;
      }
      window.scrollTo({ top: Math.max(0, Math.min(metrics.maxScroll, next)), behavior: 'auto' });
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

    const mutationObserver = typeof MutationObserver === 'function' ? new MutationObserver(scheduleRender) : null;
    mutationObserver?.observe(document.body, { childList: true, subtree: true, attributes: true });

    window.addEventListener('beforeunload', () => {
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
    }, { once: true });

    render();
  }

  function init() {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installScrollbar, { once: true });
    else installScrollbar();
  }

  init();
})();
