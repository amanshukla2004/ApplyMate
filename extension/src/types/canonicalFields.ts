/*
 * Purpose: Defines all canonical job application field IDs (ApplicationField) and their metadata/alias dictionary (CANONICAL_FIELDS).
 * Main exports/functions: ApplicationField type union, FieldCategory, FieldDataType, CanonicalFieldDefinition, CANONICAL_FIELDS.
 * Connections: Imported by fieldMatcher.ts, messaging.ts, GoogleFormsAdapter.ts, GreenhouseAdapter.ts, OracleCloudAdapter.ts, WorkdayAdapter.ts, ZohoRecruitAdapter.ts, content.ts, and SidePanel.tsx.
 * Assumptions/risks: Adding a new canonical field requires updating resolveCanonicalValue in content.ts and resolveProfileValue in SidePanel.tsx; broad aliases rely on negative guards in FieldMatcher.
 */
export type ApplicationField =
  | 'PREFIX'
  | 'FIRST_NAME'
  | 'LAST_NAME'
  | 'PREFERRED_NAME'
  | 'FULL_NAME'
  | 'EMAIL'
  | 'PHONE'
  | 'ADDRESS'
  | 'ADDRESS_LINE_2'
  | 'ADDRESS_LINE_3'
  | 'CITY'
  | 'STATE'
  | 'COUNTRY'
  | 'ZIP_CODE'
  | 'FULL_LOCATION'
  | 'LINKEDIN_URL'
  | 'GITHUB_URL'
  | 'PORTFOLIO_URL'
  | 'FACEBOOK_URL'
  | 'TWITTER_URL'
  | 'X_URL'
  | 'BEHANCE_URL'
  | 'DRIBBBLE_URL'
  | 'LEETCODE_URL'
  | 'CODEFORCES_URL'
  | 'CODECHEF_URL'
  | 'HACKERRANK_URL'
  | 'KAGGLE_URL'
  | 'MEDIUM_URL'
  | 'GFG_URL'
  | 'RESUME_URL'
  | 'COLLEGE'
  | 'DEGREE'
  | 'BRANCH'
  | 'CGPA'
  | 'GRADUATION_YEAR'
  | 'START_MONTH'
  | 'START_YEAR'
  | 'END_MONTH'
  | 'END_YEAR'
  | 'SKILLS'
  | 'EXPERIENCE'
  | 'JOB_TITLE'
  | 'COMPANY_NAME'
  | 'JOB_LOCATION'
  | 'JOB_START_DATE'
  | 'JOB_END_DATE'
  | 'ROLE_DESCRIPTION'
  | 'CURRENTLY_WORKING'
  | 'NOTICE_PERIOD'
  | 'CURRENT_CTC'
  | 'EXPECTED_CTC'
  | 'WORK_AUTHORIZATION'
  | 'VISA_SPONSORSHIP'
  | 'RELOCATION'
  | 'BACKLOGS'
  | 'INTERNSHIP_DURATION'
  | 'IN_OFFICE'
  | 'US_CITIZEN'
  | 'CITIZENSHIP'
  | 'FOREIGN_RESIDENCY'
  | 'FOREIGN_RESIDENCY_NON_CITIZEN'
  | 'FUTURE_OPPORTUNITIES'
  | 'CONSENT_DATA_PROTECTION'
  | 'CONSENT_TERMS'
  | 'CONSENT_DEMOGRAPHIC'
  | 'RESUME'
  | 'COVER_LETTER'
  | 'GENDER'
  | 'RACE_ETHNICITY'
  | 'VETERAN_STATUS'
  | 'DISABILITY_STATUS'
  | 'HEARD_ABOUT_US'
  | 'UNIVERSITY_NOC'
  | 'CLASS_10_PERCENTAGE'
  | 'CLASS_10_BOARD'
  | 'CLASS_10_YEAR'
  | 'CLASS_10_SCHOOL'
  | 'CLASS_12_PERCENTAGE'
  | 'CLASS_12_BOARD'
  | 'CLASS_12_YEAR'
  | 'CLASS_12_SCHOOL'
  | 'UG_ROLL_NO'
  | 'PG_COLLEGE'
  | 'PG_PERCENTAGE'
  | 'PG_ROLL_NO'
  | 'DEGREE_AND_SPECIALIZATION'
  | 'POSITION_APPLIED'
  | 'EXPERIENCE_LEVEL'
  | 'PROJECT_1_LIVE_URL'
  | 'PROJECT_1_GITHUB_URL'
  | 'PROJECT_1_TECH_STACK'
  | 'PROJECT_2_LIVE_URL'
  | 'PROJECT_2_GITHUB_URL'
  | 'PROJECT_2_TECH_STACK';

export interface CanonicalFieldDefinition {
  id: ApplicationField;
  displayLabel: string;
  category: 'personal' | 'contact' | 'address' | 'links' | 'education' | 'experience' | 'preferences' | 'files' | 'other';
  dataType: 'text' | 'email' | 'tel' | 'url' | 'number' | 'textarea' | 'select' | 'radio' | 'file';
  aliases: string[];
  sensitive: boolean;
  requiredByDefault?: boolean;
}

