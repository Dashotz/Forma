import { RotateCcw } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

interface PinchZoomViewportProps {
  children: ReactNode;
  className?: string;
}

export function PinchZoomViewport({ children, className = "" }: PinchZoomViewportProps) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const pointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStart = useRef<{ dist: number; scale: number } | null>(null);
  const panStart = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const lastTap = useRef<number>(0);

  const reset = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };

  const clampScale = (s: number) => Math.max(1, Math.min(4, Math.round(s * 100) / 100));

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values());
      pinchStart.current = {
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        scale,
      };
      panStart.current = null;
    } else if (pointers.current.size === 1) {
      const now = Date.now();
      if (now - lastTap.current < 280) {
        if (scale > 1.05) {
          reset();
        } else {
          setScale(2);
        }
        lastTap.current = 0;
        return;
      }
      lastTap.current = now;
      if (scale > 1.02) {
        panStart.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
      }
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.current.size === 2 && pinchStart.current) {
      const [a, b] = Array.from(pointers.current.values());
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const next = clampScale(pinchStart.current.scale * (dist / pinchStart.current.dist));
      setScale(next);
      if (next <= 1.02) setOffset({ x: 0, y: 0 });
    } else if (pointers.current.size === 1 && panStart.current && scale > 1.02) {
      setOffset({
        x: panStart.current.ox + (e.clientX - panStart.current.x),
        y: panStart.current.oy + (e.clientY - panStart.current.y),
      });
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinchStart.current = null;
    if (pointers.current.size === 0) panStart.current = null;
  };

  return (
    <div
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onWheel={(e) => {
        if (!e.ctrlKey) return;
        e.preventDefault();
        const next = clampScale(scale + (e.deltaY < 0 ? 0.2 : -0.2));
        setScale(next);
        if (next <= 1.02) setOffset({ x: 0, y: 0 });
      }}
      className={`relative flex items-center justify-center overflow-hidden touch-none select-none ${className}`}
    >
      <div
        style={{
          transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
          willChange: "transform",
        }}
        className="flex items-center justify-center transition-transform duration-75 ease-out"
      >
        {children}
      </div>

      {scale > 1.05 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            reset();
          }}
          className="absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white shadow backdrop-blur-sm"
        >
          <span>{scale.toFixed(1)}×</span>
          <RotateCcw className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

