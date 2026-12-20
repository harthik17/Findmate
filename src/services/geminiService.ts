// ─── Gemini AI Engine (Browser-Side) ──────────────────────────────────────
// Uses @google/generative-ai directly from the browser to:
//   1. Generate a feature summary via gemini-1.5-flash (with local TF-IDF fallback)
//   2. Convert to a float[] vector (real API or local word-frequency vector)
//   3. Calculate cosine similarity client-side to find matches
//
// Works in two modes:
//   - REAL MODE: Valid VITE_GEMINI_API_KEY → uses Gemini API for semantic embeddings
//   - FALLBACK MODE: No/invalid key → uses local TF-IDF word-frequency similarity

import {
  GoogleGenerativeAI,
  GenerativeModel,
  Part,
  HarmCategory,
  HarmBlockThreshold,
} from '@google/generative-ai';

const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY || '';
const FLASH_MODEL = 'gemini-1.5-flash';
const EMBEDDING_MODEL = 'text-embedding-004';
export const EMBEDDING_DIM = 768; // text-embedding-004 native dimensions

// ─── API availability check ──────────────────────────────────────────────────

let _geminiAvailable: boolean | null = null;

export function isGeminiKeyConfigured(): boolean {
  // Google AI Studio keys can start with 'AIza' (old format) or 'AQ.' (new format)
  return (
    (GEMINI_API_KEY.startsWith('AIza') && GEMINI_API_KEY.length > 30) ||
    (GEMINI_API_KEY.startsWith('AQ.') && GEMINI_API_KEY.length > 20)
  );
}

export async function checkGeminiAvailable(): Promise<boolean> {
  if (_geminiAvailable !== null) return _geminiAvailable;
  if (!isGeminiKeyConfigured()) {
    _geminiAvailable = false;
    return false;
  }
  try {
    const ai = new GoogleGenerativeAI(GEMINI_API_KEY);
    const model = ai.getGenerativeModel({ model: FLASH_MODEL });
    // Use a 5-second timeout so a bad key doesn't block report submission
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Gemini API timeout')), 5000)
    );
    const result = await Promise.race([model.generateContent('ping'), timeoutPromise]);
    _geminiAvailable = !!(result as Awaited<ReturnType<typeof model.generateContent>>).response.text();
  } catch {
    _geminiAvailable = false;
  }
  return _geminiAvailable;
}

// ─── Gemini API helpers ───────────────────────────────────────────────────────

let genAI: GoogleGenerativeAI | null = null;

function getGenAI(): GoogleGenerativeAI {
  if (!genAI) genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
  return genAI;
}

function getFlashModel(): GenerativeModel {
  return getGenAI().getGenerativeModel({
    model: FLASH_MODEL,
    safetySettings: [
      { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
      { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
    ],
  });
}

async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ─── Local TF-IDF Similarity (works with zero API calls) ─────────────────────

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
  'of', 'with', 'it', 'is', 'was', 'my', 'i', 'me', 'its', 'this',
  'that', 'are', 'be', 'been', 'has', 'have', 'had', 'do', 'did',
  'near', 'around', 'found', 'lost', 'item', 'please', 'also', 'very',
]);

/**
 * Tokenize text into meaningful words (lowercase, no stop words, min length 3)
 */
function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
}

/**
 * Compute term frequency map from tokens
 */
function termFrequency(tokens: string[]): Map<string, number> {
  const freq = new Map<string, number>();
  for (const token of tokens) {
    freq.set(token, (freq.get(token) || 0) + 1);
  }
  return freq;
}

/**
 * Build a local pseudo-embedding (dense float vector) from text using TF-IDF-inspired
 * hashing trick. Consistent: same text → same vector. Dim = EMBEDDING_DIM.
 *
 * This produces a vector that can be compared via cosine similarity with meaningful results
 * for text with overlapping vocabulary (which is exactly the lost/found use case).
 */
export function localTextEmbedding(title: string, description: string): number[] {
  const text = `${title} ${title} ${description}`; // weight title double
  const tokens = tokenize(text);
  const freq = termFrequency(tokens);

  const vector = new Float32Array(EMBEDDING_DIM);

  for (const [term, count] of freq.entries()) {
    // Hash the term string into multiple bucket indices (hash trick for sparse → dense)
    for (let seed = 0; seed < 4; seed++) {
      let hash = seed * 2654435761;
      for (let c = 0; c < term.length; c++) {
        hash = Math.imul(hash ^ term.charCodeAt(c), 2246822519) >>> 0;
      }
      const idx = hash % EMBEDDING_DIM;
      // Sign determined by a different hash to reduce collision bias
      const sign = (Math.imul(hash, 1664525) & 1) ? 1 : -1;
      vector[idx] += sign * (1 + Math.log(count));
    }
  }

  return Array.from(vector);
}

// ─── Feature Summary (Gemini or local) ───────────────────────────────────────

