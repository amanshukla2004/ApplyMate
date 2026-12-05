/*
 * Purpose: Zod v1 validation and normalization schema for AI-imported resume JSON, stripping sensitive/unknown keys and normalizing URLs, phones, dates, and skills.
 * Main exports/functions: ResumeImportSchema, ResumeImportData, RESUME_IMPORT_TEMPLATE, isEmptyImport, reviewFlags, and sub-schemas.
 * Connections: Imports zod and security helpers; imported by resumeImportPrompt.ts, AiImportCard.tsx, and ResumeImportSchema.test.ts.
 * Assumptions/risks: Enforces schemaVersion === 1; strips DOB/gender/race/religion even if returned by an external LLM.
 */
/**
 * ResumeImportSchema — Lenient-input, strict-output Zod v1 schema that normalizes
 * AI-chat-returned resume JSON into typed profile, education, experience, project,
 * skill, and certificate records while stripping sensitive/unknown keys.
 * Connects with: `prompts/resumeImportPrompt.ts` and `components/import/AiImportCard.tsx`.
 */
import { z } from 'zod';

/**
 * Resume import schema (v1).
 *
 * The chat is lenient-input, we are strict-output: every field accepts null / missing /
 * numbers / arrays where a chat might send them, and is normalised to the exact shape
 * the profile expects. Unknown keys (DOB, gender, etc.) are stripped by Zod's default
 * object behaviour, so sensitive data can never slip into the profile.
 *
 * NOTE: URL checks here mirror utils/security.ts. If that file already exports a URL
 * validator, swap `toUrl` below to call it so there is a single source of truth.
 */

export const CURRENT_SCHEMA_VERSION = 1;

export const EDUCATION_LEVELS = ['10th', '12th', 'ug', 'pg', 'other'] as const;
export const EMPLOYMENT_TYPES = [
  'Full-time',
  'Part-time',
  'Internship',
  'Contract',
  'Freelance',
  'Volunteer',
  'Other',
] as const;
export const SKILL_CATEGORIES = [
  'languages',
  'frameworks',
  'databases',
  'cloud',
  'developerTools',
  'other',
] as const;

export type EducationLevel = (typeof EDUCATION_LEVELS)[number];
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number] | '';
export type SkillCategory = (typeof SKILL_CATEGORIES)[number];

/* ------------------------------------------------------------------ */
/* Text helpers                                                        */
/* ------------------------------------------------------------------ */

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\uFEFF]/g;

const cap = (s: string, max: number) =>
  s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s;

const oneLine = (s: string) => s.replace(CONTROL, '').replace(/\s+/g, ' ').trim();

const multiLine = (s: string) =>
  s
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL, '')
    .split('\n')
    .map((l) =>
      l
        .replace(/[ \t\u00A0]+/g, ' ')
        .trim()
        .replace(/^[-•*▪●]\s+/, ''),
    )
    .filter(Boolean)
    .join('\n');

const rawText = z
  .union([
    z.string(),
    z.number(),
    z.null(),
    z.array(z.union([z.string(), z.number()])),
  ])
  .optional();
type Raw = z.output<typeof rawText>;

const asText = (v: Raw, joiner = ' ') =>
  v == null ? '' : Array.isArray(v) ? v.map(String).join(joiner) : String(v);

const line = (max = 300) => rawText.transform((v) => cap(oneLine(asText(v)), max));
const block = (max = 3000) =>
  rawText.transform((v) => cap(multiLine(asText(v, '\n')), max));

const bool = z
  .union([z.boolean(), z.string(), z.number(), z.null()])
  .optional()
  .transform(
    (v) => v === true || v === 1 || (typeof v === 'string' && /^(true|yes|y|1)$/i.test(v.trim())),
  );

const strList = (maxItems = 30, maxLen = 80) =>
  z
    .union([z.array(z.union([z.string(), z.number()])), z.string(), z.null()])
    .optional()
    .transform((v) => {
      const items = Array.isArray(v) ? v.map(String) : typeof v === 'string' ? v.split(/[,;\n|]/) : [];
      const seen = new Set<string>();
      const out: string[] = [];
      for (const it of items) {
        const c = cap(oneLine(it), maxLen);
        const k = c.toLowerCase();
        if (c && !seen.has(k)) {
          seen.add(k);
          out.push(c);
        }
        if (out.length >= maxItems) break;
      }
      return out;
    });

