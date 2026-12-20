// ─── Loading Components ────────────────────────────────────────────────────
import React from 'react';
import { cn } from '../../utils/helpers';

/** Full-screen loading spinner for route transitions */
export function FullPageLoader({ message = 'Loading...' }: { message?: string }) {
  return (
    <div className="fixed inset-0 bg-black flex flex-col items-center justify-center z-50">
      <div className="relative mb-8 flex items-center justify-center">
        {/* Outer pulse */}
        <div className="absolute w-24 h-24 rounded-full border border-white/5 animate-[ping_1.8s_cubic-bezier(0,0,0.2,1)_infinite]" />
        
        {/* Middle rotating dashed ring */}
        <div className="w-16 h-16 rounded-full border border-dashed border-white/20 animate-[spin_8s_linear_infinite]" />
        
        {/* Inner rotating solid ring */}
        <div className="absolute w-12 h-12 rounded-full border border-t-white border-r-transparent border-b-white border-l-transparent animate-[spin_1.5s_linear_infinite]" />
        
        {/* Center blinking dot */}
        <div className="absolute w-2.5 h-2.5 rounded-full bg-white animate-pulse" />
      </div>
      <p className="text-zinc-450 text-xs font-bold tracking-[0.25em] uppercase">
        {message}
      </p>
    </div>
  );
}

/** Inline spinner for buttons and small areas */
export function Spinner({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={cn('animate-spin', className)}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
    >
      <circle
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="3"
        className="opacity-25"
      />
      <path
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
        fill="currentColor"
        className="opacity-75"
      />
    </svg>
  );
}

/** Skeleton card placeholder */
export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <div className="cyber-card p-4 space-y-3">
      <div className="skeleton h-5 w-3/4 rounded" />
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className={cn('skeleton h-4 rounded', i === lines - 1 ? 'w-1/2' : 'w-full')} />
      ))}
    </div>
  );
}

/** Skeleton for a row list item */
export function SkeletonRow() {
  return (
    <div className="flex items-center gap-3 p-4 cyber-card">
      <div className="skeleton w-12 h-12 rounded-xl flex-shrink-0" />
      <div className="flex-1 space-y-2">
        <div className="skeleton h-4 w-2/3 rounded" />
        <div className="skeleton h-3 w-1/2 rounded" />
      </div>
    </div>
  );
}
