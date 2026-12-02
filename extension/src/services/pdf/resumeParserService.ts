import {
  UserProfile,
  EducationRecord,
  ExperienceRecord,
  ProjectRecord,
  SkillItem,
  SkillCategory,
} from '../../types/profile';

export interface ParsedResumeData {
  personal: Partial<UserProfile['personal']>;
  address: Partial<UserProfile['address']>;
  links: Partial<UserProfile['links']>;
  education: EducationRecord[];
  experience: ExperienceRecord[];
  projects: ProjectRecord[];
  skills: SkillItem[];
  rawTextSummary: string;
}

interface TechEntry {
  display: string;
  aliases: string[];
}

export const KNOWN_TECH_DICTIONARY: TechEntry[] = [
  // Languages
  { display: 'TypeScript', aliases: ['typescript', 'ts'] },
  { display: 'JavaScript', aliases: ['javascript', 'js', 'es6'] },
  { display: 'Python', aliases: ['python', 'python3', 'py'] },
  { display: 'Java', aliases: ['java'] },
  { display: 'Go', aliases: ['golang', 'go'] },
  { display: 'Rust', aliases: ['rust'] },
  { display: 'C++', aliases: ['c++', 'cpp'] },
  { display: 'C#', aliases: ['c#', 'csharp', '.net'] },
  { display: 'PHP', aliases: ['php'] },
  { display: 'Ruby', aliases: ['ruby', 'ruby on rails', 'rails'] },
  { display: 'Kotlin', aliases: ['kotlin'] },
  { display: 'Swift', aliases: ['swift'] },
  { display: 'SQL', aliases: ['sql'] },
  { display: 'HTML/CSS', aliases: ['html', 'css', 'html5', 'css3'] },
  { display: 'WebAssembly', aliases: ['webassembly', 'wasm'] },

  // Frontend & UI
  { display: 'React', aliases: ['react', 'react.js', 'reactjs'] },
  { display: 'Next.js', aliases: ['next.js', 'nextjs', 'next'] },
  { display: 'Vue', aliases: ['vue', 'vue.js', 'vuejs'] },
  { display: 'Angular', aliases: ['angular', 'angularjs'] },
  { display: 'Svelte', aliases: ['svelte', 'sveltekit'] },
  { display: 'Tailwind CSS', aliases: ['tailwind', 'tailwindcss', 'tailwind css'] },
  { display: 'Bootstrap', aliases: ['bootstrap'] },
  { display: 'Redux', aliases: ['redux', 'redux toolkit'] },
  { display: 'Zustand', aliases: ['zustand'] },
  { display: 'Vite', aliases: ['vite'] },
  { display: 'Webpack', aliases: ['webpack'] },

  // Backend & APIs
  { display: 'Spring Boot', aliases: ['spring boot', 'spring-boot', 'spring framework', 'spring data jpa', 'spring data'] },
  { display: 'Spring Security', aliases: ['spring security'] },
  { display: 'Node.js', aliases: ['node.js', 'nodejs', 'node'] },
  { display: 'Express', aliases: ['express', 'express.js', 'expressjs'] },
  { display: 'NestJS', aliases: ['nestjs', 'nest.js'] },
  { display: 'FastAPI', aliases: ['fastapi'] },
  { display: 'Django', aliases: ['django'] },
  { display: 'Flask', aliases: ['flask'] },
  { display: 'GraphQL', aliases: ['graphql', 'apollo'] },
  { display: 'REST APIs', aliases: ['rest api', 'rest apis', 'restful', 'restful apis', 'rest endpoints', 'api endpoints', 'api endpoint'] },
  { display: 'WebSockets', aliases: ['websockets', 'websocket'] },
  { display: 'gRPC', aliases: ['grpc'] },
  { display: 'Microservices', aliases: ['microservices', 'microservice'] },

  // Databases & Caching
  { display: 'PostgreSQL', aliases: ['postgresql', 'postgres', 'psql'] },
  { display: 'MySQL', aliases: ['mysql'] },
  { display: 'MongoDB', aliases: ['mongodb', 'mongo'] },
  { display: 'Redis', aliases: ['redis'] },
  { display: 'Elasticsearch', aliases: ['elasticsearch'] },
  { display: 'DynamoDB', aliases: ['dynamodb'] },
  { display: 'Cassandra', aliases: ['cassandra'] },
  { display: 'SQLite', aliases: ['sqlite', 'sqlite3'] },
  { display: 'Supabase', aliases: ['supabase'] },
  { display: 'Firebase', aliases: ['firebase', 'firestore'] },
  { display: 'Prisma', aliases: ['prisma', 'prisma orm'] },

  // Cloud & DevOps
  { display: 'Docker', aliases: ['docker', 'containerization'] },
  { display: 'Kubernetes', aliases: ['kubernetes', 'k8s'] },
  { display: 'AWS', aliases: ['aws', 'amazon web services', 's3', 'ec2', 'lambda'] },
  { display: 'GCP', aliases: ['gcp', 'google cloud'] },
  { display: 'Azure', aliases: ['azure'] },
  { display: 'Kafka', aliases: ['kafka', 'apache kafka'] },
  { display: 'RabbitMQ', aliases: ['rabbitmq'] },
  { display: 'CI/CD', aliases: ['ci/cd', 'github actions', 'jenkins', 'gitlab ci'] },
  { display: 'Terraform', aliases: ['terraform'] },
  { display: 'Linux', aliases: ['linux', 'bash', 'unix'] },
  { display: 'Nginx', aliases: ['nginx'] },
  { display: 'Vercel', aliases: ['vercel'] },
  { display: 'Render', aliases: ['render', 'onrender'] },

  // AI, LLM & Data
  { display: 'LangGraph', aliases: ['langgraph'] },
  { display: 'LangChain', aliases: ['langchain'] },
  { display: 'RAG', aliases: ['rag', 'retrieval-augmented generation'] },
  { display: 'PyTorch', aliases: ['pytorch'] },
  { display: 'TensorFlow', aliases: ['tensorflow'] },
  { display: 'Streamlit', aliases: ['streamlit'] },
  { display: 'ChromaDB', aliases: ['chromadb', 'chroma'] },
  { display: 'Pinecone', aliases: ['pinecone'] },
  { display: 'Vector DB', aliases: ['vector database', 'vector db', 'faiss'] },
  { display: 'HuggingFace', aliases: ['huggingface', 'hugging face'] },
  { display: 'Pandas', aliases: ['pandas'] },
  { display: 'NumPy', aliases: ['numpy'] },

  // Auth, Integrations & Tooling
  { display: 'Stripe SDK', aliases: ['stripe sdk', 'stripe api', 'stripe'] },
  { display: 'JWT', aliases: ['jwt', 'json web tokens', 'json web token'] },
  { display: 'Git', aliases: ['git', 'github', 'gitlab'] },
  { display: 'Postman', aliases: ['postman'] },
  { display: 'Jest', aliases: ['jest'] },
  { display: 'Vitest', aliases: ['vitest'] },
  { display: 'Cypress', aliases: ['cypress'] },
  { display: 'Playwright', aliases: ['playwright'] },
  { display: 'Maven', aliases: ['maven'] },
];

