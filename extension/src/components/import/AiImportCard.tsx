/*
 * Purpose: Guided 4-step UI card for "Import with AI" (copy resume prompt, open external AI chat, paste JSON reply, validate/fix, and map into profile data).
 * Main exports/functions: AiImportCard component, analyzePastedReply(raw), mapResumeImportToParsedData(data).
 * Connections: Imports ResumeImportSchema/reviewFlags (services/resumeImport/schema.ts), buildResumePrompt/buildFixRequest (prompts/resumeImportPrompt.ts), ParsedResumeData (resumeParserService.ts), ProfileMeta (types/profile.ts), and UI primitives; imported by Options.tsx and AiImportFlow.test.tsx.
 * Assumptions/risks: Calls window.open(..., '_blank', 'noopener,noreferrer') for external AI chat providers and navigator.clipboard.writeText with a read-only fallback textarea when clipboard fails.
 */
/**
 * AiImportCard — Guided 4-step UI component for "Import with AI" (Copy prompt ->
 * Open AI chat -> Attach resume & send -> Paste JSON reply -> Review & apply).
 * Connects with: `prompts/resumeImportPrompt.ts`, `services/resumeImport/schema.ts`,
 * `Options.tsx`, and `OnboardingWizard.tsx`.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  buildFixRequest,
  buildResumePrompt,
} from '../../prompts/resumeImportPrompt';
import {
  isEmptyImport,
  ResumeImport,
  ResumeImportSchema,
  reviewFlags,
} from '../../services/resumeImport/schema';
import { ParsedResumeData } from '../../services/pdf/resumeParserService';
import { Button } from '../ui/Button';

export type AiProviderId = 'chatgpt' | 'claude' | 'gemini';

const PROVIDERS: Record<AiProviderId, { label: string; url: string }> = {
  chatgpt: { label: 'ChatGPT', url: 'https://chatgpt.com' },
  claude: { label: 'Claude', url: 'https://claude.ai' },
  gemini: { label: 'Gemini', url: 'https://gemini.google.com' },
};

const PROVIDER_STORAGE_KEY = 'happlied_last_ai_provider';
const SESSION_DRAFT_KEY = 'happlied_ai_import_draft';

export interface AiImportCardProps {
  variant?: 'full' | 'onboarding';
  onApply: (data: ParsedResumeData) => Promise<void> | void;
  onSkipManual?: () => void;
  onOpenVault?: () => void;
  initialDraft?: string;
  onDraftChange?: (draft: string) => void;
  activeProfileName?: string;
  onCreateProfile?: (name: string) => Promise<void>;
}

export function mapResumeImportToParsedData(data: ResumeImport): ParsedResumeData {
  const now = Date.now();
  return {
    personal: data.personal,
    address: data.address,
    links: {
      ...data.links,
      otherLinks: data.otherLinks.map((l, idx) => ({
        id: `link-import-${now}-${idx}`,
        label: l.label || 'Link',
        url: l.url,
      })),
    },
    education: data.education.map((e, idx) => ({
      id: `edu-import-${now}-${idx}`,
      level: e.level,
      institution: e.institution,
      degree: e.degree,
      branch: e.branch,
      board: e.board || undefined,
      startYear: e.startYear,
      graduationYear: e.graduationYear,
      cgpa: e.cgpa,
      percentage: e.percentage || undefined,
      coursework: e.coursework || undefined,
    })),
    experience: data.experience.map((x, idx) => ({
      id: `exp-import-${now}-${idx}`,
      companyName: x.companyName,
      designation: x.designation,
      employmentType: (x.employmentType || 'Full-time') as 'Full-time',
      startDate: x.startDate,
      endDate: x.endDate,
      currentlyWorking: x.currentlyWorking,
      description: x.description,
      achievements: x.achievements || undefined,
      technologies: x.technologies,
    })),
    projects: data.projects.map((p, idx) => ({
      id: `proj-import-${now}-${idx}`,
      name: p.name,
      shortDescription: p.shortDescription,
      detailedDescription: p.detailedDescription,
      achievements: p.achievements || undefined,
      technologies: p.technologies,
      startDate: p.startDate,
      endDate: p.endDate,
      githubUrl: p.githubUrl,
      liveUrl: p.liveUrl,
    })),
    skills: data.skills.map((s, idx) => ({
      id: `sk-import-${now}-${idx}`,
      name: s.name,
      category: s.category,
      proficiency: 'Intermediate',
    })),
    certificates: data.certificates.map((c, idx) => ({
      id: `cert-import-${now}-${idx}`,
      name: c.name,
      issuer: c.issuer,
      issueDate: c.issueDate || undefined,
      credentialId: c.credentialId || undefined,
      credentialUrl: c.credentialUrl || undefined,
    })),
    achievements: data.achievements || [],
    rawTextSummary: `Imported via AI chat (${data.experience.length} exp, ${data.education.length} edu, ${data.projects.length} proj, ${data.skills.length} skills)`,
  };
}

type ParseState =
  | { status: 'empty' }
  | { status: 'valid'; data: ResumeImport; flags: string[] }
  | {
      status: 'error';
      kind: 'prose' | 'truncated' | 'invalid_json' | 'schema' | 'empty_import' | 'too_large' | 'unsupported_version';
      message: string;
      issues?: string[];
    };

export function analyzePastedReply(raw: string): ParseState {
  const trimmed = raw.trim();
  if (!trimmed) return { status: 'empty' };
  if (trimmed.length > 250_000) {
    return {
      status: 'error',
      kind: 'too_large',
      message: 'That paste is too large (over 250 KB). Ask the chat to shorten descriptions and return only the JSON.',
    };
  }

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenceMatch ? fenceMatch[1] : trimmed).trim();

  if (!candidate.includes('{')) {
    return {
      status: 'error',
      kind: 'prose',
      message: "It looks like the chat didn't return JSON. Reply 'Just return the JSON in one code block' in the chat.",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    const openBraces = (candidate.match(/\{/g) || []).length;
    const closeBraces = (candidate.match(/\}/g) || []).length;
    if (openBraces > closeBraces || candidate.endsWith(',') || candidate.endsWith('"')) {
      return {
        status: 'error',
        kind: 'truncated',
        message: 'The JSON looks cut off. Ask the chat to continue or regenerate a shorter complete JSON.',
      };
    }
    return {
      status: 'error',
      kind: 'invalid_json',
      message: 'Could not read that as valid JSON. Make sure you copied the entire code block.',
    };
  }

  if (parsed && typeof parsed === 'object' && 'schemaVersion' in parsed) {
    const ver = (parsed as { schemaVersion?: unknown }).schemaVersion;
    if (typeof ver === 'number' && ver > 1) {
      return {
        status: 'error',
        kind: 'unsupported_version',
        message: `Unsupported schemaVersion (${ver}). Please copy the latest prompt from Step 1.`,
      };
    }
  }

  const res = ResumeImportSchema.safeParse(parsed);
  if (!res.success) {
    const issues = res.error.issues.slice(0, 5).map((iss) => {
      const path = iss.path.length > 0 ? iss.path.join('.') : 'root';
      return `${path}: ${iss.message}`;
    });
    return {
      status: 'error',
      kind: 'schema',
      message: 'The JSON has a few formatting issues.',
      issues,
    };
  }

  if (isEmptyImport(res.data)) {
    return {
      status: 'error',
      kind: 'empty_import',
      message: 'No profile details were found in that JSON. Make sure your resume PDF was attached in the chat.',
    };
  }

  return {
    status: 'valid',
    data: res.data,
    flags: reviewFlags(res.data),
  };
}

export const AiImportCard: React.FC<AiImportCardProps> = ({
  variant = 'full',
  onApply,
  onSkipManual,
  onOpenVault,
  initialDraft = '',
  onDraftChange,
  activeProfileName = 'Default Profile',
  onCreateProfile,
}) => {
  const [provider, setProvider] = useState<AiProviderId>('chatgpt');
  const [activeStep, setActiveStep] = useState<1 | 2 | 3 | 4>(1);
  const [step1Done, setStep1Done] = useState(false);
  const [step2Done, setStep2Done] = useState(false);
  const [step3Done, setStep3Done] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [clipboardFailed, setClipboardFailed] = useState(false);
  const [welcomeBack, setWelcomeBack] = useState(false);

  const [rawPaste, setRawPaste] = useState(initialDraft);
  const [parseState, setParseState] = useState<ParseState>(() => analyzePastedReply(initialDraft));
  const [showRawEditor, setShowRawEditor] = useState(true);
  const [showReview, setShowReview] = useState(false);
  const [selectedSections, setSelectedSections] = useState({
    personal: true,
    education: true,
    experience: true,
    projects: true,
    skills: true,
    certificates: true,
  });
  const [isApplying, setIsApplying] = useState(false);
  const [appliedSuccess, setAppliedSuccess] = useState(false);
  const [targetMode, setTargetMode] = useState<'current' | 'new'>('current');
  const [newProfileName, setNewProfileName] = useState('');

  const pasteRef = useRef<HTMLTextAreaElement>(null);
  const fallbackBoxRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<number | null>(null);

  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
  const pasteShortcut = isMac ? 'Cmd+V' : 'Ctrl+V';
  const promptText = buildResumePrompt();

  // Load last used provider + session draft
  useEffect(() => {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        chrome.storage.local.get([PROVIDER_STORAGE_KEY], (res) => {
          const saved = res?.[PROVIDER_STORAGE_KEY] as AiProviderId | undefined;
          if (saved && PROVIDERS[saved]) setProvider(saved);
        });
      }
      if (!initialDraft && typeof chrome !== 'undefined' && chrome.storage?.session) {
        chrome.storage.session.get([SESSION_DRAFT_KEY], (res) => {
          const draft = res?.[SESSION_DRAFT_KEY];
          if (typeof draft === 'string' && draft.trim()) {
            setRawPaste(draft);
            const analyzed = analyzePastedReply(draft);
            setParseState(analyzed);
            setStep1Done(true);
            setStep2Done(true);
            setStep3Done(true);
            setActiveStep(4);
            if (analyzed.status === 'valid') setShowRawEditor(false);
          }
        });
      }
    } catch {
      // Ignore storage read errors in non-extension test environments
    }
  }, [initialDraft]);

  // Tab-return auto-advance: when user returns after opening chat with no paste yet
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && (step1Done || step2Done) && !step3Done && !rawPaste.trim()) {
        setStep3Done(true);
        setActiveStep(4);
        setWelcomeBack(true);
        setTimeout(() => pasteRef.current?.focus(), 60);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [step1Done, step2Done, step3Done, rawPaste]);

  const persistDraft = (val: string) => {
    onDraftChange?.(val);
    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.session) {
        if (val.trim()) {
          chrome.storage.session.set({ [SESSION_DRAFT_KEY]: val });
        } else {
          chrome.storage.session.remove(SESSION_DRAFT_KEY);
        }
      }
    } catch {
      // Ignore
    }
  };

  const handleOpenProvider = async (target: AiProviderId) => {
    setProvider(target);
    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        chrome.storage.local.set({ [PROVIDER_STORAGE_KEY]: target });
      }
    } catch {
      // Ignore
    }

    try {
      await navigator.clipboard.writeText(promptText);
      setClipboardFailed(false);
      setCopiedMsg(`Prompt copied. In the chat, press ${pasteShortcut}.`);
    } catch {
      setClipboardFailed(true);
      setCopiedMsg(null);
      setTimeout(() => fallbackBoxRef.current?.select(), 50);
    }

    setStep1Done(true);
    setStep2Done(true);
    setActiveStep(3);

    const url = PROVIDERS[target].url;
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      chrome.tabs.create({ url });
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleCopyOnly = async () => {
    try {
      await navigator.clipboard.writeText(promptText);
      setClipboardFailed(false);
      setCopiedMsg(`Prompt copied. In the chat, press ${pasteShortcut}.`);
      setStep1Done(true);
    } catch {
      setClipboardFailed(true);
      setTimeout(() => fallbackBoxRef.current?.select(), 50);
    }
  };

  const runAnalysis = (text: string) => {
    const analyzed = analyzePastedReply(text);
    setParseState(analyzed);
    if (analyzed.status === 'valid') {
      setShowRawEditor(false);
    }
  };

  const handlePasteChange = (val: string) => {
    setRawPaste(val);
    setWelcomeBack(false);
    persistDraft(val);
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => runAnalysis(val), 220);
  };

  const handleDirectPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData?.getData('text');
    if (typeof pasted === 'string' && pasted.trim()) {
      e.preventDefault();
      setRawPaste(pasted);
      setWelcomeBack(false);
      persistDraft(pasted);
      runAnalysis(pasted);
    }
  };

  const handleJsonFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawPaste(text);
    persistDraft(text);
    runAnalysis(text);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleApplySelected = async () => {
    if (parseState.status !== 'valid') return;
    setIsApplying(true);
    try {
      const d = parseState.data;
      const mapped = mapResumeImportToParsedData({
        ...d,
        personal: selectedSections.personal ? d.personal : { fullName: '', firstName: '', lastName: '', email: '', phone: '' },
        address: selectedSections.personal ? d.address : { city: '', state: '', country: '', postalCode: '' },
        links: selectedSections.personal ? d.links : { linkedInUrl: '', githubUrl: '', portfolioUrl: '', leetcodeUrl: '', codeforcesUrl: '' },
        otherLinks: selectedSections.personal ? d.otherLinks : [],
        education: selectedSections.education ? d.education : [],
        experience: selectedSections.experience ? d.experience : [],
        projects: selectedSections.projects ? d.projects : [],
        skills: selectedSections.skills ? d.skills : [],
        certificates: selectedSections.certificates ? d.certificates : [],
      });
      if (targetMode === 'new' && onCreateProfile && newProfileName.trim()) {
        await onCreateProfile(newProfileName.trim());
      }
      await onApply(mapped);
      persistDraft('');
      setAppliedSuccess(true);
      setShowReview(false);
    } finally {
      setIsApplying(false);
    }
  };

  const otherProviders = (Object.keys(PROVIDERS) as AiProviderId[]).filter((id) => id !== provider);
  const isCompact = variant === 'onboarding';

  if (appliedSuccess) {
    return (
      <div className="glass card stack" style={{ gap: '10px', padding: isCompact ? '14px' : '18px' }}>
        <div className="row sp">
          <strong style={{ fontSize: '15px' }}>Profile updated from AI chat</strong>
          <span className="pill">Done</span>
        </div>
        <p className="hint" style={{ fontSize: '13px' }}>
          Your education, experience, projects, skills, and links are saved.
        </p>
        {onOpenVault && (
          <p className="hint" style={{ fontSize: '12px' }}>
            Want happlied to attach your resume to applications?{' '}
            <button
              type="button"
              onClick={onOpenVault}
              style={{ background: 'none', border: 'none', padding: 0, textDecoration: 'underline', cursor: 'pointer', color: 'inherit', fontWeight: 600 }}
            >
              Save the PDF in Resume vault
            </button>
            .
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="glass card stack" style={{ gap: '12px', padding: isCompact ? '14px' : '18px' }}>
      <div className="stack" style={{ gap: '4px' }}>
        <div className="row sp" style={{ flexWrap: 'wrap', gap: '8px' }}>
          <h3 style={{ fontSize: isCompact ? '16px' : '18px', margin: 0 }}>
            Import with your own AI chat (free)
          </h3>
          <span className="pill" style={{ fontSize: '11px' }}>~2 min vs 15+ min typing</span>
        </div>
        <p className="hint" style={{ fontSize: '12px', margin: 0 }}>
          Fill your profile once. happlied then answers education, experience and project questions on every application form.
        </p>
      </div>

      {/* STEP 1: Copy the prompt */}
      <div
        className="card stack"
        style={{
          gap: '10px',
          padding: '12px 14px',
          opacity: activeStep === 1 || step1Done ? 1 : 0.7,
          borderColor: activeStep === 1 ? 'var(--accent, #3b2f2f)' : undefined,
        }}
      >
        <div className="row sp" style={{ cursor: 'pointer' }} onClick={() => setActiveStep(1)}>
          <div className="row" style={{ gap: '8px' }}>
            <span
              className="pill"
              style={{
                fontWeight: 700,
                ...(step1Done
                  ? { background: 'rgba(16, 185, 129, 0.16)', color: '#047857', border: '1px solid rgba(16, 185, 129, 0.4)' }
                  : {}),
              }}
            >
              {step1Done ? '✓ 1' : '1'}
            </span>
            <strong style={{ fontSize: '14px' }}>Copy the prompt</strong>
          </div>
          <span className="hint" style={{ fontSize: '11px' }}>~5 sec</span>
        </div>

        {(activeStep === 1 || !step1Done || clipboardFailed) && (
          <div className="stack" style={{ gap: '8px' }}>
            <div className="row" style={{ flexWrap: 'wrap', gap: '8px' }}>
              <Button
                size="sm"
                onClick={async () => {
                  await handleCopyOnly();
                  setActiveStep(2);
                }}
              >
                {copiedMsg ? 'Prompt copied ✓' : 'Copy prompt'}
              </Button>
              <details>
                <summary style={{ cursor: 'pointer', fontSize: '12px' }} className="hint">
                  See exactly what you&apos;re copying
                </summary>
                <pre style={{ marginTop: '6px', maxHeight: '140px', overflowY: 'auto', whiteSpace: 'pre-wrap', fontSize: '11px', opacity: 0.85 }}>
                  {promptText}
                </pre>
              </details>
            </div>

            {clipboardFailed && (
              <div className="stack" style={{ gap: '4px' }}>
                <span className="hint" style={{ fontSize: '12px' }}>
                  Clipboard was blocked. Select all and copy it yourself:
                </span>
                <textarea
                  ref={fallbackBoxRef}
                  readOnly
                  rows={3}
                  value={promptText}
                  onClick={(e) => e.currentTarget.select()}
                  className="input"
                  style={{ fontFamily: 'monospace', fontSize: '11px' }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* STEP 2: Open your AI chat */}
      <div
        className="card stack"
        style={{
          gap: '10px',
          padding: '12px 14px',
          opacity: activeStep === 2 || step2Done ? 1 : 0.7,
          borderColor: activeStep === 2 ? 'var(--accent, #3b2f2f)' : undefined,
        }}
      >
        <div className="row sp" style={{ cursor: 'pointer' }} onClick={() => setActiveStep(2)}>
          <div className="row" style={{ gap: '8px' }}>
            <span
              className="pill"
              style={{
                fontWeight: 700,
                ...(step2Done
                  ? { background: 'rgba(16, 185, 129, 0.16)', color: '#047857', border: '1px solid rgba(16, 185, 129, 0.4)' }
                  : {}),
              }}
            >
              {step2Done ? '✓ 2' : '2'}
            </span>
            <strong style={{ fontSize: '14px' }}>Open your AI chat</strong>
          </div>
          <span className="hint" style={{ fontSize: '11px' }}>ChatGPT, Claude or Gemini</span>
        </div>

        {activeStep === 2 && (
          <div className="row" style={{ flexWrap: 'wrap', gap: '8px' }}>
            <Button size="sm" onClick={() => handleOpenProvider(provider)}>
              Copy prompt &amp; open {PROVIDERS[provider].label}
            </Button>
            {otherProviders.map((id) => (
              <Button key={id} variant="soft" size="sm" onClick={() => handleOpenProvider(id)}>
                {PROVIDERS[id].label}
              </Button>
            ))}
          </div>
        )}
      </div>

      {/* STEP 3: Attach the resume in the chat */}
      <div
        className="card stack"
        style={{
          gap: '10px',
          padding: '12px 14px',
          opacity: activeStep === 3 || step3Done ? 1 : 0.65,
          borderColor: activeStep === 3 ? 'var(--accent, #3b2f2f)' : undefined,
        }}
      >
        <div className="row sp" style={{ cursor: 'pointer' }} onClick={() => setActiveStep(3)}>
          <div className="row" style={{ gap: '8px' }}>
            <span
              className="pill"
              style={{
                fontWeight: 700,
                ...(step3Done
                  ? { background: 'rgba(16, 185, 129, 0.16)', color: '#047857', border: '1px solid rgba(16, 185, 129, 0.4)' }
                  : {}),
              }}
            >
              {step3Done ? '✓ 3' : '3'}
            </span>
            <strong style={{ fontSize: '14px' }}>Attach the resume in the chat</strong>
          </div>
          <span className="hint" style={{ fontSize: '11px' }}>~1 min</span>
        </div>

        {activeStep === 3 && (
          <div className="stack" style={{ gap: '8px' }}>
            <ol style={{ margin: 0, paddingLeft: '20px', fontSize: '13px', display: 'grid', gap: '4px' }}>
              <li>Click the attach button (<strong>+</strong> or paperclip) and upload your resume PDF.</li>
              <li>Paste the prompt (<strong>{pasteShortcut}</strong>).</li>
              <li>Press <strong>Send</strong> and wait for the JSON reply.</li>
            </ol>

            <div
              style={{
                padding: '8px 10px',
                borderRadius: '8px',
                background: 'rgba(180, 130, 60, 0.12)',
                fontSize: '12px',
              }}
            >
              The chat can only read your resume if it is attached. If it says it can&apos;t see a file, attach the PDF and send again.
            </div>

            <div className="row sp" style={{ flexWrap: 'wrap', gap: '8px' }}>
              <details>
                <summary style={{ cursor: 'pointer', fontSize: '12px' }} className="hint">Trouble?</summary>
                <ul style={{ margin: '6px 0 0', paddingLeft: '18px', fontSize: '12px' }}>
                  <li>Can&apos;t attach PDFs? Paste your resume text above the prompt instead.</li>
                  <li>Chat asks questions? Reply: <code>Just return the JSON</code>.</li>
                </ul>
              </details>
              <Button
                size="sm"
                variant="soft"
                onClick={() => {
                  setStep3Done(true);
                  setActiveStep(4);
                  setTimeout(() => pasteRef.current?.focus(), 50);
                }}
              >
                I&apos;ve sent it →
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* STEP 4: Paste the reply from the chat */}
      <div
        className="card stack"
        style={{
          gap: '10px',
          padding: '12px 14px',
          opacity: activeStep === 4 || parseState.status === 'valid' ? 1 : 0.65,
          borderColor: activeStep === 4 ? 'var(--accent, #3b2f2f)' : undefined,
        }}
      >
        <div className="row sp" style={{ cursor: 'pointer' }} onClick={() => setActiveStep(4)}>
          <div className="row" style={{ gap: '8px' }}>
            <span
              className="pill"
              style={{
                fontWeight: 700,
                ...(parseState.status === 'valid'
                  ? { background: 'rgba(16, 185, 129, 0.16)', color: '#047857', border: '1px solid rgba(16, 185, 129, 0.4)' }
                  : {}),
              }}
            >
              {parseState.status === 'valid' ? '✓ 4' : '4'}
            </span>
            <strong style={{ fontSize: '14px' }}>Paste the reply from the chat</strong>
          </div>
          <span className="hint" style={{ fontSize: '11px' }}>~30 sec</span>
        </div>

        {(activeStep === 4 || parseState.status === 'valid') && (
          <div className="stack" style={{ gap: '8px' }}>
            <p className="hint" style={{ fontSize: '12px', margin: 0 }}>
              {welcomeBack
                ? 'Welcome back. Paste the chat\'s reply here.'
                : 'In the chat, click Copy on the code block, or select the whole reply. Then paste here.'}
            </p>

            {parseState.status === 'valid' && !showRawEditor ? (
              <div className="row sp" style={{ padding: '10px 12px', borderRadius: '10px', background: 'rgba(100, 140, 100, 0.12)' }}>
                <div style={{ fontSize: '13px' }}>
                  <strong>Reply received</strong>{' '}
                  <span className="hint">
                    ({parseState.data.education.length} education, {parseState.data.experience.length} experience, {parseState.data.projects.length} projects, {parseState.data.skills.length} skills)
                  </span>
                </div>
                <div className="row" style={{ gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setShowRawEditor(true);
                      setTimeout(() => pasteRef.current?.focus(), 40);
                    }}
                    style={{ background: 'none', border: 'none', padding: 0, textDecoration: 'underline', cursor: 'pointer', fontSize: '12px', color: 'inherit' }}
                  >
                    Edit pasted text
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRawPaste('');
                      setParseState({ status: 'empty' });
                      setShowRawEditor(true);
                      persistDraft('');
                    }}
                    style={{ background: 'none', border: 'none', padding: 0, textDecoration: 'underline', cursor: 'pointer', fontSize: '12px', color: 'var(--muted)' }}
                  >
                    Clear
                  </button>
                </div>
              </div>
            ) : (
              <textarea
                ref={pasteRef}
                className="input"
                value={rawPaste}
                onPaste={handleDirectPaste}
                onChange={(e) => handlePasteChange(e.target.value)}
                placeholder={'Paste the JSON code block from ChatGPT / Claude / Gemini here...\nExample: { "schemaVersion": 1, "personal": { ... } }'}
                style={{
                  minHeight: '160px',
                  maxHeight: '280px',
                  fontFamily: 'monospace',
                  fontSize: '12px',
                  resize: 'vertical',
                }}
              />
            )}

            {/* Live Status */}
            <div aria-live="polite" style={{ fontSize: '12px' }}>
              {parseState.status === 'empty' && <span className="hint">Waiting for your paste</span>}
              {parseState.status === 'valid' && (
                <span style={{ fontWeight: 600 }}>
                  ✓ Looks good: {parseState.data.education.length} education, {parseState.data.experience.length} experience, {parseState.data.projects.length} projects, {parseState.data.skills.length} skills
                </span>
              )}
              {parseState.status === 'error' && (
                <div className="stack" style={{ gap: '6px', color: 'var(--danger, #dc2626)' }}>
                  <span>⚠ {parseState.message}</span>
                  {parseState.issues && parseState.issues.length > 0 && (
                    <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '11px' }}>
                      {parseState.issues.map((iss, i) => (
                        <li key={i}>{iss}</li>
                      ))}
                    </ul>
                  )}
                  {parseState.kind === 'schema' && parseState.issues && (
                    <div>
                      <Button
                        size="sm"
                        variant="soft"
                        onClick={() => navigator.clipboard?.writeText(buildFixRequest(parseState.issues!))}
                      >
                        Copy fix request
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="row sp" style={{ flexWrap: 'wrap', gap: '8px' }}>
              <label style={{ fontSize: '12px', cursor: 'pointer', textDecoration: 'underline' }} className="hint">
                Upload .json file
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleJsonFileUpload}
                  style={{ display: 'none' }}
                />
              </label>

              <Button
                size="sm"
                disabled={parseState.status !== 'valid' || isApplying}
                onClick={() => {
                  if (isCompact) {
                    handleApplySelected();
                  } else {
                    setShowReview((v) => !v);
                  }
                }}
              >
                {isApplying ? 'Applying...' : 'Review and apply'}
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Full Review Panel (Dashboard) */}
      {showReview && parseState.status === 'valid' && (
        <div className="card stack" style={{ gap: '10px', padding: '12px 14px' }}>
          <strong style={{ fontSize: '14px' }}>Review before saving</strong>
          {onCreateProfile && (
            <div className="stack" style={{ gap: '6px', padding: '8px 10px', borderRadius: '8px', background: 'rgba(0,0,0,0.03)', fontSize: '12px' }}>
              <div className="row" style={{ gap: '12px', flexWrap: 'wrap' }}>
                <label className="row" style={{ gap: '6px', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="ai-import-target"
                    checked={targetMode === 'current'}
                    onChange={() => setTargetMode('current')}
                  />
                  <span>Update &ldquo;{activeProfileName}&rdquo;</span>
                </label>
                <label className="row" style={{ gap: '6px', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="ai-import-target"
                    checked={targetMode === 'new'}
                    onChange={() => setTargetMode('new')}
                  />
                  <span>Create new profile</span>
                </label>
              </div>
              {targetMode === 'new' && (
                <input
                  className="input"
                  placeholder="New profile name (e.g. Backend Spring Boot)"
                  value={newProfileName}
                  onChange={(e) => setNewProfileName(e.target.value)}
                />
              )}
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '6px', fontSize: '12px' }}>
            {(
              [
                ['personal', `Personal & Links`],
                ['education', `Education (${parseState.data.education.length})`],
                ['experience', `Experience (${parseState.data.experience.length})`],
                ['projects', `Projects (${parseState.data.projects.length})`],
                ['skills', `Skills (${parseState.data.skills.length})`],
                ['certificates', `Certificates (${parseState.data.certificates.length})`],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="row" style={{ gap: '6px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={selectedSections[key]}
                  onChange={(e) => setSelectedSections((prev) => ({ ...prev, [key]: e.target.checked }))}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          {parseState.flags.length > 0 && (
            <div style={{ fontSize: '12px', padding: '8px 10px', borderRadius: '8px', background: 'rgba(180, 130, 60, 0.12)' }}>
              <strong>Needs attention:</strong>
              <ul style={{ margin: '4px 0 0', paddingLeft: '18px' }}>
                {parseState.flags.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="row" style={{ justifyContent: 'flex-end', gap: '8px' }}>
            <Button size="sm" variant="soft" onClick={() => setShowReview(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleApplySelected} disabled={isApplying}>
              {isApplying ? 'Saving...' : 'Apply to Profile'}
            </Button>
          </div>
        </div>
      )}

      {/* Privacy & Skip */}
      <div className="row sp" style={{ flexWrap: 'wrap', gap: '8px', fontSize: '11px' }}>
        <span className="hint">
          happlied never sees your resume. In this route you upload it to your own AI chat account, under that provider&apos;s terms. You review everything before it&apos;s saved.
        </span>
        {onSkipManual && (
          <button
            type="button"
            onClick={onSkipManual}
            style={{ background: 'none', border: 'none', padding: 0, textDecoration: 'underline', cursor: 'pointer', color: 'inherit', fontSize: '12px' }}
          >
            Skip, I&apos;ll add details manually
          </button>
        )}
      </div>
    </div>
  );
};
