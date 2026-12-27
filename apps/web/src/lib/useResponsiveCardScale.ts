import { useEffect, useState } from 'react';

export type DeviceTier = 'phone' | 'tablet' | 'desktop';

export interface CardScale {
  device: DeviceTier;
  handW: number;
  handH: number;
  overlap: number;
  meldMaxW: number;
}

const clamp = (min: number, val: number, max: number) => Math.max(min, Math.min(max, val));

export function computeCardScale(width: number, height: number, isCoarse: boolean): CardScale {
  if (isCoarse && (height <= 500 || width < 768)) {
    const handW = clamp(44, Math.round(width * 0.062), 54);
    return {
      device: 'phone',
      handW,
      handH: Math.round(handW * 1.38),
      overlap: -Math.round(handW * 0.44),
      meldMaxW: height < 230 ? 52 : 56,
    };
  }

  if (isCoarse && width >= 768 && height > 500) {
    const handW = clamp(64, Math.round(width * 0.062), 76);
    return {
      device: 'tablet',
      handW,
      handH: Math.round(handW * 1.38),
      overlap: -Math.round(handW * 0.34),
      meldMaxW: 70,
    };
  }

  const handW = clamp(76, Math.round(width * 0.058), 94);
  return {
    device: 'desktop',
    handW,
    handH: Math.round(handW * 1.38),
    overlap: -Math.round(handW * 0.28),
    meldMaxW: 86,
  };
}

function readViewportScale(): CardScale {
  if (typeof window === 'undefined') {
    return computeCardScale(1280, 800, false);
  }
  const width = window.innerWidth;
  const height = window.innerHeight;
  const isCoarse =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
  return computeCardScale(width, height, isCoarse);
}

function applyScaleToDocument(scale: CardScale): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.device = scale.device;
  root.style.setProperty('--smart-card-w', `${scale.handW}px`);
  root.style.setProperty('--smart-card-h', `${scale.handH}px`);
  root.style.setProperty('--smart-card-overlap', `${scale.overlap}px`);
}

function isSameScale(a: CardScale, b: CardScale): boolean {
  return (
    a.device === b.device &&
    a.handW === b.handW &&
    a.handH === b.handH &&
    a.overlap === b.overlap &&
    a.meldMaxW === b.meldMaxW
  );
}

export function useResponsiveCardScale(): CardScale {
  const [scale, setScale] = useState<CardScale>(() => readViewportScale());

  useEffect(() => {
    applyScaleToDocument(scale);
  }, [scale]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let rafId = 0;

    const scheduleUpdate = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        const next = readViewportScale();
        applyScaleToDocument(next);
        setScale((prev) => (isSameScale(prev, next) ? prev : next));
      });
    };

    scheduleUpdate();

    window.addEventListener('resize', scheduleUpdate, { passive: true });
    window.addEventListener('orientationchange', scheduleUpdate, { passive: true });

    const pointerQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(pointer: coarse)')
        : null;
    pointerQuery?.addEventListener?.('change', scheduleUpdate);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('orientationchange', scheduleUpdate);
      pointerQuery?.removeEventListener?.('change', scheduleUpdate);
    };
  }, []);

  return scale;
}
