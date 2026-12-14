import { useRef, type KeyboardEvent, type PointerEvent } from "react";

export type PanelResizerProps = {
  label: string;
  orientation: "vertical" | "horizontal";
  growDirection: 1 | -1;
  getSize: () => number;
  getBounds: () => { min: number; max: number };
  onResize: (size: number) => void;
  step?: number;
};

type DragState = {
  pointerId: number;
  startPos: number;
  startSize: number;
  lastSize: number;
  min: number;
  max: number;
};

const DEFAULT_STEP = 16;

function clampWith(min: number, max: number, size: number): number {
  return Math.min(max, Math.max(min, Math.round(size)));
}

export function PanelResizer({
  label,
  orientation,
  growDirection,
  getSize,
  getBounds,
  onResize,
  step = DEFAULT_STEP,
}: PanelResizerProps) {
  const dragRef = useRef<DragState | null>(null);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const bounds = getBounds();
    const startSize = clampWith(bounds.min, bounds.max, getSize());
    dragRef.current = {
      pointerId: event.pointerId,
      startPos: orientation === "vertical" ? event.clientX : event.clientY,
      startSize,
      lastSize: startSize,
      min: bounds.min,
      max: bounds.max,
    };
    event.currentTarget.focus();
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // Pointer capture can be unavailable in embedded and test environments.
    }
    event.preventDefault();
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (drag === null || drag.pointerId !== event.pointerId) return;
    const position = orientation === "vertical" ? event.clientX : event.clientY;
    const next = clampWith(
      drag.min,
      drag.max,
      drag.startSize + (position - drag.startPos) * growDirection,
    );
    if (next === drag.lastSize) return;
    drag.lastSize = next;
    onResize(next);
  };

  const handlePointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (drag === null || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    try {
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      }
    } catch {
      // Pointer capture can be unavailable in embedded and test environments.
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let direction = 0;
    if (orientation === "vertical") {
      if (event.key === "ArrowRight") direction = 1;
      else if (event.key === "ArrowLeft") direction = -1;
    } else if (event.key === "ArrowDown") {
      direction = 1;
    } else if (event.key === "ArrowUp") {
      direction = -1;
    }
    if (direction === 0) return;
    event.preventDefault();
    const bounds = getBounds();
    const current = clampWith(bounds.min, bounds.max, getSize());
    const next = clampWith(
      bounds.min,
      bounds.max,
      current + direction * growDirection * step,
    );
    if (next !== current) onResize(next);
  };

  return (
    <div
      role="separator"
      aria-label={label}
      aria-orientation={orientation}
      tabIndex={0}
      className={`panel-resizer panel-resizer--${orientation}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onKeyDown={handleKeyDown}
    />
  );
}
