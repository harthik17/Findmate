// ─── Report Form View ──────────────────────────────────────────────────────
// Multi-step form to submit a Lost or Found report.
// Steps: Type → Details → Location → Images → Review
// AI embedding generated client-side before saving.

import React, { useState, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft, ChevronRight, Upload, X, MapPin, Cpu,
  CheckCircle, Image as ImageIcon, Calendar, Tag, FileText, AlertTriangle,
} from 'lucide-react';
import { uploadToCloudinary } from '../services/cloudinary';
import { reportsRepo } from '../services/firestoreRepo';
import { generateReportEmbedding } from '../services/geminiService';
import { compressImages, fileToDataUrl, formatBytes } from '../utils/imageCompression';
import { LocationPicker } from '../components/maps/MapComponents';
import { Spinner } from '../components/common/LoadingStates';
import { useAuth } from '../context/AuthContext';
import type { ReportFormData, GeoPoint, ReportCategory } from '../types';
import { cn, REPORT_CATEGORIES, CATEGORY_EMOJI } from '../utils/helpers';
import toast from 'react-hot-toast';

type Step = 'type' | 'details' | 'location' | 'images' | 'review';
const STEPS: Step[] = ['type', 'details', 'location', 'images', 'review'];
const STEP_LABELS = ['Type', 'Details', 'Location', 'Photos', 'Review'];

const INITIAL_FORM: ReportFormData = {
  type: 'lost',
  category: 'Others',
  title: '',
  description: '',
  dateString: new Date().toISOString().split('T')[0],
  location: null,
  images: [],
};

