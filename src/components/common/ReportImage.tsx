import React, { useState, useEffect } from 'react';
import { ImageOff } from 'lucide-react';
import { cn } from '../../utils/helpers';

interface ReportImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackIcon?: React.ReactNode;
  fallbackLabel?: string;
  onClick?: () => void;
  loading?: 'lazy' | 'eager';
}

/**
 * Renders a report photo with a clean fallback if the URL is missing,
 * expired (e.g. legacy blob: URL), or fails to load.
 */
export function ReportImage({
  src,
  alt,
  className,
  fallbackIcon,
  fallbackLabel,
  onClick,
  loading,
}: ReportImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={cn(
          'flex flex-col items-center justify-center bg-slate-800/80 text-slate-400 select-none',
          className
        )}
        onClick={onClick}
        role="img"
        aria-label={alt}
      >
        {fallbackIcon ?? <ImageOff size={18} className="text-slate-500" />}
        {fallbackLabel && (
          <span className="text-[10px] text-slate-500 mt-1 px-2 text-center">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading={loading}
      onClick={onClick}
      onError={() => setFailed(true)}
    />
  );
}
