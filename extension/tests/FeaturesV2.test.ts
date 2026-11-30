import { describe, it, expect, beforeEach } from 'vitest';
import { WorkdayAdapter } from '../src/adapters/workday/WorkdayAdapter';
import { aiService } from '../src/services/ai/aiService';
import { UserProfile, ProjectRecord, ExperienceRecord } from '../src/types/profile';

describe('Feature 2: Workday Multi-Page Form Wizard Automator', () => {
  let adapter: WorkdayAdapter;

  beforeEach(() => {
    document.body.innerHTML = '';
    adapter = new WorkdayAdapter();
  });

  it('detects Workday step title from data-automation-id="pageHeader"', () => {
    document.body.innerHTML = `
      <div data-automation-id="pageHeader">My Experience</div>
      <form data-automation-id="form">
        <input type="text" name="company" />
      </form>
    `;

    const step = adapter.getCurrentStepTitle(document);
    expect(step).toBe('My Experience');

    const meta = adapter.getMetadata();
    expect(meta.adapterName).toBe('Workday (My Experience)');
  });

  it('detects Workday step title from progressBar active step', () => {
    document.body.innerHTML = `
      <div data-automation-id="progressBar">
        <div aria-current="step">Application Questions</div>
      </div>
    `;

    const step = adapter.getCurrentStepTitle(document);
    expect(step).toBe('Application Questions');
  });

  it('falls back to heading detection for Workday step', () => {
    document.body.innerHTML = `
      <h2>Voluntary Disclosures</h2>
      <div>Some content</div>
    `;

    const step = adapter.getCurrentStepTitle(document);
    expect(step).toBe('Voluntary Disclosures');
  });

  it('scans Workday Work Experience fields correctly without misidentifying company as full name', async () => {
    document.body.innerHTML = `
      <div data-automation-id="workExperienceSection">
        <h3>Work Experience 1</h3>
        <div>
          <label>Job Title *</label>
          <input type="text" data-automation-id="jobTitle" name="jobTitle" />
        </div>
        <div>
          <label>Company *</label>
          <input type="text" data-automation-id="company" name="companyName" />
        </div>
        <div>
          <label>Location</label>
          <input type="text" data-automation-id="location" name="location" />
        </div>
        <div>
          <label>I currently work here</label>
          <input type="checkbox" data-automation-id="currentlyWorkHere" />
        </div>
        <div>
          <label>From *</label>
          <input type="text" data-automation-id="startDate" placeholder="MM/YYYY" />
        </div>
        <div>
          <label>To *</label>
          <input type="text" data-automation-id="endDate" placeholder="MM/YYYY" />
        </div>
        <div>
          <label>Role Description</label>
          <textarea data-automation-id="description"></textarea>
        </div>
      </div>
    `;

    const fields = await adapter.scanForm();
    const jobTitleField = fields.find((f) => f.label?.includes('Job Title'));
    const companyField = fields.find((f) => f.label?.includes('Company'));
    const locField = fields.find((f) => f.label === 'Location');
    const currField = fields.find((f) => f.label?.includes('currently work here'));
    const fromField = fields.find((f) => f.label?.includes('From'));
    const toField = fields.find((f) => f.label?.includes('To'));
    const descField = fields.find((f) => f.label?.includes('Role Description'));

    expect(jobTitleField?.canonicalField).toBe('JOB_TITLE');
    expect(companyField?.canonicalField).toBe('COMPANY_NAME');
    expect(locField?.canonicalField).toBe('JOB_LOCATION');
    expect(currField?.canonicalField).toBe('CURRENTLY_WORKING');
    expect(fromField?.canonicalField).toBe('JOB_START_DATE');
    expect(toField?.canonicalField).toBe('JOB_END_DATE');
    expect(descField?.canonicalField).toBe('ROLE_DESCRIPTION');
  });

  it('safely matches degree options without selecting AS for Bachelor or Engineering degrees', async () => {
    document.body.innerHTML = `
      <div>
        <label>Degree *</label>
        <button data-automation-id="degree" aria-haspopup="listbox">Select Degree</button>
        <div role="listbox">
          <div role="option" data-automation-id="promptOption">Associate of Science (AS)</div>
          <div role="option" data-automation-id="promptOption">Bachelor of Engineering (BE/B.Tech)</div>
          <div role="option" data-automation-id="promptOption">Master of Science (MS)</div>
        </div>
      </div>
    `;

    const fields = await adapter.scanForm();
    const degreeField = fields.find((f) => f.canonicalField === 'DEGREE');
    expect(degreeField).toBeDefined();

    let clickedText = '';
    const options = document.querySelectorAll('[role="option"]');
    options.forEach((opt) => {
      opt.addEventListener('click', () => {
        clickedText = opt.textContent || '';
      });
    });

    await adapter.fillField(degreeField!.id, 'BE/B.Tech');
    expect(clickedText).toBe('Bachelor of Engineering (BE/B.Tech)');
    expect(clickedText).not.toBe('Associate of Science (AS)');
  });
});

