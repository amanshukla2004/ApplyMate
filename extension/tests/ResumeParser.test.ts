import { describe, it, expect } from 'vitest';
import { ResumeParserService } from '../src/services/pdf/resumeParserService';
import { PDFParserService, reconstructPageText } from '../src/services/pdf/pdfParserService';
import { extractBulletPoints } from '../src/options/views/ProjectsView';

describe('ResumeParserService', () => {
  const sampleResumeText = `
Alex Mercer
alex.mercer@gmail.com | (555) 123-4567 | San Francisco, CA
https://linkedin.com/in/alex-mercer | https://github.com/alexmercer | https://alexmercer.dev

SUMMARY
Results-driven Senior Software Engineer with 5+ years of experience designing scalable distributed web architectures.

EXPERIENCE
Senior Software Engineer at Stripe
2021-06 - Present
• Designed and developed resilient payment checkout APIs handling millions of daily transactions.
• Collaborated with product and frontend engineering teams to optimize gateway latency.
• Engineered microservices using TypeScript, Node.js, and PostgreSQL.

Software Engineering Intern at Amazon
2020-05 - 2020-08
• Built internal developer dashboard using React and AWS Lambda.

EDUCATION
Stanford University
Bachelor of Science in Computer Science
2017 - 2021 | GPA: 3.85 / 4.0

SKILLS
Programming Languages: TypeScript, JavaScript, Python, Java, SQL, Go
Frameworks & Libraries: React, Node.js, Express, Next.js, Tailwind CSS
Databases & Cloud: PostgreSQL, MongoDB, Redis, AWS, Docker, Kubernetes
Tools: Git, REST APIs, GraphQL, Linux
  `;

  it('correctly extracts personal contact info', () => {
    const parsed = ResumeParserService.parse(sampleResumeText);

    expect(parsed.personal.fullName).toBe('Alex Mercer');
    expect(parsed.personal.firstName).toBe('Alex');
    expect(parsed.personal.lastName).toBe('Mercer');
    expect(parsed.personal.email).toBe('alex.mercer@gmail.com');
    expect(parsed.personal.phone).toContain('555');
    expect(parsed.links.linkedInUrl).toContain('linkedin.com/in/alex-mercer');
    expect(parsed.links.githubUrl).toContain('github.com/alexmercer');
    expect(parsed.links.portfolioUrl).toContain('alexmercer.dev');
    expect(parsed.address.city).toBe('San Francisco');
    expect(parsed.address.state).toBe('CA');
  });

  it('correctly extracts education history', () => {
    const parsed = ResumeParserService.parse(sampleResumeText);

    expect(parsed.education.length).toBeGreaterThan(0);
    const edu = parsed.education[0];
    expect(edu.institution).toContain('Stanford University');
    expect(edu.degree).toContain('Bachelor of Science');
    expect(edu.branch).toBe('Computer Science');
    expect(edu.graduationYear).toBe('2021');
    expect(edu.cgpa).toBe('3.85/4.0');
  });

  it('correctly extracts experience and roles', () => {
    const parsed = ResumeParserService.parse(sampleResumeText);

    expect(parsed.experience.length).toBeGreaterThan(0);
    const exp = parsed.experience[0];
    expect(exp.companyName).toBe('Stripe');
    expect(exp.designation).toBe('Senior Software Engineer');
  });

  it('correctly extracts projects and links from structured modern resumes', () => {
    const modernResume = `
Aman Shukla
Full-Stack Developer | Java, Spring Boot, React & Agentic AI
+91-7983163187 | work.amanshukla2004@gmail.com | LinkedIn | GitHub

EDUCATION
JSS Academy of Technical Education Noida, India
B.Tech, Computer Science (AI & ML) — CGPA: 8.56/10.0 2023 – 2027

PROJECTS
Roomly — Hotel Booking Platform | Spring Boot, PostgreSQL | GitHub | Demo Feb 2026 – Mar 2026
• Achieved a 99% reduction in transaction errors by eliminating inventory double-booking conflicts through row-level pessimistic locking in PostgreSQL.
• Coordinated secure payment workflows by integrating the Stripe SDK and webhook event handling.

BLOGWHO — AI Blogging Platform | Spring Boot, LangGraph | GitHub | Demo Jun 2026 – Jul 2026
• Achieved strict role-scoped access control across 47 system-critical API endpoints using Spring Security.

TECHNICAL SKILLS
Languages: Java, JavaScript, TypeScript, Python, SQL
Backend: Spring Boot, FastAPI, REST APIs, Microservices
Databases: PostgreSQL, MySQL, Redis

[EMBEDDED_LINKS]
https://linkedin.com/in/amanshukla-dev
https://github.com/amanshukla2004
https://github.com/amanshukla2004/airBnbApp
https://nox-hotelmanagement.vercel.app/
https://github.com/amanshukla2004/Agentic_blog_generation_Saas
https://blogwho.onrender.com/
`;

    const parsed = ResumeParserService.parse(modernResume);

    expect(parsed.personal.fullName).toBe('Aman Shukla');
    expect(parsed.personal.firstName).toBe('Aman');
    expect(parsed.personal.lastName).toBe('Shukla');
    expect(parsed.personal.email).toBe('work.amanshukla2004@gmail.com');
    expect(parsed.personal.phone).toContain('7983163187');
    expect(parsed.address.city).toBe('Noida');
    expect(parsed.address.country).toBe('India');
    expect(parsed.links.linkedInUrl).toContain('linkedin.com/in/amanshukla-dev');
    expect(parsed.links.githubUrl).toContain('github.com/amanshukla2004');

    expect(parsed.education.length).toBeGreaterThan(0);
    expect(parsed.education[0].institution).toContain('JSS Academy of Technical Education');
    expect(parsed.education[0].degree).toBe('B.Tech');
    expect(parsed.education[0].graduationYear).toBe('2027');
    expect(parsed.education[0].cgpa).toBe('8.56/10.0');

    expect(parsed.projects.length).toBe(2);
    expect(parsed.projects[0].name).toBe('Roomly');
    expect(parsed.projects[0].technologies).toContain('Spring Boot');
    expect(parsed.projects[0].technologies).toContain('PostgreSQL');
    expect(parsed.projects[0].technologies).toContain('Stripe SDK');
    expect(parsed.projects[0].startDate).toBe('Feb 2026');
    expect(parsed.projects[0].endDate).toBe('Mar 2026');
    expect(parsed.projects[0].githubUrl).toContain('airBnbApp');
    expect(parsed.projects[0].liveUrl).toContain('nox-hotelmanagement.vercel.app');
    expect(parsed.projects[0].shortDescription).toContain('reduction in transaction errors');
    // Verify all bullet points are extracted into detailedDescription
    expect(parsed.projects[0].detailedDescription).toContain('reduction in transaction errors');
    expect(parsed.projects[0].detailedDescription).toContain('Coordinated secure payment workflows');

    expect(parsed.projects[1].name).toBe('BLOGWHO');
    expect(parsed.projects[1].technologies).toContain('Spring Boot');
    expect(parsed.projects[1].technologies).toContain('LangGraph');
    expect(parsed.projects[1].technologies).toContain('Spring Security');
    expect(parsed.projects[1].technologies).toContain('REST APIs');
    expect(parsed.projects[1].startDate).toBe('Jun 2026');
    expect(parsed.projects[1].endDate).toBe('Jul 2026');
    expect(parsed.projects[1].githubUrl).toContain('Agentic_blog_generation_Saas');
    expect(parsed.projects[1].liveUrl).toContain('blogwho.onrender.com');
    expect(parsed.projects[1].detailedDescription).toContain('role-scoped access control');

    // Freshers without formal employment experience should not have false-positive experience records
    expect(parsed.experience.length).toBe(0);
  });

  it('rejects candidate bio phrases and candidate name from becoming an Experience record', () => {
    const resumeWithBioUnderExp = `
Aman Shukla
work.amanshukla2004@gmail.com | +91 7983163187

EXPERIENCE
Aman Shukla with an academic background from JSS Academy of Technical Education, I specialize in building reliable applications.
Software Engineer | Aman Shukla
• Built web application features

EDUCATION
JSS Academy of Technical Education
B.Tech
    `;
    const parsed = ResumeParserService.parse(resumeWithBioUnderExp);
    // Company name should not match candidate name Aman Shukla or bio phrases
    expect(parsed.experience.some((e) => e.companyName.toLowerCase().includes('aman shukla'))).toBe(false);
  });
});

