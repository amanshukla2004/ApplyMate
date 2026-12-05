/*
 * Purpose: Static ISO 3166-2 state/province reference dataset and option-matching helpers for US, India, Canada, Australia, UK, and Germany.
 * Main exports/functions: SubdivisionItem, COUNTRY_SUBDIVISIONS, getSubdivisionsForCountry(countryInput), findMatchingSubdivision(countryInput, stateInput), matchSubdivisionOption(optionText, optionValue, stateInput, countryInput).
 * Connections: Imported by autofillEngine.ts and WorkdayAdapter.ts to match abbreviated or full state/province dropdown options.
 * Assumptions/risks: Only covers the 6 listed countries; other countries rely on direct string matching.
 */
export interface SubdivisionItem {
  name: string;
  code: string; // ISO 3166-2 code (e.g. CA, NY, DL, ON)
}

export const COUNTRY_SUBDIVISIONS: Record<string, SubdivisionItem[]> = {
  // United States (US) - 50 States + DC + Puerto Rico
  US: [
    { name: 'Alabama', code: 'AL' },
    { name: 'Alaska', code: 'AK' },
    { name: 'Arizona', code: 'AZ' },
    { name: 'Arkansas', code: 'AR' },
    { name: 'California', code: 'CA' },
    { name: 'Colorado', code: 'CO' },
    { name: 'Connecticut', code: 'CT' },
    { name: 'Delaware', code: 'DE' },
    { name: 'District of Columbia', code: 'DC' },
    { name: 'Florida', code: 'FL' },
    { name: 'Georgia', code: 'GA' },
    { name: 'Hawaii', code: 'HI' },
    { name: 'Idaho', code: 'ID' },
    { name: 'Illinois', code: 'IL' },
    { name: 'Indiana', code: 'IN' },
    { name: 'Iowa', code: 'IA' },
    { name: 'Kansas', code: 'KS' },
    { name: 'Kentucky', code: 'KY' },
    { name: 'Louisiana', code: 'LA' },
    { name: 'Maine', code: 'ME' },
    { name: 'Maryland', code: 'MD' },
    { name: 'Massachusetts', code: 'MA' },
    { name: 'Michigan', code: 'MI' },
    { name: 'Minnesota', code: 'MN' },
    { name: 'Mississippi', code: 'MS' },
    { name: 'Missouri', code: 'MO' },
    { name: 'Montana', code: 'MT' },
    { name: 'Nebraska', code: 'NE' },
    { name: 'Nevada', code: 'NV' },
    { name: 'New Hampshire', code: 'NH' },
    { name: 'New Jersey', code: 'NJ' },
    { name: 'New Mexico', code: 'NM' },
    { name: 'New York', code: 'NY' },
    { name: 'North Carolina', code: 'NC' },
    { name: 'North Dakota', code: 'ND' },
    { name: 'Ohio', code: 'OH' },
    { name: 'Oklahoma', code: 'OK' },
    { name: 'Oregon', code: 'OR' },
    { name: 'Pennsylvania', code: 'PA' },
    { name: 'Puerto Rico', code: 'PR' },
    { name: 'Rhode Island', code: 'RI' },
    { name: 'South Carolina', code: 'SC' },
    { name: 'South Dakota', code: 'SD' },
    { name: 'Tennessee', code: 'TN' },
    { name: 'Texas', code: 'TX' },
    { name: 'Utah', code: 'UT' },
    { name: 'Vermont', code: 'VT' },
    { name: 'Virginia', code: 'VA' },
    { name: 'Washington', code: 'WA' },
    { name: 'West Virginia', code: 'WV' },
    { name: 'Wisconsin', code: 'WI' },
    { name: 'Wyoming', code: 'WY' },
  ],

  // India (IN) - 28 States + 8 Union Territories
  IN: [
    { name: 'Andhra Pradesh', code: 'AP' },
    { name: 'Arunachal Pradesh', code: 'AR' },
    { name: 'Assam', code: 'AS' },
    { name: 'Bihar', code: 'BR' },
    { name: 'Chhattisgarh', code: 'CG' },
    { name: 'Delhi', code: 'DL' },
    { name: 'Goa', code: 'GA' },
    { name: 'Gujarat', code: 'GJ' },
    { name: 'Haryana', code: 'HR' },
    { name: 'Himachal Pradesh', code: 'HP' },
    { name: 'Jammu and Kashmir', code: 'JK' },
    { name: 'Jharkhand', code: 'JH' },
    { name: 'Karnataka', code: 'KA' },
    { name: 'Kerala', code: 'KL' },
    { name: 'Ladakh', code: 'LA' },
    { name: 'Madhya Pradesh', code: 'MP' },
    { name: 'Maharashtra', code: 'MH' },
    { name: 'Manipur', code: 'MN' },
    { name: 'Meghalaya', code: 'ML' },
    { name: 'Mizoram', code: 'MZ' },
    { name: 'Nagaland', code: 'NL' },
    { name: 'Odisha', code: 'OD' },
    { name: 'Punjab', code: 'PB' },
    { name: 'Rajasthan', code: 'RJ' },
    { name: 'Sikkim', code: 'SK' },
    { name: 'Tamil Nadu', code: 'TN' },
    { name: 'Telangana', code: 'TS' },
    { name: 'Tripura', code: 'TR' },
    { name: 'Uttar Pradesh', code: 'UP' },
    { name: 'Uttarakhand', code: 'UK' },
    { name: 'West Bengal', code: 'WB' },
    { name: 'Chandigarh', code: 'CH' },
  ],

  // Canada (CA) - 10 Provinces + 3 Territories
  CA: [
    { name: 'Alberta', code: 'AB' },
    { name: 'British Columbia', code: 'BC' },
    { name: 'Manitoba', code: 'MB' },
    { name: 'New Brunswick', code: 'NB' },
    { name: 'Newfoundland and Labrador', code: 'NL' },
    { name: 'Northwest Territories', code: 'NT' },
    { name: 'Nova Scotia', code: 'NS' },
    { name: 'Nunavut', code: 'NU' },
    { name: 'Ontario', code: 'ON' },
    { name: 'Prince Edward Island', code: 'PE' },
    { name: 'Quebec', code: 'QC' },
    { name: 'Saskatchewan', code: 'SK' },
    { name: 'Yukon', code: 'YT' },
  ],

  // Australia (AU) - 6 States + 2 Territories
  AU: [
    { name: 'Australian Capital Territory', code: 'ACT' },
    { name: 'New South Wales', code: 'NSW' },
    { name: 'Northern Territory', code: 'NT' },
    { name: 'Queensland', code: 'QLD' },
    { name: 'South Australia', code: 'SA' },
    { name: 'Tasmania', code: 'TAS' },
    { name: 'Victoria', code: 'VIC' },
    { name: 'Western Australia', code: 'WA' },
  ],

  // United Kingdom (GB) - Constituent Nations & Principal Regions
  GB: [
    { name: 'England', code: 'ENG' },
    { name: 'Scotland', code: 'SCT' },
    { name: 'Wales', code: 'WLS' },
    { name: 'Northern Ireland', code: 'NIR' },
    { name: 'Greater London', code: 'GL' },
  ],

  // Germany (DE) - 16 Bundesländer
  DE: [
    { name: 'Baden-Württemberg', code: 'BW' },
    { name: 'Bavaria (Bayern)', code: 'BY' },
    { name: 'Berlin', code: 'BE' },
    { name: 'Brandenburg', code: 'BB' },
    { name: 'Bremen', code: 'HB' },
    { name: 'Hamburg', code: 'HH' },
    { name: 'Hesse (Hessen)', code: 'HE' },
    { name: 'Lower Saxony (Niedersachsen)', code: 'NI' },
    { name: 'Mecklenburg-Western Pomerania', code: 'MV' },
    { name: 'North Rhine-Westphalia', code: 'NW' },
    { name: 'Rhineland-Palatinate', code: 'RP' },
    { name: 'Saarland', code: 'SL' },
    { name: 'Saxony (Sachsen)', code: 'SN' },
    { name: 'Saxony-Anhalt', code: 'ST' },
    { name: 'Schleswig-Holstein', code: 'SH' },
    { name: 'Thuringia (Thüringen)', code: 'TH' },
  ],
};

