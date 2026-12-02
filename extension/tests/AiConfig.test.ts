import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  DEFAULT_AI_MODELS,
  detectProviderFromApiKey,
  fetchAvailableModels,
  isModelDeprecationError,
  resolveAiModel,
  sanitizeModelId,
} from '../src/services/ai/aiConfig';
import { JobExtractorService } from '../src/services/savedJob/jobExtractorService';
import { chromeStorageClient } from '../src/services/storage/chromeStorage';

describe('aiConfig & Model Deprecation Resilience', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('sanitizeModelId & resolveAiModel', () => {
    it('strips models/ prefix and accepts valid model IDs', () => {
      expect(sanitizeModelId('  models/gemini-2.5-flash  ')).toBe('gemini-2.5-flash');
      expect(sanitizeModelId('llama-3.3-70b-versatile')).toBe('llama-3.3-70b-versatile');
      expect(sanitizeModelId('meta-llama/llama-4-scout-17b-16e-instruct')).toBe(
        'meta-llama/llama-4-scout-17b-16e-instruct'
      );
    });

    it('rejects path traversal, query injection, or empty strings', () => {
      expect(sanitizeModelId('')).toBeNull();
      expect(sanitizeModelId('../secret')).toBeNull();
      expect(sanitizeModelId('gemini-2.5-flash?key=123')).toBeNull();
      expect(sanitizeModelId('bad model')).toBeNull();
    });

    it('resolves provider defaults when model is missing or invalid', () => {
      expect(resolveAiModel('groq', undefined)).toBe(DEFAULT_AI_MODELS.groq);
      expect(resolveAiModel('gemini', undefined)).toBe(DEFAULT_AI_MODELS.gemini);
      expect(resolveAiModel('gemini', '../bad')).toBe(DEFAULT_AI_MODELS.gemini);
      expect(resolveAiModel('gemini', 'gemini-2.5-pro')).toBe('gemini-2.5-pro');
    });
  });

  describe('detectProviderFromApiKey', () => {
    it('detects Groq and Gemini keys by prefix', () => {
      expect(detectProviderFromApiKey('gsk_1234567890abcdef')).toBe('groq');
      expect(detectProviderFromApiKey('  AIzaSyTestKey123456  ')).toBe('gemini');
      expect(detectProviderFromApiKey('sk-unknown-key')).toBeNull();
      expect(detectProviderFromApiKey('')).toBeNull();
    });
  });

  describe('isModelDeprecationError', () => {
    it('recognizes 404 and deprecation messages', () => {
      expect(isModelDeprecationError(404, 'Not Found')).toBe(true);
      expect(isModelDeprecationError(400, 'model_not_found: gemini-1.5-flash')).toBe(true);
      expect(isModelDeprecationError(400, 'Model is deprecated and no longer available')).toBe(true);
      expect(isModelDeprecationError(401, 'Invalid API key')).toBe(false);
    });
  });

  describe('fetchAvailableModels', () => {
    it('fetches and filters Groq text models', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: [
            { id: 'whisper-large-v3' },
            { id: 'llama-3.3-70b-versatile' },
            { id: 'playai-tts' },
            { id: 'qwen-qwq-32b' },
          ],
        }),
      } as Response);

      const res = await fetchAvailableModels('groq', 'gsk_test');
      expect(res.error).toBeUndefined();
      expect(res.models).toEqual(['llama-3.3-70b-versatile', 'qwen-qwq-32b']);
    });

    it('fetches and filters Gemini generateContent models', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          models: [
            { name: 'models/embedding-001', supportedGenerationMethods: ['embedContent'] },
            { name: 'models/gemini-2.5-pro', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] },
          ],
        }),
      } as Response);

      const res = await fetchAvailableModels('gemini', 'AIzaSyTest');
      expect(res.error).toBeUndefined();
      expect(res.models).toEqual(['gemini-2.5-flash', 'gemini-2.5-pro']);
    });

    it('returns a clear error when provider rejects the key', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: false,
        status: 401,
      } as Response);

      const res = await fetchAvailableModels('groq', 'gsk_bad');
      expect(res.models).toEqual([]);
      expect(res.error).toContain('HTTP 401');
    });
  });

  describe('JobExtractorService model resolution & 404 fallback', () => {
    it('uses configured Gemini model and falls back cleanly on 404 without retrying', async () => {
      vi.spyOn(chromeStorageClient, 'getSettings').mockResolvedValue({
        aiEnabled: true,
        aiProvider: 'gemini',
        aiApiKey: 'AIzaSyTest',
        aiModel: 'gemini-2.5-flash',
        autofillHighlight: true,
        showConfidenceScores: true,
        soundEffects: false,
        theme: 'light',
      });

      const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: false,
        status: 404,
        statusText: 'Not Found',
      } as Response);

      const result = await JobExtractorService.extract(
        'Hiring Frontend Engineer at Acme. Apply at jobs@acme.com'
      );

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0][0]).toContain('/models/gemini-2.5-flash:generateContent');
      expect(result.extractionStatus).toBe('failed');
      expect(result.extractionError).toContain('unavailable or deprecated');
      expect(result.applyEmail).toBe('jobs@acme.com');
    });
  });
});