describe('PDFParserService', () => {
  it('extracts plain text when given string or text buffer', async () => {
    const encoder = new TextEncoder();
    const bytes = encoder.encode('John Doe\njohn@example.com\nSoftware Engineer');
    const text = await PDFParserService.extractText(bytes);

    expect(text).toContain('John Doe');
    expect(text).toContain('john@example.com');
  });

  it('parses literal PDF text blocks with operators', async () => {
    const rawPdf = `%PDF-1.4
1 0 obj
<< /Length 50 >>
stream
BT
/F1 12 Tf
(Jane Smith) Tj
14 TL
(jane.smith@example.com) '
ET
endstream
endobj
%%EOF`;

    const encoder = new TextEncoder();
    const bytes = encoder.encode(rawPdf);
    const text = await PDFParserService.extractText(bytes);

    expect(text).toContain('Jane Smith');
    expect(text).toContain('jane.smith@example.com');
  });
  it('correctly splits embedded project header after a bullet sentence into separate projects', () => {
    const resumeWithEmbeddedProject = `
Alex Mercer
alex.mercer@gmail.com

PROJECTS
Roomly | Hotel Platform | Spring Boot, PostgreSQL | GitHub | Demo Feb 2026 - Mar 2026
• Achieved a 99% reduction in errors by eliminating double booking.
• Built a strategy-pattern pricing engine.
BLOGWHO | AI Blogging Platform | Spring Boot, LangGraph | GitHub | Demo Jun 2026 - Jul 2026
• Created an end-to-end SEO content pipeline by engineering a 3-node LangGraph.
• automating 100% of prompt chaining and external API orchestration. Graphite AI | Conversational Agent | FastAPI, Streamlit, LangGraph | GitHub | Demo Jun 2026 - Jul 2026
• Collaborated on system architecture to design an autonomous LangGraph router.
• Built a search-summarize-cache pipeline with Memory Saver checkpointing.
`;
    const parsed = ResumeParserService.parse(resumeWithEmbeddedProject);
    const names = parsed.projects.map((p) => p.name);
    expect(names).toContain('Roomly');
    expect(names).toContain('BLOGWHO');
    expect(names).toContain('Graphite AI');

    const graphite = parsed.projects.find((p) => p.name === 'Graphite AI');
    expect(graphite).toBeDefined();
    expect(graphite?.technologies).toContain('FastAPI');
    expect(graphite?.technologies).toContain('LangGraph');
  });
});

