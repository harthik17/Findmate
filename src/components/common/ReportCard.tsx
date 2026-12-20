// ─── Report Card Component ─────────────────────────────────────────────────
// Displays a single lost/found report with AI match badge.

import React from 'react';
import { MapPin, Clock, Tag, MessageCircle, Eye, Cpu } from 'lucide-react';
import { cn, timeAgo, CATEGORY_EMOJI, STATUS_CLASS, truncate, getConfidenceColor } from '../../utils/helpers';
import type { Report, AIMatchResult } from '../../types';
import { ReportImage } from './ReportImage';

interface ReportCardProps {
  report: Report;
  matchResult?: AIMatchResult;
  onView?: (report: Report) => void;
  onChat?: (report: Report) => void;
  compact?: boolean;
}

export function ReportCard({
  report,
  matchResult,
  onView,
  onChat,
  compact = false,
}: ReportCardProps) {
  const isHighMatch = matchResult && matchResult.isHighConfidence;

  return (
    <div
      className={cn(
        'cyber-card group cursor-pointer transition-all duration-300 animate-fade-in',
        isHighMatch && 'border-[#00E6FF]/40 shadow-neon-cyan'
      )}
      onClick={() => onView?.(report)}
      role="article"
      aria-label={`${report.type === 'lost' ? 'Lost' : 'Found'} item: ${report.title}`}
    >
      {/* AI Match Banner */}
      {matchResult && matchResult.isHighConfidence && (
        <div className="ai-match-banner mx-3 mt-3 p-3 rounded-xl">
          <div className="flex items-center gap-2">
            <Cpu size={14} className="text-[#00E6FF] animate-pulse" />
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#00E6FF]">
              AI Match Detected
            </span>
            <span className="ml-auto text-sm font-bold" style={{ color: getConfidenceColor(matchResult.confidenceScore) }}>
              {matchResult.confidenceScore}%
            </span>
          </div>
          {/* Confidence bar */}
          <div className="mt-2 h-1 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{
                width: `${matchResult.confidenceScore}%`,
                background: `linear-gradient(90deg, ${getConfidenceColor(matchResult.confidenceScore)}, #00E6FF)`,
              }}
            />
          </div>
        </div>
      )}

      <div className="p-4">
        {/* Header Row */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex-1 min-w-0">
            {/* Category & Type badges */}
            <div className="flex items-center gap-2 flex-wrap mb-1.5">
              <span className={cn(report.type === 'lost' ? 'badge-lost' : 'badge-found')}>
                {report.type === 'lost' ? '● Lost' : '◆ Found'}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                <span>{CATEGORY_EMOJI[report.category]}</span>
                {report.category}
              </span>
            </div>
            {/* Title */}
            <h3 className="font-semibold text-white text-sm leading-tight group-hover:text-[#00E6FF] transition-colors">
              {report.title}
            </h3>
          </div>

          {/* Status badge */}
          <span className={cn(STATUS_CLASS[report.status], 'text-[10px] flex-shrink-0')}>
            {report.status}
          </span>
        </div>

        {/* Image strip (if available) */}
        {!compact && report.imageUrls.length > 0 && (
          <div className="flex gap-2 mb-3 overflow-x-auto pb-1 scrollbar-hide">
            {report.imageUrls.slice(0, 3).map((url, idx) => (
              <ReportImage
                key={idx}
                src={url}
                alt={`${report.title} photo ${idx + 1}`}
                className="h-20 w-20 object-cover rounded-lg flex-shrink-0 border border-slate-700"
                fallbackIcon={<span className="text-2xl">{CATEGORY_EMOJI[report.category]}</span>}
                loading="lazy"
              />
            ))}
            {report.imageUrls.length > 3 && (
              <div className="h-20 w-20 flex-shrink-0 rounded-lg border border-slate-700 bg-slate-800 flex items-center justify-center text-xs text-slate-400">
                +{report.imageUrls.length - 3}
              </div>
            )}
          </div>
        )}

        {/* Description */}
        {!compact && (
          <p className="text-slate-400 text-xs leading-relaxed mb-3">
            {truncate(report.description, 100)}
          </p>
        )}

        {/* Metadata row */}
        <div className="flex items-center gap-3 text-[11px] text-slate-500 flex-wrap">
          <span className="flex items-center gap-1">
            <MapPin size={11} className="text-[#00E6FF]/60" />
            {truncate(report.location.addressName, 25)}
          </span>
          <span className="flex items-center gap-1">
            <Clock size={11} />
            {timeAgo(report.timestamp)}
          </span>
        </div>

        {/* Action buttons */}
        <div className="flex gap-2 mt-3 pt-3 border-t border-slate-800">
          <button
            className="flex-1 btn-ghost text-xs py-1.5"
            onClick={(e) => { e.stopPropagation(); onView?.(report); }}
            aria-label="View report details"
          >
            <Eye size={13} />
            View Details
          </button>
          {onChat && (
            <button
              className="flex-1 btn-secondary text-xs py-1.5"
              onClick={(e) => { e.stopPropagation(); onChat?.(report); }}
              aria-label="Chat with reporter"
            >
              <MessageCircle size={13} />
              Chat
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
