/*
 * Purpose: Defines the Zod extraction schema and TypeScript record types for Saved Jobs.
 * Main exports/functions: SavedJobType, SavedJobStatus, ExtractionStatus, SavedJobExtractionSchema, SavedJobExtraction, SavedJobRecord.
 * Connections: Imported by messaging.ts, jobExtractorService.ts, savedJobRepository.ts, storageService.ts, SavedJobsView.tsx, SavedJobDetailModal.tsx, Popup.tsx, and SidePanel.tsx.
 * Assumptions/risks: Requires zod v4 compatible `.nullable().optional()` shapes when parsing untrusted LLM JSON output.
 */
import { z } from 'zod';

export type SavedJobType = 'email' | 'form' | 'phone' | 'other';
export type SavedJobStatus = 'to-apply' | 'applied' | 'needs-review' | 'review' | 'ignore';
export type ExtractionStatus = 'pending' | 'success' | 'failed';

export const SavedJobExtractionSchema = z.object({
  type: z.enum(['email', 'form', 'phone', 'other']).default('other'),
  jobTitle: z.string().nullable().catch(null),
  company: z.string().nullable().catch(null),
  applyEmail: z.string().nullable().catch(null),
  applyPhone: z.string().nullable().catch(null),
  requiredSubject: z.string().nullable().catch(null),
  requiredInstructions: z.string().nullable().catch(null),
  formLink: z.string().nullable().catch(null),
  formQuestions: z.array(z.string()).default([]).catch([]),
  deadline: z.string().nullable().catch(null),
  summary: z.string().nullable().catch(null),
  jobDescription: z.string().nullable().catch(null),
});

export type SavedJobExtractionData = z.infer<typeof SavedJobExtractionSchema>;

export interface SavedJobRecord extends SavedJobExtractionData {
  id: string;
  rawText: string;
  status: SavedJobStatus;
  extractionStatus: ExtractionStatus;
  extractionError?: string | null;
  createdAt: string;
  updatedAt: string;
}
