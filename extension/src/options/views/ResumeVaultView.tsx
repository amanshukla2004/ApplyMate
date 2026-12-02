import React, { useRef, useState } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Pill } from '../../components/ui/Pill';
import { Modal } from '../../components/ui/Modal';
import { Chip } from '../../components/ui/Chip';
import { ResumeRecord } from '../../types/profile';
import { PDFParserService } from '../../services/pdf/pdfParserService';
import { ResumeParserService, ParsedResumeData } from '../../services/pdf/resumeParserService';
import { ResumeImportSchema, isEmptyImport, ResumeImport } from '../../services/resumeImport/schema';
import { buildResumePrompt } from '../../prompts/resumeImportPrompt';

export interface ResumeVaultViewProps {
  resumeList: ResumeRecord[];
  onUpload: (file: File) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onDownload: (resume: ResumeRecord) => void;
  onSetActive: (id: string) => Promise<void>;
  onApplyParsedData?: (data: ParsedResumeData) => Promise<void>;
}

export const ResumeVaultView: React.FC<ResumeVaultViewProps> = ({
  resumeList,
  onUpload,
  onDelete,
  onDownload,
  onSetActive,
  onApplyParsedData,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isParsing, setIsParsing] = useState(false);
  const [parsedData, setParsedData] = useState<ParsedResumeData | null>(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [parsingMessage, setParsingMessage] = useState<string | null>(null);
  const [extractedRawText, setExtractedRawText] = useState<string>('');
  const [jsonInput, setJsonInput] = useState<string>('');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [promptCopied, setPromptCopied] = useState(false);

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(buildResumePrompt());
      setPromptCopied(true);
      setTimeout(() => setPromptCopied(false), 2500);
    } catch {
      setJsonError('Could not copy to clipboard. Please allow clipboard access.');
    }
  };

  const handleImportJson = () => {
    setJsonError(null);
    const trimmed = jsonInput.trim();
    if (!trimmed) {
      setJsonError('Paste the JSON returned by your AI chat first.');
      return;
    }

    // Strip optional ```json ... ``` markdown fences
    const unwrapped = trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    let rawObj: unknown;
    try {
      rawObj = JSON.parse(unwrapped);
    } catch {
      setJsonError('Invalid JSON. Make sure you copied the full JSON object from your AI chat.');
      return;
    }

    const result = ResumeImportSchema.safeParse(rawObj);
    if (!result.success) {
      setJsonError('JSON does not match the expected resume schema. Please re-run the prompt.');
      return;
    }

    const data: ResumeImport = result.data;
    if (isEmptyImport(data)) {
      setJsonError('The imported JSON has no profile fields.');
      return;
    }

    const mapped: ParsedResumeData = {
      personal: data.personal,
      address: data.address,
      links: {
        ...data.links,
        otherLinks: data.otherLinks.map((l, idx) => ({
          id: `link-import-${Date.now()}-${idx}`,
          label: l.label || 'Link',
          url: l.url,
        })),
      },
      education: data.education.map((e, idx) => ({
        id: `edu-import-${Date.now()}-${idx}`,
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
        id: `exp-import-${Date.now()}-${idx}`,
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
        id: `proj-import-${Date.now()}-${idx}`,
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
        id: `sk-import-${Date.now()}-${idx}`,
        name: s.name,
        category: s.category,
        proficiency: 'Intermediate',
      })),
      certificates: data.certificates.map((c, idx) => ({
        id: `cert-import-${Date.now()}-${idx}`,
        name: c.name,
        issuer: c.issuer,
        issueDate: c.issueDate || undefined,
        credentialId: c.credentialId || undefined,
        credentialUrl: c.credentialUrl || undefined,
      })),
      rawTextSummary: `Imported JSON (${data.experience.length} exp, ${data.education.length} edu, ${data.projects.length} proj, ${data.skills.length} skills, ${data.certificates.length} certs)`,
    };

    setExtractedRawText('');
    setParsedData(mapped);
    setShowPreviewModal(true);
  };

  const processAndParseFile = async (file: File, autoUpload = true) => {
    if (isParsing) return;
    if (file.size === 0) {
      alert('The selected file is empty (0 bytes). Please upload a valid PDF resume.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      alert('File size exceeds 15 MB limit. Please select a standard resume PDF under 15 MB.');
      return;
    }
    if (autoUpload && file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
      alert('Only text-based PDF (.pdf) resume files are supported.');
      return;
    }

    setIsParsing(true);
    setParsingMessage('Extracting text client-side...');

    try {
      const text = await PDFParserService.extractText(file);
      if (!text || !text.trim()) {
        throw new Error('No extractable text found in this PDF. If this is a scanned or image-only PDF, please upload a text-based PDF.');
      }

      if (autoUpload) {
        await onUpload(file);
      }

      setParsingMessage('Running heuristic profile extractor...');
      setExtractedRawText(text);

      const parsed = ResumeParserService.parse(text);
      setParsedData(parsed);
      setShowPreviewModal(true);
    } catch (err) {
      console.warn('Failed to parse resume:', err);
      const msg = err instanceof Error ? err.message : 'Could not parse resume text. You can still fill your profile manually.';
      alert(msg);
    } finally {
      setIsParsing(false);
      setParsingMessage(null);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await processAndParseFile(file, true);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (isParsing) return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
      await processAndParseFile(file, true);
    } else {
      alert('Only PDF (.pdf) resume files are supported.');
    }
  };

  const handleParseExistingResume = async (res: ResumeRecord) => {
    if (!res.blobData) {
      alert('No binary data found for this resume.');
      return;
    }
    const file = new File([res.blobData], res.fileName, { type: res.fileType });
    await processAndParseFile(file, false);
  };

  const handleConfirmApply = async () => {
    if (parsedData && onApplyParsedData) {
      await onApplyParsedData(parsedData);
      setShowPreviewModal(false);
      setParsedData(null);
    }
  };

  const formatSize = (bytes: number) => {
    if (!bytes) return '0 KB';
    return `${Math.round(bytes / 1024)} KB`;
  };

  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleDateString('en', { day: 'numeric', month: 'short' });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="view" id="v-vault">
      <div className="stack">
        {/* Zero-Cloud Onboarding Banner */}
        <div
          className="glass card"
          style={{
            background: 'linear-gradient(135deg, rgba(233, 226, 255, 0.7), rgba(213, 245, 230, 0.7))',
            borderColor: 'var(--accent)',
            padding: '16px 20px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '18px' }}>⚡</span>
                <h3 style={{ fontSize: '16px', margin: 0 }}>Instant Profile Onboarding (Zero-Cloud)</h3>
                <Pill variant="m">100% Private</Pill>
              </div>
              <p className="hint" style={{ marginTop: '4px', fontSize: '13px' }}>
                Drop your existing PDF resume here. happlied will automatically extract your contact info, education, experience, and skills directly in your browser without uploading your resume to any cloud server.
              </p>
            </div>
            <Button
              size="sm"
              style={{ whiteSpace: 'nowrap', marginLeft: '16px' }}
              onClick={() => fileInputRef.current?.click()}
              disabled={isParsing}
            >
              {isParsing ? 'Parsing...' : 'Import Resume'}
            </Button>
          </div>
        </div>

        {/* AI Chat JSON Import (Zero-API reliable alternative) */}
        <div className="glass card stack" style={{ gap: '10px', padding: '14px 16px' }}>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <b style={{ fontSize: '14px' }}>Import via AI Chat (100% Accurate JSON)</b>
              <p className="hint" style={{ fontSize: '12px', marginTop: '2px' }}>
                Copy the prompt, paste it with your resume into ChatGPT / Gemini / Claude, then paste the JSON below.
              </p>
            </div>
            <Button variant="soft" size="sm" onClick={handleCopyPrompt}>
              {promptCopied ? 'Copied Prompt!' : 'Copy AI Prompt'}
            </Button>
          </div>

          <textarea
            className="input"
            rows={4}
            placeholder="Paste the JSON returned by your AI chat here..."
            value={jsonInput}
            onChange={(e) => {
              setJsonInput(e.target.value);
              if (jsonError) setJsonError(null);
            }}
            style={{ fontFamily: 'monospace', fontSize: '12px', resize: 'vertical' }}
          />

          {jsonError && (
            <div style={{ color: 'var(--danger, #ef4444)', fontSize: '12px' }}>
              {jsonError}
            </div>
          )}

          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <Button size="sm" onClick={handleImportJson} disabled={!jsonInput.trim()}>
              Parse &amp; Preview JSON
            </Button>
          </div>
        </div>

        {/* List of Resumes in Vault */}
        {resumeList.map((res) => (
          <Card key={res.id} className="row sp">
            <div>
              <h3 style={{ fontSize: '18px' }}>{res.fileName}</h3>
              <p className="hint">
                {formatSize(res.fileSize)} · uploaded {formatDate(res.uploadedAt)}
              </p>
            </div>
            <div className="row" style={{ gap: '8px' }}>
              {res.isDefault ? (
                <Pill variant="m">Active</Pill>
              ) : (
                <Button variant="soft" size="sm" onClick={() => onSetActive(res.id)}>
                  Set active
                </Button>
              )}
              {res.blobData && (
                <Button
                  variant="soft"
                  size="sm"
                  title="Extract details into profile"
                  onClick={() => handleParseExistingResume(res)}
                  disabled={isParsing}
                >
                  Parse to Profile
                </Button>
              )}
              <Button variant="soft" size="sm" onClick={() => onDownload(res)}>
                Download
              </Button>
              <Button
                variant="soft"
                size="sm"
                aria-label={`Delete ${res.fileName}`}
                onClick={() => onDelete(res.id)}
              >
                Delete
              </Button>
            </div>
          </Card>
        ))}

        {/* Drop Zone */}
        <div
          className="drop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          style={{ cursor: isParsing ? 'wait' : 'pointer' }}
          onClick={() => !isParsing && fileInputRef.current?.click()}
        >
          <b style={{ color: 'var(--ink)', fontSize: '16px' }}>
            {isParsing ? (parsingMessage || 'Processing PDF...') : 'Drop a Resume PDF here'}
          </b>
          <p style={{ marginTop: '6px' }}>
            {isParsing ? (
              <span style={{ color: 'var(--accent)', fontWeight: 600 }}>Analyzing text stream in client thread...</span>
            ) : (
              <>
                or <span style={{ textDecoration: 'underline', color: 'var(--accent)', fontWeight: 600 }}>click to browse</span>
              </>
            )}
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
        </div>
      </div>

      {/* Review & Confirm Extracted Profile Modal */}
      {showPreviewModal && parsedData && (
        <Modal
          isOpen={showPreviewModal}
          onClose={() => setShowPreviewModal(false)}
          title="✨ Review Extracted Profile Data"
        >
          <div className="stack" style={{ gap: '14px', maxHeight: '70vh', overflowY: 'auto' }}>
            <p className="hint" style={{ fontSize: '13px' }}>
              Review the fields extracted from your resume. Clicking <strong>Apply to Profile</strong> will automatically update your personal details, education, experience, and skills.
            </p>

            {/* Personal Info Preview */}
            <div className="glass card" style={{ padding: '12px 14px' }}>
              <b style={{ fontSize: '14px' }}>Personal & Contact Details</b>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '8px', fontSize: '13px' }}>
                <div><span className="hint">Name:</span> {parsedData.personal.fullName || '—'}</div>
                <div><span className="hint">Email:</span> {parsedData.personal.email || '—'}</div>
                <div><span className="hint">Phone:</span> {parsedData.personal.phone || '—'}</div>
                <div><span className="hint">Location:</span> {[parsedData.address.city, parsedData.address.state, parsedData.address.country].filter(Boolean).join(', ') || '—'}</div>
                <div><span className="hint">LinkedIn:</span> {parsedData.links.linkedInUrl || '—'}</div>
                <div><span className="hint">GitHub:</span> {parsedData.links.githubUrl || '—'}</div>
              </div>
            </div>

            {/* Education Preview */}
            {parsedData.education.length > 0 && (
              <div className="glass card" style={{ padding: '12px 14px' }}>
                <b style={{ fontSize: '14px' }}>Education Detected ({parsedData.education.length})</b>
                {parsedData.education.map((edu, idx) => (
                  <div key={idx} style={{ marginTop: '6px', fontSize: '13px' }}>
                    <strong>{edu.degree}</strong> in {edu.branch} at <em>{edu.institution}</em> ({edu.graduationYear})
                  </div>
                ))}
              </div>
            )}

            {/* Experience Preview */}
            {parsedData.experience.length > 0 && (
              <div className="glass card" style={{ padding: '12px 14px' }}>
                <b style={{ fontSize: '14px' }}>Experience Detected ({parsedData.experience.length})</b>
                {parsedData.experience.map((exp, idx) => (
                  <div key={idx} style={{ marginTop: '6px', fontSize: '13px' }}>
                    <strong>{exp.designation}</strong> at <strong>{exp.companyName}</strong> ({exp.startDate} - {exp.endDate})
                  </div>
                ))}
              </div>
            )}

            {/* Projects Preview */}
            {parsedData.projects && parsedData.projects.length > 0 && (
              <div className="glass card" style={{ padding: '12px 14px' }}>
                <b style={{ fontSize: '14px' }}>Projects Detected ({parsedData.projects.length})</b>
                {parsedData.projects.map((proj, idx) => (
                  <div key={idx} style={{ marginTop: '6px', fontSize: '13px' }}>
                    <strong>{proj.name}</strong>{' '}
                    {proj.technologies && proj.technologies.length > 0 && (
                      <span className="hint">({proj.technologies.join(', ')})</span>
                    )}
                    {proj.detailedDescription ? (
                      <div className="hint" style={{ fontSize: '12px', marginTop: '2px', whiteSpace: 'pre-line', lineHeight: 1.4 }}>
                        {proj.detailedDescription}
                      </div>
                    ) : proj.shortDescription ? (
                      <div className="hint" style={{ fontSize: '12px', marginTop: '2px' }}>
                        {proj.shortDescription}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}

            {/* Skills Preview */}
            {parsedData.skills.length > 0 && (
              <div className="glass card" style={{ padding: '12px 14px' }}>
                <b style={{ fontSize: '14px' }}>Skills Detected ({parsedData.skills.length})</b>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
                  {parsedData.skills.map((sk) => (
                    <Chip key={sk.id} active={false}>
                      {sk.name}
                    </Chip>
                  ))}
                </div>
              </div>
            )}

            {/* Raw Extracted Text Inspector */}
            {extractedRawText && (
              <details className="glass card" style={{ padding: '10px 14px', fontSize: '12px' }}>
                <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
                  View Extracted Raw Text ({extractedRawText.length} chars)
                </summary>
                <pre
                  style={{
                    marginTop: '8px',
                    maxHeight: '180px',
                    overflowY: 'auto',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    fontSize: '11px',
                    opacity: 0.85,
                  }}
                >
                  {extractedRawText}
                </pre>
              </details>
            )}

            {/* Modal Actions */}
            <div className="row" style={{ justifyContent: 'flex-end', gap: '8px', marginTop: '10px' }}>
              <Button variant="soft" onClick={() => setShowPreviewModal(false)}>
                Cancel
              </Button>
              <Button onClick={handleConfirmApply}>
                Apply to Profile
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