export const getSubdivisionsForCountry = (countryNameOrCode?: string): SubdivisionItem[] => {
  if (!countryNameOrCode) return [];
  const c = countryNameOrCode.trim().toUpperCase();

  // If passed directly as code (US, IN, CA, AU, GB, DE)
  if (COUNTRY_SUBDIVISIONS[c]) {
    return COUNTRY_SUBDIVISIONS[c];
  }

  // Check aliases by country name
  const lower = countryNameOrCode.toLowerCase().trim();
  if (lower.includes('united states') || lower === 'usa' || lower === 'u.s.' || lower === 'u.s.a.') {
    return COUNTRY_SUBDIVISIONS['US'];
  }
  if (lower.includes('india') || lower === 'ind') {
    return COUNTRY_SUBDIVISIONS['IN'];
  }
  if (lower.includes('canada') || lower === 'can') {
    return COUNTRY_SUBDIVISIONS['CA'];
  }
  if (lower.includes('australia') || lower === 'aus') {
    return COUNTRY_SUBDIVISIONS['AU'];
  }
  if (lower.includes('united kingdom') || lower === 'uk' || lower === 'great britain' || lower === 'england') {
    return COUNTRY_SUBDIVISIONS['GB'];
  }
  if (lower.includes('germany') || lower === 'deutschland') {
    return COUNTRY_SUBDIVISIONS['DE'];
  }

  return [];
};