export const CANONICAL_FIELDS: Record<ApplicationField, CanonicalFieldDefinition> = {
  PREFIX: {
    id: 'PREFIX',
    displayLabel: 'Prefix / Salutation (Mr/Mrs/Dr)',
    category: 'personal',
    dataType: 'select',
    aliases: ['prefix', 'salutation', 'honorific', 'name prefix', 'mr mrs', 'mr ms', 'title'],
    sensitive: false,
  },
  FIRST_NAME: {
    id: 'FIRST_NAME',
    displayLabel: 'First Name',
    category: 'personal',
    dataType: 'text',
    aliases: ['first name', 'firstname', 'fname', 'first_name', 'given name', 'forename'],
    sensitive: false,
  },
  LAST_NAME: {
    id: 'LAST_NAME',
    displayLabel: 'Last Name',
    category: 'personal',
    dataType: 'text',
    aliases: ['last name', 'lastname', 'lname', 'last_name', 'surname', 'family name'],
    sensitive: false,
  },
  PREFERRED_NAME: {
    id: 'PREFERRED_NAME',
    displayLabel: 'Preferred First Name',
    category: 'personal',
    dataType: 'text',
    aliases: ['preferred first name', 'preferred name', 'nickname', 'chosen name'],
    sensitive: false,
  },
  FULL_NAME: {
    id: 'FULL_NAME',
    displayLabel: 'Full Name',
    category: 'personal',
    dataType: 'text',
    aliases: ['full name', 'fullname', 'name', 'candidate name', 'applicant name'],
    sensitive: false,
  },
  EMAIL: {
    id: 'EMAIL',
    displayLabel: 'Email Address',
    category: 'contact',
    dataType: 'email',
    aliases: ['email', 'email address', 'e-mail', 'mail', 'contact email'],
    sensitive: false,
  },
  PHONE: {
    id: 'PHONE',
    displayLabel: 'Phone Number',
    category: 'contact',
    dataType: 'tel',
    aliases: ['phone', 'phone number', 'mobile', 'mobile number', 'telephone', 'tel', 'cell', 'contact number'],
    sensitive: false,
  },
  ADDRESS: {
    id: 'ADDRESS',
    displayLabel: 'Address Line 1',
    category: 'address',
    dataType: 'text',
    aliases: ['address', 'street address', 'street', 'address line 1', 'address1', 'current address'],
    sensitive: false,
  },
  ADDRESS_LINE_2: {
    id: 'ADDRESS_LINE_2',
    displayLabel: 'Address Line 2',
    category: 'address',
    dataType: 'text',
    aliases: ['address line 2', 'address 2', 'address2', 'apt', 'suite', 'unit', 'address line 2 - local'],
    sensitive: false,
  },
  ADDRESS_LINE_3: {
    id: 'ADDRESS_LINE_3',
    displayLabel: 'Address Line 3',
    category: 'address',
    dataType: 'text',
    aliases: ['address line 3', 'address 3', 'address3', 'address line 3 - local'],
    sensitive: false,
  },
  CITY: {
    id: 'CITY',
    displayLabel: 'City',
    category: 'address',
    dataType: 'text',
    aliases: ['city', 'town', 'municipality'],
    sensitive: false,
  },
  STATE: {
    id: 'STATE',
    displayLabel: 'State / Province',
    category: 'address',
    dataType: 'text',
    aliases: [
      'state',
      'province',
      'region',
      'state/province',
      'state / province',
      'state/territory',
      'state / territory',
      'state province region',
      'country subdivision',
      'countrysubdivision',
      'subdivision',
      'state or province',
      'stateprovince',
      'administrative area',
      'county',
    ],
    sensitive: false,
  },
  COUNTRY: {
    id: 'COUNTRY',
    displayLabel: 'Country',
    category: 'address',
    dataType: 'text',
    aliases: ['country', 'nation', 'country of residence', 'country/region', 'country / region', 'countryregion'],
    sensitive: false,
  },
  ZIP_CODE: {
    id: 'ZIP_CODE',
    displayLabel: 'Postal / Zip Code',
    category: 'address',
    dataType: 'text',
    aliases: ['zip', 'zip code', 'zipcode', 'postal code', 'postcode', 'pin code', 'pincode'],
    sensitive: false,
  },
  FULL_LOCATION: {
    id: 'FULL_LOCATION',
    displayLabel: 'Full Location (City, State, Country)',
    category: 'address',
    dataType: 'text',
    aliases: [
      'current city and state',
      'current city & state',
      'city and state',
      'city & state',
      'city state',
      'city, state',
      'city / state',
      'in which city state province and country are you currently based',
      'currently based',
      'location city',
      'current location',
      'based in',
      'city state and country',
      'present location',
    ],
    sensitive: false,
  },
  LINKEDIN_URL: {
    id: 'LINKEDIN_URL',
    displayLabel: 'LinkedIn Profile URL',
    category: 'links',
    dataType: 'url',
    aliases: ['linkedin', 'linkedin profile', 'linkedin url', 'linkedin link', 'linked in', 'linked in s', 'linkedin s', 'social linkedin'],
    sensitive: false,
  },
  GITHUB_URL: {
    id: 'GITHUB_URL',
    displayLabel: 'GitHub Profile URL',
    category: 'links',
    dataType: 'url',
    aliases: ['github', 'github profile', 'github url', 'git profile', 'git hub'],
    sensitive: false,
  },
  PORTFOLIO_URL: {
    id: 'PORTFOLIO_URL',
    displayLabel: 'Portfolio / Website URL',
    category: 'links',
    dataType: 'url',
    aliases: ['portfolio', 'website', 'personal website', 'portfolio url', 'personal link', 'blog'],
    sensitive: false,
  },
  FACEBOOK_URL: {
    id: 'FACEBOOK_URL',
    displayLabel: 'Facebook Profile URL',
    category: 'links',
    dataType: 'url',
    aliases: ['facebook', 'facebook profile', 'facebook url', 'facebook link', 'face book', 'facebook s', 'social facebook'],
    sensitive: false,
  },
  TWITTER_URL: {
    id: 'TWITTER_URL',
    displayLabel: 'Twitter / X Profile URL',
    category: 'links',
    dataType: 'url',
    aliases: ['twitter', 'twitter profile', 'twitter url', 'x profile', 'twitter link', 'twitter s'],
    sensitive: false,
  },
  X_URL: {
    id: 'X_URL',
    displayLabel: 'X (Twitter) Profile URL',
    category: 'links',
    dataType: 'url',
    aliases: ['x.com', 'x url', 'x link', 'x profile', 'twitter/x', 'x/twitter', 'x account'],
    sensitive: false,
  },
  BEHANCE_URL: {
    id: 'BEHANCE_URL',
    displayLabel: 'Behance Portfolio URL',
    category: 'links',
    dataType: 'url',
    aliases: ['behance', 'behance profile', 'behance url', 'behance link', 'behance portfolio', 'adobe behance'],
    sensitive: false,
  },
  DRIBBBLE_URL: {
    id: 'DRIBBBLE_URL',
    displayLabel: 'Dribbble Portfolio URL',
    category: 'links',
    dataType: 'url',
    aliases: ['dribbble', 'dribble', 'dribbble profile', 'dribble profile', 'dribbble url', 'dribble url', 'dribbble portfolio', 'dribble portfolio'],
    sensitive: false,
  },
  LEETCODE_URL: {
    id: 'LEETCODE_URL',
    displayLabel: 'LeetCode Profile URL',
    category: 'links',
    dataType: 'url',
    aliases: ['leetcode', 'leetcode profile', 'leetcode url', 'leetcode link', 'leet code', 'leet code profile'],
    sensitive: false,
  },
  CODEFORCES_URL: {
    id: 'CODEFORCES_URL',
    displayLabel: 'Codeforces Profile URL',
    category: 'links',
    dataType: 'url',
    aliases: ['codeforces', 'codeforces profile', 'codeforces url', 'codeforces handle', 'code forces', 'cf profile', 'codeforces link'],
    sensitive: false,
  },
  CODECHEF_URL: {
    id: 'CODECHEF_URL',
    displayLabel: 'CodeChef Profile URL',
    category: 'links',
    dataType: 'url',
    aliases: ['codechef', 'codechef profile', 'codechef url', 'code chef', 'code chef profile', 'codechef handle', 'codechef link'],
    sensitive: false,
  },
  HACKERRANK_URL: {
    id: 'HACKERRANK_URL',
    displayLabel: 'HackerRank Profile URL',
    category: 'links',
    dataType: 'url',
    aliases: ['hackerrank', 'hackerrank profile', 'hackerrank url', 'hacker rank', 'hacker rank profile', 'hackerrank link'],
    sensitive: false,
  },
  KAGGLE_URL: {
    id: 'KAGGLE_URL',
    displayLabel: 'Kaggle Profile URL',
    category: 'links',
    dataType: 'url',
    aliases: ['kaggle', 'kaggle profile', 'kaggle url', 'kaggle link', 'kaggle account'],
    sensitive: false,
  },
  MEDIUM_URL: {
    id: 'MEDIUM_URL',
    displayLabel: 'Medium / Blog URL',
    category: 'links',
    dataType: 'url',
    aliases: ['medium', 'medium profile', 'medium url', 'medium blog', 'substack', 'blog link', 'blog url', 'technical blog', 'hashnode'],
    sensitive: false,
  },
  GFG_URL: {
    id: 'GFG_URL',
    displayLabel: 'GeeksforGeeks Profile URL',
    category: 'links',
    dataType: 'url',
    aliases: ['geeksforgeeks', 'geeks for geeks', 'gfg profile', 'gfg url', 'gfg link', 'geeksforgeeks profile', 'geeksforgeeks url'],
    sensitive: false,
  },
  RESUME_URL: {
    id: 'RESUME_URL',
    displayLabel: 'Resume Drive / Cloud Link (URL)',
    category: 'links',
    dataType: 'url',
    aliases: [
      'resume link',
      'resume url',
      'resume drive link',
      'drive link to resume',
      'google drive link to resume',
      'drive link',
      'google drive link',
      'cv link',
      'cv url',
      'link to resume',
      'link to your resume',
      'link to your cv',
      'public resume link',
      'shareable resume link',
      'drive link of resume',
      'drive link of cv',
      'resume / cv link',
      'link of resume',
      'link of cv',
      'resume link drive',
      'resume link (google drive or another accessible link)',
      'resume link google drive or another accessible link',
      'upload your resume to google drive and paste an accessible link here',
    ],
    sensitive: false,
  },
  COLLEGE: {
    id: 'COLLEGE',
    displayLabel: 'College / University',
    category: 'education',
    dataType: 'text',
    aliases: [
      'university',
      'college',
      'institution',
      'school',
      'institute name',
      'alma mater',
      'which college or school are you currently attending',
      'school attending',
      'college attending',
      'current college',
    ],
    sensitive: false,
  },
  DEGREE: {
    id: 'DEGREE',
    displayLabel: 'Degree',
    category: 'education',
    dataType: 'text',
    aliases: ['degree', 'qualification', 'degree name', 'education level', 'highest degree', 'highest educational qualification', 'highest qualification'],
    sensitive: false,
  },
  BRANCH: {
    id: 'BRANCH',
    displayLabel: 'Discipline / Branch / Major',
    category: 'education',
    dataType: 'text',
    aliases: ['major', 'branch', 'discipline', 'field of study', 'specialization', 'stream'],
    sensitive: false,
  },
  CGPA: {
    id: 'CGPA',
    displayLabel: 'CGPA / Percentage',
    category: 'education',
    dataType: 'text',
    aliases: [
      'cgpa',
      'gpa',
      'grade',
      'percentage',
      'marks',
      'score',
      'cumulative grade point average',
      'cumulative gpa',
    ],
    sensitive: false,
  },
  GRADUATION_YEAR: {
    id: 'GRADUATION_YEAR',
    displayLabel: 'Graduation Year',
    category: 'education',
    dataType: 'text',
    aliases: ['graduation year', 'grad year', 'year of completion', 'passing year', 'year of graduation', 'end year'],
    sensitive: false,
  },
  START_MONTH: {
    id: 'START_MONTH',
    displayLabel: 'Education Start Month',
    category: 'education',
    dataType: 'select',
    aliases: ['start date month', 'start month', 'education start month', 'from month'],
    sensitive: false,
  },
  START_YEAR: {
    id: 'START_YEAR',
    displayLabel: 'Education Start Year',
    category: 'education',
    dataType: 'text',
    aliases: ['start date year', 'start year', 'education start year', 'from year'],
    sensitive: false,
  },
  END_MONTH: {
    id: 'END_MONTH',
    displayLabel: 'Education End Month',
    category: 'education',
    dataType: 'select',
    aliases: ['end date month', 'end month', 'education end month', 'to month'],
    sensitive: false,
  },
  END_YEAR: {
    id: 'END_YEAR',
    displayLabel: 'Education End Year',
    category: 'education',
    dataType: 'text',
    aliases: ['end date year', 'end year', 'education end year', 'to year'],
    sensitive: false,
  },
  SKILLS: {
    id: 'SKILLS',
    displayLabel: 'Key Skills',
    category: 'experience',
    dataType: 'textarea',
    aliases: ['skills', 'key skills', 'technical skills', 'technologies', 'core competencies'],
    sensitive: false,
  },
  EXPERIENCE: {
    id: 'EXPERIENCE',
    displayLabel: 'Total Experience (Years)',
    category: 'experience',
    dataType: 'text',
    aliases: ['total experience', 'years of experience', 'experience years', 'relevant experience', 'work experience (years)', 'total years of professional experience', 'total years of experience'],
    sensitive: false,
  },
  JOB_TITLE: {
    id: 'JOB_TITLE',
    displayLabel: 'Job Title / Position',
    category: 'experience',
    dataType: 'text',
    aliases: [
      'job title',
      'position',
      'designation',
      'role title',
      'role',
      'current title',
      'previous title',
      'job position',
      'work title',
      'previous job title / designation',
      'previous job title designation',
      'previous designation',
    ],
    sensitive: false,
  },
  COMPANY_NAME: {
    id: 'COMPANY_NAME',
    displayLabel: 'Company / Employer Name',
    category: 'experience',
    dataType: 'text',
    aliases: [
      'company',
      'company name',
      'employer',
      'organization',
      'employer name',
      'current employer',
      'previous employer',
      'company / organization',
      'work company',
      'current / most recent company name',
      'current most recent company name',
      'most recent company name',
    ],
    sensitive: false,
  },
  JOB_LOCATION: {
    id: 'JOB_LOCATION',
    displayLabel: 'Job / Office Location',
    category: 'experience',
    dataType: 'text',
    aliases: [
      'job location',
      'work location',
      'company location',
      'office location',
      'employment location',
    ],
    sensitive: false,
  },
  JOB_START_DATE: {
    id: 'JOB_START_DATE',
    displayLabel: 'Work Start Date (From)',
    category: 'experience',
    dataType: 'text',
    aliases: [
      'from',
      'start date',
      'from date',
      'employment start date',
      'job start date',
      'work start date',
      'start mm/yyyy',
      'from mm/yyyy',
      'start month/year',
    ],
    sensitive: false,
  },
  JOB_END_DATE: {
    id: 'JOB_END_DATE',
    displayLabel: 'Work End Date (To)',
    category: 'experience',
    dataType: 'text',
    aliases: [
      'to',
      'end date',
      'to date',
      'employment end date',
      'job end date',
      'work end date',
      'end mm/yyyy',
      'to mm/yyyy',
      'end month/year',
    ],
    sensitive: false,
  },
  ROLE_DESCRIPTION: {
    id: 'ROLE_DESCRIPTION',
    displayLabel: 'Role Description / Responsibilities',
    category: 'experience',
    dataType: 'textarea',
    aliases: [
      'role description',
      'job description',
      'work description',
      'responsibilities',
      'duties',
      'summary of duties',
      'experience description',
      'job responsibilities',
      'describe your previous roles responsibilities and daily work',
      'describe your previous roles, responsibilities and daily work',
      'roles responsibilities and daily work',
    ],
    sensitive: false,
  },
  CURRENTLY_WORKING: {
    id: 'CURRENTLY_WORKING',
    displayLabel: 'Currently Work Here',
    category: 'experience',
    dataType: 'select',
    aliases: [
      'i currently work here',
      'currently work here',
      'current job',
      'present employer',
      'is current',
      'currently employed',
      'presently working here',
      'are you currently studying or working',
      'currently studying or working',
    ],
    sensitive: false,
  },
  NOTICE_PERIOD: {
    id: 'NOTICE_PERIOD',
    displayLabel: 'Notice Period (Days/Months)',
    category: 'preferences',
    dataType: 'text',
    aliases: [
      'notice period',
      'notice period days',
      'employment notice',
      'availability to join',
      'how soon can you start',
      'earliest start date',
      'what is your availability',
      'availability',
      'your availability',
      'when can you join',
      'availability to start',
    ],
    sensitive: false,
  },
  CURRENT_CTC: {
    id: 'CURRENT_CTC',
    displayLabel: 'Current Compensation / CTC',
    category: 'preferences',
    dataType: 'text',
    aliases: ['current ctc', 'current salary', 'current compensation', 'present salary', 'current or last ctc', 'last ctc'],
    sensitive: true,
  },
  EXPECTED_CTC: {
    id: 'EXPECTED_CTC',
    displayLabel: 'Expected Compensation / CTC',
    category: 'preferences',
    dataType: 'text',
    aliases: [
      'expected ctc',
      'expected salary',
      'desired salary',
      'salary expectation',
      'compensation expectations',
      'minimum pay',
      'pay wage',
      'preferred minimum pay',
      'base pay',
      'desired pay',
      'minimum compensation',
      'expected compensation',
    ],
    sensitive: true,
  },
  WORK_AUTHORIZATION: {
    id: 'WORK_AUTHORIZATION',
    displayLabel: 'Work Authorization',
    category: 'preferences',
    dataType: 'select',
    aliases: ['work authorization', 'authorized to work', 'visa sponsorship', 'require sponsorship', 'eligible to work', 'legally authorized'],
    sensitive: false,
  },
  RELOCATION: {
    id: 'RELOCATION',
    displayLabel: 'Willingness to Relocate',
    category: 'preferences',
    dataType: 'select',
    aliases: [
      'willing to relocate',
      'relocation',
      'relocate',
      'open to relocation',
      'relocate at your own expense if needed',
      'willing to relocate at your own expense',
    ],
    sensitive: false,
  },
  VISA_SPONSORSHIP: {
    id: 'VISA_SPONSORSHIP',
    displayLabel: 'Visa Sponsorship Requirement',
    category: 'preferences',
    dataType: 'select',
    aliases: [
      'will you now or in the future require sponsorship for employment visa status',
      'require sponsorship for employment visa status',
      'visa sponsorship',
      'sponsorship required',
      'require visa sponsorship',
    ],
    sensitive: false,
  },
  BACKLOGS: {
    id: 'BACKLOGS',
    displayLabel: 'Active Backlogs / Academic Arrears',
    category: 'education',
    dataType: 'select',
    aliases: [
      'do you have any active backlogs academic arrears',
      'active backlogs',
      'academic arrears',
      'backlogs',
      'any active backlogs',
    ],
    sensitive: false,
  },
  INTERNSHIP_DURATION: {
    id: 'INTERNSHIP_DURATION',
    displayLabel: 'Internship Availability / Duration',
    category: 'preferences',
    dataType: 'select',
    aliases: [
      'are you available for a 6 month internship',
      'available for a 6 month internship',
      'internship duration',
      'available for internship',
      '6 month internship',
    ],
    sensitive: false,
  },
  IN_OFFICE: {
    id: 'IN_OFFICE',
    displayLabel: 'In-Office Attendance Requirement',
    category: 'preferences',
    dataType: 'select',
    aliases: [
      'are you willing to report to the office at least 3 days a week',
      'report to the office at least 3 days a week',
      'report to the office',
      'in office attendance',
      'hybrid policy',
      'are you comfortable working from the office',
      'comfortable working from the office',
    ],
    sensitive: false,
  },
  US_CITIZEN: {
    id: 'US_CITIZEN',
    displayLabel: 'U.S. Citizen / Permanent Resident Status',
    category: 'preferences',
    dataType: 'select',
    aliases: [
      'are you a u s citizen',
      'u s citizen u s national',
      'lawful permanent resident alien',
      'green card holder',
      'us citizen',
      'trade control screening',
    ],
    sensitive: false,
  },
  CITIZENSHIP: {
    id: 'CITIZENSHIP',
    displayLabel: 'Country of Citizenship',
    category: 'personal',
    dataType: 'select',
    aliases: [
      'please list each country where you hold citizenship',
      'country where you hold citizenship',
      'citizenship country',
      'primary citizenship',
      'nationality',
    ],
    sensitive: false,
  },
  FOREIGN_RESIDENCY: {
    id: 'FOREIGN_RESIDENCY',
    displayLabel: 'Foreign Permanent Residency (5 Years)',
    category: 'personal',
    dataType: 'select',
    aliases: [
      'please list each country during the past five years where you held permanent resident status but were not a citizen',
      'permanent resident status but were not a citizen',
      'foreign permanent residency',
    ],
    sensitive: false,
  },
  FOREIGN_RESIDENCY_NON_CITIZEN: {
    id: 'FOREIGN_RESIDENCY_NON_CITIZEN',
    displayLabel: 'Foreign Non-Citizen Residency (5 Years)',
    category: 'personal',
    dataType: 'select',
    aliases: [
      'please list each country during the past five years where you resided but were not a citizen or permanent resident',
      'resided but were not a citizen or permanent resident',
      'foreign residency visa',
    ],
    sensitive: false,
  },
  FUTURE_OPPORTUNITIES: {
    id: 'FUTURE_OPPORTUNITIES',
    displayLabel: 'Future Job Opportunities Consent',
    category: 'preferences',
    dataType: 'select',
    aliases: [
      'keep your application details and contact you about other job opportunities',
      'contact you about other job opportunities',
      'future job opportunities',
      'talent community',
    ],
    sensitive: false,
  },
  CONSENT_DATA_PROTECTION: {
    id: 'CONSENT_DATA_PROTECTION',
    displayLabel: 'Data Protection Notice Consent',
    category: 'other',
    dataType: 'select',
    aliases: [
      'job applicant data protection notice',
      'data protection notice',
      'i have read and acknowledge the job applicant data protection notice',
      'applicant privacy policy',
      'privacy notice consent',
    ],
    sensitive: false,
  },
  CONSENT_TERMS: {
    id: 'CONSENT_TERMS',
    displayLabel: 'Terms & Conditions Certification',
    category: 'other',
    dataType: 'select',
    aliases: [
      'terms and conditions',
      'certification authorization',
      'yes i have read and consent to the terms and conditions',
      'certification and authorization',
      'declaration and consent',
      'i confirm that the information provided in this application is accurate',
      'information provided in this application is accurate',
    ],
    sensitive: false,
  },
  CONSENT_DEMOGRAPHIC: {
    id: 'CONSENT_DEMOGRAPHIC',
    displayLabel: 'Voluntary Demographic Consent',
    category: 'other',
    dataType: 'select',
    aliases: [
      'voluntary demographic data notice and consent',
      'demographic data notice',
      'consent to processing of sensitive personal information',
    ],
    sensitive: false,
  },
  RESUME: {
    id: 'RESUME',
    displayLabel: 'Resume / CV',
    category: 'files',
    dataType: 'file',
    aliases: ['resume', 'cv', 'curriculum vitae', 'attach resume', 'upload resume', 'resume/cv'],
    sensitive: false,
  },
  COVER_LETTER: {
    id: 'COVER_LETTER',
    displayLabel: 'Cover Letter',
    category: 'files',
    dataType: 'textarea',
    aliases: ['cover letter', 'coverletter', 'attach cover letter', 'upload cover letter', 'note to hiring manager'],
    sensitive: false,
  },
  GENDER: {
    id: 'GENDER',
    displayLabel: 'Gender (Optional)',
    category: 'personal',
    dataType: 'select',
    aliases: ['gender', 'sex', 'gender identity'],
    sensitive: true,
  },
  RACE_ETHNICITY: {
    id: 'RACE_ETHNICITY',
    displayLabel: 'Race / Ethnicity (Optional)',
    category: 'personal',
    dataType: 'select',
    aliases: ['race', 'ethnicity', 'race/ethnicity', 'ethnic origin', 'racial background', 'demographic race', 'ethnic background'],
    sensitive: true,
  },
  VETERAN_STATUS: {
    id: 'VETERAN_STATUS',
    displayLabel: 'Veteran Status (Optional)',
    category: 'preferences',
    dataType: 'select',
    aliases: ['veteran', 'veteran status', 'protected veteran', 'military status'],
    sensitive: true,
  },
  DISABILITY_STATUS: {
    id: 'DISABILITY_STATUS',
    displayLabel: 'Disability Status (Optional)',
    category: 'preferences',
    dataType: 'select',
    aliases: ['disability', 'disability status', 'physical disability', 'handicap'],
    sensitive: true,
  },
  HEARD_ABOUT_US: {
    id: 'HEARD_ABOUT_US',
    displayLabel: 'How did you hear about us?',
    category: 'other',
    dataType: 'select',
    aliases: ['how did you hear', 'source', 'referral', 'where did you find us', 'referral source'],
    sensitive: false,
  },
  UNIVERSITY_NOC: {
    id: 'UNIVERSITY_NOC',
    displayLabel: 'University No Objection Certificate (NOC)',
    category: 'education',
    dataType: 'select',
    aliases: [
      'no objection certificate',
      'no objection',
      'noc',
      'university will be able to provide an no objection certificate',
      'are your university will be able to provide an no objection certificate',
      'are your university will be able to provide an',
      'college noc',
      'noc from university',
      'noc from college',
      'approval letter or no objection certificate',
      'university approval letter',
    ],
    sensitive: false,
  },
  CLASS_10_PERCENTAGE: {
    id: 'CLASS_10_PERCENTAGE',
    displayLabel: 'Class 10th Percentage / CGPA',
    category: 'education',
    dataType: 'text',
    aliases: [
      '10th grade percentage',
      'class 10th grade percentage',
      '10th grade marks',
      'class 10 grade percentage',
      '10th percentage',
      'class 10 percentage',
      '10th marks',
      'class 10th percentage',
      'ssc percentage',
      '10th grade',
      'tenth percentage',
      '10th cgpa',
    ],
    sensitive: false,
  },
  CLASS_10_BOARD: {
    id: 'CLASS_10_BOARD',
    displayLabel: 'Class 10th Board',
    category: 'education',
    dataType: 'text',
    aliases: ['10th board', 'class 10 board', 'class 10th board', 'ssc board', '10th passing board', 'tenth board'],
    sensitive: false,
  },
  CLASS_10_YEAR: {
    id: 'CLASS_10_YEAR',
    displayLabel: 'Class 10th Passing Year',
    category: 'education',
    dataType: 'text',
    aliases: ['10th passing year', '10th end year', 'class 10 year', '10th year of passing', 'class 10th year', '10th year'],
    sensitive: false,
  },
  CLASS_10_SCHOOL: {
    id: 'CLASS_10_SCHOOL',
    displayLabel: 'Class 10th School / Institution',
    category: 'education',
    dataType: 'text',
    aliases: ['10th school', 'class 10 school', '10th institution', 'class 10th school', 'high school name', 'secondary school'],
    sensitive: false,
  },
  CLASS_12_PERCENTAGE: {
    id: 'CLASS_12_PERCENTAGE',
    displayLabel: 'Class 12th Percentage / CGPA',
    category: 'education',
    dataType: 'text',
    aliases: [
      '12th grade percentage',
      'class 12th grade percentage',
      '12th grade marks',
      'class 12 grade percentage',
      '12th percentage',
      'class 12 percentage',
      '12th marks',
      'class 12th percentage',
      'hsc percentage',
      'inter percentage',
      'intermediate percentage',
      '12th grade',
      '12th cgpa',
    ],
    sensitive: false,
  },
  CLASS_12_BOARD: {
    id: 'CLASS_12_BOARD',
    displayLabel: 'Class 12th Board',
    category: 'education',
    dataType: 'text',
    aliases: ['12th board', 'class 12 board', 'class 12th board', 'hsc board', 'intermediate board', 'inter board'],
    sensitive: false,
  },
  CLASS_12_YEAR: {
    id: 'CLASS_12_YEAR',
    displayLabel: 'Class 12th Passing Year',
    category: 'education',
    dataType: 'text',
    aliases: ['12th passing year', '12th end year', 'class 12 year', '12th year of passing', 'class 12th year', '12th year'],
    sensitive: false,
  },
  CLASS_12_SCHOOL: {
    id: 'CLASS_12_SCHOOL',
    displayLabel: 'Class 12th School / College',
    category: 'education',
    dataType: 'text',
    aliases: ['12th school', 'class 12 school', '12th college', 'junior college', 'class 12th school', 'senior secondary school', 'intermediate college'],
    sensitive: false,
  },
  UG_ROLL_NO: {
    id: 'UG_ROLL_NO',
    displayLabel: 'UG Roll No. / Registration No.',
    category: 'education',
    dataType: 'text',
    aliases: ['roll no', 'roll number', 'university roll no', 'college roll no', 'registration number', 'reg no', 'student id', 'enrollment number', 'enrollment no', 'ug roll no'],
    sensitive: false,
  },
  PG_COLLEGE: {
    id: 'PG_COLLEGE',
    displayLabel: 'PG College / University',
    category: 'education',
    dataType: 'text',
    aliases: ['pg college', 'post graduation college', 'postgraduate college', 'master college', 'master university', 'pg university'],
    sensitive: false,
  },
  PG_PERCENTAGE: {
    id: 'PG_PERCENTAGE',
    displayLabel: 'PG Percentage / CGPA',
    category: 'education',
    dataType: 'text',
    aliases: ['pg percentage', 'post graduation percentage', 'pg cgpa', 'master cgpa', 'master percentage'],
    sensitive: false,
  },
  PG_ROLL_NO: {
    id: 'PG_ROLL_NO',
    displayLabel: 'PG Roll No. / Registration No.',
    category: 'education',
    dataType: 'text',
    aliases: ['pg roll no', 'post graduation roll number', 'pg enrollment number', 'master roll no'],
    sensitive: false,
  },
  DEGREE_AND_SPECIALIZATION: {
    id: 'DEGREE_AND_SPECIALIZATION',
    displayLabel: 'Degree and Specialization',
    category: 'education',
    dataType: 'text',
    aliases: [
      'degree and specialization',
      'degree & specialization',
      'degree with specialization',
      'degree and branch',
      'degree & branch',
      'degree and major',
      'degree & major',
      'degree and stream',
    ],
    sensitive: false,
  },
  POSITION_APPLIED: {
    id: 'POSITION_APPLIED',
    displayLabel: 'Position Applied For',
    category: 'preferences',
    dataType: 'text',
    aliases: [
      'position applied for',
      'role applied for',
      'job applied for',
      'position applying for',
      'role applying for',
      'applied role',
      'applied position',
    ],
    sensitive: false,
  },
  EXPERIENCE_LEVEL: {
    id: 'EXPERIENCE_LEVEL',
    displayLabel: 'Experience Level',
    category: 'experience',
    dataType: 'select',
    aliases: [
      'what best describes your experience level',
      'describe your experience level',
      'experience level',
      'overall experience level',
    ],
    sensitive: false,
  },
  PROJECT_1_LIVE_URL: {
    id: 'PROJECT_1_LIVE_URL',
    displayLabel: 'Project 1 Live URL',
    category: 'links',
    dataType: 'url',
    aliases: [
      'project 1 live deployment url',
      'project 1 live url',
      'project 1 deployment url',
      'project 1 demo url',
      'project 1 live link',
      'project 1 website url',
    ],
    sensitive: false,
  },
  PROJECT_1_GITHUB_URL: {
    id: 'PROJECT_1_GITHUB_URL',
    displayLabel: 'Project 1 GitHub Repository URL',
    category: 'links',
    dataType: 'url',
    aliases: [
      'project 1 github repository url',
      'project 1 github url',
      'project 1 repo url',
      'project 1 repository url',
      'project 1 github link',
      'project 1 source code',
    ],
    sensitive: false,
  },
  PROJECT_1_TECH_STACK: {
    id: 'PROJECT_1_TECH_STACK',
    displayLabel: 'Project 1 Technologies Used',
    category: 'experience',
    dataType: 'text',
    aliases: [
      'project 1 technologies tech stack used',
      'project 1 technologies',
      'project 1 tech stack used',
      'project 1 tech stack',
      'project 1 technologies used',
    ],
    sensitive: false,
  },
  PROJECT_2_LIVE_URL: {
    id: 'PROJECT_2_LIVE_URL',
    displayLabel: 'Project 2 Live URL',
    category: 'links',
    dataType: 'url',
    aliases: [
      'project 2 live deployment url',
      'project 2 live url',
      'project 2 deployment url',
      'project 2 demo url',
      'project 2 live link',
      'project 2 website url',
    ],
    sensitive: false,
  },
  PROJECT_2_GITHUB_URL: {
    id: 'PROJECT_2_GITHUB_URL',
    displayLabel: 'Project 2 GitHub Repository URL',
    category: 'links',
    dataType: 'url',
    aliases: [
      'project 2 github repository url',
      'project 2 github url',
      'project 2 repo url',
      'project 2 repository url',
      'project 2 github link',
      'project 2 source code',
    ],
    sensitive: false,
  },
  PROJECT_2_TECH_STACK: {
    id: 'PROJECT_2_TECH_STACK',
    displayLabel: 'Project 2 Technologies Used',
    category: 'experience',
    dataType: 'text',
    aliases: [
      'project 2 technologies tech stack used',
      'project 2 technologies',
      'project 2 tech stack used',
      'project 2 tech stack',
      'project 2 technologies used',
    ],
    sensitive: false,
  },
};
