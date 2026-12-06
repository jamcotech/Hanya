import { useEffect, useState } from 'react';
import { FooterSection } from '../components/FooterSection';
import { HeroSlider } from '../components/HeroSlider';
import { fetchPublicFooter, fetchPublicHeroSlides } from '../services/api';
import type { FooterSettings, HeroSlide } from '../types/hero';

export function StorefrontPage() {
  const [slides, setSlides] = useState<HeroSlide[]>([]);
  const [footer, setFooter] = useState<FooterSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([fetchPublicHeroSlides(), fetchPublicFooter()])
      .then(([slidesData, footerData]) => {
        if (!cancelled) {
          setSlides(slidesData);
          setFooter(footerData);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load storefront.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="w-full overflow-hidden bg-neutral-950">
      <HeroSlider
        slides={slides}
        loading={loading}
        error={error}
        footerSlot={footer ? <FooterSection footer={footer} fullScreen /> : undefined}
      />
    </main>
  );
}
