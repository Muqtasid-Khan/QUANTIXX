import React, { Suspense, useEffect, useRef, useState } from 'react';

interface LazyThreeSlotProps {
  children: React.ReactNode;
  heightClass?: string;
  label?: string;
  eager?: boolean;
}

/**
 * Defers loading and WebGL initialization of off-screen 3D components until
 * they scroll near the viewport, reducing initial landing load & mobile GPU memory.
 */
export const LazyThreeSlot: React.FC<LazyThreeSlotProps> = ({
  children,
  heightClass = 'h-[260px] sm:h-[320px]',
  label = 'Initializing interactive 3D viewport…',
  eager = false,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [shouldMount, setShouldMount] = useState(eager);

  useEffect(() => {
    if (shouldMount) return;
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldMount(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShouldMount(true);
          observer.disconnect();
        }
      },
      { rootMargin: '220px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [shouldMount]);

  const skeleton = (
    <div
      className={`w-full ${heightClass} rounded-xl border border-[#263C52]/80 bg-[#0A1320] flex flex-col items-center justify-center gap-2 px-4 text-center`}
    >
      <div className="h-6 w-6 rounded-full border-2 border-[#C5A66A]/35 border-t-[#C5A66A] animate-spin" />
      <span className="text-[11px] font-mono text-[#D8DEE5]/65">{label}</span>
    </div>
  );

  return (
    <div ref={hostRef} className="w-full min-w-0">
      {shouldMount ? <Suspense fallback={skeleton}>{children}</Suspense> : skeleton}
    </div>
  );
};