/**
 * Generates a rich feature-summary text for embedding using Gemini Flash.
 * Falls back to a structured local template if Gemini is unavailable.
 */
export async function generateFeatureSummary(
  title: string,
  description: string,
  imageFile?: File | null
): Promise<string> {
  const available = await checkGeminiAvailable();

  if (available) {
    try {
      const model = getFlashModel();
      const textPrompt = `You are an AI assistant helping match lost and found items.
Analyze the following item and produce a concise, factual 100-150 word feature summary that captures:
- Physical attributes (color, size, material, brand, model)
- Distinguishing marks, damage, or unique identifiers
- Category and sub-type of the item
- Any relevant contextual details
- Visual OCR Text: Perform OCR to transcribe and include all visible text, names, numbers, brand labels, serial numbers, license details, or other writing. This is crucial for matching text-bearing items like ID cards, documents, electronics, and keys.

Item Title: "${title}"
Item Description: "${description}"

${imageFile ? 'An image of the item is also provided. Perform visual OCR on any text in the image and include it along with other visual details.' : ''}

Respond ONLY with the feature summary text, no preamble or labels.`;

      const parts: Part[] = [{ text: textPrompt }];

      if (imageFile) {
        const base64 = await fileToBase64(imageFile);
        parts.push({
          inlineData: {
            mimeType: imageFile.type as 'image/jpeg' | 'image/png' | 'image/webp',
            data: base64,
          },
        });
      }

      const result = await model.generateContent(parts);
      return result.response.text().trim();
    } catch (err) {
      console.warn('[Gemini] Feature summary failed, using local fallback:', err);
    }
  }

  // Local fallback: structured text summary
  return `${title}. ${description}`.trim();
}

/**
 * Converts a feature summary text into a float[] embedding vector.
 * Uses Gemini text-embedding-004 if available, otherwise local TF-IDF embedding.
 */
export async function generateEmbedding(
  summaryText: string,
  originalTitle = '',
  originalDescription = ''
): Promise<number[]> {
  const available = await checkGeminiAvailable();

  if (available) {
    try {
      const embeddingModel = getGenAI().getGenerativeModel({ model: EMBEDDING_MODEL });
      const result = await embeddingModel.embedContent(summaryText);
      return result.embedding.values;
    } catch (err) {
      console.warn('[Gemini] Embedding failed, using local fallback:', err);
    }
  }

  // Local TF-IDF based embedding
  return localTextEmbedding(
    originalTitle || summaryText.slice(0, 60),
    originalDescription || summaryText
  );
}

/**
 * One-shot function: given item data, returns its embedding vector.
 * Used when creating/updating a report.
 */
export async function generateReportEmbedding(
  title: string,
  description: string,
  imageFile?: File | null
): Promise<number[]> {
  const available = await checkGeminiAvailable();

  if (available) {
    try {
      const summary = await generateFeatureSummary(title, description, imageFile);
      const embedding = await generateEmbedding(summary, title, description);
      return embedding;
    } catch (err) {
      console.warn('[Gemini] Report embedding failed, falling back to local:', err);
    }
  }

  // Local fallback — works without any API key
  return localTextEmbedding(title, description);
}

// ─── Cosine Similarity ────────────────────────────────────────────────────────

/**
 * Computes the cosine similarity between two float arrays.
 * @returns Value in range [-1, 1]. 1 = identical, 0 = orthogonal.
 */
export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (vecA.length !== vecB.length || vecA.length === 0) return 0;

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }

  const magnitude = Math.sqrt(normA) * Math.sqrt(normB);
  if (magnitude === 0) return 0;

  return dotProduct / magnitude;
}

/**
 * Convert raw cosine similarity (-1 to 1) to a 0-100 confidence score.
 */
export function similarityToScore(similarity: number): number {
  return Math.round(((similarity + 1) / 2) * 100);
}

export const AI_MATCH_THRESHOLD = 65; // Lowered from 75 for local TF-IDF vectors

/**
 * ─── BATCH MATCH FINDER ──────────────────────────────────────────────────
 * Given a target report's embedding and a list of candidate reports,
 * returns all matches sorted by confidence score descending.
 *
 * Runs entirely in the browser — zero Firestore writes.
 */
export function findTopMatches(
  targetEmbedding: number[],
  candidates: Array<{ reportId: string; embedding: number[]; [key: string]: unknown }>,
  topN = 10
): Array<{ reportId: string; confidenceScore: number; isHighConfidence: boolean }> {
  return candidates
    .map((candidate) => {
      const similarity = cosineSimilarity(targetEmbedding, candidate.embedding);
      const confidenceScore = similarityToScore(similarity);
      return {
        reportId: candidate.reportId,
        confidenceScore,
        isHighConfidence: confidenceScore >= AI_MATCH_THRESHOLD,
      };
    })
    .sort((a, b) => b.confidenceScore - a.confidenceScore)
    .slice(0, topN);
}