describe('Feature 3: Grounded AI Cover Letter Generator', () => {
  const mockProfile: UserProfile = {
    id: 'test-user',
    personal: {
      firstName: 'Samantha',
      lastName: 'Reed',
      fullName: 'Samantha Reed',
      email: 'samantha@example.com',
      phone: '+1 555-987-6543',
    },
    address: {
      addressLine1: '123 Market St',
      city: 'Seattle',
      state: 'WA',
      country: 'United States',
      postalCode: '98101',
    },
    links: {
      linkedInUrl: 'https://linkedin.com/in/samanthareed',
      githubUrl: 'https://github.com/samanthareed',
    },
    preferences: {
      preferredTitles: ['Senior Frontend Engineer'],
      employmentType: ['Full-time'],
      preferredLocations: ['Seattle', 'Remote'],
      workModel: 'Flexible',
      willingToRelocate: false,
      workAuthorizationStatus: 'Authorized to work',
      requiresVisaSponsorship: false,
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const mockProjects: ProjectRecord[] = [
    {
      id: 'proj-1',
      name: 'Distributed Event Queue',
      shortDescription: 'High-throughput event streaming system handling 50k events/sec',
      detailedDescription: 'Engineered with TypeScript, Go, and Kafka',
      problemStatement: 'High broker latency under peak loads',
      technologies: ['TypeScript', 'Go', 'Kafka', 'Redis'],
    },
    {
      id: 'proj-2',
      name: 'Cloud Observability Dashboard',
      shortDescription: 'Real-time telemetry monitoring UI built with React',
      detailedDescription: 'Built with React, WebSockets, and Tailwind CSS',
      technologies: ['React', 'WebSockets', 'Tailwind CSS'],
    },
  ];

  const mockExperience: ExperienceRecord[] = [
    {
      id: 'exp-1',
      companyName: 'Acme Cloud',
      designation: 'Senior Frontend Engineer',
      employmentType: 'Full-time',
      startDate: '2022-01',
      endDate: 'Present',
      currentlyWorking: true,
      description: 'Architected reusable micro-frontend design system across 6 product lines.',
      technologies: ['React', 'TypeScript', 'GraphQL'],
    },
  ];

  it('generates a 3-paragraph Confident cover letter grounded in projects and experience', async () => {
    const res = await aiService.generateCoverLetter({
      companyName: 'Uber',
      jobTitle: 'Senior Software Engineer',
      tone: 'Confident',
      profile: mockProfile,
      projects: mockProjects,
      experience: mockExperience,
    });

    expect(res.coverLetter).toBeDefined();
    expect(res.coverLetter).toContain('Uber');
    expect(res.coverLetter).toContain('Senior Software Engineer');
    expect(res.coverLetter).toContain('Samantha Reed');
    expect(res.coverLetter).toContain('Distributed Event Queue');
    expect(res.coverLetter).toContain('Acme Cloud');
    expect(res.tone).toBe('Confident');

    // Verify 3 paragraphs (separated by double newlines before closing)
    const paragraphs = res.coverLetter.split('\n\n').filter((p) => !p.startsWith('Sincerely'));
    expect(paragraphs.length).toBeGreaterThanOrEqual(3);
  });

  it('generates a Technical tone cover letter with architecture focus', async () => {
    const res = await aiService.generateCoverLetter({
      companyName: 'Datadog',
      jobTitle: 'Distributed Systems Engineer',
      tone: 'Technical',
      profile: mockProfile,
      projects: mockProjects,
      experience: mockExperience,
    });

    expect(res.coverLetter).toContain('Datadog');
    expect(res.coverLetter).toContain('systems design');
    expect(res.coverLetter).toContain('Distributed Event Queue');
    expect(res.tone).toBe('Technical');
  });

  it('generates an Enthusiastic tone cover letter with passion focus', async () => {
    const res = await aiService.generateCoverLetter({
      companyName: 'Airbnb',
      jobTitle: 'Staff Frontend Engineer',
      tone: 'Enthusiastic',
      profile: mockProfile,
      projects: mockProjects,
      experience: mockExperience,
    });

    expect(res.coverLetter).toContain('Airbnb');
    expect(res.coverLetter).toContain('thrilled');
    expect(res.tone).toBe('Enthusiastic');
  });
});

describe('Feature A: Smart Job Description ATS Match & Skill Gap Analyzer', () => {
  it('correctly calculates match score and identifies missing vs matched skills', async () => {
    const jobDescription = `
      We are looking for a Senior Full Stack Engineer.
      Requirements:
      - Deep expertise in React, TypeScript, and Node.js
      - Experience with PostgreSQL, Redis, and Docker
      - Familiarity with Kubernetes, AWS, and GraphQL is a plus.
    `;

    const userSkills = ['React', 'TypeScript', 'Node.js', 'PostgreSQL'];
    const analysis = await aiService.analyzeJobDescription(jobDescription, userSkills);

    expect(analysis.matchScore).toBeGreaterThan(0);
    expect(analysis.matchedSkills).toContain('react');
    expect(analysis.matchedSkills).toContain('typescript');
    expect(analysis.matchedSkills).toContain('node.js');
    expect(analysis.matchedSkills).toContain('postgresql');

    expect(analysis.missingSkills).toContain('redis');
    expect(analysis.missingSkills).toContain('docker');
    expect(analysis.missingSkills).toContain('kubernetes');
    expect(analysis.missingSkills).toContain('aws');
    expect(analysis.missingSkills).toContain('graphql');

    expect(analysis.tips.length).toBeGreaterThan(0);
    expect(analysis.summary).toBeDefined();
  });
});

describe('Feature C: Pipeline CSV Export', () => {
  it('formats tracked applications into RFC 4180 compliant CSV', async () => {
    const { applicationService } = await import('../src/services/applicationService');
    const apps = [
      {
        id: 'app-1',
        companyName: 'Google',
        jobTitle: 'Software Engineer III',
        jobUrl: 'https://careers.google.com/jobs/1',
        applicationDate: '2026-03-01T10:00:00.000Z',
        status: 'Interview' as const,
        notes: 'Round 1 technical phone screen went well',
        createdAt: '2026-03-01T10:00:00.000Z',
        updatedAt: '2026-03-01T10:00:00.000Z',
      },
      {
        id: 'app-2',
        companyName: 'Stripe, Inc.',
        jobTitle: 'Backend Engineer',
        jobUrl: 'https://stripe.com/jobs/2',
        applicationDate: '2026-03-02T12:00:00.000Z',
        status: 'Offer' as const,
        notes: 'Offer letter received with equity grant',
        createdAt: '2026-03-02T12:00:00.000Z',
        updatedAt: '2026-03-02T12:00:00.000Z',
      },
    ];

    const csv = applicationService.exportToCSV(apps);
    expect(csv).toContain('Company,Job Title,Platform,Status,Application Date,Job URL,Notes');
    expect(csv).toContain('"Google","Software Engineer III","Company Portal","Interview"');
    expect(csv).toContain('"Stripe, Inc.","Backend Engineer","Company Portal","Offer"');
  });
});