export const findMatchingSubdivision = (
  countryNameOrCode: string,
  stateNameOrCode: string
): SubdivisionItem | undefined => {
  if (!stateNameOrCode) return undefined;
  const list = getSubdivisionsForCountry(countryNameOrCode);
  const target = stateNameOrCode.toLowerCase().trim();

  return list.find(
    (item) => item.code.toLowerCase() === target || item.name.toLowerCase() === target
  );
};

export const getSubdivisionInfo = (
  stateNameOrCode: string,
  countryHint?: string
): SubdivisionItem | undefined => {
  if (!stateNameOrCode) return undefined;
  if (countryHint) {
    const direct = findMatchingSubdivision(countryHint, stateNameOrCode);
    if (direct) return direct;
  }
  const target = stateNameOrCode.toLowerCase().trim();
  for (const list of Object.values(COUNTRY_SUBDIVISIONS)) {
    const match = list.find((item) => item.code.toLowerCase() === target || item.name.toLowerCase() === target);
    if (match) return match;
  }
  return undefined;
};

export const matchSubdivisionOption = (
  optVal: string,
  optText: string,
  targetState: string,
  countryHint?: string
): boolean => {
  if (!targetState) return false;
  const valNorm = (optVal || '').toLowerCase().trim();
  const textNorm = (optText || '').toLowerCase().trim();
  const stateNorm = targetState.toLowerCase().trim();

  // Ignore empty or placeholder options like "Select State"
  if (!valNorm && !textNorm) return false;
  if (textNorm.includes('select') || textNorm.includes('choose')) return false;

  // 1. Direct exact equality
  if (valNorm === stateNorm || textNorm === stateNorm) return true;

  // 2. Resolve via subdivision registry (name <-> code)
  const sub = getSubdivisionInfo(targetState, countryHint);
  const name = sub ? sub.name.toLowerCase() : stateNorm;
  const code = sub ? sub.code.toLowerCase() : '';

  if (valNorm === name || textNorm === name) return true;
  if (code && (valNorm === code || textNorm === code)) return true;

  // 3. Option text contains the full state name (e.g. "Uttar Pradesh (UP)" or "California - CA")
  if (name.length >= 3 && (textNorm.includes(name) || valNorm.includes(name))) return true;

  // 4. Code match with word boundary (e.g. "US-CA", "IN-UP", "CA", "UP")
  if (code && code.length >= 2) {
    const safeCode = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const codeRegex = new RegExp(`\\b${safeCode}\\b`, 'i');
    if (codeRegex.test(textNorm) || codeRegex.test(valNorm)) return true;
  }

  // 5. If state name contains option text only if option text is substantial (>= 4 chars)
  if (textNorm.length >= 4 && name.includes(textNorm)) return true;

  return false;
};