export default function ReportFormView() {
  const { user, userProfile } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<Step>('type');
  const [form, setForm] = useState<ReportFormData>(INITIAL_FORM);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stepIndex = STEPS.indexOf(step);
  const progress = ((stepIndex + 1) / STEPS.length) * 100;

  const update = <K extends keyof ReportFormData>(key: K, value: ReportFormData[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: '' }));
  };

  // ─── Step Validation ──────────────────────────────────────────────────────

  const validateStep = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (step === 'details') {
      if (!form.title.trim()) newErrors.title = 'Title is required';
      else if (form.title.length < 3) newErrors.title = 'Title must be at least 3 characters';
      if (!form.description.trim()) newErrors.description = 'Description is required';
      else if (form.description.length < 10) newErrors.description = 'Please describe in at least 10 characters';
      if (!form.dateString) newErrors.dateString = 'Date is required';
    } else if (step === 'location') {
      if (!form.location) newErrors.location = 'Please select a location on the map';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const next = () => {
    if (!validateStep()) return;
    const nextIndex = stepIndex + 1;
    if (nextIndex < STEPS.length) setStep(STEPS[nextIndex]);
  };

  const back = () => {
    const prevIndex = stepIndex - 1;
    if (prevIndex >= 0) setStep(STEPS[prevIndex]);
    else navigate(-1);
  };

  // ─── Image Handling ─────────────────────────────────────────────────────

  const handleImageSelect = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (form.images.length + files.length > 5) {
      toast.error('Maximum 5 photos per report');
      return;
    }

    const fileArray = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (fileArray.length === 0) {
      toast.error('Please select valid image files');
      return;
    }
    const compressed = await compressImages(fileArray);

    const newFiles = compressed.map((r) => r.file);
    const previews = await Promise.all(newFiles.map(fileToDataUrl));

    setForm((f) => ({ ...f, images: [...f.images, ...newFiles].slice(0, 5) }));
    setErrors((e) => ({ ...e, images: '' }));
    setImagePreviews((prev) => [...prev, ...previews].slice(0, 5));

    const totalSaved = compressed.reduce((acc, r) => acc + (r.originalSize - r.compressedSize), 0);
    toast.success(`${newFiles.length} photo(s) added · ${formatBytes(totalSaved)} saved`);
  }, [form.images.length]);

  const removeImage = (idx: number) => {
    const newImages = form.images.filter((_, i) => i !== idx);
    const newPreviews = imagePreviews.filter((_, i) => i !== idx);
    update('images', newImages);
    setImagePreviews(newPreviews);
  };

  // ─── Submit ────────────────────────────────────────────────────────────

  const handleSubmit = async () => {
    if (!user || !form.location) return;
    setSubmitting(true);

    try {
      // 1. Upload images to Cloudinary
      setUploadProgress('Uploading photos...');
      const imageUrls: string[] = [];

      for (let i = 0; i < form.images.length; i++) {
        const file = form.images[i];
        setUploadProgress(`Uploading image ${i + 1} of ${form.images.length}...`);
        const imageUrl = await uploadToCloudinary(file);
        imageUrls.push(imageUrl);
      }
      setUploadProgress('Images uploaded successfully');

      // 2. Generate AI embedding (always falls back to local TF-IDF on failure)
      setUploadProgress('Generating AI embedding...');
      let embedding: number[] = [];
      try {
        embedding = await generateReportEmbedding(
          form.title,
          form.description,
          form.images[0] || null
        );
      } catch {
        embedding = [];
      }

      // 3. Save to Firestore
      setUploadProgress('Saving report...');
      let reportId: string;
      try {
        reportId = await reportsRepo.create({
          reporterId: user.uid,
          reporterName: userProfile?.name || '',
          reporterPhoto: userProfile?.profilePicUrl || '',
          type: form.type,
          category: form.category,
          title: form.title.trim(),
          description: form.description.trim(),
          dateString: form.dateString,
          location: form.location,
          imageUrls,
          status: form.type === 'lost' ? 'Lost' : 'Found',
          embedding,
        });
      } catch (firestoreErr) {
        const msg = firestoreErr instanceof Error ? firestoreErr.message : String(firestoreErr);
        throw new Error(`Failed to save report to Firestore: ${msg}. Check your Firestore security rules in Firebase Console.`);
      }

      toast.success('Report submitted successfully! 🎉');
      navigate(`/report/${reportId}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Submission failed';
      toast.error(msg);
    } finally {
      setSubmitting(false);
      setUploadProgress('');
    }
  };

  // ─── Step Renderers ────────────────────────────────────────────────────

  const renderType = () => (
    <div className="space-y-4 animate-fade-in">
      <p className="text-slate-400 text-sm">Are you reporting something you lost or found?</p>
      <div className="grid grid-cols-2 gap-4">
        {(['lost', 'found'] as const).map((t) => (
          <button
            key={t}
            id={`type-select-${t}`}
            className={cn(
              'p-6 rounded-xl border transition-all duration-200 text-center flex flex-col items-center gap-3',
              form.type === t
                ? t === 'lost'
                  ? 'border-zinc-500 bg-zinc-900/60'
                  : 'border-white bg-white text-black'
                : 'border-zinc-900 hover:border-zinc-800 bg-zinc-950'
            )}
            onClick={() => update('type', t)}
          >
            <span className="text-4xl">{t === 'lost' ? '😢' : '😊'}</span>
            <div>
              <p className={cn('font-black text-lg capitalize', 
                form.type === t
                  ? t === 'lost' ? 'text-white' : 'text-black'
                  : t === 'lost' ? 'text-zinc-400' : 'text-zinc-500'
              )}>
                {t === 'lost' ? 'Lost Item' : 'Found Item'}
              </p>
              <p className={cn('text-xs mt-0.5', 
                form.type === t
                  ? t === 'lost' ? 'text-zinc-400' : 'text-zinc-700'
                  : 'text-zinc-650'
              )}>
                {t === 'lost' ? 'I lost something' : 'I found something'}
              </p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );

  const renderDetails = () => (
    <div className="space-y-4 animate-fade-in">
      {/* Category */}
      <div>
        <label className="cyber-label" htmlFor="report-category">Category</label>
        <div className="grid grid-cols-4 gap-2">
          {REPORT_CATEGORIES.map((cat) => (
            <button
              key={cat}
              className={cn(
                'p-2 rounded-lg text-xs text-center flex flex-col items-center gap-1 transition-all border',
                form.category === cat
                  ? 'bg-white border-white text-black font-semibold'
                  : 'bg-zinc-950 border-zinc-900 text-zinc-400 hover:border-zinc-800 hover:bg-zinc-900'
              )}
              onClick={() => update('category', cat as ReportCategory)}
            >
              <span className="text-lg">{CATEGORY_EMOJI[cat]}</span>
              <span className="text-[10px] font-medium">{cat}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Title */}
      <div>
        <label className="cyber-label" htmlFor="report-title">Item Title *</label>
        <input
          id="report-title"
          type="text"
          className={cn('cyber-input', errors.title && 'border-red-500/50')}
          placeholder="e.g., Black iPhone 14 Pro"
          value={form.title}
          onChange={(e) => update('title', e.target.value)}
          maxLength={80}
        />
        {errors.title && <p className="text-[#FF0055] text-xs mt-1">{errors.title}</p>}
      </div>

      {/* Description */}
      <div>
        <label className="cyber-label" htmlFor="report-description">Description *</label>
        <textarea
          id="report-description"
          className={cn('cyber-input resize-none', errors.description && 'border-[#FF0055]/50')}
          placeholder="Describe the item — color, brand, special marks, serial number..."
          value={form.description}
          onChange={(e) => update('description', e.target.value)}
          rows={4}
          maxLength={500}
        />
        <div className="flex justify-between mt-1">
          {errors.description && <p className="text-[#FF0055] text-xs">{errors.description}</p>}
          <p className="text-slate-600 text-xs ml-auto">{form.description.length}/500</p>
        </div>
      </div>

      {/* Date */}
      <div>
        <label className="cyber-label" htmlFor="report-date">Date of Loss / Find *</label>
        <input
          id="report-date"
          type="date"
          className={cn('cyber-input', errors.dateString && 'border-[#FF0055]/50')}
          value={form.dateString}
          onChange={(e) => update('dateString', e.target.value)}
          max={new Date().toISOString().split('T')[0]}
        />
        {errors.dateString && <p className="text-[#FF0055] text-xs mt-1">{errors.dateString}</p>}
      </div>
    </div>
  );

  const renderLocation = () => (
    <div className="space-y-4 animate-fade-in">
      <p className="text-slate-400 text-sm">
        Tap on the map to mark where the item was {form.type === 'lost' ? 'last seen' : 'found'}.
      </p>
      <LocationPicker
        value={form.location}
        onChange={(loc: GeoPoint) => update('location', loc)}
        type={form.type}
      />
      {errors.location && (
        <p className="text-[#FF0055] text-xs flex items-center gap-1">
          <AlertTriangle size={12} />
          {errors.location}
        </p>
      )}
    </div>
  );

  const renderImages = () => (
    <div className="space-y-4 animate-fade-in">
      <p className="text-slate-400 text-sm">
        Add up to 5 photos. Images are automatically compressed to save space.
      </p>

      {/* Drop zone */}
      <div
        className={cn('dropzone', imagePreviews.length > 0 && 'border-zinc-800')}
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); handleImageSelect(e.dataTransfer.files); }}
      >
        <ImageIcon size={28} className="text-slate-600 mx-auto mb-2" />
        <p className="text-slate-400 text-sm font-medium">Tap to select or drag & drop</p>
        <p className="text-slate-600 text-xs mt-1">JPEG, PNG, WEBP · Max 5 photos</p>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => handleImageSelect(e.target.files)}
        />
      </div>

      {/* Preview grid */}
      {imagePreviews.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {imagePreviews.map((preview, idx) => (
            <div key={idx} className="relative rounded-xl overflow-hidden aspect-square">
              <img src={preview} alt={`Preview ${idx + 1}`} className="w-full h-full object-cover" />
              <button
                className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 flex items-center justify-center hover:bg-[#FF0055] transition-colors"
                onClick={() => removeImage(idx)}
                aria-label={`Remove photo ${idx + 1}`}
              >
                <X size={12} className="text-white" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderReview = () => (
    <div className="space-y-4 animate-fade-in">
      <div className="cyber-card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <span className={form.type === 'lost' ? 'badge-lost' : 'badge-found'}>
            {form.type === 'lost' ? '● Lost' : '◆ Found'}
          </span>
          <span className="text-slate-400 text-sm">{CATEGORY_EMOJI[form.category]} {form.category}</span>
        </div>
        <h3 className="text-white font-bold">{form.title}</h3>
        <p className="text-slate-400 text-sm leading-relaxed">{form.description}</p>
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Calendar size={12} />
          {form.dateString}
        </div>
        {form.location && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <MapPin size={12} className="text-white" />
            {form.location.addressName}
          </div>
        )}
        {imagePreviews.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {imagePreviews.map((p, i) => (
              <img key={i} src={p} alt={`Photo ${i+1}`} className="h-14 w-14 object-cover rounded-lg flex-shrink-0 border border-zinc-800" />
            ))}
          </div>
        )}
      </div>

      {/* AI notice */}
      <div className="ai-match-banner p-3 flex items-start gap-3">
        <Cpu size={16} className="text-white mt-0.5 flex-shrink-0" />
        <div>
          <p className="text-white text-xs font-bold">AI Embedding will be generated</p>
          <p className="text-zinc-500 text-xs mt-0.5">
            FindMate will create a semantic vector for this report to enable intelligent matching.
          </p>
        </div>
      </div>
    </div>
  );

  const stepContent: Record<Step, React.ReactNode> = {
    type: renderType(),
    details: renderDetails(),
    location: renderLocation(),
    images: renderImages(),
    review: renderReview(),
  };

  const isLastStep = step === 'review';

  return (
    <div className="p-4 lg:p-6 max-w-lg mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <button className="btn-ghost p-2" onClick={back} aria-label="Go back">
          <ChevronLeft size={20} />
        </button>
        <div className="flex-1">
          <h1 className="text-white font-bold text-lg">
            {form.type === 'lost' ? '😢 Report Lost Item' : '😊 Report Found Item'}
          </h1>
          <p className="text-slate-500 text-xs">Step {stepIndex + 1} of {STEPS.length} — {STEP_LABELS[stepIndex]}</p>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-1 bg-zinc-900 rounded-full mb-6 overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{
            width: `${progress}%`,
            background: 'linear-gradient(90deg, #ffffff, #27272a)',
          }}
        />
      </div>

      {/* Step breadcrumbs */}
      <div className="flex items-center gap-1 mb-6 overflow-x-auto pb-1">
        {STEPS.map((s, i) => (
          <React.Fragment key={s}>
            <div className={cn(
              'flex-shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide transition-all border',
              i === stepIndex
                ? 'bg-zinc-900 text-white border-zinc-800'
                : i < stepIndex
                  ? 'text-white border-transparent'
                  : 'text-zinc-600 border-transparent'
            )}>
              {i < stepIndex ? '✓' : STEP_LABELS[i]}
            </div>
            {i < STEPS.length - 1 && (
              <div className={cn('h-px w-4 flex-shrink-0', i < stepIndex ? 'bg-zinc-800' : 'bg-zinc-900')} />
            )}
          </React.Fragment>
        ))}
      </div>

      {/* Form card */}
      <div className="cyber-card p-5 mb-6">
        {stepContent[step]}
      </div>

      {/* Navigation */}
      <div className="flex gap-3">
        {stepIndex > 0 && (
          <button className="btn-secondary flex-1 h-12" onClick={back} disabled={submitting}>
            <ChevronLeft size={16} />
            Back
          </button>
        )}

        {isLastStep ? (
          <button
            id="report-submit-btn"
            className="btn-primary flex-1 h-12"
            onClick={handleSubmit}
            disabled={submitting}
          >
            {submitting ? (
              <>
                <Spinner size={16} />
                {uploadProgress || 'Submitting...'}
              </>
            ) : (
              <>
                <CheckCircle size={16} />
                Submit Report
              </>
            )}
          </button>
        ) : (
          <button
            id="report-next-btn"
            className="btn-primary flex-1 h-12"
            onClick={next}
          >
            Next Step
            <ChevronRight size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
