import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AiImportCard, analyzePastedReply, mapResumeImportToParsedData } from '../src/components/import/AiImportCard';
import { ResumeImportSchema } from '../src/services/resumeImport/schema';
import { OverviewView } from '../src/options/views/OverviewView';
import { ResumeVaultView } from '../src/options/views/ResumeVaultView';
import { buildResumePrompt } from '../src/prompts/resumeImportPrompt';

describe('AiImportCard & AI Chat Import Flow', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('copies prompt and opens ChatGPT on Step 1, then shows Step 2 attach instructions', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    render(<AiImportCard onApply={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /^Copy prompt$/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(buildResumePrompt()));

    const openBtn = await screen.findByRole('button', { name: /Copy prompt & open ChatGPT/i });
    fireEvent.click(openBtn);

    await waitFor(() => {
      expect(openSpy).toHaveBeenCalledWith('https://chatgpt.com', '_blank', 'noopener,noreferrer');
    });

    expect(screen.getByText(/Click the attach button/i)).toBeTruthy();
    expect(screen.getByText(/The chat can only read your resume if it is attached/i)).toBeTruthy();
  });

  it('shows read-only fallback box when clipboard write fails', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Permission denied'));
    Object.assign(navigator, { clipboard: { writeText } });
    vi.spyOn(window, 'open').mockImplementation(() => null);

    render(<AiImportCard onApply={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /^Copy prompt$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Clipboard was blocked/i)).toBeTruthy();
    });
  });

  it('analyzes prose-only, truncated, and valid JSON pastes accurately', () => {
    const prose = analyzePastedReply('Sure! Please attach your resume PDF so I can extract it.');
    expect(prose.status).toBe('error');
    if (prose.status === 'error') expect(prose.kind).toBe('prose');

    const truncated = analyzePastedReply('```json\n{ "schemaVersion": 1, "personal": { "fullName": "Alex"');
    expect(truncated.status).toBe('error');
    if (truncated.status === 'error') expect(truncated.kind).toBe('truncated');

    const valid = analyzePastedReply(
      JSON.stringify({
        schemaVersion: 1,
        personal: { fullName: 'Alex Mercer', email: 'alex@example.com' },
        education: [{ level: 'ug', institution: 'MIT', degree: 'B.S.' }],
        experience: [{ companyName: 'Stripe', designation: 'SWE', startDate: '2022-01' }],
        skills: [{ name: 'TypeScript', category: 'languages' }],
      })
    );
    expect(valid.status).toBe('valid');
  });

  it('renders OverviewView State A (two equal choice cards) and State B (boost card)', () => {
    const onNavigate = vi.fn();
    const { rerender } = render(
      <OverviewView
        profile={null}
        applications={[]}
        readiness={0}
        hasResume={false}
        hasSkills={false}
        educationCount={0}
        experienceCount={0}
        projectsCount={0}
        onNavigate={onNavigate}
      />
    );

    expect(screen.getByText(/Fill everything with AI chat/i)).toBeTruthy();
    expect(screen.getByText(/Upload PDF \(choose profile first\)/i)).toBeTruthy();

    rerender(
      <OverviewView
        profile={{
          personal: { fullName: 'Alex', firstName: 'Alex', lastName: 'Mercer', email: 'a@b.com', phone: '123' },
          address: {},
          links: {},
          preferences: {},
        } as any}
        applications={[]}
        readiness={35}
        hasResume={true}
        hasSkills={true}
        educationCount={0}
        experienceCount={0}
        projectsCount={0}
        onNavigate={onNavigate}
      />
    );

    expect(screen.getByText(/Your profile is at 35%/i)).toBeTruthy();
  });

  it('ResumeVaultView no longer renders the AI card and links to #import', () => {
    render(
      <ResumeVaultView
        resumeList={[]}
        onUpload={vi.fn()}
        onSetActive={vi.fn()}
        onDownload={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(screen.queryByText(/100% Accurate JSON/i)).toBeNull();
    expect(screen.getByText(/Import with AI/i)).toBeTruthy();
  });

  it('round-trips imported JSON -> mapped profile data -> exported JSON cleanly', () => {
    const inputJson = {
      schemaVersion: 1,
      personal: {
        fullName: 'Priya Sharma',
        email: 'priya@example.com',
        phone: '+919876543210',
      },
      address: {
        city: 'Bengaluru',
        state: 'Karnataka',
        country: 'India',
        postalCode: '560001',
      },
      links: {
        linkedInUrl: 'https://linkedin.com/in/priya',
        githubUrl: 'https://github.com/priya',
        portfolioUrl: 'https://priya.dev',
        leetcodeUrl: 'https://leetcode.com/u/priya',
        codeforcesUrl: 'https://codeforces.com/profile/priya',
      },
      otherLinks: [{ label: 'Kaggle', url: 'https://kaggle.com/priya' }],
      education: [
        {
          level: 'ug',
          institution: 'NIT Surathkal',
          degree: 'B.Tech',
          branch: 'Computer Science',
          startYear: '2019',
          graduationYear: '2023',
          cgpa: '8.9',
          cgpaScale: '10',
          coursework: 'OS, DBMS',
        },
      ],
      experience: [
        {
          companyName: 'Razorpay',
          designation: 'Backend Engineer',
          employmentType: 'Full-time',
          startDate: '2023-06',
          currentlyWorking: true,
          description: 'Built settlement APIs.',
          technologies: ['Go', 'Kafka'],
        },
      ],
      projects: [
        {
          name: 'PayFlow',
          shortDescription: 'Distributed ledger',
          detailedDescription: 'Built idempotent ledger.',
          technologies: ['Go', 'PostgreSQL'],
          githubUrl: 'https://github.com/priya/payflow',
        },
      ],
      skills: [{ name: 'Go', category: 'languages' }],
      certificates: [
        {
          name: 'AWS SAA',
          issuer: 'AWS',
          issueDate: '2024-05',
          credentialId: 'AWS-999',
        },
      ],
    };

    const validated = ResumeImportSchema.parse(inputJson);
    const mapped = mapResumeImportToParsedData(validated);
    const exportedJson = JSON.parse(
      JSON.stringify({
        personal: mapped.personal,
        address: mapped.address,
        links: mapped.links,
        education: mapped.education,
        experience: mapped.experience,
        projects: mapped.projects,
        skills: mapped.skills,
        certificates: mapped.certificates,
      })
    );

    expect(exportedJson.personal.fullName).toBe('Priya Sharma');
    expect(exportedJson.personal.firstName).toBe('Priya');
    expect(exportedJson.personal.lastName).toBe('Sharma');
    expect(exportedJson.address.city).toBe('Bengaluru');
    expect(exportedJson.links.leetcodeUrl).toBe('https://leetcode.com/u/priya');
    expect(exportedJson.links.otherLinks[0].label).toBe('Kaggle');
    expect(exportedJson.education[0].institution).toBe('NIT Surathkal');
    expect(exportedJson.education[0].coursework).toBe('OS, DBMS');
    expect(exportedJson.experience[0].companyName).toBe('Razorpay');
    expect(exportedJson.experience[0].currentlyWorking).toBe(true);
    expect(exportedJson.projects[0].name).toBe('PayFlow');
    expect(exportedJson.skills[0].name).toBe('Go');
    expect(exportedJson.certificates[0].name).toBe('AWS SAA');
  });
});
