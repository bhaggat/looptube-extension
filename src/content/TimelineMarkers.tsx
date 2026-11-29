import React, { useRef, useState } from 'react';
import { MIN_SECTION_GAP_SEC } from '../shared/constants';
import { clamp, formatTime } from '../shared/time';

interface TimelineMarkersProps {
  duration: number;
  startTime: number;
  endTime: number | null;
  onChangeBounds: (startTime: number, endTime: number) => void;
}

export const TimelineMarkers: React.FC<TimelineMarkersProps> = ({
  duration,
  startTime,
  endTime,
  onChangeBounds,
}) => {
  const layerRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<'start' | 'end' | null>(null);

  if (duration <= 0) return null;

  const gap = Math.min(MIN_SECTION_GAP_SEC, duration);
  const safeStart = clamp(startTime, 0, Math.max(0, duration - gap));
  const effectiveEnd =
    endTime !== null
      ? clamp(endTime, Math.min(duration, safeStart + gap), duration)
      : duration;
  const startPct = clamp((safeStart / duration) * 100, 0, 100);
  const endPct = clamp((effectiveEnd / duration) * 100, startPct, 100);

  const startDrag = (which: 'start' | 'end') => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    setDragging(which);

    const updateFromClientX = (clientX: number) => {
      const rect = layerRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
      const sec = Math.round(ratio * duration * 10) / 10;
      if (which === 'start') {
        const nextStart = clamp(sec, 0, Math.max(0, effectiveEnd - gap));
        onChangeBounds(nextStart, effectiveEnd);
      } else {
        const nextEnd = clamp(sec, Math.min(duration, safeStart + gap), duration);
        onChangeBounds(safeStart, nextEnd);
      }
    };

    const onMove = (moveEvent: PointerEvent) => updateFromClientX(moveEvent.clientX);
    const onUp = () => {
      setDragging(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleKeyDown = (which: 'start' | 'end') => (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    e.stopPropagation();
    const step = e.shiftKey ? 5 : 0.5;
    const delta = e.key === 'ArrowRight' ? step : -step;
    if (which === 'start') {
      const nextStart = clamp(Math.round((safeStart + delta) * 10) / 10, 0, Math.max(0, effectiveEnd - gap));
      onChangeBounds(nextStart, effectiveEnd);
    } else {
      const nextEnd = clamp(Math.round((effectiveEnd + delta) * 10) / 10, Math.min(duration, safeStart + gap), duration);
      onChangeBounds(safeStart, nextEnd);
    }
  };

  return (
    <div ref={layerRef} className="lt-timeline-layer" data-testid="looptube-timeline-markers">
      <div
        className="lt-timeline-region"
        style={{
          left: `${startPct}%`,
          width: `${Math.max(0, endPct - startPct)}%`,
        }}
      />
      {/* #13 — Enlarged hit-target via lt-timeline-handle-hitarea wrapper */}
      <div
        className="lt-timeline-handle-hitarea"
        style={{ left: `${startPct}%` }}
        onPointerDown={startDrag('start')}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          role="slider"
          tabIndex={0}
          aria-label="Loop start marker"
          aria-valuemin={0}
          aria-valuemax={Math.max(0, Math.round(effectiveEnd - gap))}
          aria-valuenow={Math.round(safeStart)}
          aria-valuetext={formatTime(safeStart, true)}
          className="lt-timeline-handle"
          title={`Loop start: ${formatTime(safeStart, true)}`}
          onKeyDown={handleKeyDown('start')}
        >
          ▼
          {dragging === 'start' && (
            <span className="lt-timeline-tooltip">{formatTime(safeStart, true)}</span>
          )}
        </div>
      </div>
      <div
        className="lt-timeline-handle-hitarea"
        style={{ left: `${endPct}%` }}
        onPointerDown={startDrag('end')}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          role="slider"
          tabIndex={0}
          aria-label="Loop end marker"
          aria-valuemin={Math.min(Math.round(duration), Math.round(safeStart + gap))}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(effectiveEnd)}
          aria-valuetext={formatTime(effectiveEnd, true)}
          className="lt-timeline-handle"
          title={`Loop end: ${formatTime(effectiveEnd, true)}`}
          onKeyDown={handleKeyDown('end')}
        >
          ▼
          {dragging === 'end' && (
            <span className="lt-timeline-tooltip">{formatTime(effectiveEnd, true)}</span>
          )}
        </div>
      </div>
    </div>
  );
};
