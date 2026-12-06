import { ChevronDown, ChevronUp } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { HeroSlide } from '../types/hero';
import { HeroSlideView } from './HeroSlideView';

interface HeroSliderProps {
  slides: HeroSlide[];
  loading: boolean;
  error: string | null;
  footerSlot?: ReactNode;
}

const TRANSITION_MS = 1100;
const TRANSITION_LOCK_MS = 1160;
const WHEEL_THRESHOLD = 12;
const SWIPE_THRESHOLD = 36;

export function HeroSlider({
  slides,
  loading,
  error,
  footerSlot,
}: HeroSliderProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [prevIndex, setPrevIndex] = useState<number | null>(null);
  const [phase, setPhase] = useState<'idle' | 'prepare' | 'animating'>('idle');

  const stageRef = useRef<HTMLDivElement | null>(null);
  const footerContainerRef = useRef<HTMLDivElement | null>(null);
  const activeIndexRef = useRef(0);
  const isLockedRef = useRef(false);
  const lockTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);

  const touchStartYRef = useRef<number | null>(null);
  const touchHandledRef = useRef(false);

  const hasFooter = Boolean(footerSlot);
  const maxIndex = hasFooter ? slides.length : Math.max(0, slides.length - 1);
  const isOnFooter = hasFooter && activeIndex === slides.length;

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    if (slides.length > 0 && activeIndex > maxIndex) {
      setActiveIndex(maxIndex);
      setPrevIndex(null);
      setPhase('idle');
    }
  }, [slides.length, activeIndex, maxIndex]);

  useEffect(() => {
    if (phase !== 'prepare') return;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setPhase('animating');
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [phase]);

  useEffect(() => {
    return () => {
      if (lockTimerRef.current !== null) window.clearTimeout(lockTimerRef.current);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    };
  }, []);

  const goToIndex = useCallback(
    (nextIndex: number) => {
      if (slides.length === 0) return;
      const clamped = Math.max(0, Math.min(nextIndex, maxIndex));
      const from = activeIndexRef.current;
      if (clamped === from) return;

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (prefersReducedMotion) {
        setPrevIndex(null);
        setPhase('idle');
        setActiveIndex(clamped);
        return;
      }

      isLockedRef.current = true;
      if (lockTimerRef.current !== null) window.clearTimeout(lockTimerRef.current);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);

      setPrevIndex(from);
      setActiveIndex(clamped);
      setPhase('prepare');

      settleTimerRef.current = window.setTimeout(() => {
        setPrevIndex(null);
        setPhase('idle');
        settleTimerRef.current = null;
      }, TRANSITION_MS + 40);

      lockTimerRef.current = window.setTimeout(() => {
        isLockedRef.current = false;
        lockTimerRef.current = null;
      }, TRANSITION_LOCK_MS);
    },
    [slides.length, maxIndex]
  );

  // Controlled desktop wheel / trackpad one-scroll-one-slide navigation
  useEffect(() => {
    if (slides.length === 0) return;

    const handleWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) < WHEEL_THRESHOLD || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        return;
      }

      const current = activeIndexRef.current;
      const goingDown = e.deltaY > 0;
      const goingUp = e.deltaY < 0;

      if (hasFooter && current === slides.length) {
        const footerEl = footerContainerRef.current?.firstElementChild as HTMLElement | null;
        if (footerEl && footerEl.scrollHeight > footerEl.clientHeight + 2) {
          if (goingDown) return;
          if (goingUp && footerEl.scrollTop > 2) return;
        }
        if (goingDown) return;
      }

      if (goingUp && current <= 0) return;
      if (goingDown && current >= maxIndex) return;

      e.preventDefault();

      if (isLockedRef.current) return;

      if (goingDown) {
        goToIndex(current + 1);
      } else if (goingUp) {
        goToIndex(current - 1);
      }
    };

    window.addEventListener('wheel', handleWheel, { passive: false });
    return () => window.removeEventListener('wheel', handleWheel);
  }, [slides.length, hasFooter, maxIndex, goToIndex]);

  // Controlled mobile touch one-swipe-one-slide navigation
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || slides.length === 0) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      touchStartYRef.current = e.touches[0].clientY;
      touchHandledRef.current = false;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (
        touchStartYRef.current === null ||
        touchHandledRef.current ||
        e.touches.length !== 1
      ) {
        return;
      }

      const deltaY = touchStartYRef.current - e.touches[0].clientY;
      const current = activeIndexRef.current;

      if (hasFooter && current === slides.length) {
        const footerEl = footerContainerRef.current?.firstElementChild as HTMLElement | null;
        if (footerEl && footerEl.scrollHeight > footerEl.clientHeight + 2) {
          if (deltaY > 0) return;
          if (deltaY < 0 && footerEl.scrollTop > 2) return;
        }
        if (deltaY > 0) return;
      }

      if (deltaY < 0 && current <= 0) return;
      if (deltaY > 0 && current >= maxIndex) return;

      e.preventDefault();

      if (isLockedRef.current) return;

      if (deltaY >= SWIPE_THRESHOLD) {
        touchHandledRef.current = true;
        goToIndex(current + 1);
      } else if (deltaY <= -SWIPE_THRESHOLD) {
        touchHandledRef.current = true;
        goToIndex(current - 1);
      }
    };

    const handleTouchEnd = () => {
      touchStartYRef.current = null;
      touchHandledRef.current = false;
    };

    stage.addEventListener('touchstart', handleTouchStart, { passive: true });
    stage.addEventListener('touchmove', handleTouchMove, { passive: false });
    stage.addEventListener('touchend', handleTouchEnd, { passive: true });

    return () => {
      stage.removeEventListener('touchstart', handleTouchStart);
      stage.removeEventListener('touchmove', handleTouchMove);
      stage.removeEventListener('touchend', handleTouchEnd);
    };
  }, [slides.length, hasFooter, maxIndex, goToIndex]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (slides.length === 0) return;
      const current = activeIndexRef.current;
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        if (current < maxIndex) {
          e.preventDefault();
          if (!isLockedRef.current) goToIndex(current + 1);
        }
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        if (current > 0) {
          e.preventDefault();
          if (!isLockedRef.current) goToIndex(current - 1);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [slides.length, maxIndex, goToIndex]);

  const getPanelStyle = (idx: number): CSSProperties => {
    const coverTransition = `transform ${TRANSITION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;

    if (phase === 'idle' || prevIndex === null) {
      if (idx === activeIndex) {
        return {
          zIndex: 20,
          transform: 'translate3d(0, 0, 0)',
          transition: 'none',
          visibility: 'visible',
          pointerEvents: 'auto',
        };
      }
      return {
        zIndex: 0,
        transform: 'translate3d(0, 0, 0)',
        transition: 'none',
        visibility: 'hidden',
        pointerEvents: 'none',
      };
    }

    const movingForward = activeIndex > prevIndex;

    if (movingForward) {
      // Outgoing slide stays completely stationary underneath
      if (idx === prevIndex) {
        return {
          zIndex: 10,
          transform: 'translate3d(0, 0, 0)',
          transition: 'none',
          visibility: 'visible',
          pointerEvents: 'none',
        };
      }
      // Incoming slide enters from bottom (100% -> 0%) and covers outgoing slide
      if (idx === activeIndex) {
        return {
          zIndex: 20,
          transform: phase === 'prepare' ? 'translate3d(0, 100%, 0)' : 'translate3d(0, 0, 0)',
          transition: phase === 'prepare' ? 'none' : coverTransition,
          visibility: 'visible',
          pointerEvents: 'auto',
        };
      }
    } else {
      // Reverse transition: target previous slide sits stationary underneath
      if (idx === activeIndex) {
        return {
          zIndex: 10,
          transform: 'translate3d(0, 0, 0)',
          transition: 'none',
          visibility: 'visible',
          pointerEvents: 'auto',
        };
      }
      // Current slide slides downward (0% -> 100%) to uncover previous slide
      if (idx === prevIndex) {
        return {
          zIndex: 20,
          transform: phase === 'prepare' ? 'translate3d(0, 0, 0)' : 'translate3d(0, 100%, 0)',
          transition: phase === 'prepare' ? 'none' : coverTransition,
          visibility: 'visible',
          pointerEvents: 'none',
        };
      }
    }

    return {
      zIndex: 0,
      transform: 'translate3d(0, 0, 0)',
      transition: 'none',
      visibility: 'hidden',
      pointerEvents: 'none',
    };
  };

  if (loading) {
    return (
      <section className="flex h-[100svh] w-full items-center justify-center bg-neutral-950 text-white">
        <div className="flex flex-col items-center gap-4">
          <div className="h-8 w-8 animate-spin rounded-full border border-white/20 border-t-white" />
          <p className="text-xs uppercase tracking-[0.3em] text-white/60">
            Hania Clothing Co.
          </p>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="flex h-[100svh] w-full items-center justify-center bg-neutral-950 px-6 text-center text-white">
        <div className="max-w-md space-y-3">
          <p className="text-xs uppercase tracking-[0.25em] text-white/50">Hania Clothing Co.</p>
          <p className="font-editorial text-2xl">Unable to load showcase</p>
          <p className="text-sm text-white/60">{error}</p>
        </div>
      </section>
    );
  }

  if (slides.length === 0) {
    return (
      <div className="w-full bg-neutral-950">
        <section className="flex h-[100svh] w-full items-center justify-center bg-neutral-950 px-6 text-center text-white">
          <div className="max-w-md space-y-3">
            <p className="text-xs uppercase tracking-[0.3em] text-white/50">Hania Clothing Co.</p>
            <h1 className="font-editorial text-3xl sm:text-4xl font-normal">
              New Season Arriving Soon
            </h1>
            <p className="text-sm text-white/60">
              No active hero slides are currently published.
            </p>
          </div>
        </section>
        {footerSlot}
      </div>
    );
  }

  const clampedDisplayIndex = Math.min(activeIndex, slides.length - 1);
  const formattedCurrent = String(clampedDisplayIndex + 1).padStart(2, '0');
  const formattedTotal = String(slides.length).padStart(2, '0');

  return (
    <div ref={stageRef} className="hero-stage bg-neutral-950">
      {/* Minimalist Floating Luxury Brand Header */}
      <header
        className={`pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between px-6 py-5 sm:px-10 md:px-14 lg:px-20 transition-opacity duration-500 ${
          isOnFooter ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <a
          href="/"
          className="pointer-events-auto font-editorial text-lg sm:text-xl tracking-[0.26em] text-white uppercase drop-shadow-sm"
        >
          Hania Clothing Co.
        </a>
        <div className="text-[11px] font-medium tracking-[0.25em] text-white/85 tabular-nums">
          {formattedCurrent} <span className="text-white/40">/</span> {formattedTotal}
        </div>
      </header>

      {/* Fixed-Background Layered Cover Reveal Stage */}
      <div aria-label="Featured Collections Hero Slider" className="relative h-full w-full">
        {slides.map((slide, idx) => (
          <section
            key={slide.id}
            data-slide-index={idx}
            aria-roledescription="slide"
            aria-label={`${idx + 1} of ${slides.length}: ${slide.title}`}
            style={getPanelStyle(idx)}
            className="hero-layer-panel"
          >
            <HeroSlideView
              slide={slide}
              isActive={idx === activeIndex || idx === prevIndex}
              isFirst={idx === 0}
            />
          </section>
        ))}

        {footerSlot && (
          <div
            ref={footerContainerRef}
            style={getPanelStyle(slides.length)}
            className="hero-layer-panel"
          >
            {footerSlot}
          </div>
        )}
      </div>

      {/* Vertical Dot Progress Indicator & Prev/Next Controls (hidden on Footer) */}
      {slides.length > 1 && (
        <nav
          aria-label="Hero slide navigation"
          className={`fixed right-3 sm:right-6 md:right-8 top-1/2 z-30 flex -translate-y-1/2 flex-col items-center gap-3 transition-opacity duration-500 ${
            isOnFooter ? 'pointer-events-none opacity-0' : 'opacity-100'
          }`}
        >
          <button
            type="button"
            onClick={() => goToIndex(activeIndex - 1)}
            disabled={activeIndex === 0}
            aria-label="Previous slide"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/25 text-white/80 backdrop-blur-xs transition hover:border-white/60 hover:text-white disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
          >
            <ChevronUp className="h-4 w-4" />
          </button>

          <div className="flex flex-col items-center gap-2.5 py-1">
            {slides.map((slide, idx) => {
              const isCurrent = idx === activeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => goToIndex(idx)}
                  aria-label={`Go to slide ${idx + 1}: ${slide.title}`}
                  aria-current={isCurrent ? 'true' : undefined}
                  className="group flex h-4 w-4 items-center justify-center cursor-pointer"
                >
                  <span
                    className={`block rounded-full transition-all duration-300 ${
                      isCurrent
                        ? 'h-5 w-1.5 bg-white shadow-[0_0_8px_rgba(255,255,255,0.65)]'
                        : 'h-1.5 w-1.5 bg-white/45 group-hover:bg-white/85'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => goToIndex(activeIndex + 1)}
            disabled={activeIndex >= maxIndex}
            aria-label="Next slide"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/25 text-white/80 backdrop-blur-xs transition hover:border-white/60 hover:text-white disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
        </nav>
      )}
    </div>
  );
}
