import { describe, it, expect } from 'vitest';
import {
  AddressBase,
  CertificateBase,
  EducationBase,
  ExperienceBase,
  LinksBase,
  OtherLinkBase,
  PersonalBase,
  ProjectBase,
  RESUME_IMPORT_TEMPLATE as T,
  ResumeImportObject,
  ResumeImportSchema,
  SkillBase,
  isEmptyImport,
  reviewFlags,
} from '../src/services/resumeImport/schema';
import { buildFixRequest, buildResumePrompt } from '../src/prompts/resumeImportPrompt';

const parse = (x: unknown) => ResumeImportSchema.parse(x);
const keys = (o: object) => Object.keys(o).sort();

describe('anti-drift: prompt template and schema stay in sync', () => {
  it('top-level keys match', () => {
    expect(keys(T)).toEqual(keys(ResumeImportObject.shape));
  });

  it('nested keys match for every section', () => {
    const pairs: [string, object, object][] = [
      ['personal', T.personal, PersonalBase.shape],
      ['address', T.address, AddressBase.shape],
      ['links', T.links, LinksBase.shape],
      ['otherLinks', T.otherLinks[0], OtherLinkBase.shape],
      ['education', T.education[0], EducationBase.shape],
      ['experience', T.experience[0], ExperienceBase.shape],
      ['projects', T.projects[0], ProjectBase.shape],
      ['skills', T.skills[0], SkillBase.shape],
      ['certificates', T.certificates[0], CertificateBase.shape],
    ];
    for (const [name, tpl, shape] of pairs) expect(keys(tpl), name).toEqual(keys(shape));
  });

  it('the empty template is valid and imports as empty', () => {
    expect(isEmptyImport(parse(T))).toBe(true);
  });

  it('the schema embedded in the prompt equals the template', () => {
    const m = buildResumePrompt().match(/Schema:\n([\s\S]*?)\n\nReturn the JSON now\./);
    expect(m).not.toBeNull();
    expect(JSON.parse(m![1])).toEqual(T);
  });

  it('never asks for sensitive fields in the schema', () => {
    const schemaPart = buildResumePrompt().split('Schema:\n')[1].toLowerCase();
    for (const bad of ['birth', 'dob', 'gender', 'religion', 'race', 'marital', 'nationality'])
      expect(schemaPart).not.toContain(bad);
  });

  it('fix request lists the problems', () => {
    expect(buildFixRequest(['education[0].level: bad'])).toContain('education[0].level: bad');
  });
});

describe('robustness', () => {
  it('missing sections fall back to empty defaults', () => {
    const r = parse({});
    expect(r.education).toEqual([]);
    expect(r.personal.email).toBe('');
    expect(isEmptyImport(r)).toBe(true);
  });

  it('strips sensitive and unknown keys', () => {
    const r = parse({ personal: { fullName: 'A B', dob: '2000-01-01', gender: 'x' }, religion: 'y' });
    expect(r.personal).not.toHaveProperty('dob');
    expect(r.personal).not.toHaveProperty('gender');
    expect(r).not.toHaveProperty('religion');
  });

  it('rejects a schema version newer than supported', () => {
    expect(ResumeImportSchema.safeParse({ schemaVersion: 2 }).success).toBe(false);
    expect(ResumeImportSchema.safeParse({ schemaVersion: 1 }).success).toBe(true);
  });

  it('accepts null, numbers and arrays where a chat might send them', () => {
    const r = parse({
      personal: { fullName: null, phone: 9876543210 },
      experience: [{ companyName: 'Acme', designation: 'Dev', technologies: 'React, Node.js', description: ['a', 'b'] }],
    });
    expect(r.personal.phone).toBe('9876543210');
    expect(r.experience[0].technologies).toEqual(['React', 'Node.js']);
    expect(r.experience[0].description).toBe('a\nb');
  });
});

describe('personal and links', () => {
  it('derives first and last name from the full name', () => {
    const r = parse({ personal: { fullName: 'Kavya Rai' } });
    expect(r.personal.firstName).toBe('Kavya');
    expect(r.personal.lastName).toBe('Rai');
  });

  it('normalises phone and email', () => {
    const r = parse({ personal: { phone: '+91 73173 37228', email: ' Work.Test@Gmail.com ' } });
    expect(r.personal.phone).toBe('+917317337228');
    expect(r.personal.email).toBe('work.test@gmail.com');
  });

  it('blocks unsafe URL protocols and fixes bare domains', () => {
    const r = parse({ links: { githubUrl: 'javascript:alert(1)', portfolioUrl: 'www.mysite.dev/work' } });
    expect(r.links.githubUrl).toBe('');
    expect(r.links.portfolioUrl).toBe('https://www.mysite.dev/work');
  });

  it('routes a URL to the slot its domain belongs to', () => {
    const r = parse({
      links: { linkedInUrl: 'https://leetcode.com/u/abc', githubUrl: 'https://github.com/abc' },
      otherLinks: [{ label: 'CodeChef', url: 'https://www.codechef.com/users/abc' }],
    });
    expect(r.links.linkedInUrl).toBe('');
    expect(r.links.leetcodeUrl).toBe('https://leetcode.com/u/abc');
    expect(r.links.githubUrl).toBe('https://github.com/abc');
    expect(r.otherLinks).toEqual([{ label: 'CodeChef', url: 'https://www.codechef.com/users/abc' }]);
  });
});

