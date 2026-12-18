'use client';

export interface GatewayIconProps {
  name: string;
  code: string;
  logoUrl?: string | null;
  accentColor?: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-8 w-8 rounded-lg text-[11px]',
  md: 'h-10 w-10 rounded-xl text-xs',
  lg: 'h-12 w-12 rounded-2xl text-sm',
};

export function GatewayIcon({
  name,
  code,
  logoUrl,
  accentColor = '#2563EB',
  size = 'md',
}: GatewayIconProps) {
  const dims = SIZE_CLASSES[size];
  const label = (name || code || 'GW').slice(0, 2).toUpperCase();

  if (logoUrl) {
    return (
      <div
        className={`${dims} shrink-0 overflow-hidden border border-slate-200 bg-white flex items-center justify-center p-1 shadow-2xs`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={logoUrl}
          alt={name || code}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`${dims} shrink-0 flex items-center justify-center font-black text-white shadow-2xs`}
      style={{ backgroundColor: accentColor }}
    >
      {label}
    </div>
  );
}

/**
 * Converts an uploaded PNG/JPG/WEBP/SVG file into a compact data URL
 * so icons save cleanly in PostgreSQL and survive container rebuilds.
 */
export async function fileToCompressedDataUrl(file: File, maxDim = 240): Promise<string> {
  if (file.type === 'image/svg+xml') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read SVG file'));
      reader.readAsDataURL(file);
    });
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}
