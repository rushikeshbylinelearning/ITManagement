import { useCallback, useEffect, useRef } from 'react';

const INTERACTIVE_SELECTOR =
  'a, button, input, select, textarea, label, [role="button"], [role="menuitem"], [role="checkbox"], [data-no-drag-scroll]';

const DRAG_THRESHOLD = 6;

/**
 * Hold-and-drag horizontal scrolling.
 * A click that does not move still reaches the row underneath, so row clicks
 * can open details. Pointer capture is not used because it retargets the
 * click onto the scroller and swallows the row handler.
 */
export function useDragScroll() {
  const nodeRef = useRef(null);
  const cleanupRef = useRef(null);

  const detach = useCallback((el) => {
    cleanupRef.current?.();
    cleanupRef.current = null;
    if (!el) return;
    el.classList.remove('cursor-grab', 'cursor-grabbing');
    el.style.userSelect = '';
    el.style.touchAction = '';
  }, []);

  const attach = useCallback(
    (el) => {
      detach(el);

      const drag = {
        active: false,
        pointerId: null,
        startX: 0,
        startScrollLeft: 0,
        moved: false,
      };

      let onMove = null;
      let onUp = null;

      const stopWindowListeners = () => {
        if (onMove) window.removeEventListener('pointermove', onMove);
        if (onUp) {
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
        }
        onMove = null;
        onUp = null;
      };

      const finishDrag = () => {
        stopWindowListeners();
        const didMove = drag.moved;
        drag.active = false;
        drag.pointerId = null;
        drag.moved = false;
        el.classList.remove('cursor-grabbing');
        el.classList.add('cursor-grab');
        el.style.userSelect = '';

        if (!didMove) return;

        const swallowClick = (event) => {
          event.preventDefault();
          event.stopPropagation();
          window.removeEventListener('click', swallowClick, true);
        };
        window.addEventListener('click', swallowClick, true);
        setTimeout(() => window.removeEventListener('click', swallowClick, true), 50);
      };

      const onPointerDown = (event) => {
        if (event.button !== 0) return;
        if (event.target.closest?.(INTERACTIVE_SELECTOR)) return;

        drag.active = true;
        drag.pointerId = event.pointerId;
        drag.startX = event.clientX;
        drag.startScrollLeft = el.scrollLeft;
        drag.moved = false;
        el.classList.add('cursor-grabbing');
        el.style.userSelect = 'none';

        onMove = (moveEvent) => {
          if (!drag.active || moveEvent.pointerId !== drag.pointerId) return;
          const dx = moveEvent.clientX - drag.startX;
          if (Math.abs(dx) > DRAG_THRESHOLD) drag.moved = true;
          if (!drag.moved) return;
          el.scrollLeft = drag.startScrollLeft - dx;
          moveEvent.preventDefault();
        };

        onUp = (upEvent) => {
          if (drag.pointerId != null && upEvent.pointerId !== drag.pointerId) return;
          finishDrag();
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      };

      el.classList.add('cursor-grab');
      el.style.touchAction = 'pan-y';
      el.addEventListener('pointerdown', onPointerDown);

      cleanupRef.current = () => {
        stopWindowListeners();
        el.removeEventListener('pointerdown', onPointerDown);
      };
    },
    [detach]
  );

  const setRef = useCallback(
    (node) => {
      if (nodeRef.current && nodeRef.current !== node) {
        detach(nodeRef.current);
      }
      nodeRef.current = node;
      if (node) attach(node);
    },
    [attach, detach]
  );

  useEffect(
    () => () => {
      if (nodeRef.current) detach(nodeRef.current);
    },
    [detach]
  );

  return setRef;
}
