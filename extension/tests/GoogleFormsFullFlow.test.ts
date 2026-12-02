import { describe, it, expect, beforeEach, vi } from 'vitest';
import { GoogleFormsAdapter } from '../src/adapters/google/GoogleFormsAdapter';
import { domScanner } from '../src/content/domScanner';
import { autofillEngine } from '../src/content/autofillEngine';
import { aiService } from '../src/services/ai/aiService';
import { ResumeParserService } from '../src/services/pdf/resumeParserService';
import { UserProfile, ProjectRecord, ExperienceRecord, EducationRecord } from '../src/types/profile';

vi.mock('../src/services/storage/chromeStorage', () => ({
  chromeStorageClient: {
    getSettings: vi.fn().mockResolvedValue({ aiEnabled: false }),
  },
}));

vi.mock('../src/services/answerService', () => ({
  answerService: {
    getAnswers: vi.fn().mockResolvedValue([]),
  },
}));

const mockProfile: UserProfile = {
  id: 'user-1',
  personal: {
    firstName: 'Raj',
    lastName: 'Sharma',
    fullName: 'Raj Sharma',
    email: 'raj@example.com',
    phone: '+91 9876543210',
  },
  address: {
    addressLine1: '123 MG Road',
    city: 'Bengaluru',
    state: 'Karnataka',
    country: 'India',
    postalCode: '560001',
  },
  links: {
    linkedInUrl: 'https://linkedin.com/in/rajsharma',
    githubUrl: 'https://github.com/rajsharma',
    portfolioUrl: 'https://rajsharma.dev',
    resumeDriveUrl: 'https://drive.google.com/file/d/abc123/view',
    leetcodeUrl: 'https://leetcode.com/u/rajsharma',
    codeforcesUrl: 'https://codeforces.com/profile/rajsharma',
    codechefUrl: 'https://codechef.com/users/rajsharma',
    gfgUrl: 'https://www.geeksforgeeks.org/user/rajsharma',
  },
  preferences: {
    preferredTitles: ['Software Engineer'],
    employmentType: ['Full-time'],
    preferredLocations: ['Bengaluru'],
    workModel: 'Hybrid',
    noticePeriodDays: '0',
    willingToRelocate: true,
    workAuthorizationStatus: 'Authorized',
    requiresVisaSponsorship: false,
    expectedCompensation: '1500000',
    currentCompensation: '1000000',
  },
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

(mockProfile as any).skills = [
  { id: 's1', name: 'TypeScript', category: 'languages' },
  { id: 's2', name: 'JavaScript', category: 'languages' },
  { id: 's3', name: 'Python', category: 'languages' },
  { id: 's4', name: 'C++', category: 'languages' },
  { id: 's5', name: 'React', category: 'frameworks' },
  { id: 's6', name: 'Node.js', category: 'frameworks' },
  { id: 's7', name: 'PostgreSQL', category: 'databases' },
  { id: 's8', name: 'Docker', category: 'developerTools' },
  { id: 's9', name: 'Git', category: 'developerTools' },
];

const mockEducation: EducationRecord[] = [
  {
    id: 'edu-ug',
    level: 'ug',
    institution: 'NIT Karnataka',
    degree: 'B.Tech',
    branch: 'Computer Science and Engineering',
    startYear: '2021',
    graduationYear: '2025',
    cgpa: '8.9',
  },
  {
    id: 'edu-12',
    level: '12th',
    institution: 'Delhi Public School',
    degree: '12th',
    branch: 'Science',
    startYear: '2019',
    graduationYear: '2021',
    cgpa: '',
    percentage: '94.5%',
  },
  {
    id: 'edu-10',
    level: '10th',
    institution: 'Delhi Public School',
    degree: '10th',
    branch: 'General',
    startYear: '2017',
    graduationYear: '2019',
    cgpa: '',
    percentage: '96.0%',
  },
];

const mockProjects: ProjectRecord[] = [
  {
    id: 'p1',
    name: 'ApplyMate',
    shortDescription: 'Built a Chrome extension for intelligent ATS form autofill and RAG-based answer drafting',
    detailedDescription: '• Engineered DOM scanner and adapter registry reducing form fill time by 85%\n• Implemented client-side RAG answer synthesis',
    problemStatement: 'Manual job applications require repetitive data entry across incompatible ATS platforms',
    contribution: 'Architected the adapter registry, DOM scanner, and contextual RAG engine',
    githubUrl: 'https://github.com/rajsharma/applymate',
    liveUrl: 'https://applymate.vercel.app',
    technologies: ['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'Docker'],
  },
  {
    id: 'p2',
    name: 'StreamQueue',
    shortDescription: 'Distributed job queue and rate-limited webhook dispatcher handling 10k jobs/min',
    detailedDescription: '• Built Redis-backed worker pool with exponential backoff retries',
    problemStatement: 'Preventing webhook delivery drops during traffic spikes',
    contribution: 'Implemented Redis Lua rate limiter and dead-letter queue recovery',
    githubUrl: 'https://github.com/rajsharma/streamqueue',
    liveUrl: 'https://streamqueue.onrender.com',
    technologies: ['Go', 'Redis', 'Docker', 'PostgreSQL'],
  },
];

const mockExperience: ExperienceRecord[] = [
  {
    id: 'exp-1',
    companyName: 'Acme Tech',
    designation: 'Software Engineer Intern',
    employmentType: 'Internship',
    startDate: '2024-05',
    endDate: '2024-08',
    currentlyWorking: false,
    description: 'Developed REST APIs and optimized PostgreSQL queries for internal analytics dashboards',
    technologies: ['TypeScript', 'Node.js', 'PostgreSQL', 'Git'],
  },
];

describe('Google Forms 104-Question Mapping & AI Flow', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('accurately maps Google Forms fields without misidentifying 10th/12th, city, project URLs, or narratives', async () => {
    document.body.innerHTML = `
      <div role="listitem" class="Qr7Oae">
        <div class="geS5n">
          <div role="heading" class="M7eMe">Current City and State *</div>
          <input type="text" />
        </div>
      </div>
      <div role="listitem" class="Qr7Oae">
        <div class="geS5n">
          <div role="heading" class="M7eMe">Resume Link (Google Drive or another accessible link) *</div>
          <input type="text" />
        </div>
      </div>
      <div role="listitem" class="Qr7Oae">
        <div class="geS5n">
          <div role="heading" class="M7eMe">Degree and Specialization *</div>
          <input type="text" />
        </div>
      </div>
      <div role="listitem" class="Qr7Oae">
        <div class="geS5n">
          <div role="heading" class="M7eMe">CGPA / Percentage</div>
          <input type="text" />
        </div>
      </div>
      <div role="listitem" class="Qr7Oae">
        <div class="geS5n">
          <div role="heading" class="M7eMe">12th Grade Percentage</div>
          <input type="text" />
        </div>
      </div>
      <div role="listitem" class="Qr7Oae">
        <div class="geS5n">
          <div role="heading" class="M7eMe">10th Grade Percentage</div>
          <input type="text" />
        </div>
      </div>
      <div role="listitem" class="Qr7Oae">
        <div class="geS5n">
          <div role="heading" class="M7eMe">Project 1: Explain the project in detail. What problem does it solve? *</div>
          <textarea></textarea>
        </div>
      </div>
      <div role="listitem" class="Qr7Oae">
        <div class="geS5n">
          <div role="heading" class="M7eMe">Project 1: Live Deployment URL</div>
          <input type="text" />
        </div>
      </div>
      <div role="listitem" class="Qr7Oae">
        <div class="geS5n">
          <div role="heading" class="M7eMe">Project 1: GitHub Repository URL</div>
          <input type="text" />
        </div>
      </div>
      <div role="listitem" class="Qr7Oae">
        <div class="geS5n">
          <div role="heading" class="M7eMe">Project 1: Technologies / Tech Stack Used *</div>
          <input type="text" />
        </div>
      </div>
      <div role="listitem" class="Qr7Oae">
        <div class="geS5n">
          <div role="heading" class="M7eMe">Project 2: GitHub Repository URL</div>
          <input type="text" />
        </div>
      </div>
      <div role="listitem" class="Qr7Oae">
        <div class="geS5n">
          <div role="heading" class="M7eMe">LeetCode Profile URL</div>
          <input type="text" />
        </div>
      </div>
      <div role="listitem" class="Qr7Oae">
        <div class="geS5n">
          <div role="heading" class="M7eMe">What is your availability? *</div>
          <div role="radiogroup">
            <div role="radio" aria-label="Immediately" data-value="Immediately"></div>
            <div role="radio" aria-label="Within 15 days" data-value="Within 15 days"></div>
          </div>
        </div>
      </div>
      <div role="listitem" class="Qr7Oae">
        <div class="geS5n">
          <div role="heading" class="M7eMe">Programming Languages You Know *</div>
          <div role="group">
            <div role="checkbox" aria-label="C" data-value="C"></div>
            <div role="checkbox" aria-label="C++" data-value="C++"></div>
            <div role="checkbox" aria-label="Java" data-value="Java"></div>
            <div role="checkbox" aria-label="Python" data-value="Python"></div>
            <div role="checkbox" aria-label="JavaScript" data-value="JavaScript"></div>
            <div role="checkbox" aria-label="TypeScript" data-value="TypeScript"></div>
          </div>
        </div>
      </div>
    `;

    const adapter = new GoogleFormsAdapter();
    const fields = await adapter.scanForm();

    // Should NOT duplicate nested .geS5n inside [role="listitem"]
    expect(fields.length).toBe(14);

    expect(fields[0].canonicalField).toBe('FULL_LOCATION');
    expect(fields[1].canonicalField).toBe('RESUME_URL');
    expect(fields[2].canonicalField).toBe('DEGREE_AND_SPECIALIZATION');
    expect(fields[3].canonicalField).toBe('CGPA');
    expect(fields[4].canonicalField).toBe('CLASS_12_PERCENTAGE');
    expect(fields[5].canonicalField).toBe('CLASS_10_PERCENTAGE');
    expect(fields[6].canonicalField).toBeUndefined(); // Narrative question stays unmatched for AI
    expect(fields[7].canonicalField).toBe('PROJECT_1_LIVE_URL');
    expect(fields[8].canonicalField).toBe('PROJECT_1_GITHUB_URL');
    expect(fields[9].canonicalField).toBe('PROJECT_1_TECH_STACK');
    expect(fields[10].canonicalField).toBe('PROJECT_2_GITHUB_URL');
    expect(fields[11].canonicalField).toBe('LEETCODE_URL');
    expect(fields[12].canonicalField).toBe('NOTICE_PERIOD');

    // Test multi-select checkbox filling (must NOT click C or Java when filling C++, Python, JavaScript, TypeScript)
    const progLangField = fields[13];
    const clicked: string[] = [];
    document.querySelectorAll<HTMLElement>('[role="checkbox"]').forEach((cb) => {
      cb.addEventListener('click', () => {
        clicked.push(cb.getAttribute('aria-label') || '');
      });
    });

    const fillRes = await adapter.fillField(progLangField.id, 'C++, Python, JavaScript, TypeScript');
    expect(fillRes.success).toBe(true);
    expect(clicked).toEqual(['C++', 'Python', 'JavaScript', 'TypeScript']);
  });

  it('answers all Technical Familiarity MCQs & Behavioral MCQs accurately', async () => {
    const mcqs: { q: string; opts: string[]; expected: string }[] = [
      { q: '1. Which data structure follows LIFO?', opts: ['Queue', 'Stack', 'Linked List', 'Tree'], expected: 'Stack' },
      { q: '2. What is the average time complexity of searching in a hash table?', opts: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'], expected: 'O(1)' },
      { q: '3. Which HTTP method is generally used to retrieve data?', opts: ['POST', 'PUT', 'GET', 'DELETE'], expected: 'GET' },
      { q: '4. Which SQL command is used to retrieve records?', opts: ['INSERT', 'UPDATE', 'SELECT', 'DELETE'], expected: 'SELECT' },
      { q: '5. What does Git primarily help developers with?', opts: ['Database management', 'Version control', 'UI design', 'Cloud hosting'], expected: 'Version control' },
      { q: '6. Which of the following is commonly used for API testing?', opts: ['Postman', 'Photoshop', 'Excel', 'Figma'], expected: 'Postman' },
      { q: '7. What is the main purpose of unit testing?', opts: ['Test individual units of code', 'Deploy an application', 'Design a database', 'Write documentation only'], expected: 'Test individual units of code' },
      { q: '8. Which data structure is commonly used in BFS?', opts: ['Stack', 'Queue', 'Heap', 'Hash Set'], expected: 'Queue' },
      { q: '9. What does REST stand for?', opts: ['Representational State Transfer', 'Remote Execution System Tool'], expected: 'Representational State Transfer' },
      { q: '10. What is the primary purpose of an index in a database?', opts: ['Increase storage size', 'Improve data retrieval speed'], expected: 'Improve data retrieval speed' },
      { q: 'If you cannot complete a task before the deadline, what would you do?', opts: ['Inform the team early and explain the blocker', 'Wait until the deadline passes'], expected: 'Inform the team early and explain the blocker' },
      { q: 'I confirm that the information provided in this application is accurate.', opts: ['Yes, I confirm'], expected: 'Yes, I confirm' },
    ];

    for (const item of mcqs) {
      const res = await aiService.generateAnswer(
        item.q,
        mockProfile,
        mockProjects,
        mockExperience,
        mockEducation,
        item.opts.map((o) => ({ label: o, value: o })),
        'radio'
      );
      expect(res.answer).toBe(item.expected);
    }
  });

  it('selects matching programming language & tech stack checkboxes from profile', async () => {
    const res = await aiService.generateAnswer(
      'Programming Languages You Know',
      mockProfile,
      mockProjects,
      mockExperience,
      mockEducation,
      ['C', 'C++', 'Java', 'Python', 'JavaScript', 'TypeScript', 'Go', 'Other'].map((o) => ({ label: o, value: o })),
      'checkbox'
    );
    expect(res.answer).toContain('C++');
    expect(res.answer).toContain('Python');
    expect(res.answer).toContain('JavaScript');
    expect(res.answer).toContain('TypeScript');
    expect(res.answer).toContain('Go');
    expect(res.answer).not.toMatch(/(?:^|,\s*)C(?:,|$)/);
    expect(res.answer).not.toMatch(/(?:^|,\s*)Java(?:,|$)/);
  });

  it('generates grounded answers for Project 1, Project 2, DSA, and Behavioral open-ended questions', async () => {
    const p2Explain = await aiService.generateAnswer(
      'Project 2: Explain the project and the problem it solves.',
      mockProfile,
      mockProjects,
      mockExperience,
      mockEducation
    );
    expect(p2Explain.answer).toContain('StreamQueue');

    const p1Contrib = await aiService.generateAnswer(
      'Project 1: What was your individual contribution?',
      mockProfile,
      mockProjects,
      mockExperience,
      mockEducation
    );
    expect(p1Contrib.answer).toContain('ApplyMate');

    const p1Improve = await aiService.generateAnswer(
      'Project 1: If you had more time, what would you improve?',
      mockProfile,
      mockProjects,
      mockExperience,
      mockEducation
    );
    expect(p1Improve.answer).toContain('ApplyMate');

    const dsaApproach = await aiService.generateAnswer(
      'Describe your approach to solving a difficult DSA problem.',
      mockProfile,
      mockProjects,
      mockExperience,
      mockEducation
    );
    expect(dsaApproach.answer.length).toBeGreaterThan(40);

    const debugQ = await aiService.generateAnswer(
      'How do you debug an issue when your code does not work?',
      mockProfile,
      mockProjects,
      mockExperience,
      mockEducation
    );
    expect(debugQ.answer.length).toBeGreaterThan(40);

    const mistakeQ = await aiService.generateAnswer(
      'Describe a situation where you made a mistake. What did you learn?',
      mockProfile,
      mockProjects,
      mockExperience,
      mockEducation
    );
    expect(mistakeQ.answer.length).toBeGreaterThan(40);
  });

  it('extracts coding profile links (LeetCode, Codeforces, CodeChef, GFG) during resume parsing', () => {
    const sampleResume = `
      Raj Sharma
      raj@example.com | +91 9876543210 | Bengaluru, Karnataka
      https://linkedin.com/in/rajsharma | https://github.com/rajsharma
      https://leetcode.com/u/rajsharma | https://codeforces.com/profile/rajsharma
      https://codechef.com/users/rajsharma | https://www.geeksforgeeks.org/user/rajsharma
    `;
    const parsed = ResumeParserService.parse(sampleResume);
    expect(parsed.links.leetcodeUrl).toBe('https://leetcode.com/u/rajsharma');
    expect(parsed.links.codeforcesUrl).toBe('https://codeforces.com/profile/rajsharma');
    expect(parsed.links.codechefUrl).toBe('https://codechef.com/users/rajsharma');
    expect(parsed.links.gfgUrl).toBe('https://www.geeksforgeeks.org/user/rajsharma');
  });

  it('maps Prefix/Salutation select to PREFIX (not JOB_TITLE) and selects India instead of British Indian Ocean Territory', async () => {
    document.body.innerHTML = `
      <form>
        <label for="prefix-sel">Title</label>
        <select id="prefix-sel" name="prefix">
          <option value="-None-">-None-</option>
          <option value="Mr.">Mr.</option>
          <option value="Mrs.">Mrs.</option>
          <option value="Ms.">Ms.</option>
          <option value="Dr.">Dr.</option>
        </select>

        <label for="country-sel">Country</label>
        <select id="country-sel" name="country">
          <option value="">Select</option>
          <option value="British Indian Ocean Territory">British Indian Ocean Territory</option>
          <option value="India">India</option>
          <option value="United States">United States</option>
        </select>
      </form>
    `;

    const fields = domScanner.scan();
    expect(fields[0].canonicalField).toBe('PREFIX');
    expect(fields[1].canonicalField).toBe('COUNTRY');

    await autofillEngine.fillField(fields[0].id, 'Mr');
    await autofillEngine.fillField(fields[1].id, 'India');

    const prefixEl = document.getElementById('prefix-sel') as HTMLSelectElement;
    const countryEl = document.getElementById('country-sel') as HTMLSelectElement;
    expect(prefixEl.value).toBe('Mr.');
    expect(countryEl.value).toBe('India');
  });
});