export class ResumeParserService {
  /**
   * Parses resume text into structured profile data using heuristics.
   */
  static parse(text: string): ParsedResumeData {
    const lines = text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const email = this.extractEmail(text);
    const phone = this.extractPhone(text);
    const links = this.extractLinks(text);
    const personal = this.extractPersonal(lines, email);
    const address = this.extractAddress(text, lines);
    const education = this.extractEducation(text, lines);
    const experience = this.extractExperience(text, lines, personal.fullName);
    const projects = this.extractProjects(lines, text);
    const skills = this.extractSkills(text);

    return {
      personal: {
        ...personal,
        email: email || personal.email || '',
        phone: phone || personal.phone || '',
      },
      address,
      links,
      education,
      experience,
      projects,
      skills,
      rawTextSummary: lines.slice(0, 15).join(' | '),
    };
  }

  // --------------------------------------------------------------------------
  // Contact & Personal Info
  // --------------------------------------------------------------------------

  private static extractEmail(text: string): string {
    const match = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    return match ? match[0].toLowerCase() : '';
  }

  private static extractPhone(text: string): string {
    // Matches formats: +1-234-567-8901, (123) 456-7890, +91 9876543210
    const match = text.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4,5}/);
    if (!match) return '';

    let clean = match[0].trim();
    // Normalize format e.g. +91 9876543210
    if (clean.startsWith('+91-')) {
      clean = '+91 ' + clean.slice(4);
    } else if (clean.startsWith('+1-')) {
      clean = '+1 ' + clean.slice(3);
    }
    return clean;
  }

  private static extractLinks(text: string): Partial<UserProfile['links']> {
    const links: Partial<UserProfile['links']> = {};

    // Scan for LinkedIn
    const linkedInMatch = text.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/([a-zA-Z0-9_.-]+)/i);
    if (linkedInMatch) {
      links.linkedInUrl = linkedInMatch[0].startsWith('http') ? linkedInMatch[0] : `https://${linkedInMatch[0]}`;
    }

    // Scan for GitHub (profile root)
    const githubMatches = Array.from(text.matchAll(/(?:https?:\/\/)?(?:www\.)?github\.com\/([a-zA-Z0-9_-]+)(?:\/)?(?:\s|$|[)>"';\n])/gi));
    if (githubMatches.length > 0) {
      const userProfile = githubMatches.find(
        (m) => !m[1].includes('/') && !['features', 'topics', 'marketplace'].includes(m[1].toLowerCase())
      );
      if (userProfile) {
        const urlStr = userProfile[0].trim().replace(/[)>"';]+$/, '');
        links.githubUrl = urlStr.startsWith('http') ? urlStr : `https://${urlStr}`;
      }
    }

    // Scan for Coding Profiles (LeetCode, Codeforces, CodeChef, GFG, HackerRank)
    const leetcodeMatch = text.match(/(?:https?:\/\/)?(?:www\.)?leetcode\.com\/(?:u\/|profile\/)?([a-zA-Z0-9_.-]+)/i);
    if (leetcodeMatch && !/^(problems|contest|discuss|explore|interview)$/i.test(leetcodeMatch[1])) {
      links.leetcodeUrl = leetcodeMatch[0].startsWith('http') ? leetcodeMatch[0] : `https://${leetcodeMatch[0]}`;
    }

    const codeforcesMatch = text.match(/(?:https?:\/\/)?(?:www\.)?codeforces\.com\/profile\/([a-zA-Z0-9_.-]+)/i);
    if (codeforcesMatch) {
      links.codeforcesUrl = codeforcesMatch[0].startsWith('http') ? codeforcesMatch[0] : `https://${codeforcesMatch[0]}`;
    }

    const codechefMatch = text.match(/(?:https?:\/\/)?(?:www\.)?codechef\.com\/users\/([a-zA-Z0-9_.-]+)/i);
    if (codechefMatch) {
      links.codechefUrl = codechefMatch[0].startsWith('http') ? codechefMatch[0] : `https://${codechefMatch[0]}`;
    }

    const gfgMatch = text.match(/(?:https?:\/\/)?(?:www\.|auth\.)?geeksforgeeks\.org\/user\/([a-zA-Z0-9_.-]+)/i);
    if (gfgMatch) {
      links.gfgUrl = gfgMatch[0].startsWith('http') ? gfgMatch[0] : `https://${gfgMatch[0]}`;
    }

    const hackerrankMatch = text.match(/(?:https?:\/\/)?(?:www\.)?hackerrank\.com\/(?:profile\/)?([a-zA-Z0-9_.-]+)/i);
    if (hackerrankMatch && !/^(domains|contests|leaderboard|jobs)$/i.test(hackerrankMatch[1])) {
      links.hackerrankUrl = hackerrankMatch[0].startsWith('http') ? hackerrankMatch[0] : `https://${hackerrankMatch[0]}`;
    }

    // Scan for Portfolio or personal website
    const portfolioMatch = text.match(/(?:https?:\/\/)?([a-zA-Z0-9_\-.]+\.(?:dev|me|io|portfolio|page|site))\b/i);
    if (portfolioMatch && !portfolioMatch[0].includes('linkedin') && !portfolioMatch[0].includes('github')) {
      links.portfolioUrl = portfolioMatch[0].startsWith('http') ? portfolioMatch[0] : `https://${portfolioMatch[0]}`;
    } else if (links.leetcodeUrl) {
      links.portfolioUrl = links.leetcodeUrl;
    }

    return links;
  }

  private static extractPersonal(lines: string[], email: string): Partial<UserProfile['personal']> {
    let fullName = '';

    // Inspect the first 6 lines of the resume (the standard header area)
    for (const rawLine of lines.slice(0, 6)) {
      // Split by common title separators: |, •, -, tab
      const tokens = rawLine.split(/[|•\t]/);
      for (const token of tokens) {
        const candidate = token.trim().replace(/^[^\p{L}]+/u, '').replace(/[^\p{L}]+$/u, '');
        if (!candidate || candidate.length < 3 || candidate.length > 35) continue;
        if (candidate.includes('@') || candidate.includes('http') || /\d/.test(candidate)) continue;
        if (/^(summary|education|experience|projects|skills|contact|profile)/i.test(candidate)) continue;
        if (/developer|engineer|designer|manager|architect|consultant|analyst|student/i.test(candidate)) continue;

        const words = candidate.split(/\s+/);
        // Standard name: 2 to 4 capitalized words (supports accented/Unicode letters)
        if (words.length >= 2 && words.length <= 4 && words.every((w) => /^\p{Lu}[\p{L}.'-]*$/u.test(w))) {
          fullName = words.join(' ');
          break;
        }
      }
      if (fullName) break;
    }

    // Fallback: extract name prefix from email (e.g. work.alexmorgan@gmail.com -> Alex Morgan)
    if (!fullName && email) {
      let localPart = email.split('@')[0];
      // Strip common email prefixes like work., official., career., contact.
      localPart = localPart.replace(/^(work|official|career|contact|jobs|hire|mail)[_.-]/i, '');
      const nameParts = localPart.replace(/[0-9_.-]+/g, ' ').trim().split(/\s+/);
      if (nameParts.length >= 2) {
        fullName = nameParts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
      }
    }

    const parts = fullName ? fullName.split(/\s+/) : [];
    const firstName = parts[0] || '';
    const lastName = parts.length > 1 ? parts.slice(1).join(' ') : '';

    return {
      fullName: fullName || '',
      firstName,
      lastName,
    };
  }

  private static extractAddress(text: string, lines: string[]): Partial<UserProfile['address']> {
    const address: Partial<UserProfile['address']> = {};

    // Technical term blacklist to prevent code stacks (e.g. "Java, Spring Boot") from matching as locations
    const techBlacklist = new Set([
      'java', 'python', 'react', 'angular', 'vue', 'spring', 'springboot', 'boot',
      'node', 'docker', 'aws', 'sql', 'typescript', 'javascript', 'developer',
      'engineer', 'stack', 'fullstack', 'rest', 'api', 'microservices', 'jwt',
      'fastapi', 'streamlit', 'postgresql', 'mysql'
    ]);

    // 1. Inspect header contact lines (lines 0..6) for standard "City, ST" or "City, Country"
    for (const rawLine of lines.slice(0, 6)) {
      const parts = rawLine.split(/[|•\t]/);
      for (const part of parts) {
        const trimmed = part.trim();
        // Match US "City, ST" e.g. "San Francisco, CA"
        const usMatch = trimmed.match(/\b([A-Z][a-zA-Z\s]+),\s*([A-Z]{2})\b/);
        if (usMatch) {
          const cityCandidate = usMatch[1].trim();
          const stateCandidate = usMatch[2].trim();
          if (!techBlacklist.has(cityCandidate.toLowerCase())) {
            address.city = cityCandidate;
            address.state = stateCandidate;
            address.country = 'United States';
            return address;
          }
        }

        // Match "City, Country" e.g. "Noida, India" or "London, UK"
        const countryMatch = trimmed.match(/\b([A-Z][a-zA-Z\s]+),\s*(India|USA|United States|Canada|UK|United Kingdom|Germany)\b/i);
        if (countryMatch) {
          let cityCandidate = countryMatch[1].trim();
          if (/academy|university|institute|college|school|education/i.test(cityCandidate)) {
            const words = cityCandidate.split(/\s+/);
            cityCandidate = words.pop() || cityCandidate;
          }
          if (!techBlacklist.has(cityCandidate.toLowerCase())) {
            address.city = cityCandidate;
            address.country = countryMatch[2].trim();
            return address;
          }
        }
      }
    }

    // 2. Inspect education/experience lines for location mentions e.g. "Noida, India"
    for (const line of lines.slice(0, 20)) {
      if (/education|projects|skills|experience/i.test(line)) {
        const locMatches = Array.from(line.matchAll(/([A-Z][a-zA-Z\s]+),\s*(India|USA|United States|Canada|UK|United Kingdom|Germany)/gi));
        for (const m of locMatches) {
          const rawCity = m[1].trim();
          // Extract only the trailing city token (e.g. "University of California Berkeley" -> "Berkeley")
          const cityToken = rawCity.split(/\s+/).pop() || rawCity;
          if (!techBlacklist.has(cityToken.toLowerCase()) && cityToken.length > 2) {
            address.city = cityToken;
            address.country = m[2].trim();
            break;
          }
        }
      }
      if (address.city) break;
    }

    if (!address.country) {
      if (/\bindia\b/i.test(text)) address.country = 'India';
      else if (/\b(united states|usa)\b/i.test(text)) address.country = 'United States';
      else if (/\b(canada)\b/i.test(text)) address.country = 'Canada';
      else if (/\b(united kingdom|uk)\b/i.test(text)) address.country = 'United Kingdom';
    }

    return address;
  }

  // --------------------------------------------------------------------------
  // Education Extraction
  // --------------------------------------------------------------------------

  private static extractEducation(_text: string, lines: string[]): EducationRecord[] {
    const records: EducationRecord[] = [];
    const degreeRegex = /(B\.Tech|B\.E\.|B\.S\.|Bachelor|Master|M\.Tech|M\.S\.|BCA|MCA|MBA|Ph\.D\.)[,\s\w(&)]*/i;

    let institution = '';
    let degree = '';
    let branch = '';
    let gradYear = '';
    let startYear = '';
    let cgpa = '';

    const eduHeaderIdx = lines.findIndex((l) => /^(education|academics)/i.test(l));
    const searchLines = eduHeaderIdx !== -1 ? lines.slice(eduHeaderIdx + 1, eduHeaderIdx + 12) : lines;

    for (let i = 0; i < searchLines.length; i++) {
      const line = searchLines[i];
      if (i > 0 && /^(projects|experience|skills|technical skills|summary|achievements)/i.test(line)) {
        break;
      }

      // Find Institution name (supports Academy, University, Institute, College, School)
      if (!institution && /(academy|university|institute|college|polytechnic|technical education)/i.test(line)) {
        // Strip out trailing location or labels
        institution = line
          .split(/[-–—|,]/)[0]
          .replace(/^(education|academics):?\s*/i, '')
          .replace(/\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?\s*,?\s*(?:India|USA|UK|Canada|Germany|Australia|France)).*$/i, '')
          .trim();
      }

      // Find Degree and Branch
      if (!degree && degreeRegex.test(line)) {
        const degMatch = line.match(degreeRegex);
        if (degMatch) {
          const fullDeg = degMatch[0].trim();
          degree = fullDeg.split(/[\s,]+in\s+|,/i)[0].trim();
          if (line.includes(' in ')) {
            branch = line.split(/\s+in\s+/i)[1].split(/[-–|]/)[0].trim();
          } else if (line.includes(',')) {
            const afterComma = line.split(',')[1].split(/[-–|]/)[0].trim();
            if (/computer science|ai|ml|engineering|it|software/i.test(afterComma)) {
              branch = afterComma;
            }
          }
        }

        if (!branch && /computer science|information technology|software|ai|ml|data science|electrical|mechanical/i.test(line)) {
          const branchMatch = line.match(/(Computer Science[^\s—–,]*|AI\s*&\s*ML|Information Technology|Software Engineering|Data Science)/i);
          branch = branchMatch ? branchMatch[0].trim() : 'Computer Science';
        }
      }

      // Find CGPA / GPA (bound to max 2 decimals to prevent swallowing subsequent years e.g. 8.56/10.0 2023)
      if (!cgpa) {
        const cgpaMatch = line.match(/(?:cgpa|gpa|grade)[:\s]*([0-9]\.[0-9]{1,2})(?:\s*\/\s*([0-9]{1,2}\.?[0-9]{0,2}))?/i);
        if (cgpaMatch) {
          cgpa = `${cgpaMatch[1]}/${cgpaMatch[2] || '10.0'}`;
        }
      }

      // Find Year Range (e.g. 2023 – 2027 or 2023-2027)
      if (!gradYear) {
        const yearRangeMatch = line.match(/\b(20\d{2}|19\d{2})\s*[–—-]\s*(20\d{2}|19\d{2}|present)\b/i);
        if (yearRangeMatch) {
          startYear = yearRangeMatch[1];
          gradYear = yearRangeMatch[2];
        }
      }
    }

    if (institution || degree) {
      let level: '10th' | '12th' | 'ug' | 'pg' | 'other' = 'ug';
      const degLower = (degree || '').toLowerCase();
      if (/master|m\.?tech|mba|mca|m\.?s|postgraduate|ph\.?d/i.test(degLower)) {
        level = 'pg';
      } else if (/b\.?tech|b\.?e|bachelor|b\.?s|bca|undergraduate/i.test(degLower)) {
        level = 'ug';
      } else if (/12th|intermediate|higher secondary/i.test(degLower)) {
        level = '12th';
      } else if (/10th|secondary|matric/i.test(degLower)) {
        level = '10th';
      }

      records.push({
        id: `edu-parsed-${Date.now()}`,
        level,
        institution: institution || '',
        degree: degree || '',
        branch: branch || '',
        startYear: startYear || '',
        graduationYear: gradYear || '',
        cgpa: cgpa || '',
      });
    }

    return records;
  }

  // --------------------------------------------------------------------------
  // Projects Extraction
  // --------------------------------------------------------------------------

  /**
   * Matches a token against known technology aliases, returning canonical display name if found.
   */
  static matchKnownTechnology(token: string): string | null {
    const clean = token.toLowerCase().trim();
    if (!clean || clean.length < 2) return null;

    for (const item of KNOWN_TECH_DICTIONARY) {
      for (const alias of item.aliases) {
        if (clean === alias || clean === alias.replace(/[^a-z0-9]/g, '')) {
          return item.display;
        }
      }
    }
    return null;
  }

  /**
   * Scans arbitrary text using boundary-safe regexes to find all mentioned technologies.
   */
  static scanTechnologiesFromText(text: string): string[] {
    if (!text || !text.trim()) return [];
    const textLower = text.toLowerCase();
    const results: string[] = [];

    for (const item of KNOWN_TECH_DICTIONARY) {
      const isPresent = item.aliases.some((alias) => {
        const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        // Boundary check preventing false positives (e.g. 'c' in 'code' or 'go' in 'good')
        const regex = new RegExp(`(?:^|[^a-zA-Z0-9_#+])${escaped}(?:$|[^a-zA-Z0-9_#+])`, 'i');
        return regex.test(textLower);
      });

      if (isPresent && !results.includes(item.display)) {
        results.push(item.display);
      }
    }

    return results;
  }

  /**
   * Extracts date range (e.g. "Feb 2026 - Mar 2026", "2023 - 2024", "01/2024 - Present") from a string.
   */
  static extractDateRange(text: string): { startDate: string; endDate: string } | null {
    if (!text || !text.trim()) return null;

    const months = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
    const singleDate = `(?:${months}\\.?\\s*(?:(?:19|20)\\d{2})|\\b\\d{1,2}\\/(?:19|20)\\d{2}|\\b(?:19|20)\\d{2}\\b)`;
    const endMarker = `(?:${singleDate}|present|current|ongoing)`;

    const rangeRegex = new RegExp(`(${singleDate})\\s*(?:[-–—to/]|\\s+to\\s+)\\s*(${endMarker})`, 'i');
    const match = text.match(rangeRegex);
    if (match) {
      return {
        startDate: match[1].trim(),
        endDate: match[2].trim(),
      };
    }

    // Single date fallback (e.g. "2026" or "Feb 2026")
    const singleRegex = new RegExp(`\\b(${months}\\.?\\s*(?:(?:19|20)\\d{2})|(?:19|20)\\d{2})\\b`, 'i');
    const singleMatch = text.match(singleRegex);
    if (singleMatch) {
      return {
        startDate: singleMatch[1].trim(),
        endDate: '',
      };
    }

    return null;
  }

  private static extractProjects(lines: string[], cleanText = ''): ProjectRecord[] {
    const projects: ProjectRecord[] = [];
    const projHeaderIdx = lines.findIndex((l) => /^(projects|academic projects|key projects)/i.test(l));
    if (projHeaderIdx === -1) return projects;

    // Extract all URLs from cleanText for repo and live demo linking
    const embeddedUrls = Array.from(cleanText.matchAll(/https?:\/\/[^\s<>()"']+/g)).map((m) =>
      m[0].replace(/[)>"';]+$/, '').trim()
    );

    let currentProject: ProjectRecord | null = null;
    let currentBullets: string[] = [];
    let currentTechSet = new Set<string>();

    const usedUrls = new Set<string>();

    const finalizeCurrentProject = () => {
      if (!currentProject) return;
      if (currentBullets.length > 0) {
        const cleanedBullets = currentBullets.map((b) => b.trim()).filter((b) => b.length > 5);
        if (cleanedBullets.length > 0) {
          currentProject.shortDescription = cleanedBullets[0];
          currentProject.detailedDescription = cleanedBullets
            .map((b) => (b.startsWith('•') ? b : `• ${b}`))
            .join('\n');
          currentProject.achievements = currentProject.detailedDescription;
          currentProject.keyFeatures = currentProject.detailedDescription;
        }
      }

      // Extract technologies mentioned in bullets and full description
      const fullText = `${currentProject.shortDescription} ${currentProject.detailedDescription}`;
      const descTech = ResumeParserService.scanTechnologiesFromText(fullText);
      for (const t of descTech) {
        currentTechSet.add(t);
      }

      currentProject.technologies = Array.from(currentTechSet);
    };

    const rawProjectLines = lines.slice(projHeaderIdx + 1);
    const normalizedLines: string[] = [];

    for (const rawLine of rawProjectLines) {
      // If a line contains an embedded project header (e.g. "...orchestration. Graphite AI | Conversational Agent | ...")
      // split it on the boundary so the project title header gets its own line
      const splitText = rawLine.replace(
        /([.!?\u000f\r\n])\s+([A-Za-z0-9\s&._-]{2,30}\s*\|\s*[^|\n]+)/g,
        (_m, p1, p2) => p1 + '\n' + p2
      );
      if (splitText.includes('\n')) {
        for (const part of splitText.split('\n')) {
          if (part.trim()) normalizedLines.push(part.trim());
        }
      } else {
        normalizedLines.push(rawLine);
      }
    }

    for (let i = 0; i < normalizedLines.length; i++) {
      const line = normalizedLines[i];
      if (/^(technical skills|skills|experience|education|achievements|certifications|awards)/i.test(line)) {
        finalizeCurrentProject();
        break;
      }

      const isBullet = /^[•\-\*–—\u2022\u2023\u25E6\u2043\u2219]|\b\d+\.\s/.test(line);
      const isTechSubline = /^(?:tech stack|technologies|tools|built with|stack|environment):/i.test(line);
      const isLinksLine = line.startsWith('http') || line.startsWith('[EMBEDDED_LINKS]');

      const startsWithActionVerb = /^(?:achieved|built|coordinated|created|collaborated|designed|developed|implemented|engineered|integrated|spearheaded|automated|delivered|administered|maintained|refactored|constructed|enforced|enforcing|automating|bypassing|guaranteeing|optimizing|optimized|facilitated|managed|assisted|resolved|reduced|increased|leveraged|scaled|migrated|architected)\b/i.test(line.trim());
      const startsWithLowercase = /^[a-z]/.test(line.trim());
      const hasSentenceEnding = /\.\s*$/.test(line.trim()) && line.length > 35;
      const hasClauseContinuation = /,\s*(?:guaranteeing|eliminating|bypassing|enforcing|automating|enabling|ensuring|improving|reducing|increasing)\b/i.test(line);

      const isBulletOrContinuation = isBullet || startsWithActionVerb || startsWithLowercase || hasSentenceEnding || hasClauseContinuation;

      const hasDelimiters =
        line.includes('—') ||
        line.includes(' | ') ||
        (line.includes(' - ') && !line.match(/^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\d{4})\b/i));

      const isKnownTechOnly = Boolean(ResumeParserService.matchKnownTechnology(line.trim()));

      const isTitleLine =
        !isBulletOrContinuation &&
        !isTechSubline &&
        !isLinksLine &&
        !isKnownTechOnly &&
        line.length > 2 &&
        line.length < 180 &&
        (
          (hasDelimiters && !startsWithActionVerb) ||
          (!currentProject && /^[A-Z0-9][A-Za-z0-9\s&._-]{1,35}$/.test(line.trim()) && line.trim().split(/\s+/).length <= 4)
        );

      if (isTitleLine) {
        finalizeCurrentProject();
        currentBullets = [];
        currentTechSet = new Set<string>();

        const parts = line.split(/[|—]/).map((p) => p.trim()).filter(Boolean);
        const rawName = parts[0];
        const name = rawName.split(/[-–]/)[0].trim();

        // 1. Scan title line with comprehensive taxonomy
        const titleTech = ResumeParserService.scanTechnologiesFromText(line);
        for (const t of titleTech) {
          currentTechSet.add(t);
        }

        // 2. Extract comma/slash separated items from parts
        for (const p of parts.slice(1)) {
          if (/^(github|demo|live|code|repo|link|view|\d{4})/i.test(p.trim())) continue;
          if (ResumeParserService.extractDateRange(p)) continue;

          const cleaned = p
            .replace(/\b(demo|github|git|code|live)\b/gi, '')
            .replace(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)?\s*\d{4}\b/gi, '')
            .replace(/[{}—–|-]/g, '')
            .trim();

          const tokens = cleaned
            .split(/[,/]/)
            .map((t) => t.trim())
            .filter((t) => t.length > 1 && !/^(demo|github|\d+)$/i.test(t));
          for (const tok of tokens) {
            const known = ResumeParserService.matchKnownTechnology(tok);
            if (known) {
              currentTechSet.add(known);
            } else if (/^[A-Za-z0-9+#.\s]{2,25}$/.test(tok) && !/^(demo|github|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)$/i.test(tok)) {
              currentTechSet.add(tok);
            }
          }
        }

        // Match repository and live URLs from embedded URLs
        let githubUrl = '';
        let liveUrl = '';
        const nameLower = name.toLowerCase().replace(/[^a-z0-9]/g, '');
        const nameTokens = name.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2);
        const lineTokens = line.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2);

        // 1. Direct match by project name or header line keywords (e.g. "hotel" matching "hotelmanagement")
        for (const u of embeddedUrls) {
          if (usedUrls.has(u)) continue;
          const uLower = u.toLowerCase();
          const matches =
            uLower.includes(nameLower) ||
            nameTokens.some((t) => uLower.includes(t)) ||
            lineTokens.some((t) => uLower.includes(t));

          if (uLower.includes('github.com/') && !githubUrl) {
            // Project repository link has at least one path segment after username
            const isRepo = uLower.split('github.com/')[1]?.includes('/');
            if (matches && isRepo) {
              githubUrl = u;
              usedUrls.add(u);
            }
          }
          if ((uLower.includes('vercel.app') || uLower.includes('render.com') || uLower.includes('streamlit.app') || uLower.includes('netlify.app')) && !liveUrl) {
            if (matches) {
              liveUrl = u;
              usedUrls.add(u);
            }
          }
        }

        // 2. Sequential fallback: assign next unassigned repository or live link if line mentions "GitHub" or "Demo"
        if (!githubUrl && /github|code|repo/i.test(line)) {
          const nextRepo = embeddedUrls.find(
            (u) => !usedUrls.has(u) && u.toLowerCase().includes('github.com/') && u.toLowerCase().split('github.com/')[1]?.includes('/')
          );
          if (nextRepo) {
            githubUrl = nextRepo;
            usedUrls.add(nextRepo);
          }
        }

        if (!liveUrl && /demo|live|app|site|url/i.test(line)) {
          const nextLive = embeddedUrls.find(
            (u) => !usedUrls.has(u) && (u.toLowerCase().includes('vercel.app') || u.toLowerCase().includes('render.com') || u.toLowerCase().includes('streamlit.app') || u.toLowerCase().includes('netlify.app'))
          );
          if (nextLive) {
            liveUrl = nextLive;
            usedUrls.add(nextLive);
          }
        }

        const dates = ResumeParserService.extractDateRange(line);

        currentProject = {
          id: `proj-parsed-${Date.now()}-${projects.length}`,
          name,
          githubUrl,
          liveUrl,
          startDate: dates?.startDate || '',
          endDate: dates?.endDate || '',
          shortDescription: '',
          detailedDescription: '',
          technologies: Array.from(currentTechSet),
        };
        projects.push(currentProject);
      } else if (currentProject) {
        // Skip links markers or standalone date lines
        if (line.startsWith('http') || line.startsWith('[EMBEDDED_LINKS]')) {
          continue;
        }

        // Check for dedicated Tech Subline (e.g. "Tech Stack: React, Next.js, Node.js")
        const techMatch = line.match(/^(?:tech stack|technologies|tools|built with|stack|environment):?\s*(.+)$/i);
        if (techMatch) {
          const sublineTech = ResumeParserService.scanTechnologiesFromText(techMatch[1]);
          for (const t of sublineTech) {
            currentTechSet.add(t);
          }
          const items = techMatch[1].split(/[,/|•]/).map((t) => t.trim()).filter(Boolean);
          for (const item of items) {
            const known = ResumeParserService.matchKnownTechnology(item);
            if (known) currentTechSet.add(known);
            else if (item.length > 1 && item.length < 25) currentTechSet.add(item);
          }
          continue;
        }

        // Check if this line is a standalone date range (e.g. "Feb 2026 – Mar 2026")
        if (!currentProject.startDate && line.length < 45) {
          const standaloneDates = ResumeParserService.extractDateRange(line);
          if (standaloneDates) {
            currentProject.startDate = standaloneDates.startDate || '';
            currentProject.endDate = standaloneDates.endDate || '';
            continue;
          }
        }
        if (
          line.length < 35 &&
          /^(demo|github|live|code|link|repo|view|\d{4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b)/i.test(line)
        ) {
          continue;
        }

        const isBulletStart = /^[•\-\*–—\u2022\u2023\u25E6\u2043\u2219]|\b\d+\.\s/.test(line) || startsWithActionVerb;
        const cleanContent = line.replace(/^[•\-\*–—\u2022\u2023\u25E6\u2043\u2219\d.]+\s*/, '').trim();

        if (isBulletStart) {
          if (cleanContent.length > 0) {
            currentBullets.push(cleanContent);
            const bulletTech = ResumeParserService.scanTechnologiesFromText(cleanContent);
            for (const t of bulletTech) {
              currentTechSet.add(t);
            }
          }
        } else if (currentBullets.length > 0) {
          // Wrapped line / continuation line of the previous bullet point in PDF extraction
          currentBullets[currentBullets.length - 1] += ' ' + line.trim();
          const continuationTech = ResumeParserService.scanTechnologiesFromText(line.trim());
          for (const t of continuationTech) {
            currentTechSet.add(t);
          }
        } else if (line.trim().length > 10) {
          currentBullets.push(line.trim());
          const lineTech = ResumeParserService.scanTechnologiesFromText(line.trim());
          for (const t of lineTech) {
            currentTechSet.add(t);
          }
        }
      }
    }

    finalizeCurrentProject();

    return projects;
  }

  // --------------------------------------------------------------------------
  // Experience Extraction
  // --------------------------------------------------------------------------

  private static extractExperience(_text: string, lines: string[], candidateName?: string): ExperienceRecord[] {
    const records: ExperienceRecord[] = [];

    const jobTitleKeywords = [
      'Senior Software Engineer',
      'Staff Software Engineer',
      'Software Engineer',
      'Full Stack Developer',
      'Frontend Engineer',
      'Backend Engineer',
      'Software Developer',
      'Web Developer',
      'Software Engineering Intern',
      'DevOps Engineer',
      'Data Engineer',
      'Machine Learning Engineer',
      'Product Manager',
      'QA Engineer',
      'Engineering Lead',
    ];

    let foundTitle = '';
    let foundCompany = '';
    let foundDesc = '';

    let startIndex = 0;
    const expHeaderIndex = lines.findIndex((l) =>
      /^(experience|work experience|employment history|work history|professional experience)/i.test(l)
    );
    if (expHeaderIndex !== -1) {
      startIndex = expHeaderIndex + 1;
    } else {
      return records; // If no explicit experience section, return empty to prevent false positives from projects
    }

    const bioPhrases = [
      'academic background',
      'specialize in',
      'building reliable',
      'well-tested applications',
      'clean design patterns',
      'continuous learning',
      'solve technical challenges',
      'passionate about',
      'seeking opportunities',
      'student at',
      'graduate of',
    ];

    for (let i = startIndex; i < lines.length; i++) {
      const line = lines[i];

      if (i > startIndex && /^(education|skills|projects|certifications|awards|honors)/i.test(line)) {
        break;
      }

      // Skip lines that are obviously personal statements or bio summaries
      if (bioPhrases.some((phrase) => line.toLowerCase().includes(phrase))) {
        continue;
      }

      for (const title of jobTitleKeywords) {
        if (line.toLowerCase().includes(title.toLowerCase())) {
          let candidateComp = '';
          if (line.includes(' at ')) {
            candidateComp = line.split(' at ')[1].split(/[-–|,]/)[0].trim();
          } else if (line.includes(' | ')) {
            const parts = line.split(' | ');
            candidateComp = parts[0].includes(title) ? parts[1].trim() : parts[0].trim();
          } else if (line.includes(' - ')) {
            const parts = line.split(' - ');
            candidateComp = parts[0].includes(title) ? parts[1].trim() : parts[0].trim();
          }

          // Validate company name does not match candidate's name or bio
          if (candidateName && candidateComp.toLowerCase().includes(candidateName.toLowerCase())) {
            continue;
          }
          if (bioPhrases.some((p) => candidateComp.toLowerCase().includes(p))) {
            continue;
          }

          foundTitle = title;
          foundCompany = candidateComp;

          const bullets = lines
            .slice(i + 1, i + 5)
            .filter((l) => (l.startsWith('•') || l.startsWith('-') || l.length > 30) && !bioPhrases.some((p) => l.toLowerCase().includes(p)));
          foundDesc = bullets.join(' ');
          break;
        }
      }
      if (foundTitle && foundCompany) break;
    }

    if (foundTitle && foundCompany) {
      records.push({
        id: `exp-parsed-${Date.now()}`,
        companyName: foundCompany,
        designation: foundTitle,
        employmentType: foundTitle.toLowerCase().includes('intern') ? 'Internship' : 'Full-time',
        startDate: '',
        endDate: '',
        currentlyWorking: false,
        description: foundDesc || '',
        technologies: [],
      });
    }

    return records;
  }

  // --------------------------------------------------------------------------
  // Skills Extraction
  // --------------------------------------------------------------------------

  private static extractSkills(text: string): SkillItem[] {
    const textLower = text.toLowerCase();
    const skillsMap: { name: string; category: SkillCategory; aliases: string[] }[] = [
      // Languages
      { name: 'Java', category: 'languages', aliases: ['java'] },
      { name: 'JavaScript', category: 'languages', aliases: ['javascript', 'js', 'es6'] },
      { name: 'TypeScript', category: 'languages', aliases: ['typescript', 'ts'] },
      { name: 'Python', category: 'languages', aliases: ['python', 'py'] },
      { name: 'SQL', category: 'languages', aliases: ['sql'] },
      { name: 'C++', category: 'languages', aliases: ['c++', 'cpp'] },
      { name: 'HTML/CSS', category: 'languages', aliases: ['html', 'css', 'html5', 'css3'] },

      // Backend & Agentic AI
      { name: 'Spring Boot', category: 'frameworks', aliases: ['spring boot', 'spring data jpa', 'spring security'] },
      { name: 'LangGraph', category: 'frameworks', aliases: ['langgraph'] },
      { name: 'LangChain', category: 'frameworks', aliases: ['langchain'] },
      { name: 'FastAPI', category: 'frameworks', aliases: ['fastapi'] },
      { name: 'REST APIs', category: 'frameworks', aliases: ['rest api', 'rest apis', 'restful'] },
      { name: 'Microservices', category: 'frameworks', aliases: ['microservices'] },

      // Frontend
      { name: 'React', category: 'frameworks', aliases: ['react', 'react.js', 'reactjs'] },
      { name: 'Redux', category: 'frameworks', aliases: ['redux', 'redux toolkit'] },
      { name: 'Tailwind CSS', category: 'frameworks', aliases: ['tailwind', 'tailwindcss', 'tailwind css'] },
      { name: 'Node.js', category: 'frameworks', aliases: ['node.js', 'nodejs', 'node'] },

      // Databases
      { name: 'PostgreSQL', category: 'databases', aliases: ['postgres', 'postgresql'] },
      { name: 'MySQL', category: 'databases', aliases: ['mysql'] },
      { name: 'Redis', category: 'databases', aliases: ['redis'] },
      { name: 'Chroma / Vector DB', category: 'databases', aliases: ['chroma', 'faiss', 'vector database', 'vector databases'] },

      // Cloud & DevOps
      { name: 'AWS', category: 'cloud', aliases: ['aws', 'amazon web services', 's3', 'ec2', 'lambda'] },
      { name: 'Google Cloud (GCP)', category: 'cloud', aliases: ['gcp', 'google cloud'] },
      { name: 'Docker', category: 'cloud', aliases: ['docker', 'containerization'] },
      { name: 'Kubernetes', category: 'cloud', aliases: ['kubernetes', 'k8s'] },
      { name: 'CI/CD', category: 'cloud', aliases: ['ci/cd', 'github actions', 'jenkins', 'gitlab ci'] },

      // Developer Tools
      { name: 'Git', category: 'developerTools', aliases: ['git', 'github', 'gitlab'] },
      { name: 'GraphQL', category: 'developerTools', aliases: ['graphql'] },
      { name: 'Linux', category: 'developerTools', aliases: ['linux', 'bash', 'unix'] },
      { name: 'Maven', category: 'developerTools', aliases: ['maven'] },
      { name: 'Postman', category: 'developerTools', aliases: ['postman'] },
      { name: 'Vite', category: 'developerTools', aliases: ['vite'] },
      { name: 'Vercel / Render', category: 'cloud', aliases: ['vercel', 'render'] },
      { name: 'Stripe SDK', category: 'developerTools', aliases: ['stripe'] },
    ];

    const detected: SkillItem[] = [];
    const addedNames = new Set<string>();

    for (const item of skillsMap) {
      const isPresent = item.aliases.some((alias) => {
        const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`(?:^|[^a-z0-9+#.])${escaped}(?:$|[^a-z0-9+#.])`, 'i');
        return regex.test(textLower);
      });

      if (isPresent && !addedNames.has(item.name)) {
        addedNames.add(item.name);
        detected.push({
          id: `sk-${item.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
          name: item.name,
          category: item.category,
          proficiency: 'Advanced',
        });
      }
    }

    return detected;
  }
}
