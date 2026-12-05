/*
 * Purpose: Defines TypeScript domain models for candidate profiles, education, experience, skills, resumes, projects, certificates, answers, applications, and settings.
 * Main exports/functions: PersonalInfo, AddressInfo, ProfessionalLinks, JobPreferences, UserProfile, ProfileMeta, EducationRecord, ExperienceRecord, SkillItem, ResumeRecord, ProjectRecord, CertificateRecord, SavedAnswer, ApplicationRecord, AppSettings.
 * Connections: Imported by profileService.ts, storageService.ts, aiService.ts, applicationService.ts, answerService.ts, projectService.ts, resumeService.ts, content.ts, Popup.tsx, SidePanel.tsx, Options.tsx, and views.
 * Assumptions/risks: Optional fields may be undefined in older IndexedDB/backup records; ResumeRecord stores binary Blob objects in IndexedDB.
 */
export interface PersonalInfo {
  firstName: string;
  middleName?: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string;
  alternatePhone?: string;
  dateOfBirth?: string;
  gender?: string;
  race?: string;
}

export interface AddressInfo {
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
}

export interface CustomLinkItem {
  id: string;
  label: string;
  url: string;
}

export interface ProfessionalLinks {
  linkedInUrl: string;
  githubUrl: string;
  portfolioUrl?: string;
  personalWebsite?: string;
  resumeDriveUrl?: string;
  xUrl?: string;
  behanceUrl?: string;
  dribbbleUrl?: string;
  leetcodeUrl?: string;
  codeforcesUrl?: string;
  codechefUrl?: string;
  hackerrankUrl?: string;
  kaggleUrl?: string;
  mediumUrl?: string;
  gfgUrl?: string;
  otherLinks?: CustomLinkItem[];
}

export type EducationLevel = '10th' | '12th' | 'ug' | 'pg' | 'other';

export interface EducationRecord {
  id: string;
  institution: string;
  degree: string;
  branch: string;
  startMonth?: string;
  startYear: string;
  endMonth?: string;
  graduationYear: string;
  cgpa: string;
  coursework?: string;
  additionalDetails?: string;
  level?: EducationLevel | string;
  board?: string;
  percentage?: string;
  rollNo?: string;
}

export interface ExperienceRecord {
  id: string;
  companyName: string;
  designation: string;
  employmentType: 'Full-time' | 'Part-time' | 'Internship' | 'Contract';
  startDate: string;
  endDate?: string;
  currentlyWorking: boolean;
  description: string;
  technologies: string[];
  responsibilities?: string;
  achievements?: string;
}

export type SkillCategory = 'languages' | 'frameworks' | 'databases' | 'cloud' | 'developerTools' | 'ai' | 'other';

export interface SkillItem {
  id: string;
  name: string;
  category: SkillCategory;
  proficiency?: 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';
}

export interface ResumeRecord {
  id: string;
  name: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  uploadedAt: string;
  isDefault: boolean;
  roleCategory: string;
  blobData?: Blob; // stored in IndexedDB
}

export interface ProjectRecord {
  id: string;
  name: string;
  shortDescription: string;
  detailedDescription: string;
  problemStatement?: string;
  solution?: string;
  keyFeatures?: string;
  contribution?: string;
  githubUrl?: string;
  liveUrl?: string;
  technologies: string[];
  startDate?: string;
  endDate?: string;
  category?: string;
  achievements?: string;
}

export interface CertificateRecord {
  id: string;
  name: string;
  issuer: string;
  issueDate?: string;
  credentialId?: string;
  credentialUrl?: string;
}

export type AnswerCategory =
  | 'Personal'
  | 'Introduction'
  | 'Education'
  | 'Experience'
  | 'Technical'
  | 'Projects'
  | 'Behavioral'
  | 'Salary'
  | 'Availability'
  | 'Relocation'
  | 'Work Authorization'
  | 'Other';

export interface SavedAnswer {
  id: string;
  question: string;
  answer: string;
  category: AnswerCategory;
  tags: string[];
  relatedProjectId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface JobPreferences {
  preferredTitles: string[];
  employmentType: ('Full-time' | 'Internship' | 'Contract')[];
  preferredLocations: string[];
  workModel: 'Remote' | 'Hybrid' | 'On-site' | 'Flexible';
  expectedCompensation?: string;
  currentCompensation?: string;
  noticePeriodDays?: string;
  availabilityDate?: string;
  willingToRelocate: boolean;
  workAuthorizationStatus: string;
  requiresVisaSponsorship: boolean;
  veteranStatus?: string;
  disabilityStatus?: string;
}

export type ApplicationStatus =
  | 'Saved'
  | 'Planned'
  | 'Applied'
  | 'Assessment'
  | 'Interview'
  | 'Offer'
  | 'Rejected'
  | 'Withdrawn';

export interface ApplicationRecord {
  id: string;
  companyName: string;
  jobTitle: string;
  jobDescription?: string;
  jobUrl: string;
  platform?: string;
  applicationDate: string;
  resumeId?: string;
  status: ApplicationStatus;
  notes?: string;
  interviewDate?: string;
  followUpDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  aiEnabled: boolean;
  aiProvider: 'groq' | 'gemini' | 'custom';
  aiApiKey?: string;
  aiModel?: string;
  autofillHighlight: boolean;
  showConfidenceScores: boolean;
  soundEffects: boolean;
  theme: 'light' | 'dark' | 'system';
}

export interface UserProfile {
  id: string;
  personal: PersonalInfo;
  address: AddressInfo;
  links: ProfessionalLinks;
  preferences: JobPreferences;
  createdAt: string;
  updatedAt: string;
}
