'use client';
import { useEffect, useState } from 'react';
import { API_URL } from '@/lib/api';

export interface SiteBranding {
  brandName: string;
  logoUrl: string;
}

export const DEFAULT_BRANDING: SiteBranding = {
  brandName: 'BijliPay',
  logoUrl: '/bijlipay-logo.svg',
};

const STORAGE_KEY = 'bp_site_branding_v1';
const BRANDING_EVENT = 'bp-branding-updated';

let cachedBranding: SiteBranding | null = null;
let fetchPromise: Promise<SiteBranding> | null = null;

export function broadcastBrandingUpdate(next: SiteBranding) {
  cachedBranding = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
    window.dispatchEvent(new CustomEvent(BRANDING_EVENT, { detail: next }));
  }
}

export function useSiteBranding(): SiteBranding {
  const [branding, setBranding] = useState<SiteBranding>(() => {
    if (cachedBranding) return cachedBranding;
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.logoUrl) return { ...DEFAULT_BRANDING, ...parsed };
        }
      } catch {}
    }
    return DEFAULT_BRANDING;
  });

  useEffect(() => {
    let active = true;
    const onUpdate = (e: Event) => {
      const detail = (e as CustomEvent<SiteBranding>).detail;
      if (active && detail) setBranding(detail);
    };
    window.addEventListener(BRANDING_EVENT, onUpdate);

    if (!fetchPromise) {
      fetchPromise = fetch(`${API_URL}/api/branding`)
        .then((r) => (r.ok ? r.json() : DEFAULT_BRANDING))
        .then((data) => {
          const merged: SiteBranding = {
            brandName: data?.brandName || DEFAULT_BRANDING.brandName,
            logoUrl: data?.logoUrl || DEFAULT_BRANDING.logoUrl,
          };
          cachedBranding = merged;
          try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
          } catch {}
          return merged;
        })
        .catch(() => DEFAULT_BRANDING);
    }

    fetchPromise.then((data) => {
      if (active) setBranding(data);
    });

    return () => {
      active = false;
      window.removeEventListener(BRANDING_EVENT, onUpdate);
    };
  }, []);

  return branding;
}

export function BrandLogo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const { logoUrl, brandName } = useSiteBranding();
  const dims =
    size === 'sm'
      ? 'h-8 w-8 rounded-xl'
      : size === 'lg'
        ? 'h-12 w-12 rounded-2xl'
        : 'h-10 w-10 rounded-2xl';

  return (
    <div
      className={`${dims} shrink-0 overflow-hidden bg-white border border-slate-200/80 shadow-xs flex items-center justify-center`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={logoUrl || '/bijlipay-logo.svg'}
        alt={brandName}
        className="h-full w-full object-contain"
      />
    </div>
  );
}
