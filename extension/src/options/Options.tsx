/*
 * Purpose: Full-page Options Dashboard shell coordinating multi-profile management, navigation across 15 views, onboarding, PDF/AI resume import, and settings/data sync.
 * Main exports/functions: Options React component.
 * Connections: Imports all 15 views, OnboardingWizard, AiImportCard, profileService, projectService, resumeService, answerService, applicationService, savedJobRepository, storageService, chromeStorageClient, PDFParserService, ResumeParserService; touches IDB stores and chrome.storage.local ('applymate_certificates', 'jobmate_settings'); sends PROFILE_UPDATED and HAPPLIED_DATA_UPDATED and listens for HAPPLIED_DATA_UPDATED.
 * Assumptions/risks: Broadcasts PROFILE_UPDATED on profile switch, which messageRouter.ts and SidePanel.tsx do not explicitly handle; maintains local React copies of profile records synced via loadAllData().
 */
import React, { useState, useEffect } from 'react';
import { Sun, Moon, HelpCircle, Zap, Sparkles, ShieldCheck } from 'lucide-react';
import { Modal } from '../components/ui/Modal';
import { Toast } from '../components/ui/Toast';
import { useTheme } from '../hooks/useTheme';

import { OverviewView } from './views/OverviewView';
import { PersonalView } from './views/PersonalView';
import { AddressView } from './views/AddressView';
import { LinksView } from './views/LinksView';
import { PreferencesView } from './views/PreferencesView';
import { EducationView } from './views/EducationView';
import { ExperienceView } from './views/ExperienceView';
import { SkillsView } from './views/SkillsView';
import { ProjectsView } from './views/ProjectsView';
import { CertificatesView } from './views/CertificatesView';
import { ResumeVaultView } from './views/ResumeVaultView';
import { AnswerBankView } from './views/AnswerBankView';
import { PipelineView } from './views/PipelineView';
import { SavedJobsView } from './views/SavedJobsView';
import { SettingsView } from './views/SettingsView';
import { SaveBar } from './views/SaveBar';

import { profileService, ProfileMeta, DEFAULT_PROFILE_ID } from '../services/profileService';
import { ProfilesView } from './views/ProfilesView';
import { resumeService } from '../services/resumeService';
import { projectService } from '../services/projectService';
import { answerService } from '../services/answerService';
import { applicationService } from '../services/applicationService';
import { savedJobRepository } from '../services/savedJob/savedJobRepository';
import { JobExtractorService } from '../services/savedJob/jobExtractorService';
import { storageService } from '../services/storage/storageService';
import { chromeStorageClient } from '../services/storage/chromeStorage';
import { PDFParserService } from '../services/pdf/pdfParserService';
import { ParsedResumeData } from '../services/pdf/resumeParserService';
import { AiImportCard } from '../components/import/AiImportCard';
import { ResumeParserService } from '../services/pdf/resumeParserService';

import {
  UserProfile,
  EducationRecord,
  ExperienceRecord,
  SkillItem,
  ResumeRecord,
  ProjectRecord,
  SavedAnswer,
  ApplicationRecord,
  AppSettings,
  PersonalInfo,
  AddressInfo,
  ProfessionalLinks,
  JobPreferences,
  CertificateRecord,
} from '../types/profile';
import { SavedJobRecord } from '../types/savedJob';

type SectionId =
  | 'overview'
  | 'profiles'
  | 'import'
  | 'personal'
  | 'address'
  | 'links'
  | 'prefs'
  | 'edu'
  | 'exp'
  | 'skills'
  | 'proj'
  | 'certs'
  | 'vault'
  | 'answers'
  | 'pipeline'
  | 'saved-jobs'
  | 'settings';

function splitPhoneNumber(raw: string): { code: string; number: string } {
  const phone = (raw || '').trim();
  if (!phone) return { code: '+91', number: '' };
  const spaced = phone.match(/^(\+\d{1,3})[\s-]+(.+)$/);
  if (spaced) return { code: spaced[1], number: spaced[2].trim() };
  const compact = phone.match(/^\+(\d{8,15})$/);
  if (compact) {
    const digits = compact[1];
    if (digits.length === 11 && (digits.startsWith('1') || digits.startsWith('7'))) {
      return { code: `+${digits.slice(0, 1)}`, number: digits.slice(1) };
    }
    if (digits.length === 12) {
      return { code: `+${digits.slice(0, 2)}`, number: digits.slice(2) };
    }
    if (digits.length === 13) {
      return { code: `+${digits.slice(0, 3)}`, number: digits.slice(3) };
    }
  }
  return { code: '+91', number: phone.replace(/^\+\d{1,3}\s*/, '') };
}

