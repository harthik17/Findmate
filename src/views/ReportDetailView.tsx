// ─── Report Detail View ────────────────────────────────────────────────────
// Full detail page for a single report: photos, map, AI matches, chat button.

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ChevronLeft, MapPin, Calendar, User, MessageCircle, Cpu,
  Share2, MoreVertical, CheckCircle, Trash2, AlertTriangle,
} from 'lucide-react';
import { reportsRepo } from '../services/firestoreRepo';
import { findTopMatches } from '../services/geminiService';
import { LocationDisplay } from '../components/maps/MapComponents';
import { FullPageLoader, SkeletonCard } from '../components/common/LoadingStates';
import { ConfirmModal } from '../components/common/Modal';
import { ReportCard } from '../components/common/ReportCard';
import { ReportImage } from '../components/common/ReportImage';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import type { Report } from '../types';
import {
  cn, timeAgo, formatDate, CATEGORY_EMOJI, STATUS_CLASS, getConfidenceColor,
} from '../utils/helpers';
import toast from 'react-hot-toast';

export default function ReportDetailView() {
  const { reportId } = useParams<{ reportId: string }>();
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  const { openChatWithUser } = useChat();

  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [aiMatches, setAiMatches] = useState<Array<{ report: Report; score: number }>>([]);
  const [matchLoading, setMatchLoading] = useState(false);
  const [selectedImage, setSelectedImage] = useState(0);
  const [deleteModal, setDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [resolving, setResolving] = useState(false);

  useEffect(() => {
    if (!reportId) return;
    reportsRepo.get(reportId).then((r) => {
      setReport(r);
      setLoading(false);
    });
  }, [reportId]);

  // Find AI matches
  useEffect(() => {
    if (!report || !report.embedding?.length) return;
    const oppositeType = report.type === 'lost' ? 'found' : 'lost';

    setMatchLoading(true);
    reportsRepo.listWithEmbeddings(oppositeType).then((candidates) => {
      const results = findTopMatches(report.embedding, candidates as unknown as Array<{ reportId: string; embedding: number[]; [key: string]: unknown }>, 5);
      const matchedReports = results
        .filter((r) => r.confidenceScore >= 50)
        .map(({ reportId: rId, confidenceScore }) => {
          const matchedReport = candidates.find((c) => c.reportId === rId);
          return matchedReport ? { report: matchedReport, score: confidenceScore } : null;
        })
        .filter(Boolean) as Array<{ report: Report; score: number }>;
      setAiMatches(matchedReports);
    }).finally(() => setMatchLoading(false));
  }, [report]);

  const handleChat = async () => {
    if (!report) return;
    try {
      const chatId = await openChatWithUser(report.reporterId);
      navigate(`/chats/${chatId}`);
    } catch {
      toast.error('Failed to open chat');
    }
  };

  const handleShare = () => {
    const url = window.location.href;
    if (navigator.share) {
      navigator.share({ title: report?.title, url });
    } else {
      navigator.clipboard.writeText(url);
      toast.success('Link copied!');
    }
  };

  const handleResolve = async () => {
    if (!report) return;
    setResolving(true);
    try {
      await reportsRepo.update(report.reportId, { status: 'Resolved' });
      setReport((r) => r ? { ...r, status: 'Resolved' } : r);
      toast.success('Report marked as resolved ✅');
    } catch {
      toast.error('Failed to update status');
    } finally {
      setResolving(false);
    }
  };

  const handleDelete = async () => {
    if (!report) return;
    setDeleting(true);
    try {
      await reportsRepo.delete(report.reportId);
      toast.success('Report deleted');
      navigate('/dashboard');
    } catch {
      toast.error('Failed to delete report');
    } finally {
      setDeleting(false);
      setDeleteModal(false);
    }
  };

  if (loading) return <FullPageLoader message="Loading report..." />;
  if (!report) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen text-center p-6">
        <AlertTriangle size={40} className="text-zinc-500 mb-4" />
        <h2 className="text-white font-bold text-xl mb-2">Report not found</h2>
        <button className="btn-primary mt-4" onClick={() => navigate('/dashboard')}>
          Back to Dashboard
        </button>
      </div>
    );
  }

  const isOwner = user?.uid === report.reporterId;
  const canModify = isOwner || isAdmin;

  return (
    <div className="max-w-2xl mx-auto p-4 lg:p-6 animate-fade-in">
      {/* Back button */}
      <div className="flex items-center gap-2 mb-4">
        <button className="btn-ghost p-2" onClick={() => navigate(-1)} aria-label="Go back">
          <ChevronLeft size={20} />
        </button>
        <span className="text-slate-400 text-sm">Report Detail</span>
        <div className="ml-auto flex gap-2">
          <button className="btn-ghost p-2" onClick={handleShare} aria-label="Share report">
            <Share2 size={18} />
          </button>
          {canModify && (
            <button
              className="btn-ghost p-2 text-zinc-500 hover:bg-zinc-950/20"
              onClick={() => setDeleteModal(true)}
              aria-label="Delete report"
            >
              <Trash2 size={18} />
            </button>
          )}
        </div>
      </div>

      {/* ── Photo gallery ─────────────────────────────────────────────── */}
      {report.imageUrls.length > 0 ? (
        <div className="mb-4">
          <div className="aspect-video rounded-2xl overflow-hidden border border-slate-700 mb-2">
            <ReportImage
              src={report.imageUrls[selectedImage]}
              alt={`${report.title} photo ${selectedImage + 1}`}
              className="w-full h-full object-cover"
              fallbackIcon={<span className="text-6xl">{CATEGORY_EMOJI[report.category]}</span>}
            />
          </div>
          {report.imageUrls.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {report.imageUrls.map((url, idx) => (
                <ReportImage
                  key={idx}
                  src={url}
                  alt={`Thumbnail ${idx + 1}`}
                  className={cn(
                    'h-14 w-14 object-cover rounded-lg flex-shrink-0 cursor-pointer transition-all',
                    selectedImage === idx
                      ? 'border-2 border-white'
                      : 'border border-zinc-800 opacity-60 hover:opacity-100'
                  )}
                  fallbackIcon={<span className="text-xl">{CATEGORY_EMOJI[report.category]}</span>}
                  onClick={() => setSelectedImage(idx)}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="aspect-video rounded-2xl border border-slate-700 bg-slate-800 flex items-center justify-center mb-4">
          <span className="text-6xl">{CATEGORY_EMOJI[report.category]}</span>
        </div>
      )}

      {/* ── Title & badges ──────────────────────────────────────────────── */}
      <div className="cyber-card p-5 mb-4">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex flex-wrap gap-2">
            <span className={report.type === 'lost' ? 'badge-lost' : 'badge-found'}>
              {report.type === 'lost' ? '● Lost' : '◆ Found'}
            </span>
            <span className="text-xs text-slate-400">{CATEGORY_EMOJI[report.category]} {report.category}</span>
            <span className={STATUS_CLASS[report.status]}>{report.status}</span>
          </div>
        </div>

        <h1 className="text-white font-black text-xl mb-2">{report.title}</h1>
        <p className="text-slate-400 text-sm leading-relaxed mb-4">{report.description}</p>

        {/* Metadata */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Calendar size={13} className="text-white/60" />
            Date: {report.dateString} · Posted {timeAgo(report.timestamp)}
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <MapPin size={13} className="text-white/60" />
            {report.location.addressName}
          </div>
          {report.reporterName && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <User size={13} className="text-white/60" />
              Reported by: {report.reporterName}
            </div>
          )}
        </div>
      </div>

      {/* ── Map ─────────────────────────────────────────────────────────── */}
      <div className="mb-4">
        <p className="cyber-label mb-2">
          {report.type === 'lost' ? 'Last Seen Location' : 'Found Location'}
        </p>
        <LocationDisplay location={report.location} type={report.type} height={180} />
      </div>

      {/* ── Action buttons ───────────────────────────────────────────────── */}
      <div className="flex gap-3 mb-6">
        {!isOwner && (
          <button
            id="report-chat-btn"
            className="flex-1 btn-primary h-12"
            onClick={handleChat}
          >
            <MessageCircle size={16} />
            Chat with Reporter
          </button>
        )}
        {canModify && report.status !== 'Resolved' && (
          <button
            id="report-resolve-btn"
            className="flex-1 btn-secondary h-12"
            onClick={handleResolve}
            disabled={resolving}
          >
            <CheckCircle size={16} />
            {resolving ? 'Marking...' : 'Mark Resolved'}
          </button>
        )}
      </div>

      {/* ── AI Matches ──────────────────────────────────────────────────── */}
      <div className="mb-4">
        <div className="flex items-center gap-2 mb-3">
          <Cpu size={16} className="text-white" />
          <p className="text-white font-bold text-sm">AI Suggested Matches</p>
          {matchLoading && <div className="w-3 h-3 rounded-full border border-t-white animate-spin" />}
        </div>

        {!matchLoading && aiMatches.length === 0 && (
          <div className="cyber-card p-4 text-center">
            <p className="text-slate-500 text-sm">No matches found yet. More reports may yield matches.</p>
          </div>
        )}

        <div className="space-y-3">
          {aiMatches.map(({ report: matchReport, score }) => (
            <div key={matchReport.reportId} className="space-y-1">
              {/* Score bar */}
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-zinc-505">Match confidence</span>
                <span className="font-bold text-white">{score}%</span>
              </div>
              <div className="h-1 bg-zinc-900 rounded-full overflow-hidden mb-2">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${score}%`,
                    background: 'linear-gradient(90deg, #27272a, #ffffff)',
                  }}
                />
              </div>
              <ReportCard
                report={matchReport}
                matchResult={{ report: matchReport, confidenceScore: score, isHighConfidence: score >= 75 }}
                onView={(r) => navigate(`/report/${r.reportId}`)}
                compact
              />
            </div>
          ))}
        </div>
      </div>

      {/* ── Delete Confirm ──────────────────────────────────────────────── */}
      <ConfirmModal
        isOpen={deleteModal}
        onClose={() => setDeleteModal(false)}
        onConfirm={handleDelete}
        title="Delete Report"
        message="Are you sure you want to delete this report? This action cannot be undone."
        confirmLabel="Delete"
        isDangerous
        loading={deleting}
      />
    </div>
  );
}