describe('extractBulletPoints', () => {
  it('correctly stitches wrapped PDF lines into full bullet points', () => {
    const rawDescription = `• Achieved a 99% reduction in transaction errors by eliminating inventory double-booking conflicts through row-level
pessimistic locking in PostgreSQL.
• Coordinated secure payment workflows by integrating the Stripe SDK and webhook event handling.`;

    const bullets = extractBulletPoints(rawDescription);
    expect(bullets.length).toBe(2);
    expect(bullets[0]).toBe(
      'Achieved a 99% reduction in transaction errors by eliminating inventory double-booking conflicts through row-level pessimistic locking in PostgreSQL.'
    );
    expect(bullets[1]).toBe(
      'Coordinated secure payment workflows by integrating the Stripe SDK and webhook event handling.'
    );
  });

  it('handles non-bulleted multi-line text with wrapped lines', () => {
    const raw = `Collaborated on system architecture to design an autonomous LangGraph router, enabling automated data
extraction across endpoints.
Built custom tool bindings for streaming responses.`;

    const bullets = extractBulletPoints(raw);
    expect(bullets.length).toBe(2);
    expect(bullets[0]).toContain('autonomous LangGraph router, enabling automated data extraction across endpoints.');
    expect(bullets[1]).toBe('Built custom tool bindings for streaming responses.');
  });
});

