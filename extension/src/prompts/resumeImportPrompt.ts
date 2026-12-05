/*
 * Purpose: Builds the ChatGPT/LLM prompt and validation-fix prompt for the "Import with AI" resume workflow.
 * Main exports/functions: buildResumePrompt(), buildFixRequest(problems).
 * Connections: Imports RESUME_IMPORT_TEMPLATE from services/resumeImport/schema.ts; imported by AiImportCard.tsx.
 * Assumptions/risks: Prompt JSON schema block must stay in exact sync with RESUME_IMPORT_TEMPLATE.
 */
/**
 * resumeImportPrompt — Builds the AI chat prompt for "Import with AI" from
 * `RESUME_IMPORT_TEMPLATE` so prompt instructions and Zod schema stay in sync.
 * Connects with: `services/resumeImport/schema.ts` and `components/import/AiImportCard.tsx`.
 */
import {
  EDUCATION_LEVELS,
  EMPLOYMENT_TYPES,
  RESUME_IMPORT_TEMPLATE,
  SKILL_CATEGORIES,
} from '../services/resumeImport/schema';

/** Bump when the prompt text or schema changes in a way that affects the output. */
export const PROMPT_VERSION = 1;

const quoted = (xs: readonly string[]) => xs.map((x) => `"${x}"`).join(', ');

/**
 * The prompt the user copies into their own AI chat.
 * The example JSON is generated from RESUME_IMPORT_TEMPLATE, so prompt and schema cannot drift.
 * `mode` exists so a later "missing sections only" variant can be added without touching callers.
 */
export function buildResumePrompt(_options: { mode?: 'full' } = {}): string {
  return `You are a resume parser. I will attach my resume. It can be from any profession (tech, healthcare, finance, design, teaching, sales, and so on). Extract the data and reply with ONLY one valid JSON object that follows the schema below, inside a single JSON code block. Write nothing before or after the code block.

General rules:
- If no resume file or resume text is attached/provided yet, do NOT output JSON or guess anything. Reply only: "Please attach your resume PDF (or paste your resume text) and send it again."
- Never invent or guess. Copy information from the resume. If something is not in the resume, use "" for text, [] for lists and false for true/false fields.
- Keep entries in the same order as the resume.
- Plain text only. No markdown, no bullet symbols. Where a field holds several points (description, achievements, detailedDescription), separate them with a newline written as \\n inside the JSON string.
- Keep text in the language of the resume.

Dates:
- startDate, endDate, issueDate: "YYYY-MM". Use "YYYY" if only the year is known.
- startYear, graduationYear: "YYYY".
- For a job you still hold: currentlyWorking true and endDate "".

Address and contact:
- address comes from the resume header. Do not guess it from the phone number or the university.
- phone: digits with country code if present, like "+919876543210".

Education:
- One entry per school, college or degree.
- level must be one of: ${quoted(EDUCATION_LEVELS)}. Use "other" for diplomas, PhDs and anything else.
- For "10th" and "12th": institution is the school, branch is the stream (Science, Commerce, Arts), board is the board (CBSE, ICSE, state board name). For "ug" and "pg": degree is like "B.Tech" or "MBA", branch is the specialization or major, board is "".
- Scores: if the resume gives a CGPA or GPA, put only the number in "cgpa" and the scale printed on the resume ("10" or "4") in "cgpaScale". If the scale is not printed, leave cgpaScale "". If it gives a percentage, put only the number in "percentage" (no % sign). Fill only the one that appears and leave the other "".
- coursework: relevant coursework as a comma-separated list, only if the resume lists it.

Experience:
- Include jobs, internships, freelance and volunteer work.
- employmentType must be one of: ${quoted(EMPLOYMENT_TYPES)}. If the resume does not make it clear, use "".
- description: the responsibilities, copied from the resume's own bullets, at most 6 points. Do not rewrite or improve them.
- achievements: results with numbers, awards or recognition from that role, at most 4 points. Do not repeat a point from description.
- technologies: tools, software or languages named for that role (for example Excel, Tally, Figma, React). [] if none are named.

Projects (any field: software, research, campaigns, case studies, design work):
- shortDescription: at most 160 characters.
- detailedDescription: from the resume, at most 6 points.
- technologies: tools used, only if named.
- githubUrl: link to the code repository. liveUrl: live site, demo, publication or portfolio piece.

Skills:
- One flat list, each skill once. Take them from the skills section, plus software or tools explicitly named elsewhere in the resume. Do not infer skills that are not written down. At most 60 skills.
- category must be one of: ${quoted(SKILL_CATEGORIES)}.
  "languages" means programming languages only. "frameworks" means frameworks and libraries. "databases" means databases. "cloud" means cloud platforms and DevOps. "developerTools" means software development tools like Git or Postman. "other" is for everything else: business software (Excel, Tally, SAP), design tools, soft skills, spoken languages. When unsure, use "other".

Certificates:
- Include certificates, licences and professional registrations.

Achievements:
- Put standalone honors, awards, hackathon wins, or competitive programming ranks (not tied to a single job/project) in the top-level "achievements" list as short plain-text strings. [] if none.

Hyperlinks & Hidden PDF Links (IMPORTANT):
- Plain-text PDF extraction often strips clickable hyperlinks behind words/icons like "LinkedIn", "GitHub", "LeetCode", "Codeforces", "Portfolio", "Live", "Demo", or "Credential".
- If you have a Python/code-execution tool available, inspect the PDF's link annotations (/Annots -> /A -> /URI) on EVERY page to extract the exact destination URLs and their nearby text.
- Otherwise, inspect both the extracted text and the rendered page images carefully for any URLs or link references.
- Never invent or guess a URL. Only use URLs actually found in the text or PDF annotations; otherwise use "".

Links:
- Put LinkedIn, GitHub (profile URL only, e.g. github.com/<username> with no repo name), portfolio, LeetCode, and Codeforces in their own fields under "links".
- Put every other profile link (CodeChef, HackerRank, GeeksforGeeks, Behance, Dribbble, Medium, Kaggle, ORCID, Google Scholar, etc.) in "otherLinks" as {"label": "...", "url": "..."}.
- Put project-specific GitHub repo URLs (github.com/<user>/<repo>) in that project's "githubUrl", and live/demo/deployed URLs in that project's "liveUrl".
- Put certificate verification/credential URLs in that certificate's "credentialUrl".
- Ignore mailto: and tel: links. Copy URLs exactly as found.
- Full URLs starting with https://. If only a username is given, build the full URL. If you are not sure, use "".

Privacy:
- Do NOT include date of birth, age, gender, race, religion, nationality, marital status, photo, or any other sensitive personal detail.

Size:
- The JSON must be complete. Never cut it off. If it is getting long, shorten descriptions first and never drop a whole section.

Schema:
${JSON.stringify(RESUME_IMPORT_TEMPLATE, null, 2)}

Return the JSON now.`;
}

/** Message the user can paste back into the chat when validation fails. */
export function buildFixRequest(problems: string[]): string {
  const list = problems.slice(0, 10).map((p) => `- ${p}`).join('\n');
  return `Your JSON had these problems:\n${list}\n\nPlease fix them and return the full corrected JSON in a single JSON code block, with nothing else.`;
}
