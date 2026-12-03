import { describe, it, expect, beforeEach } from 'vitest';
import { profileService, DEFAULT_PROFILE_ID } from '../src/services/profileService';
import { projectService } from '../src/services/projectService';

describe('Multi-Profile Support', () => {
  beforeEach(async () => {
    await profileService.setActiveProfileId(DEFAULT_PROFILE_ID);
    profileService.clearCache();
  });

  it('isolates profile, education, experience, projects, and skills per active profile', async () => {
    await profileService.updateProfile({ personal: { fullName: 'Default User', firstName: 'Default', lastName: 'User', email: 'def@example.com', phone: '' } });
    await profileService.saveEducation({ id: 'edu-ug', level: 'ug', institution: 'MIT', degree: 'B.S.', branch: 'CS', startYear: '2018', graduationYear: '2022', cgpa: '3.9' });
    await projectService.saveProject({ id: 'proj-1', name: 'Default Proj', shortDescription: 'Desc', detailedDescription: '', technologies: ['TS'], startDate: '', endDate: '', githubUrl: '', liveUrl: '' });

    const pm = await profileService.createProfile('Product Manager');
    await profileService.setActiveProfileId(pm.id);

    const pmProfile = await profileService.getProfile();
    expect(pmProfile.id).toBe(pm.id);
    expect(pmProfile.personal.fullName).toBe('');

    await profileService.updateProfile({ personal: { fullName: 'PM User', firstName: 'PM', lastName: 'User', email: 'pm@example.com', phone: '' } });
    await profileService.saveEducation({ id: 'edu-ug', level: 'ug', institution: 'Stanford', degree: 'MBA', branch: 'Product', startYear: '2022', graduationYear: '2024', cgpa: '3.8' });

    const pmEdu = await profileService.getEducation();
    expect(pmEdu.length).toBe(1);
    expect(pmEdu[0].institution).toBe('Stanford');
    expect((await projectService.getProjects()).length).toBe(0);

    // Switch back to default profile and verify isolation
    await profileService.setActiveProfileId(DEFAULT_PROFILE_ID);
    const defProfile = await profileService.getProfile();
    expect(defProfile.personal.fullName).toBe('Default User');
    const defEdu = await profileService.getEducation();
    expect(defEdu[0].institution).toBe('MIT');
    expect((await projectService.getProjects()).length).toBe(1);
  });

  it('duplicates an existing profile without mutating the source', async () => {
    await profileService.updateProfile({ personal: { fullName: 'Source User', firstName: 'Source', lastName: 'User', email: 'src@example.com', phone: '' } });
    const copy = await profileService.createProfile('Backend Copy', DEFAULT_PROFILE_ID);

    await profileService.setActiveProfileId(copy.id);
    const copyProfile = await profileService.getProfile();
    expect(copyProfile.personal.fullName).toBe('Source User');

    await profileService.updateProfile({ personal: { fullName: 'Modified Copy', firstName: 'Modified', lastName: 'Copy', email: 'src@example.com', phone: '' } });
    await profileService.setActiveProfileId(DEFAULT_PROFILE_ID);
    expect((await profileService.getProfile()).personal.fullName).toBe('Source User');
  });
});