describe('education', () => {
  it('maps level synonyms and falls back to the degree', () => {
    const r = parse({
      education: [
        { level: 'Class XII', institution: 'ABC School', branch: 'Science', board: 'CBSE', percentage: '85%' },
        { level: '', institution: 'XYZ Univ', degree: 'B.Tech', cgpa: '8.56/10' },
        { level: 'Senior Secondary', institution: 'DEF School' },
        { level: 'diploma', institution: 'Poly', degree: 'Diploma in Design' },
      ],
    });
    expect(r.education.map((e) => e.level)).toEqual(['12th', 'ug', '12th', 'other']);
    expect(r.education[0]).toMatchObject({ percentage: '85', cgpa: '' });
    expect(r.education[1]).toMatchObject({ cgpa: '8.56', cgpaScale: '10', percentage: '' });
  });

  it('puts percentages that were typed into cgpa in the percentage field', () => {
    const r = parse({ education: [{ level: '10th', institution: 'S', cgpa: '92%' }] });
    expect(r.education[0]).toMatchObject({ cgpa: '', percentage: '92' });
  });

  it('keeps a 4-point GPA with its scale and flags it for review', () => {
    const r = parse({ education: [{ level: 'ug', institution: 'U', cgpa: '3.8/4.0' }] });
    expect(r.education[0]).toMatchObject({ cgpa: '3.8', cgpaScale: '4' });
    expect(reviewFlags(r).some((f) => f.includes('out of 4'))).toBe(true);
  });

  it('moves a CGPA typed into the percentage field', () => {
    const r = parse({ education: [{ level: 'ug', institution: 'U', percentage: '8.5/10' }] });
    expect(r.education[0]).toMatchObject({ cgpa: '8.5', cgpaScale: '10', percentage: '' });
  });
});

describe('experience, projects, certificates', () => {
  it('normalises dates and employment type', () => {
    const r = parse({
      experience: [
        { companyName: 'A', designation: 'Intern', employmentType: 'internship', startDate: 'Jan 2023', endDate: 'Mar 2023' },
        { companyName: 'B', designation: 'Dev', employmentType: 'Full time', startDate: '07/2023', endDate: 'Present' },
      ],
    });
    expect(r.experience[0]).toMatchObject({ employmentType: 'Internship', startDate: '2023-01', endDate: '2023-03' });
    expect(r.experience[1]).toMatchObject({
      employmentType: 'Full-time', startDate: '2023-07', endDate: '', currentlyWorking: true,
    });
  });

  it('drops empty entries and strips bullet characters', () => {
    const r = parse({
      experience: [{ companyName: '', designation: '' }, { companyName: 'A', designation: 'B', description: '• one\n- two' }],
      projects: [{ name: '' }, { name: 'P', shortDescription: 'x' }],
      certificates: [{ name: '' }, { name: 'CFA', issueDate: '2022' }],
    });
    expect(r.experience).toHaveLength(1);
    expect(r.experience[0].description).toBe('one\ntwo');
    expect(r.projects).toHaveLength(1);
    expect(r.certificates).toEqual([expect.objectContaining({ name: 'CFA', issueDate: '2022' })]);
  });
});

describe('skills', () => {
  it('dedupes case-insensitively and fixes obvious miscategorisation', () => {
    const r = parse({
      skills: [
        { name: 'React', category: 'languages' },
        { name: 'react', category: 'frameworks' },
        { name: 'Excel', category: 'developerTools' },
        { name: 'Public speaking', category: 'Soft skills' },
        { name: 'Rust', category: '' },
        'Git',
      ],
    });
    expect(r.skills).toEqual([
      { name: 'React', category: 'frameworks' },
      { name: 'Excel', category: 'other' },
      { name: 'Public speaking', category: 'other' },
      { name: 'Rust', category: 'languages' },
      { name: 'Git', category: 'developerTools' },
    ]);
  });
});
