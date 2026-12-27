import { useCallback, useEffect, useRef, useState } from 'react';
import type * as React from 'react';

export interface DragOffset {
  x: number;
  y: number;
}

const INTERACTIVE_SELECTOR =
  'button, a, input, textarea, select, option, label, [role="slider"], [data-no-drag="true"]';

/**
 * Provides smooth mouse & touch dragging for floating retro windows,
 * clamping the element inside the viewport so its controls stay reachable.
 */
export const useDraggableOffset = <T extends HTMLElement = HTMLElement>(
  marginPx = 8
) => {
  const elementRef = useRef<T | null>(null);
  const [offset, setOffset] = useState<DragOffset>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const offsetRef = useRef<DragOffset>({ x: 0, y: 0 });
  useEffect(() => {
    offsetRef.current = offset;
  }, [offset]);

  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  } | null>(null);

  const clampToViewport = useCallback(
    (next: DragOffset): DragOffset => {
      const el = elementRef.current;
      if (!el || typeof window === 'undefined') return next;
      const rect = el.getBoundingClientRect();
      const baseLeft = rect.left - offsetRef.current.x;
      const baseTop = rect.top - offsetRef.current.y;
      const minX = marginPx - baseLeft;
      const maxX = window.innerWidth - marginPx - rect.width - baseLeft;
      const minY = marginPx - baseTop;
      const maxY = window.innerHeight - marginPx - rect.height - baseTop;
      return {
        x: Math.max(minX, Math.min(maxX, next.x)),
        y: Math.max(minY, Math.min(maxY, next.y)),
      };
    },
    [marginPx]
  );

  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      const st = dragStateRef.current;
      if (!st || e.pointerId !== st.pointerId) return;
      const dx = e.clientX - st.startX;
      const dy = e.clientY - st.startY;
      const nextX = Math.max(st.minX, Math.min(st.maxX, st.originX + dx));
      const nextY = Math.max(st.minY, Math.min(st.maxY, st.originY + dy));
      setOffset({ x: nextX, y: nextY });
    };

    const handleUp = (e: PointerEvent) => {
      const st = dragStateRef.current;
      if (!st || e.pointerId !== st.pointerId) return;
      dragStateRef.current = null;
      setIsDragging(false);
    };

    const handleResize = () => {
      setOffset((prev) => {
        const clamped = clampToViewport(prev);
        if (clamped.x === prev.x && clamped.y === prev.y) return prev;
        return clamped;
      });
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      window.removeEventListener('resize', handleResize);
    };
  }, [clampToViewport]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const target = e.target as HTMLElement | null;
      if (target && target.closest(INTERACTIVE_SELECTOR)) return;

      const el = elementRef.current;
      if (!el || typeof window === 'undefined') return;
      const rect = el.getBoundingClientRect();
      const baseLeft = rect.left - offsetRef.current.x;
      const baseTop = rect.top - offsetRef.current.y;

      const minX = marginPx - baseLeft;
      const maxX = Math.max(minX, window.innerWidth - marginPx - rect.width - baseLeft);
      const minY = marginPx - baseTop;
      const maxY = Math.max(minY, window.innerHeight - marginPx - rect.height - baseTop);

      dragStateRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        originX: offsetRef.current.x,
        originY: offsetRef.current.y,
        minX,
        maxX,
        minY,
        maxY,
      };
      setIsDragging(true);
    },
    [marginPx]
  );

  const resetPosition = useCallback(() => {
    setOffset({ x: 0, y: 0 });
  }, []);

  const hasMoved = Math.abs(offset.x) > 1 || Math.abs(offset.y) > 1;

  return {
    elementRef,
    offset,
    isDragging,
    hasMoved,
    resetPosition,
    dragHandleProps: {
      onPointerDown,
    },
  };
};