describe('reconstructPageText (2-column & layout reconstruction)', () => {
  it('reads full-width header first, then left column top-to-bottom, then right column', () => {
    const items = [
      // Full-width top header
      { str: 'Priya Sharma — Full Stack Engineer', x: 120, y: 760, width: 320, height: 14 },
      // Left column (x ~ 40..220)
      { str: 'SKILLS', x: 40, y: 700, width: 50, height: 11 },
      { str: 'TypeScript, React', x: 40, y: 682, width: 110, height: 10 },
      { str: 'Node.js, PostgreSQL', x: 40, y: 666, width: 120, height: 10 },
      { str: 'EDUCATION', x: 40, y: 640, width: 70, height: 11 },
      { str: 'B.Tech in CS', x: 40, y: 622, width: 80, height: 10 },
      // Right column (x ~ 280..540)
      { str: 'EXPERIENCE', x: 280, y: 700, width: 80, height: 11 },
      { str: 'Software Engineer', x: 280, y: 682, width: 110, height: 10 },
      { str: 'Acme Corp', x: 280, y: 666, width: 70, height: 10 },
      { str: '2022 - Present', x: 280, y: 650, width: 90, height: 10 },
      { str: 'Built scalable APIs.', x: 280, y: 634, width: 130, height: 10 },
    ];

    const output = reconstructPageText(items, 612);
    const lines = output.split('\n');

    expect(lines[0]).toBe('Priya Sharma — Full Stack Engineer');
    const skillsIdx = lines.indexOf('SKILLS');
    const eduIdx = lines.indexOf('B.Tech in CS');
    const expIdx = lines.indexOf('EXPERIENCE');
    expect(skillsIdx).toBeGreaterThan(0);
    expect(eduIdx).toBeGreaterThan(skillsIdx);
    expect(expIdx).toBeGreaterThan(eduIdx);
  });

  it('extracts multiple experience entries, multiple degrees, and explicit custom skills', () => {
    const multiEntryResume = `
Priya Nair
priya.nair@example.com | +91 98765 43210 | Bengaluru, Karnataka, India

PROFESSIONAL EXPERIENCE
Backend Developer at Razorpay
Jan 2023 - Present
• Built high-throughput settlement pipelines in Go and Kafka.

Cloud Solutions Architect | Freshworks | Mar 2021 - Dec 2022
• Automated multi-region deployments with Terraform.

Systems Analyst
Infosys
06/2019 - 02/2021
• Maintained enterprise billing APIs.

ACADEMIC BACKGROUND
Indian Institute of Science
Master of Technology in Computer Science
2017 - 2019 | CGPA: 9.10 / 10.0

NIT Surathkal
Bachelor of Technology in Information Technology
2013 - 2017 | CGPA: 8.75 / 10.0

TECHNICAL SKILLS
Cloud & Infra: Terraform, Kafka, Kubernetes, Docker
Design & Tools: Figma, Go, PostgreSQL
`;

    const parsed = ResumeParserService.parse(multiEntryResume);

    expect(parsed.personal.fullName).toBe('Priya Nair');
    expect(parsed.experience.length).toBe(3);
    expect(parsed.experience[0].designation).toBe('Backend Developer');
    expect(parsed.experience[0].companyName).toBe('Razorpay');
    expect(parsed.experience[0].startDate).toBe('Jan 2023');
    expect(parsed.experience[0].endDate).toBe('Present');
    expect(parsed.experience[0].currentlyWorking).toBe(true);

    expect(parsed.experience[1].designation).toBe('Cloud Solutions Architect');
    expect(parsed.experience[1].companyName).toBe('Freshworks');
    expect(parsed.experience[2].designation).toBe('Systems Analyst');
    expect(parsed.experience[2].companyName).toBe('Infosys');

    expect(parsed.education.length).toBe(2);
    expect(parsed.education[0].level).toBe('pg');
    expect(parsed.education[0].institution).toContain('Indian Institute of Science');
    expect(parsed.education[1].level).toBe('ug');
    expect(parsed.education[1].institution).toContain('NIT Surathkal');

    const skillNames = parsed.skills.map((s) => s.name);
    expect(skillNames).toContain('Terraform');
    expect(skillNames).toContain('Kafka');
    expect(skillNames).toContain('Figma');
  });

  it('keeps single-column resumes with right-aligned dates in single-column reading order', () => {
    const items = [
      { str: 'Liam OConnor', x: 40, y: 760, width: 120, height: 14 },
      { str: 'EXPERIENCE', x: 40, y: 730, width: 80, height: 11 },
      { str: 'Senior Engineer — Stripe', x: 40, y: 710, width: 160, height: 10 },
      { str: 'Jan 2022 - Present', x: 450, y: 710, width: 95, height: 10 },
      { str: '• Built distributed payment webhooks and idempotency keys for global checkout flows.', x: 40, y: 694, width: 490, height: 10 },
      { str: 'Software Engineer — Shopify', x: 40, y: 672, width: 170, height: 10 },
      { str: 'Jun 2019 - Dec 2021', x: 450, y: 672, width: 95, height: 10 },
      { str: '• Optimized GraphQL storefront caching and reduced p95 latency across regions.', x: 40, y: 656, width: 480, height: 10 },
      { str: 'EDUCATION', x: 40, y: 630, width: 75, height: 11 },
      { str: 'University of Toronto', x: 40, y: 612, width: 130, height: 10 },
      { str: '2015 - 2019', x: 480, y: 612, width: 65, height: 10 },
      { str: 'Bachelor of Science in Computer Science', x: 40, y: 596, width: 220, height: 10 },
    ];

    const output = reconstructPageText(items, 612);
    const lines = output.split('\n');
    expect(lines[2]).toContain('Senior Engineer — Stripe');
    expect(lines[2]).toContain('Jan 2022 - Present');
    expect(lines[4]).toContain('Software Engineer — Shopify');
    expect(lines[4]).toContain('Jun 2019 - Dec 2021');
  });

  it('extracts and parses a spec-valid PDF buffer end-to-end via pdfjs-dist', async () => {
    const streamContent = [
      'BT',
      '/F1 12 Tf',
      '50 750 Td (Maya Lin) Tj',
      '0 -20 Td (maya.lin@example.com | London, UK) Tj',
      '0 -25 Td (EXPERIENCE) Tj',
      '0 -18 Td (Staff Engineer at Monzo | May \'22 - Current) Tj',
      '0 -16 Td (- Designed real-time fraud scoring services.) Tj',
      'ET',
    ].join('\n');

    const objects = [
      '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
      '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
      `4 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
      '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    ];

    let pdf = '%PDF-1.4\n';
    const offsets: number[] = [0];
    for (const obj of objects) {
      offsets.push(pdf.length);
      pdf += obj;
    }
    const xrefOffset = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i < offsets.length; i++) {
      pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

    const bytes = new TextEncoder().encode(pdf);
    const extracted = await PDFParserService.extractText(bytes);
    const parsed = ResumeParserService.parse(extracted);

    expect(extracted).toContain('Maya Lin');
    expect(parsed.personal.fullName).toBe('Maya Lin');
    expect(parsed.personal.email).toBe('maya.lin@example.com');
    expect(parsed.experience.length).toBe(1);
    expect(parsed.experience[0].designation).toBe('Staff Engineer');
    expect(parsed.experience[0].companyName).toBe('Monzo');
    expect(parsed.experience[0].currentlyWorking).toBe(true);
  });
});