/* ------------------------------------------------------------------ */
/* Value normalisers                                                   */
/* ------------------------------------------------------------------ */

const toUrl = (s: string): string => {
  let u = oneLine(s);
  if (!u) return '';
  // Block javascript:, data:, mailto:, file:, etc. Only http(s) is allowed.
  if (/^[a-z][a-z0-9+.-]*:/i.test(u) && !/^https?:\/\//i.test(u)) return '';
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u.replace(/^\/\//, '');
  u = u.replace(/^http:\/\//i, 'https://');
  try {
    const parsed = new URL(u);
    if (!parsed.hostname.includes('.')) return '';
    const out = parsed.toString();
    return out.length > 500 ? '' : out.replace(/\/$/, '');
  } catch {
    return '';
  }
};

const toEmail = (s: string): string => {
  const e = oneLine(s).toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : '';
};

const toPhone = (s: string): string => {
  const t = oneLine(s);
  const digits = t.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return '';
  return (t.startsWith('+') ? '+' : '') + digits;
};

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const PRESENT = /^(present|current|ongoing|now|till date|to date|today)$/i;

const toYear = (s: string): string => oneLine(s).match(/\b(?:19|20)\d{2}\b/)?.[0] ?? '';

/** Returns "YYYY-MM", "YYYY" or "". */
const toYearMonth = (s: string): string => {
  const t = oneLine(s).toLowerCase();
  if (!t || PRESENT.test(t)) return '';
  let m = t.match(/^((?:19|20)\d{2})[-/.](\d{1,2})$/);
  if (m && +m[2] >= 1 && +m[2] <= 12) return `${m[1]}-${m[2].padStart(2, '0')}`;
  m = t.match(/^(\d{1,2})[-/.]((?:19|20)\d{2})$/);
  if (m && +m[1] >= 1 && +m[1] <= 12) return `${m[2]}-${m[1].padStart(2, '0')}`;
  m = t.match(/^([a-z]{3,9})\.?,?\s+((?:19|20)\d{2})$/);
  if (m) {
    const i = MONTHS.indexOf(m[1].slice(0, 3));
    if (i >= 0) return `${m[2]}-${String(i + 1).padStart(2, '0')}`;
  }
  return toYear(t);
};

/* ---- scores ---- */

const fmt = (n: number) => String(Math.round(n * 100) / 100);

function parseScore(s: string): { value: number; scale: number | null; isPercent: boolean } | null {
  const t = s.replace(/,/g, '.');
  const m = t.match(/\d+(?:\.\d+)?/);
  if (!m) return null;
  const frac = t.match(/\/\s*(\d+(?:\.\d+)?)/);
  return {
    value: parseFloat(m[0]),
    scale: frac ? parseFloat(frac[1]) : null,
    isPercent: /%|percent/i.test(t),
  };
}

/** Puts the score in the right field: CGPA (with its scale) or percentage. */
function normaliseScores(cgpaRaw: string, scaleRaw: string, pctRaw: string) {
  let cgpa = '';
  let cgpaScale = '';
  let percentage = '';

  const c = parseScore(cgpaRaw);
  if (c) {
    if (c.isPercent || c.scale === 100 || (c.scale === null && c.value > 10)) {
      if (c.value <= 100) percentage = fmt(c.value);
    } else {
      cgpa = fmt(c.value);
      if (c.scale) cgpaScale = String(c.scale);
    }
  }

  const p = parseScore(pctRaw);
  if (p && p.value <= 100) {
    if (p.scale !== null && p.scale <= 10 && !p.isPercent) {
      // chat put a CGPA like "8.5/10" into the percentage field
      if (!cgpa) {
        cgpa = fmt(p.value);
        cgpaScale = String(p.scale);
      }
    } else if (!percentage) {
      percentage = fmt(p.value);
    }
  }

  if (cgpa && !cgpaScale) {
    const s = parseInt(scaleRaw.replace(/\D/g, ''), 10);
    if ([4, 5, 10].includes(s)) cgpaScale = String(s);
  }
  return { cgpa, cgpaScale, percentage };
}

/* ---- education level ---- */

const LEVEL_RULES: [EducationLevel, RegExp][] = [
  [
    '12th',
    /\b(?:12|xii|twelfth|hsc|intermediate|senior secondary|higher secondary|puc|plus two)\b|\b12th\b|\+\s*2\b|class\s*(?:12|xii)\b/i,
  ],
  [
    '10th',
    /\b(?:10|x|tenth|ssc|matric(?:ulation)?|secondary|gcse|igcse)\b|\b10th\b|class\s*(?:10|x)\b/i,
  ],
  [
    'pg',
    /\b(?:pg|post\s*graduat\w*|master\w*|m\.?\s?tech|m\.?\s?e|m\.?\s?sc|m\.?\s?com|m\.?\s?a|mca|mba|llm|m\.?\s?phil|ms|md)\b/i,
  ],
  [
    'ug',
    /\b(?:ug|under\s*graduat\w*|bachelor\w*|b\.?\s?tech|b\.?\s?e|b\.?\s?sc|b\.?\s?com|b\.?\s?a|bca|bba|b\.?\s?ed|llb|mbbs|bds|b\.?\s?pharm|b\.?\s?arch|b\.?\s?des)\b/i,
  ],
];

const matchLevel = (s: string) => LEVEL_RULES.find(([, re]) => re.test(s))?.[0];

const toLevel = (level: string, degree: string): EducationLevel => {
  const exact = EDUCATION_LEVELS.find((l) => l === level.toLowerCase());
  if (exact && exact !== 'other') return exact;
  return matchLevel(level) ?? matchLevel(degree) ?? 'other';
};

/* ---- employment type ---- */

const toEmploymentType = (s: string): EmploymentType => {
  const t = s.toLowerCase();
  if (!t) return '';
  if (/intern|trainee|apprentice/.test(t)) return 'Internship';
  if (/part[\s-]?time/.test(t)) return 'Part-time';
  if (/full[\s-]?time|permanent|regular/.test(t)) return 'Full-time';
  if (/freelanc|self[\s-]?employed/.test(t)) return 'Freelance';
  if (/contract|temporary|consult/.test(t)) return 'Contract';
  if (/volunteer/.test(t)) return 'Volunteer';
  return 'Other';
};

/* ---- skills ---- */

const SKILL_DICTIONARY: Record<SkillCategory, string[]> = {
  languages: [
    'javascript', 'js', 'typescript', 'ts', 'python', 'java', 'c', 'c++', 'c#', 'go', 'golang',
    'rust', 'kotlin', 'swift', 'php', 'ruby', 'html', 'html5', 'css', 'css3', 'bash', 'shell',
    'r', 'dart', 'scala', 'matlab', 'perl',
  ],
  frameworks: [
    'react', 'react.js', 'reactjs', 'next.js', 'nextjs', 'angular', 'vue', 'vue.js', 'node.js',
    'nodejs', 'express', 'express.js', 'django', 'flask', 'fastapi', 'spring', 'spring boot',
    'tailwind', 'tailwind css', 'bootstrap', 'redux', '.net', 'asp.net', 'laravel', 'flutter',
    'react native', 'jquery', 'pytorch', 'tensorflow', 'scikit-learn', 'pandas', 'numpy',
  ],
  databases: [
    'mysql', 'postgresql', 'postgres', 'mongodb', 'redis', 'sqlite', 'firebase', 'oracle',
    'dynamodb', 'cassandra', 'elasticsearch', 'sql server', 'mariadb', 'supabase',
  ],
  cloud: [
    'aws', 'amazon web services', 'azure', 'gcp', 'google cloud', 'docker', 'kubernetes',
    'terraform', 'vercel', 'netlify', 'heroku', 'ci/cd', 'jenkins', 'github actions',
  ],
  developerTools: [
    'git', 'github', 'gitlab', 'bitbucket', 'vs code', 'visual studio code', 'postman', 'jira',
    'figma', 'linux', 'npm', 'webpack', 'vite', 'intellij', 'eclipse', 'android studio', 'swagger',
  ],
  other: [
    'excel', 'microsoft excel', 'ms excel', 'word', 'powerpoint', 'tally', 'sap', 'photoshop',
    'illustrator', 'canva', 'power bi', 'tableau', 'google sheets', 'communication',
    'leadership', 'teamwork',
  ],
};

const SKILL_LOOKUP = new Map<string, SkillCategory>(
  Object.entries(SKILL_DICTIONARY).flatMap(([cat, names]) =>
    names.map((n) => [n, cat as SkillCategory] as const),
  ),
);

const toSkillCategory = (s: string): SkillCategory => {
  const t = s.toLowerCase();
  if (/spoken|human|natural/.test(t)) return 'other';
  if (/language|programming/.test(t)) return 'languages';
  if (/framework|librar/.test(t)) return 'frameworks';
  if (/database|\bdb\b|data store/.test(t)) return 'databases';
  if (/cloud|devops|infra/.test(t)) return 'cloud';
  if (/developer|dev\s?tool|tooling/.test(t)) return 'developerTools';
  return 'other';
};

/* ------------------------------------------------------------------ */
/* Section schemas (bases are exported so tests can compare key sets)  */
/* ------------------------------------------------------------------ */

const url = rawText.transform((v) => toUrl(asText(v)));
const yearMonth = rawText.transform((v) => toYearMonth(asText(v)));
const year = rawText.transform((v) => toYear(asText(v)));

export const PersonalBase = z.object({
  fullName: line(120),
  firstName: line(60),
  lastName: line(60),
  email: rawText.transform((v) => toEmail(asText(v))),
  phone: rawText.transform((v) => toPhone(asText(v))),
});

export const AddressBase = z.object({
  city: line(80),
  state: line(80),
  country: line(80),
  postalCode: rawText.transform((v) =>
    cap(oneLine(asText(v)).replace(/[^A-Za-z0-9 -]/g, ''), 12),
  ),
});

export const LinksBase = z.object({
  linkedInUrl: url,
  githubUrl: url,
  portfolioUrl: url,
  leetcodeUrl: url,
  codeforcesUrl: url,
});

export const OtherLinkBase = z.object({ label: line(60), url });

export const EducationBase = z.object({
  level: line(40),
  institution: line(200),
  degree: line(120),
  branch: line(120),
  board: line(120),
  startYear: year,
  graduationYear: year,
  cgpa: line(30),
  cgpaScale: line(10), // import-only helper, used to normalise the score then dropped by the mapper
  percentage: line(30),
  coursework: line(600),
});

const Education = EducationBase.transform((e) => ({
  level: toLevel(e.level, e.degree),
  institution: e.institution,
  degree: e.degree,
  branch: e.branch,
  board: e.board,
  startYear: e.startYear,
  graduationYear: e.graduationYear,
  ...normaliseScores(e.cgpa, e.cgpaScale, e.percentage),
  coursework: e.coursework,
}));

export const ExperienceBase = z.object({
  companyName: line(200),
  designation: line(200),
  employmentType: line(40),
  startDate: yearMonth,
  endDate: yearMonth,
  currentlyWorking: bool,
  description: block(3000),
  achievements: block(2000),
  technologies: strList(30, 60),
});

const experiencePre = (v: unknown) => {
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if (typeof o.endDate === 'string' && PRESENT.test(o.endDate.trim())) {
      return { ...o, endDate: '', currentlyWorking: true };
    }
  }
  return v;
};

const Experience = z.preprocess(
  experiencePre,
  ExperienceBase.transform((x) => ({
    ...x,
    employmentType: toEmploymentType(x.employmentType),
    endDate: x.currentlyWorking ? '' : x.endDate,
  })),
);

export const ProjectBase = z.object({
  name: line(160),
  shortDescription: line(200),
  detailedDescription: block(2000),
  achievements: block(1000),
  technologies: strList(30, 60),
  startDate: yearMonth,
  endDate: yearMonth,
  githubUrl: url,
  liveUrl: url,
});

export const SkillBase = z.object({ name: line(60), category: line(30) });

const Skill = z.union([z.string(), SkillBase]).transform((v) => {
  const name = typeof v === 'string' ? cap(oneLine(v), 60) : v.name;
  const chatCategory = typeof v === 'string' ? '' : v.category;
  const category = SKILL_LOOKUP.get(name.toLowerCase()) ?? toSkillCategory(chatCategory);
  return { name, category };
});

export const CertificateBase = z.object({
  name: line(200),
  issuer: line(200),
  issueDate: yearMonth,
  credentialId: line(100),
  credentialUrl: url,
});

/* ------------------------------------------------------------------ */
/* Root schema                                                         */
/* ------------------------------------------------------------------ */

const section = <T extends z.ZodObject>(schema: T) =>
  schema.nullish().transform((v) => (v ?? schema.parse({})) as z.output<T>);

const arr = <T extends z.ZodType>(item: T, max: number) =>
  z.array(item).nullish().transform((v) => (v ?? []).slice(0, max) as z.output<T>[]);

export const ResumeImportObject = z.object({
  schemaVersion: z
    .union([z.number(), z.string(), z.null()])
    .optional()
    .transform((v) => {
      const n = Number(v);
      return v == null || v === '' || !Number.isFinite(n) ? CURRENT_SCHEMA_VERSION : Math.floor(n);
    })
    .refine((v) => v <= CURRENT_SCHEMA_VERSION, { message: 'UNSUPPORTED_VERSION' }),
  personal: section(PersonalBase),
  address: section(AddressBase),
  links: section(LinksBase),
  otherLinks: arr(OtherLinkBase, 20),
  education: arr(Education, 10),
  experience: arr(Experience, 20),
  projects: arr(ProjectBase, 20),
  skills: arr(Skill, 200),
  certificates: arr(CertificateBase, 30),
  achievements: z.array(line(300)).max(20).optional().default([]),
});

/* ---- link routing: put every URL in the slot its domain belongs to ---- */

const LINK_SLOTS = [
  ['linkedInUrl', 'linkedin.com'],
  ['githubUrl', 'github.com'],
  ['leetcodeUrl', 'leetcode.com'],
  ['codeforcesUrl', 'codeforces.com'],
] as const;

const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
};
const onDomain = (u: string, d: string) => {
  const h = hostOf(u);
  return h === d || h.endsWith('.' + d);
};
const urlKey = (u: string) => u.toLowerCase().replace(/\/$/, '');

function routeLinks(
  links: z.output<typeof LinksBase>,
  other: z.output<typeof OtherLinkBase>[],
) {
  const pool = [
    ...Object.entries(links)
      .filter(([, u]) => u)
      .map(([k, u]) => ({ source: k, label: k.replace(/Url$/, ''), url: u })),
    ...other.filter((o) => o.url).map((o) => ({ source: 'other', label: o.label, url: o.url })),
  ];
  const out = { linkedInUrl: '', githubUrl: '', portfolioUrl: '', leetcodeUrl: '', codeforcesUrl: '' };
  const rest: { label: string; url: string }[] = [];
  const seen = new Set<string>();

  for (const item of pool) {
    const key = urlKey(item.url);
    if (seen.has(key)) continue;
    seen.add(key);
    const slot = LINK_SLOTS.find(([, d]) => onDomain(item.url, d));
    if (slot) {
      if (!out[slot[0]]) out[slot[0]] = item.url;
      else rest.push({ label: item.label, url: item.url });
    } else if (item.source === 'portfolioUrl' && !out.portfolioUrl) {
      out.portfolioUrl = item.url;
    } else {
      rest.push({ label: item.label || hostOf(item.url), url: item.url });
    }
  }
  return { links: out, otherLinks: rest.slice(0, 10) };
}

function finalize(d: z.output<typeof ResumeImportObject>) {
  let { fullName, firstName, lastName } = d.personal;
  if (!fullName && (firstName || lastName)) fullName = [firstName, lastName].filter(Boolean).join(' ');
  if (fullName && (!firstName || !lastName)) {
    const parts = fullName.split(' ').filter(Boolean);
    if (!firstName) firstName = parts[0] ?? '';
    if (!lastName && parts.length > 1) lastName = parts[parts.length - 1];
  }

  const { links, otherLinks } = routeLinks(d.links, d.otherLinks);

  const seenSkills = new Set<string>();
  const skills = d.skills.filter((s) => {
    const k = s.name.toLowerCase();
    if (!s.name || seenSkills.has(k)) return false;
    seenSkills.add(k);
    return true;
  }).slice(0, 80);

  return {
    schemaVersion: d.schemaVersion,
    personal: { ...d.personal, fullName, firstName, lastName },
    address: d.address,
    links,
    otherLinks,
    education: d.education.filter((e) => e.institution || e.degree),
    experience: d.experience.filter((x) => x.companyName || x.designation),
    projects: d.projects.filter((p) => p.name),
    skills,
    certificates: d.certificates.filter((c) => c.name),
    achievements: d.achievements.filter(Boolean),
  };
}

export const ResumeImportSchema = ResumeImportObject.transform(finalize);
export type ResumeImport = z.output<typeof ResumeImportSchema>;

/* ------------------------------------------------------------------ */
/* Helpers for the review screen                                       */
/* ------------------------------------------------------------------ */

export function isEmptyImport(d: ResumeImport): boolean {
  const personalEmpty = Object.values(d.personal).every((v) => !v);
  const linksEmpty = Object.values(d.links).every((v) => !v) && d.otherLinks.length === 0;
  return (
    personalEmpty &&
    linksEmpty &&
    d.education.length + d.experience.length + d.projects.length + d.skills.length + d.certificates.length === 0
  );
}

/** Human-readable things the user should double-check on the review screen. */
export function reviewFlags(d: ResumeImport): string[] {
  const flags: string[] = [];
  d.education.forEach((e, i) => {
    if (e.level === 'other') flags.push(`Education #${i + 1}: level not recognised, please pick one.`);
    if (!e.institution) flags.push(`Education #${i + 1}: institution is missing.`);
    if (e.cgpa && e.cgpaScale && e.cgpaScale !== '10')
      flags.push(`Education #${i + 1}: CGPA is out of ${e.cgpaScale}. Check how forms ask for it.`);
  });
  d.experience.forEach((x, i) => {
    if (!x.startDate) flags.push(`Experience #${i + 1}: start date is missing.`);
    if (!x.companyName || !x.designation) flags.push(`Experience #${i + 1}: company or title is missing.`);
  });
  if (!d.personal.email) flags.push('No valid email found.');
  return flags;
}

/* ------------------------------------------------------------------ */
/* Template: the single source for the example JSON shown in the prompt */
/* ------------------------------------------------------------------ */

export const RESUME_IMPORT_TEMPLATE = {
  schemaVersion: CURRENT_SCHEMA_VERSION,
  personal: { fullName: '', firstName: '', lastName: '', email: '', phone: '' },
  address: { city: '', state: '', country: '', postalCode: '' },
  links: { linkedInUrl: '', githubUrl: '', portfolioUrl: '', leetcodeUrl: '', codeforcesUrl: '' },
  otherLinks: [{ label: '', url: '' }],
  education: [
    {
      level: '', institution: '', degree: '', branch: '', board: '',
      startYear: '', graduationYear: '', cgpa: '', cgpaScale: '', percentage: '', coursework: '',
    },
  ],
  experience: [
    {
      companyName: '', designation: '', employmentType: '', startDate: '', endDate: '',
      currentlyWorking: false, description: '', achievements: '', technologies: [] as string[],
    },
  ],
  projects: [
    {
      name: '', shortDescription: '', detailedDescription: '', achievements: '',
      technologies: [] as string[], startDate: '', endDate: '', githubUrl: '', liveUrl: '',
    },
  ],
  skills: [{ name: '', category: '' }],
  certificates: [{ name: '', issuer: '', issueDate: '', credentialId: '', credentialUrl: '' }],
  achievements: [] as string[],
};