export const Options: React.FC = () => {
  const [activeSection, setActiveSection] = useState<SectionId>('overview');
  const [profilesMeta, setProfilesMeta] = useState<ProfileMeta[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string>(DEFAULT_PROFILE_ID);
  const [navProfileMode, setNavProfileMode] = useState<'idle' | 'new' | 'rename'>('idle');
  const [navProfileInput, setNavProfileInput] = useState('');
  const [importMethod, setImportMethod] = useState<'choose' | 'ai'>('choose');
  const [isDirty, setIsDirty] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Core Data
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [originalProfile, setOriginalProfile] = useState<UserProfile | null>(null);
  const [educationList, setEducationList] = useState<EducationRecord[]>([]);
  const [experienceList, setExperienceList] = useState<ExperienceRecord[]>([]);
  const [skillsList, setSkillsList] = useState<SkillItem[]>([]);
  const [resumeList, setResumeList] = useState<ResumeRecord[]>([]);
  const [projectList, setProjectList] = useState<ProjectRecord[]>([]);
  const [certificateList, setCertificateList] = useState<CertificateRecord[]>([]);
  const [answerList, setAnswerList] = useState<SavedAnswer[]>([]);
  const [applicationList, setApplicationList] = useState<ApplicationRecord[]>([]);
  const [savedJobList, setSavedJobList] = useState<SavedJobRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);

  // Phone states
  const [phoneCountryCode, setPhoneCountryCode] = useState('+91');
  const [phoneNumberOnly, setPhoneNumberOnly] = useState('');
  const [phoneError, setPhoneError] = useState('');

  const { isDarkMode, toggleTheme } = useTheme();
  const [isSupportOpen, setIsSupportOpen] = useState(false);

  const isTabIncomplete = (sec: SectionId): boolean => {
    if (!profile) return false;
    switch (sec) {
      case 'personal':
        return !profile.personal?.firstName || !profile.personal?.email || !profile.personal?.phone;
      case 'address':
        return !profile.address?.city;
      case 'links':
        return !profile.links?.linkedInUrl && !profile.links?.githubUrl;
      case 'prefs':
        return (
          (!profile.preferences?.preferredTitles || profile.preferences.preferredTitles.length === 0) &&
          !profile.preferences?.noticePeriodDays &&
          !profile.preferences?.workAuthorizationStatus &&
          (!profile.preferences?.preferredLocations || profile.preferences.preferredLocations.length === 0)
        );
      case 'edu':
        return educationList.length === 0 || !educationList.some(e => e.institution && e.institution !== 'N/A');
      case 'exp':
        return experienceList.length === 0;
      case 'skills':
        return skillsList.length === 0;
      case 'proj':
        return projectList.length === 0;
      case 'certs':
        return certificateList.length === 0;
      case 'vault':
        return resumeList.length === 0;
      default:
        return false;
    }
  };

  const renderNavButton = (
    id: SectionId,
    label: string,
    extraStyle?: React.CSSProperties,
    icon?: React.ReactNode,
    badge?: React.ReactNode
  ) => {
    const incomplete = isTabIncomplete(id);
    return (
      <button
        type="button"
        className="nav"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          ...extraStyle,
        }}
        aria-current={activeSection === id ? 'page' : undefined}
        onClick={() => setActiveSection(id)}
        title={incomplete ? `${label} (Needs attention)` : label}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
          {icon && <span style={{ fontSize: '14px', lineHeight: 1 }}>{icon}</span>}
          <span>{label}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          {badge}
          {incomplete && (
            <span
              title="Some information is not filled in"
              style={{
                fontSize: '11px',
                lineHeight: 1,
                marginLeft: '4px',
                color: '#B45309',
                background: '#FDF1D6',
                border: '1px solid #F2C46A',
                padding: '1px 4px',
                borderRadius: '4px',
                fontWeight: 700,
              }}
            >
              ⚠️
            </span>
          )}
        </div>
      </button>
    );
  };

  useEffect(() => {
    loadData();
    const hash = window.location.hash.replace('#', '');
    if (hash === 'import') setActiveSection('import');
    if (hash === 'saved-jobs') setActiveSection('saved-jobs');
    window.addEventListener('hashchange', () => {
      if (window.location.hash === '#import') setActiveSection('import');
      if (window.location.hash === '#saved-jobs') setActiveSection('saved-jobs');
    });
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.get(['applymate_initial_tab'], (res) => {
        if (!chrome.runtime?.lastError && res?.applymate_initial_tab === 'saved-jobs') {
          setActiveSection('saved-jobs');
          chrome.storage.local.remove(['applymate_initial_tab']);
        }
      });
    }
  }, []);

  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) return;
    const onMsg = (msg: any, sender: chrome.runtime.MessageSender) => {
      if (sender.id && sender.id !== chrome.runtime.id) return;
      if (msg?.type === 'HAPPLIED_DATA_UPDATED' && !isDirty) {
        profileService.clearCache();
        loadData();
      }
    };
    chrome.runtime.onMessage.addListener(onMsg);
    return () => chrome.runtime.onMessage.removeListener(onMsg);
  }, [isDirty]);

  const loadData = async () => {
    try {
      const [p, edu, exp, sk, res, proj, ans, apps, setts, savedJobs, activeId, metaList] = await Promise.all([
        profileService.getProfile(),
        profileService.getEducation(),
        profileService.getExperience(),
        profileService.getSkills(),
        resumeService.getResumes(),
        projectService.getProjects(),
        answerService.getAnswers(),
        applicationService.getApplications(),
        chromeStorageClient.getSettings(),
        savedJobRepository.getAll(),
        profileService.getActiveProfileId(),
        profileService.listProfiles(),
      ]);
      setActiveProfileId(activeId);
      setProfilesMeta(metaList);

      setProfile(p);
      setOriginalProfile(JSON.parse(JSON.stringify(p)));
      setEducationList(edu);
      setExperienceList(exp);
      setSkillsList(sk);
      setResumeList(res);
      setProjectList(proj);
      setAnswerList(ans);
      setApplicationList(apps);
      setSavedJobList(savedJobs);
      setSettings(setts);

      // Load certificates from local storage
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get(['applymate_certificates'], (res) => {
          if (chrome.runtime?.lastError) return;
          setCertificateList(Array.isArray(res?.applymate_certificates) ? res.applymate_certificates : []);
        });
      } else {
        const saved = localStorage.getItem('applymate_certificates');
        if (saved) {
          try {
            const parsed = JSON.parse(saved);
            setCertificateList(Array.isArray(parsed) ? parsed : []);
          } catch {
            setCertificateList([]);
          }
        } else {
          setCertificateList([]);
        }
      }

      if (p.personal.phone) {
        const parsedPhone = splitPhoneNumber(p.personal.phone);
        setPhoneCountryCode(parsedPhone.code);
        setPhoneNumberOnly(parsedPhone.number);
      }
    } catch (err) {
      console.warn('Failed to load options data:', err);
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const upsertParsedEducation = async (parsedEdu: EducationRecord[]) => {
    if (!parsedEdu || parsedEdu.length === 0) return;
    const existingEdu = await profileService.getEducation();

    const detectTier = (e: EducationRecord): '10th' | '12th' | 'ug' | 'pg' | 'other' => {
      if (e.level === '10th' || e.level === '12th' || e.level === 'ug' || e.level === 'pg') {
        return e.level;
      }
      const deg = (e.degree || '').toLowerCase();
      const inst = (e.institution || '').toLowerCase();
      const board = (e.board || '').toLowerCase();
      if (/12th|twelfth|hsc|intermediate|higher secondary|senior secondary|class\s*12|\bxii\b|\+2/.test(deg) || /12th|inter/.test(inst)) return '12th';
      if (/10th|tenth|ssc|matric|class\s*10|\bx\b|secondary/.test(deg) && !/12th|higher|senior/.test(deg)) return '10th';
      if (board && /school/.test(inst)) return '12th';
      if (/master|m\.?tech|mtech|mca|mba|m\.?s\b|m\.?sc|post\s*grad|ph\.?d/.test(deg)) return 'pg';
      if (/bachelor|b\.?tech|btech|b\.?e\b|b\.?sc|b\.?s\b|bca|bba|b\.?com|b\.?a\b|undergrad/.test(deg) || /university|institute|college/.test(inst)) return 'ug';
      return 'other';
    };

    const pickVal = (parsed?: string, existing?: string): string => {
      const p = (parsed || '').trim();
      const ex = (existing || '').trim();
      if (p && p !== 'N/A') return p;
      if (ex && ex !== 'N/A') return ex;
      return '';
    };

    // Delete any leftover edu-parsed-* records so we never accumulate duplicate entries
    for (const e of existingEdu) {
      if (e.id.startsWith('edu-parsed-')) {
        await profileService.deleteEducation(e.id);
      }
    }

    const cleanExisting = existingEdu.filter((e) => !e.id.startsWith('edu-parsed-'));

    for (const edu of parsedEdu) {
      const tier = detectTier(edu);
      const targetId = `edu-${tier}`;
      const existing = cleanExisting.find((e) => e.id === targetId || e.level === tier || detectTier(e) === tier);

      const merged: EducationRecord = {
        ...(existing || {}),
        ...edu,
        id: existing?.id || targetId,
        level: tier,
        institution: pickVal(edu.institution, existing?.institution),
        degree: pickVal(edu.degree, existing?.degree),
        branch: pickVal(edu.branch, existing?.branch),
        startYear: pickVal(edu.startYear, existing?.startYear),
        graduationYear: pickVal(edu.graduationYear, existing?.graduationYear),
        cgpa: pickVal(edu.cgpa, existing?.cgpa),
        percentage: pickVal(edu.percentage, existing?.percentage),
        board: pickVal(edu.board, existing?.board),
        rollNo: pickVal(edu.rollNo, existing?.rollNo),
      };

      await profileService.saveEducation(merged);
    }
  };

  const handleDirectResumeUpload = async (file: File) => {
    try {
      showToast('📄 Parsing resume locally (Zero-Cloud)...');
      await resumeService.saveResume(file, file.name);

      const extractedText = await PDFParserService.extractText(file);
      const data = ResumeParserService.parse(extractedText);

      if (data.personal || data.address || data.links) {
        await profileService.updateProfile({
          personal: data.personal as any,
          address: data.address as any,
          links: data.links as any,
        });
      }
      if (data.education && data.education.length > 0) {
        await upsertParsedEducation(data.education);
      }
      for (const exp of data.experience) {
        await profileService.saveExperience(exp);
      }
      if (data.projects && data.projects.length > 0) {
        const existingProjects = await projectService.getProjects();
        for (const p of existingProjects) {
          if (p.id.startsWith('proj-parsed-')) {
            await projectService.deleteProject(p.id);
          }
        }
        for (const proj of data.projects) {
          await projectService.saveProject(proj);
        }
      }
      for (const sk of data.skills) {
        await profileService.saveSkill(sk);
      }

      await loadData();
      showToast('✨ Resume imported & profile auto-populated!');
    } catch (err) {
      console.warn('Failed to parse resume:', err);
      showToast('Failed to parse resume. Please check the file.');
    }
  };

  // Header info
  const hours = new Date().getHours();
  const greetingTime = hours < 12 ? 'morning' : hours < 18 ? 'afternoon' : 'evening';
  const hasName = Boolean(profile?.personal?.firstName?.trim());
  const firstName = profile?.personal?.firstName?.trim() || '';
  const greetingHeading = hasName ? `Good ${greetingTime}, ${firstName}` : 'Welcome to happlied';
  const formattedDate = new Date().toLocaleDateString('en', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  // Profile form change handlers
  const handlePersonalChange = (field: keyof PersonalInfo, value: string) => {
    if (!profile) return;
    setProfile({ ...profile, personal: { ...profile.personal, [field]: value } });
    setIsDirty(true);
  };

  const handlePhoneCountryChange = (code: string) => {
    setPhoneCountryCode(code);
    if (!profile) return;
    const fullPhone = phoneNumberOnly ? `${code} ${phoneNumberOnly}` : '';
    setProfile({ ...profile, personal: { ...profile.personal, phone: fullPhone } });
    setIsDirty(true);
  };

  const handlePhoneNumberChange = (val: string) => {
    setPhoneNumberOnly(val);
    if (!profile) return;
    const digitsOnly = val.replace(/\D/g, '');
    if (val && /[^0-9\s\-()+]/.test(val)) {
      setPhoneError('Phone number can only contain digits, spaces, hyphens, or parentheses.');
    } else if (val && (digitsOnly.length < 7 || digitsOnly.length > 15)) {
      setPhoneError('Enter a valid phone number (7-15 digits).');
    } else {
      setPhoneError('');
    }
    const fullPhone = val ? `${phoneCountryCode} ${val.trim()}` : '';
    setProfile({ ...profile, personal: { ...profile.personal, phone: fullPhone } });
    setIsDirty(true);
  };

  const handleAddressChange = (field: keyof AddressInfo, value: string) => {
    if (!profile) return;
    setProfile({ ...profile, address: { ...profile.address, [field]: value } });
    setIsDirty(true);
  };

  const handleLinksChange = (field: keyof ProfessionalLinks, value: any) => {
    if (!profile) return;
    setProfile({ ...profile, links: { ...profile.links, [field]: value } });
    setIsDirty(true);
  };

  const handlePrefsChange = <K extends keyof JobPreferences>(field: K, value: JobPreferences[K]) => {
    if (!profile) return;
    setProfile({ ...profile, preferences: { ...profile.preferences, [field]: value } });
    setIsDirty(true);
  };

  const isSavingAllRef = React.useRef(false);

  const broadcastDataUpdate = () => {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        chrome.runtime.sendMessage({ type: 'HAPPLIED_DATA_UPDATED' }, () => {
          void chrome.runtime.lastError;
        });
      }
    } catch {
      // ignore
    }
  };

  const handleSaveAll = async () => {
    if (!profile || isSavingAllRef.current) return;
    if (phoneError) {
      document.getElementById('ph')?.focus();
      return;
    }

    const emailTrimmed = (profile.personal.email || '').trim();
    if (emailTrimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      showToast('Please enter a valid email address.');
      document.getElementById('em')?.focus();
      return;
    }

    const dobTrimmed = (profile.personal.dateOfBirth || '').trim();
    if (dobTrimmed) {
      const yr = new Date(dobTrimmed).getFullYear();
      if (isNaN(yr) || yr < 1920 || yr > new Date().getFullYear()) {
        showToast('Please enter a valid date of birth.');
        document.getElementById('dob')?.focus();
        return;
      }
    }

    const urlsToCheck = [
      profile.links?.linkedInUrl,
      profile.links?.githubUrl,
      profile.links?.portfolioUrl,
      ...(profile.links?.otherLinks || []).map((l) => l.url),
    ].filter((u): u is string => Boolean(u && u.trim()));

    if (urlsToCheck.some((u) => !/^https?:\/\/\S+\.\S+/i.test(u.trim()))) {
      showToast('All saved links must start with https:// or http://');
      return;
    }

    isSavingAllRef.current = true;
    try {
      await profileService.updateProfile({
        personal: profile.personal,
        address: profile.address,
        links: profile.links,
        preferences: profile.preferences,
      });

      const refreshed = await profileService.getProfile();
      setProfile(refreshed);
      setOriginalProfile(JSON.parse(JSON.stringify(refreshed)));
      setIsDirty(false);
      broadcastDataUpdate();
      showToast('Changes saved successfully');
    } catch (err) {
      console.warn('Failed to save profile:', err);
      showToast('Failed to save changes. Please try again.');
    } finally {
      isSavingAllRef.current = false;
    }
  };

  const handleDiscard = () => {
    if (originalProfile) {
      setProfile(JSON.parse(JSON.stringify(originalProfile)));
      if (originalProfile.personal.phone) {
        const parsedPhone = splitPhoneNumber(originalProfile.personal.phone);
        setPhoneCountryCode(parsedPhone.code);
        setPhoneNumberOnly(parsedPhone.number);
      } else {
        setPhoneCountryCode('+91');
        setPhoneNumberOnly('');
      }
    }
    setPhoneError('');
    setIsDirty(false);
  };

  // Calculate new unapplied saved jobs count for badge (Request #6)
  const unappliedSavedJobsCount = savedJobList.filter((j) => j.status !== 'applied').length;
  const savedJobBadge = unappliedSavedJobsCount > 0 ? (
    <span
      style={{
        background: '#AEAC78',
        color: '#FFFFFF',
        borderRadius: '10px',
        padding: '1px 7px',
        fontSize: '11px',
        fontWeight: 700,
        lineHeight: '14px',
      }}
      title={`${unappliedSavedJobsCount} new job${unappliedSavedJobsCount > 1 ? 's' : ''} to apply`}
    >
      {unappliedSavedJobsCount}
    </span>
  ) : undefined;

  return (
    <div className="options-shell">
      {/* Top Header - 64px Google Forms Spec */}
      <header className="top-bar-gforms" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        {/* Left: Brand name in cursive continuous writing */}
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <span
            style={{
              fontFamily: "'Dancing Script', 'Caveat', 'Segoe Script', 'Brush Script MT', cursive, sans-serif",
              fontSize: '32px',
              fontWeight: 700,
              color: 'var(--theme)',
              letterSpacing: '0.5px',
              lineHeight: 1,
              userSelect: 'none',
            }}
          >
            happlied
          </span>
        </div>
        <div className="row" style={{ gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          {navProfileMode === 'idle' ? (
            <>
              <span className="hint" style={{ fontSize: '12px', fontWeight: 600 }}>Profile:</span>
              <select
                aria-label="Active profile"
                className="input"
                style={{
                  fontSize: '12.5px',
                  padding: '5px 10px',
                  width: 'auto',
                  minWidth: '160px',
                  background: 'var(--surface)',
                  color: 'var(--text)',
                  border: '1px solid var(--border)',
                }}
                value={profilesMeta.length > 0 ? activeProfileId : ''}
                onChange={async (e) => {
                  const id = e.target.value;
                  if (!id) return;
                  await profileService.setActiveProfileId(id);
                  await loadData();
                  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
                    chrome.runtime.sendMessage({ type: 'PROFILE_UPDATED' }).catch(() => {});
                  }
                  showToast('Switched active profile!');
                }}
              >
                {profilesMeta.length === 0 && <option value="">No profile yet — click + New</option>}
                {profilesMeta.map((pm) => (
                  <option key={pm.id} value={pm.id}>
                    {pm.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                style={{ padding: '5px 12px', fontSize: '12px' }}
                onClick={() => {
                  setNavProfileInput('');
                  setNavProfileMode('new');
                }}
              >
                + New
              </button>
              {profilesMeta.length > 0 && (
                <>
                  <button
                    type="button"
                    title="Rename active profile"
                    aria-label="Rename active profile"
                    style={{
                      background: 'transparent',
                      border: '1px solid var(--border)',
                      borderRadius: '8px',
                      padding: '5px 8px',
                      fontSize: '12px',
                      cursor: 'pointer',
                      color: 'var(--text)',
                    }}
                    onClick={() => {
                      const cur = profilesMeta.find((p) => p.id === activeProfileId);
                      setNavProfileInput(cur?.name || '');
                      setNavProfileMode('rename');
                    }}
                  >
                    ✎
                  </button>
                  {profilesMeta.length > 1 && (
                    <button
                      type="button"
                      title="Delete active profile"
                      aria-label="Delete active profile"
                      style={{
                        background: 'transparent',
                        border: '1px solid var(--border)',
                        borderRadius: '8px',
                        padding: '5px 8px',
                        fontSize: '12px',
                        cursor: 'pointer',
                        color: 'var(--muted)',
                      }}
                      onClick={async () => {
                        await profileService.deleteProfile(activeProfileId);
                        await loadData();
                        if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
                          chrome.runtime.sendMessage({ type: 'PROFILE_UPDATED' }).catch(() => {});
                        }
                        showToast('Profile deleted');
                      }}
                    >
                      🗑
                    </button>
                  )}
                </>
              )}
            </>
          ) : (
            <div className="row" style={{ gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                className="input"
                style={{ width: '210px', fontSize: '12.5px', padding: '5px 8px' }}
                placeholder={navProfileMode === 'new' ? 'e.g. Backend Spring Boot' : 'Profile name'}
                value={navProfileInput}
                onChange={(e) => setNavProfileInput(e.target.value)}
                autoFocus
              />
              <button
                type="button"
                className="btn btn-sm"
                disabled={!navProfileInput.trim()}
                onClick={async () => {
                  const name = navProfileInput.trim();
                  if (!name) return;
                  if (navProfileMode === 'new') {
                    const created = await profileService.createProfile(name);
                    await profileService.setActiveProfileId(created.id);
                    showToast(`Created & activated "${created.name}"`);
                  } else {
                    await profileService.renameProfile(activeProfileId, name);
                    showToast('Profile renamed');
                  }
                  setNavProfileMode('idle');
                  await loadData();
                  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
                    chrome.runtime.sendMessage({ type: 'PROFILE_UPDATED' }).catch(() => {});
                  }
                }}
              >
                Save
              </button>
              <button type="button" className="btn btn-soft btn-sm" onClick={() => setNavProfileMode('idle')}>
                Cancel
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Options Body: Stuck Sidebar + Content */}
      <div className="options-body">
        {/* Stuck Sidebar at left hand side, non-scrollable, all information shown */}
        <nav className="sidebar-docked" aria-label="Sections">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
            {/* Overview - Prominent (Request #8) */}
            {renderNavButton('overview', 'Overview', {
              minHeight: '32px',
              fontSize: '13.5px',
              fontWeight: 700,
              marginBottom: '2px',
            })}

            {/* Track - Brought below Overview (Request #5 & #7 & #9) */}
            <h3 style={{ color: 'var(--cat-track)', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--cat-track)', display: 'inline-block' }}></span>
              Track
            </h3>
            {renderNavButton('pipeline', 'Application Tracker')}
            {renderNavButton('saved-jobs', 'Saved Jobs', undefined, undefined, savedJobBadge)}

            {/* Profile - Distinct color (Request #9) */}
            <h3 style={{ color: 'var(--cat-profile)', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--cat-profile)', display: 'inline-block' }}></span>
              Profile
            </h3>
            {renderNavButton('import', 'Import Profile')}
            {renderNavButton('personal', 'Personal details')}
            {renderNavButton('address', 'Address')}
            {renderNavButton('links', 'Links')}
            {renderNavButton('prefs', 'Preferences')}

            {/* Career - Distinct color (Request #9) */}
            <h3 style={{ color: 'var(--cat-career)', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--cat-career)', display: 'inline-block' }}></span>
              Career
            </h3>
            {renderNavButton('edu', 'Education')}
            {renderNavButton('exp', 'Experience')}
            {renderNavButton('skills', 'Skills')}
            {renderNavButton('proj', 'Projects')}
            {renderNavButton('certs', 'Certificates')}

            {/* Documents - Distinct color (Request #9) */}
            <h3 style={{ color: 'var(--cat-docs)', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--cat-docs)', display: 'inline-block' }}></span>
              Documents
            </h3>
            {renderNavButton('vault', 'Resume vault')}
            {renderNavButton('answers', 'Answer bank')}
          </div>

          <div style={{ paddingTop: '8px', borderTop: '1px solid var(--border)', marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {renderNavButton('settings', 'Settings and data')}

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '2px', padding: '0 4px' }}>
              <button
                type="button"
                onClick={toggleTheme}
                title={`Switch to ${isDarkMode ? 'light' : 'dark'} theme`}
                style={{
                  flex: 1,
                  background: 'transparent',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  padding: '6px 8px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                  color: 'var(--text)',
                  fontSize: '12px',
                  fontWeight: 500,
                  transition: 'background 0.15s ease',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
              >
                {isDarkMode ? <Sun size={14} color="#F2C46A" /> : <Moon size={14} color="#4C4541" />}
                <span>{isDarkMode ? 'Light' : 'Dark'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsSupportOpen(true)}
                title="Open Support & Help"
                style={{
                  flex: 1,
                  background: 'transparent',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  padding: '6px 8px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                  color: 'var(--text)',
                  fontSize: '12px',
                  fontWeight: 500,
                  transition: 'background 0.15s ease',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
              >
                <HelpCircle size={14} color="var(--theme)" />
                <span>Support</span>
              </button>
            </div>
          </div>
        </nav>

        {/* Content Stage */}
        <main className="content-stage">
            {activeSection === 'overview' && (
              <OverviewView
                profile={profile}
                applications={applicationList}
                readiness={
                  profile
                    ? profileService.calculateCompleteness(
                        profile,
                        educationList,
                        experienceList,
                        skillsList,
                        resumeList.length,
                        projectList.length,
                        certificateList.length
                      )
                    : 70
                }
                hasResume={resumeList.length > 0}
                hasSkills={skillsList.length >= 5}
                isAiEnabled={settings?.aiEnabled ?? true}
                educationCount={educationList.filter(e => e.institution && e.institution !== 'N/A').length}
                experienceCount={experienceList.length}
                projectsCount={projectList.length}
                certificatesCount={certificateList.length}
                formattedDate={formattedDate}
                greetingHeading={greetingHeading}
                onNavigate={(sec) => setActiveSection(sec as SectionId)}
                onUploadResume={handleDirectResumeUpload}
              />
            )}

            {activeSection === 'profiles' && (
              <ProfilesView
                profiles={profilesMeta}
                activeProfileId={activeProfileId}
                onSetActive={async (id) => {
                  await profileService.setActiveProfileId(id);
                  await loadData();
                  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
                    chrome.runtime.sendMessage({ type: 'PROFILE_UPDATED' }).catch(() => {});
                  }
                  showToast('Switched active profile!');
                }}
                onCreate={async (name, duplicateFromId) => {
                  const created = await profileService.createProfile(name, duplicateFromId);
                  await profileService.setActiveProfileId(created.id);
                  await loadData();
                  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
                    chrome.runtime.sendMessage({ type: 'PROFILE_UPDATED' }).catch(() => {});
                  }
                  showToast(`Created & activated "${created.name}"`);
                }}
                onRename={async (id, name) => {
                  await profileService.renameProfile(id, name);
                  setProfilesMeta(await profileService.listProfiles());
                  showToast('Profile renamed');
                }}
                onDelete={async (id) => {
                  await profileService.deleteProfile(id);
                  await loadData();
                  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
                    chrome.runtime.sendMessage({ type: 'PROFILE_UPDATED' }).catch(() => {});
                  }
                  showToast('Profile deleted');
                }}
              />
            )}

            {activeSection === 'import' && (
              <div className="stack" style={{ gap: '16px' }}>
                {/* Step 1: Choose or Create Profile */}
                <div className="glass card stack" style={{ gap: '10px', padding: '16px 18px' }}>
                  <div className="row sp">
                    <strong style={{ fontSize: '15px' }}>1. Choose or create a profile</strong>
                    {profilesMeta.length > 0 && (
                      <span
                        className="pill"
                        style={{
                          fontSize: '12px',
                          fontWeight: 700,
                          background: 'rgba(16, 185, 129, 0.14)',
                          color: '#047857',
                          border: '1px solid rgba(16, 185, 129, 0.35)',
                        }}
                      >
                        ✓ Selected: {profilesMeta.find((pm) => pm.id === activeProfileId)?.name || 'Selected'}
                      </span>
                    )}
                  </div>
                  <p className="hint" style={{ fontSize: '12px', margin: 0 }}>
                    Different resumes can have different profiles — select an existing profile or create a new one.
                  </p>
                  <div className="row" style={{ gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                    {profilesMeta.length > 0 && (
                      <select
                        aria-label="Choose existing profile"
                        className="input"
                        style={{
                          width: 'auto',
                          minWidth: '180px',
                          background: 'var(--surface)',
                          color: 'var(--text)',
                          border: '1px solid var(--border)',
                        }}
                        value={activeProfileId}
                        onChange={async (e) => {
                          await profileService.setActiveProfileId(e.target.value);
                          await loadData();
                          showToast('Profile selected');
                        }}
                      >
                        {profilesMeta.map((pm) => (
                          <option key={pm.id} value={pm.id}>
                            {pm.name}
                          </option>
                        ))}
                      </select>
                    )}
                    <input
                      className="input"
                      style={{ flex: '1 1 200px' }}
                      placeholder="Type new profile name..."
                      value={navProfileInput}
                      onChange={(e) => setNavProfileInput(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={!navProfileInput.trim()}
                      onClick={async () => {
                        const name = navProfileInput.trim();
                        if (!name) return;
                        const created = await profileService.createProfile(name);
                        await profileService.setActiveProfileId(created.id);
                        setNavProfileInput('');
                        await loadData();
                        showToast(`Created & selected "${created.name}"`);
                      }}
                    >
                      + Create
                    </button>
                  </div>
                </div>

                {/* Step 2: Choose how to fill it */}
                {importMethod === 'choose' ? (
                  <div className="glass card stack" style={{ gap: '12px', padding: '16px 18px' }}>
                    <strong style={{ fontSize: '15px' }}>2. Choose how to fill this profile</strong>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
                      <div className="card stack" style={{ gap: '8px', padding: '14px' }}>
                        <strong style={{ fontSize: '14px' }}>Import with AI (Recommended)</strong>
                        <p className="hint" style={{ fontSize: '12px', margin: 0 }}>
                          Copy prompt → paste in ChatGPT/Claude/Gemini → paste JSON back (~2 min).
                        </p>
                        <button type="button" className="btn btn-sm" onClick={() => setImportMethod('ai')}>
                          Start AI Import
                        </button>
                      </div>
                      <div className="card stack" style={{ gap: '8px', padding: '14px' }}>
                        <strong style={{ fontSize: '14px' }}>Upload PDF (Basics only)</strong>
                        <p className="hint" style={{ fontSize: '12px', margin: 0 }}>
                          100% on-device local parse for contact details &amp; basic skills.
                        </p>
                        <button type="button" className="btn btn-soft btn-sm" onClick={() => setActiveSection('vault')}>
                          Upload PDF
                        </button>
                      </div>
                      <div className="card stack" style={{ gap: '8px', padding: '14px' }}>
                        <strong style={{ fontSize: '14px' }}>Enter Manually</strong>
                        <p className="hint" style={{ fontSize: '12px', margin: 0 }}>
                          Type your details directly into the profile tabs.
                        </p>
                        <button type="button" className="btn btn-soft btn-sm" onClick={() => setActiveSection('personal')}>
                          Go to Personal Details
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="stack" style={{ gap: '10px' }}>
                    <button
                      type="button"
                      className="hint"
                      style={{
                        alignSelf: 'flex-start',
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        fontSize: '12.5px',
                        fontWeight: 600,
                        textDecoration: 'underline',
                        cursor: 'pointer',
                      }}
                      onClick={() => setImportMethod('choose')}
                    >
                      ← Back to import methods
                    </button>
                    <AiImportCard
                      variant="full"
                      activeProfileName={profilesMeta.find((pm) => pm.id === activeProfileId)?.name || 'Selected Profile'}
                      onCreateProfile={async (name) => {
                        const created = await profileService.createProfile(name);
                        await profileService.setActiveProfileId(created.id);
                        setActiveProfileId(created.id);
                        setProfilesMeta(await profileService.listProfiles());
                      }}
                      onOpenVault={() => setActiveSection('vault')}
                      onSkipManual={() => setActiveSection('personal')}
                      onApply={async (data: ParsedResumeData) => {
                        if (data.personal || data.address || data.links) {
                          await profileService.updateProfile({
                            personal: data.personal as any,
                            address: data.address as any,
                            links: data.links as any,
                          });
                        }
                        if (data.education && data.education.length > 0) {
                          await upsertParsedEducation(data.education);
                        }
                        for (const exp of data.experience) {
                          await profileService.saveExperience(exp);
                        }
                        if (data.projects && data.projects.length > 0) {
                          for (const proj of data.projects) {
                            await projectService.saveProject(proj);
                          }
                        }
                        for (const sk of data.skills) {
                          await profileService.saveSkill(sk);
                        }
                        if (data.certificates && data.certificates.length > 0) {
                          setCertificateList((prev) => {
                            const next = [...prev, ...data.certificates!];
                            if (typeof chrome !== 'undefined' && chrome.storage?.local) {
                              chrome.storage.local.set({ applymate_certificates: next });
                            }
                            return next;
                          });
                        }
                        if (data.achievements && data.achievements.length > 0) {
                          const nowIso = new Date().toISOString();
                          await answerService.saveAnswer({
                            id: `ans-achievements-${activeProfileId}`,
                            question: 'Key Achievements & Honors',
                            answer: data.achievements.map((a) => `• ${a}`).join('\n'),
                            category: 'Other',
                            tags: ['achievements', 'honors', 'awards', 'accomplishments'],
                            createdAt: nowIso,
                            updatedAt: nowIso,
                          });
                        }
                        if (typeof chrome !== 'undefined' && chrome.storage?.local) {
                          chrome.storage.local.set({ happlied_ai_import_used: true });
                        }
                        if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
                          chrome.runtime.sendMessage({ type: 'PROFILE_UPDATED' }).catch(() => {});
                        }
                        await loadData();
                        showToast('✨ Profile updated from AI chat!');
                      }}
                    />
                  </div>
                )}
              </div>
            )}

            {activeSection === 'personal' && profile && (
              <PersonalView
                personal={profile.personal}
                phoneCountryCode={phoneCountryCode}
                phoneNumberOnly={phoneNumberOnly}
                phoneError={phoneError}
                onChange={handlePersonalChange}
                onCountryCodeChange={handlePhoneCountryChange}
                onPhoneNumberChange={handlePhoneNumberChange}
              />
            )}

            {activeSection === 'address' && profile && (
              <AddressView
                address={profile.address}
                onChange={handleAddressChange}
              />
            )}

            {activeSection === 'links' && profile && (
              <LinksView
                links={profile.links}
                onChange={handleLinksChange}
              />
            )}

            {activeSection === 'prefs' && profile && (
              <PreferencesView
                preferences={profile.preferences}
                onChange={handlePrefsChange}
              />
            )}

            {activeSection === 'edu' && (
              <EducationView
                educationList={educationList}
                onSave={async (record) => {
                  await profileService.saveEducation(record);
                  setEducationList(await profileService.getEducation());
                  showToast('Education saved');
                }}
                onSaveAll={async (records) => {
                  for (const rec of records) {
                    await profileService.saveEducation(rec);
                  }
                  setEducationList(await profileService.getEducation());
                  showToast('All education details saved');
                }}
                onDelete={async (id) => {
                  await profileService.deleteEducation(id);
                  setEducationList(await profileService.getEducation());
                  showToast('Education removed');
                }}
              />
            )}

            {activeSection === 'exp' && (
              <ExperienceView
                experienceList={experienceList}
                onSave={async (record) => {
                  await profileService.saveExperience(record);
                  setExperienceList(await profileService.getExperience());
                  showToast('Experience saved');
                }}
                onDelete={async (id) => {
                  await profileService.deleteExperience(id);
                  setExperienceList(await profileService.getExperience());
                  showToast('Experience removed');
                }}
              />
            )}

            {activeSection === 'skills' && (
              <SkillsView
                skillsList={skillsList}
                onAddSkill={async (name, cat) => {
                  await profileService.saveSkill({
                    id: `skill-${Date.now()}`,
                    name,
                    category: cat,
                    proficiency: 'Intermediate',
                  });
                  setSkillsList(await profileService.getSkills());
                  showToast(`Added ${name}`);
                }}
                onRemoveSkill={async (id) => {
                  await profileService.deleteSkill(id);
                  setSkillsList(await profileService.getSkills());
                  showToast('Skill removed');
                }}
              />
            )}

            {activeSection === 'proj' && (
              <ProjectsView
                projectList={projectList}
                onSave={async (record) => {
                  await projectService.saveProject(record);
                  setProjectList(await projectService.getProjects());
                  showToast('Project saved');
                }}
                onDelete={async (id) => {
                  await projectService.deleteProject(id);
                  setProjectList(await projectService.getProjects());
                  showToast('Project removed');
                }}
              />
            )}

            {activeSection === 'certs' && (
              <CertificatesView
                certificates={certificateList}
                onSave={async (record) => {
                  setCertificateList((prev) => {
                    const updated = prev.filter((c) => c.id !== record.id).concat(record);
                    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                      chrome.storage.local.set({ applymate_certificates: updated });
                    } else {
                      try {
                        localStorage.setItem('applymate_certificates', JSON.stringify(updated));
                      } catch {
                        // ignore
                      }
                    }
                    return updated;
                  });
                  showToast('Certificate saved');
                }}
                onDelete={async (id) => {
                  setCertificateList((prev) => {
                    const updated = prev.filter((c) => c.id !== id);
                    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                      chrome.storage.local.set({ applymate_certificates: updated });
                    } else {
                      try {
                        localStorage.setItem('applymate_certificates', JSON.stringify(updated));
                      } catch {
                        // ignore
                      }
                    }
                    return updated;
                  });
                  showToast('Certificate removed');
                }}
              />
            )}

            {activeSection === 'vault' && (
              <ResumeVaultView
                resumeList={resumeList}
                onUpload={async (file) => {
                  await resumeService.saveResume(file, file.name);
                  setResumeList(await resumeService.getResumes());
                  showToast('Resume uploaded');
                }}
                onDelete={async (id) => {
                  await resumeService.deleteResume(id);
                  setResumeList(await resumeService.getResumes());
                  showToast('Resume removed');
                }}
                onDownload={(res) => {
                  showToast(`Downloading ${res.fileName}`);
                }}
                onSetActive={async (id) => {
                  await resumeService.setDefaultResume(id);
                  setResumeList(await resumeService.getResumes());
                  showToast('Active resume updated');
                }}
                onApplyParsedData={async (data) => {
                  try {
                    if (data.personal || data.address || data.links) {
                      await profileService.updateProfile({
                        personal: data.personal as any,
                        address: data.address as any,
                        links: data.links as any,
                      });
                    }
                    if (data.education && data.education.length > 0) {
                      await upsertParsedEducation(data.education);
                    }
                    for (const exp of data.experience) {
                      await profileService.saveExperience(exp);
                    }
                    if (data.projects && data.projects.length > 0) {
                      const existingProjects = await projectService.getProjects();
                      for (const p of existingProjects) {
                        if (p.id.startsWith('proj-parsed-')) {
                          await projectService.deleteProject(p.id);
                        }
                      }
                      for (const proj of data.projects) {
                        await projectService.saveProject(proj);
                      }
                    }
                    for (const sk of data.skills) {
                      await profileService.saveSkill(sk);
                    }
                    if (data.certificates && data.certificates.length > 0) {
                      setCertificateList((prev) => {
                        const next = [...prev, ...data.certificates!];
                        if (typeof chrome !== 'undefined' && chrome.storage?.local) {
                          chrome.storage.local.set({ applymate_certificates: next });
                        }
                        return next;
                      });
                    }
                    if (data.achievements && data.achievements.length > 0) {
                      const nowIso = new Date().toISOString();
                      await answerService.saveAnswer({
                        id: `ans-achievements-${activeProfileId}`,
                        question: 'Key Achievements & Honors',
                        answer: data.achievements.map((a) => `• ${a}`).join('\n'),
                        category: 'Other',
                        tags: ['achievements', 'honors', 'awards', 'accomplishments'],
                        createdAt: nowIso,
                        updatedAt: nowIso,
                      });
                    }
                    await loadData();
                    showToast('✨ Profile auto-populated from resume (100% Client-Side)!');
                  } catch (err) {
                    console.warn('Failed to apply parsed resume data:', err);
                    showToast('Failed to apply resume details');
                  }
                }}
              />
            )}

            {activeSection === 'answers' && (
              <AnswerBankView
                answerList={answerList}
                onSave={async (record) => {
                  await answerService.saveAnswer(record);
                  setAnswerList(await answerService.getAnswers());
                  showToast('Answer saved');
                }}
                onDelete={async (id) => {
                  await answerService.deleteAnswer(id);
                  setAnswerList(await answerService.getAnswers());
                  showToast('Answer removed');
                }}
              />
            )}

            {activeSection === 'pipeline' && (
              <PipelineView
                applications={applicationList}
                savedJobs={savedJobList}
                onUpdateStatus={async (id, newStatus) => {
                  await applicationService.updateStatus(id, newStatus);
                  setApplicationList(await applicationService.getApplications());
                  const sj = await savedJobRepository.getById(id);
                  if (sj) {
                    await savedJobRepository.update(id, {
                      status: newStatus === 'Applied' ? 'applied' : 'to-apply',
                    });
                    setSavedJobList(await savedJobRepository.getAll());
                  }
                  showToast(`Status updated to ${newStatus}`);
                }}
                onSaveApplication={async (record) => {
                  await applicationService.saveApplication(record);
                  setApplicationList(await applicationService.getApplications());
                  showToast('Application added to tracker');
                }}
                onDeleteApplication={async (id) => {
                  await applicationService.deleteApplication(id);
                  setApplicationList(await applicationService.getApplications());
                  showToast('Application removed');
                }}
                onDeleteSavedJob={async (id) => {
                  await savedJobRepository.delete(id);
                  setSavedJobList(await savedJobRepository.getAll());
                  showToast('Saved job removed');
                }}
              />
            )}

            {activeSection === 'saved-jobs' && (
              <SavedJobsView
                savedJobs={savedJobList}
                onUpdateJob={async (id, partial) => {
                  await savedJobRepository.update(id, partial);
                  setSavedJobList(await savedJobRepository.getAll());
                  showToast('Saved job updated');
                }}
                onDeleteJob={async (id) => {
                  await savedJobRepository.delete(id);
                  setSavedJobList(await savedJobRepository.getAll());
                  showToast('Job removed from saved list');
                }}
                onRerunExtraction={async (id) => {
                  showToast('Re-running AI extraction...');
                  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
                    chrome.runtime.sendMessage({ type: 'RERUN_JOB_EXTRACTION', id }, async (res) => {
                      setSavedJobList(await savedJobRepository.getAll());
                      if (res?.success) {
                        showToast('AI extraction completed!');
                      } else {
                        showToast(res?.error || 'Extraction completed with fallback');
                      }
                    });
                  } else {
                    const existing = await savedJobRepository.getById(id);
                    if (existing) {
                      const extracted = await JobExtractorService.extract(existing.rawText);
                      await savedJobRepository.update(id, extracted);
                      setSavedJobList(await savedJobRepository.getAll());
                      showToast('AI extraction completed!');
                    }
                  }
                }}
                onSaveRawJob={async (text) => {
                  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
                    chrome.runtime.sendMessage({ type: 'SAVE_RAW_JOB', data: { text } }, async () => {
                      setSavedJobList(await savedJobRepository.getAll());
                      showToast('Job saved! AI extraction running in background.');
                    });
                  } else {
                    const initial = JobExtractorService.extractHeuristically(text);
                    const newJob: SavedJobRecord = {
                      id: `job_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
                      rawText: text,
                      ...initial,
                      status: 'to-apply',
                      extractionStatus: 'pending',
                      createdAt: new Date().toISOString(),
                      updatedAt: new Date().toISOString(),
                    };
                    await savedJobRepository.save(newJob);
                    setSavedJobList(await savedJobRepository.getAll());
                    showToast('Job saved!');
                  }
                }}
              />
            )}

            {activeSection === 'settings' && (
              <SettingsView
                settings={settings}
                onUpdateSettings={async (updated) => {
                  setSettings((prev) => ({ ...(prev || {}), ...updated } as AppSettings));
                  await chromeStorageClient.saveSettings(updated);
                  showToast('Settings updated');
                }}
                onExportBackup={async () => {
                  const data = await storageService.exportAllData();
                  const jsonStr = JSON.stringify(data, null, 2);
                  const blob = new Blob([jsonStr], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `happlied-backup-${new Date().toISOString().split('T')[0]}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                  showToast('Backup exported');
                }}
                onImportBackup={async (json) => {
                  try {
                    const parsed = JSON.parse(json);
                    await storageService.importAllData(parsed);
                    await loadData();
                    showToast('Backup restored successfully');
                  } catch (err) {
                    console.warn('Backup import failed:', err);
                    showToast(err instanceof Error ? err.message : 'Invalid backup JSON file');
                  }
                }}
                onWipeData={async () => {
                  await storageService.wipeAllData();
                  await loadData();
                  showToast('All local data cleared');
                }}
              />
            )}

            {/* Sticky Save Bar */}
            <SaveBar
              show={isDirty}
              onSave={handleSaveAll}
              onDiscard={handleDiscard}
            />
        </main>
      </div>

      {/* Support Modal (Google Forms Styled) */}
      {isSupportOpen && (
        <Modal
          isOpen={isSupportOpen}
          onClose={() => setIsSupportOpen(false)}
          title="happlied Support & User Guide"
          maxWidth="560px"
          style={{
            background: 'var(--surface)',
            color: 'var(--text)',
            borderRadius: '8px',
            border: '1px solid var(--border)',
            borderTop: '10px solid var(--theme)',
            padding: '24px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              happlied is your AI co-pilot for job applications, resume parsing, and tracking with 100% zero-cloud local privacy.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ padding: '12px', background: 'var(--hover)', borderRadius: '6px', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '13.5px', color: 'var(--text)' }}>
                  <Zap size={15} color="var(--theme)" />
                  <span>Instant 1-Click Autofill</span>
                </div>
                <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                  Press <strong>Alt + A</strong> on any job portal (Workday, Greenhouse, Lever, Ashby, Zoho, Google Forms) to autofill matching fields.
                </p>
              </div>

              <div style={{ padding: '12px', background: 'var(--hover)', borderRadius: '6px', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '13.5px', color: 'var(--text)' }}>
                  <Sparkles size={15} color="var(--theme)" />
                  <span>Smart Job Capture</span>
                </div>
                <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                  Paste any job posting or click "Save this Job" in the popup. Heuristics extract role, company, deadline, and links.
                </p>
              </div>

              <div style={{ padding: '12px', background: 'var(--hover)', borderRadius: '6px', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '13.5px', color: 'var(--text)' }}>
                  <ShieldCheck size={15} color="#10B981" />
                  <span>100% Zero-Cloud Storage</span>
                </div>
                <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                  All resumes, profile info, and application tracking data remain strictly in your local browser's IndexedDB.
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '10px', borderTop: '1px solid var(--border)' }}>
              <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                Need help? Email:{' '}
                <a
                  href="mailto:security.blogwho@gmail.com"
                  style={{ color: 'var(--theme)', fontWeight: 700, textDecoration: 'none' }}
                >
                  security.blogwho@gmail.com
                </a>
              </span>
              <button
                type="button"
                onClick={() => setIsSupportOpen(false)}
                style={{
                  background: 'var(--theme)',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '4px',
                  padding: '7px 20px',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      <Toast
        show={Boolean(toastMessage)}
        message={toastMessage || ''}
      />
    </div>
  );
};
