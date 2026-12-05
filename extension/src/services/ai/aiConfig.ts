/*
 * Purpose: Centralizes supported AI provider constants, model ID sanitization/resolution, API key prefix detection, timeout-wrapped fetch, and model discovery for Groq/Gemini.
 * Main exports/functions: SupportedAiProvider, DEFAULT_AI_MODELS, sanitizeModelId, resolveAiModel, detectProviderFromApiKey, isModelDeprecationError, fetchWithTimeout, fetchAvailableModels.
 * Connections: Imported by aiService.ts, jobExtractorService.ts, SettingsView.tsx, and AiConfig.test.ts.
 * Assumptions/risks: Makes direct HTTPS requests to api.groq.com and generativelanguage.googleapis.com when user supplies a BYOK API key; Gemini API key is passed in URL query param (`?key=`) per Google REST API convention.
 */
export type SupportedAiProvider = 'groq' | 'gemini';

export const DEFAULT_AI_MODELS: Record<SupportedAiProvider, string> = {
  groq: 'llama-3.3-70b-versatile',
  gemini: 'gemini-2.5-flash',
};

const MODEL_ID_PATTERN = /^[a-zA-Z0-9._:/-]{1,120}$/;

/**
 * Validates and normalizes a user-configured model identifier so it cannot
 * inject path traversal or query parameters into provider URLs.
 */
export function sanitizeModelId(model?: string | null): string | null {
  if (!model) return null;
  const trimmed = model.trim().replace(/^models\//, '');
  if (!trimmed || trimmed.includes('..') || !MODEL_ID_PATTERN.test(trimmed)) {
    return null;
  }
  return trimmed;
}

/**
 * Resolves the effective model ID for a provider, falling back to the central default.
 */
export function resolveAiModel(provider: SupportedAiProvider, configuredModel?: string | null): string {
  return sanitizeModelId(configuredModel) ?? DEFAULT_AI_MODELS[provider];
}

/**
 * Detects the AI provider from well-known API key prefixes, or returns null when ambiguous.
 */
export function detectProviderFromApiKey(apiKey: string): SupportedAiProvider | null {
  const trimmed = (apiKey || '').trim();
  if (trimmed.startsWith('gsk_')) return 'groq';
  if (trimmed.startsWith('AIza')) return 'gemini';
  return null;
}

/**
 * Identifies HTTP/API errors indicating a retired, unknown, or deprecated model ID.
 */
export function isModelDeprecationError(status: number, message: string): boolean {
  if (status === 404) return true;
  const lower = (message || '').toLowerCase();
  return (
    lower.includes('model_not_found') ||
    lower.includes('model not found') ||
    lower.includes('is not found') ||
    lower.includes('deprecated') ||
    lower.includes('decommissioned') ||
    lower.includes('no longer available') ||
    lower.includes('not supported for generatecontent')
  );
}

export function buildModelDeprecationMessage(provider: SupportedAiProvider, model: string): string {
  const label = provider === 'groq' ? 'Groq' : 'Google Gemini';
  return `Model "${model}" is unavailable or deprecated on ${label}. Please select a newer model in Settings.`;
}

export interface FetchModelsResult {
  models: string[];
  error?: string;
}

/**
 * Wraps fetch with an AbortController timeout so stalled AI requests cannot hang indefinitely.
 */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 20000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function rankModelId(id: string, defaultModel: string): number {
  if (id === defaultModel) return 0;
  const lower = id.toLowerCase();
  if (lower.includes('flash') && !lower.includes('lite')) return 1;
  if (lower.includes('llama-3.3') || lower.includes('2.5')) return 2;
  if (lower.includes('pro') || lower.includes('versatile')) return 3;
  return 4;
}

/**
 * Fetches currently active text-generation models directly from the selected provider.
 */
export async function fetchAvailableModels(
  provider: SupportedAiProvider,
  apiKey: string
): Promise<FetchModelsResult> {
  const key = (apiKey || '').trim();
  if (!key) {
    return { models: [], error: 'Enter an API key first to load available models.' };
  }

  try {
    if (provider === 'groq') {
      const res = await fetchWithTimeout(
        'https://api.groq.com/openai/v1/models',
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${key}` },
        },
        15000
      );

      if (!res.ok) {
        return { models: [], error: `Groq rejected the request (HTTP ${res.status}). Check your API key.` };
      }

      const data = await res.json();
      const rawIds: string[] = Array.isArray(data?.data)
        ? data.data
            .map((m: { id?: string }) => (typeof m?.id === 'string' ? sanitizeModelId(m.id) : null))
            .filter((id: string | null): id is string => {
              if (!id) return false;
              const lower = id.toLowerCase();
              return !lower.includes('whisper') && !lower.includes('tts');
            })
        : [];

      const unique = Array.from(new Set(rawIds)).sort(
        (a, b) => rankModelId(a, DEFAULT_AI_MODELS.groq) - rankModelId(b, DEFAULT_AI_MODELS.groq) || a.localeCompare(b)
      );
      return { models: unique };
    }

    const res = await fetchWithTimeout(
      'https://generativelanguage.googleapis.com/v1beta/models',
      {
        method: 'GET',
        headers: { 'x-goog-api-key': key },
      },
      15000
    );

    if (!res.ok) {
      return { models: [], error: `Gemini rejected the request (HTTP ${res.status}). Check your API key.` };
    }

    const data = await res.json();
    const rawIds: string[] = Array.isArray(data?.models)
      ? data.models
          .filter(
            (m: { supportedGenerationMethods?: string[] }) =>
              Array.isArray(m?.supportedGenerationMethods) &&
              m.supportedGenerationMethods.includes('generateContent')
          )
          .map((m: { name?: string }) => (typeof m?.name === 'string' ? sanitizeModelId(m.name) : null))
          .filter((id: string | null): id is string => Boolean(id))
      : [];

    const unique = Array.from(new Set(rawIds)).sort(
      (a, b) => rankModelId(a, DEFAULT_AI_MODELS.gemini) - rankModelId(b, DEFAULT_AI_MODELS.gemini) || a.localeCompare(b)
    );
    return { models: unique };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Network error while fetching models.';
    return { models: [], error: msg };
  }
}
