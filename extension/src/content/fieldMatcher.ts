/*
 * Purpose: Matches extracted form field metadata (name, id, label, placeholder, autocomplete) against CANONICAL_FIELDS using weighted normalization, alias scoring, and negative disqualifier guards.
 * Main exports/functions: MatchResult interface, FieldMatcher class (match static method).
 * Connections: Imports ApplicationField and CANONICAL_FIELDS (canonicalFields.ts); imported by domScanner.ts and GoogleFormsAdapter.ts.
 * Assumptions/risks: Heuristic scoring may still produce false positives on ambiguous short labels if not covered by explicit disqualifiers.
 */
import { ApplicationField, CANONICAL_FIELDS } from '../types/canonicalFields';

export interface MatchResult {
  canonicalField?: ApplicationField;
  confidence: number;
}

interface PrecomputedAlias {
  raw: string;
  norm: string;
  len: number;
}

interface PrecomputedFieldDef {
  field: ApplicationField;
  aliases: PrecomputedAlias[];
}

export class FieldMatcher {
  private static _precomputedFields: PrecomputedFieldDef[] | null = null;

  private static getPrecomputedFields(): PrecomputedFieldDef[] {
    if (!this._precomputedFields) {
      this._precomputedFields = Object.entries(CANONICAL_FIELDS).map(([key, def]) => ({
        field: key as ApplicationField,
        aliases: def.aliases.map((alias) => {
          const norm = this.normalize(alias);
          return {
            raw: alias,
            norm,
            len: norm.length,
          };
        }),
      }));
    }
    return this._precomputedFields;
  }

  /**
   * Matches element metadata against canonical fields using multi-stage analysis.
   */
  static match(
    name: string = '',
    id: string = '',
    label: string = '',
    placeholder: string = '',
    autocomplete: string = '',
    ariaLabel: string = ''
  ): MatchResult {
    const normName = this.normalize(name);
    const normId = this.normalize(id);
    const normLabel = this.normalize(label);
    const normPlaceholder = this.normalize(placeholder);
    const normAuto = this.normalize(autocomplete);
    const normAria = this.normalize(ariaLabel);

    let bestField: ApplicationField | undefined = undefined;
    let maxScore = 0;

    const fields = this.getPrecomputedFields();

    for (let fIdx = 0; fIdx < fields.length; fIdx++) {
      const def = fields[fIdx];
      const field = def.field;
      let score = 0;

      // 1. Autocomplete match (High precision when standard)
      if (normAuto) {
        if (field === 'EMAIL' && normAuto === 'email') score = Math.max(score, 0.95);
        if (field === 'PHONE' && (normAuto === 'tel' || normAuto.includes('phone'))) score = Math.max(score, 0.95);
        if (field === 'FULL_NAME' && normAuto === 'name') score = Math.max(score, 0.95);
        if (field === 'FIRST_NAME' && (normAuto === 'given-name' || normAuto === 'fname')) score = Math.max(score, 0.95);
        if (field === 'LAST_NAME' && (normAuto === 'family-name' || normAuto === 'lname')) score = Math.max(score, 0.95);
        if (field === 'ADDRESS' && normAuto.includes('address-line1')) score = Math.max(score, 0.95);
        if (field === 'CITY' && normAuto.includes('address-level2')) score = Math.max(score, 0.95);
        if (field === 'STATE' && (normAuto.includes('address-level1') || normAuto === 'state' || normAuto.includes('province'))) score = Math.max(score, 0.95);
        if (field === 'COUNTRY' && (normAuto.includes('country') || normAuto === 'country-name')) score = Math.max(score, 0.95);
        if (field === 'ZIP_CODE' && normAuto.includes('postal-code')) score = Math.max(score, 0.95);
      }

      // Check aliases across attributes using precomputed normalized strings
      const aliases = def.aliases;
      for (let aIdx = 0; aIdx < aliases.length; aIdx++) {
        const aliasObj = aliases[aIdx];
        const normAlias = aliasObj.norm;
        const aliasLen = aliasObj.len;

        // Check if field is COLLEGE but the question is actually asking about NOC / permissions / certificates
        if (field === 'COLLEGE') {
          const isNocOrPermission = /(noc|no objection|certificate|letter|permission|permit|allow|able to provide|can your|will your|attendance|duration)/i.test(label);
          if (isNocOrPermission) {
            continue; // Skip COLLEGE match for questions asking about NOC or permissions
          }
        }

        // Prevent candidate name fields from matching company name, school name, etc.
        if (
          (field === 'FULL_NAME' || field === 'FIRST_NAME' || field === 'LAST_NAME' || field === 'PREFERRED_NAME') &&
          (normName.includes('company') ||
            normName.includes('employer') ||
            normLabel.includes('company') ||
            normLabel.includes('employer') ||
            normId.includes('company') ||
            normId.includes('employer') ||
            normName.includes('school') ||
            normLabel.includes('school') ||
            normName.includes('college') ||
            normLabel.includes('college'))
        ) {
          continue;
        }

        // Prevent Address Line 1 from matching Address Line 2 or Address Line 3
        if (field === 'ADDRESS') {
          if (
            normLabel.includes('line 2') ||
            normLabel.includes('line 3') ||
            normLabel.includes('line2') ||
            normLabel.includes('line3') ||
            normName.includes('line2') ||
            normName.includes('line3') ||
            normName.includes('line_2') ||
            normName.includes('line_3') ||
            normId.includes('line2') ||
            normId.includes('line3') ||
            normId.includes('line_2') ||
            normId.includes('line_3')
          ) {
            continue;
          }
        }

        // Prevent Address Line 2 from matching Address Line 3
        if (field === 'ADDRESS_LINE_2') {
          if (
            normLabel.includes('line 3') ||
            normLabel.includes('line3') ||
            normName.includes('line3') ||
            normName.includes('line_3') ||
            normId.includes('line3') ||
            normId.includes('line_3')
          ) {
            continue;
          }
        }

        // Prevent narrative fields (ROLE_DESCRIPTION, COVER_LETTER) from matching pay, salary, or compensation fields
        if (field === 'ROLE_DESCRIPTION' || field === 'COVER_LETTER') {
          const isPayOrSalary =
            /(pay|salary|wage|compensation|ctc|remuneration|stipend)/i.test(label) ||
            /(pay|salary|wage|compensation|ctc|remuneration|stipend)/i.test(name) ||
            /(pay|salary|wage|compensation|ctc|remuneration|stipend)/i.test(id) ||
            /(pay|salary|wage|compensation|ctc|remuneration|stipend)/i.test(placeholder);
          if (isPayOrSalary) {
            continue;
          }
        }

        // Prevent file upload RESUME from matching URL or link fields (which must match RESUME_URL)
        if (field === 'RESUME') {
          if (
            normLabel.includes('link') ||
            normLabel.includes('url') ||
            normLabel.includes('drive') ||
            normLabel.includes('http') ||
            normLabel.includes('paste') ||
            normName.includes('link') ||
            normName.includes('url') ||
            normId.includes('link') ||
            normId.includes('url')
          ) {
            continue;
          }
        }

        // Prevent overall CGPA from intercepting specific 10th or 12th grade percentage questions
        if (field === 'CGPA') {
          if (
            normLabel.includes('10th') ||
            normLabel.includes('12th') ||
            normLabel.includes('tenth') ||
            normLabel.includes('twelfth') ||
            normLabel.includes('class 10') ||
            normLabel.includes('class 12') ||
            normLabel.includes('ssc') ||
            normLabel.includes('hsc') ||
            normName.includes('10th') ||
            normName.includes('12th') ||
            normId.includes('10th') ||
            normId.includes('12th')
          ) {
            continue;
          }
        }

        // Exact match on Name
        if (normName === normAlias) {
          score = Math.max(score, 0.90);
        } else if (aliasLen > 3 && normName.includes(normAlias)) {
          // Do not let generic "name" alias match "companyname" or "schoolname"
          if (normAlias === 'name' && (normName.includes('company') || normName.includes('school') || normName.includes('college'))) {
            continue;
          }
          score = Math.max(score, 0.75);
        }

        // Exact match on ID
        if (normId === normAlias) {
          score = Math.max(score, 0.85);
        } else if (aliasLen > 3 && normId.includes(normAlias)) {
          score = Math.max(score, 0.70);
        }

        // Exact match on Label
        if (normLabel === normAlias) {
          score = Math.max(score, 0.95);
        } else if (aliasLen > 3 && normLabel.includes(normAlias)) {
          // For generic single words like "university" or "school", only match if label is short or asks for name
          if (field === 'COLLEGE' && (normAlias === 'university' || normAlias === 'school' || normAlias === 'college')) {
            const isNameQuery = normLabel.includes('name') || normLabel.includes('attending') || normLabel.includes('which') || normLabel.length < 35;
            if (!isNameQuery) {
              continue;
            }
          }

          // For URL fields, never match narrative essay questions
          const isUrlField =
            field === 'PORTFOLIO_URL' ||
            field === 'LINKEDIN_URL' ||
            field === 'GITHUB_URL' ||
            field === 'FACEBOOK_URL' ||
            field === 'TWITTER_URL' ||
            field === 'RESUME_URL' ||
            field === 'LEETCODE_URL' ||
            field === 'CODEFORCES_URL' ||
            field === 'CODECHEF_URL' ||
            field === 'GFG_URL' ||
            field === 'HACKERRANK_URL' ||
            field === 'PROJECT_1_LIVE_URL' ||
            field === 'PROJECT_1_GITHUB_URL' ||
            field === 'PROJECT_2_LIVE_URL' ||
            field === 'PROJECT_2_GITHUB_URL';

          if (isUrlField) {
            const isExplicitLink = normLabel.includes('link') || normLabel.includes('url') || normLabel.includes('drive');
            const isNarrativeQuery =
              normLabel.includes('tell us') ||
              normLabel.includes('describe') ||
              normLabel.includes('explain') ||
              normLabel.includes('what problem') ||
              normLabel.includes('built') ||
              normLabel.includes('problem') ||
              normLabel.includes('impact') ||
              normLabel.includes('numerical') ||
              normLabel.includes('participated') ||
              normLabel.includes('what was') ||
              normLabel.includes('why') ||
              (!isExplicitLink && normLabel.length > 50);
            if (isNarrativeQuery) {
              continue;
            }
          }
          const specificity = Math.min(0.12, aliasLen / 100);
          score = Math.max(score, 0.80 + specificity);
        }

        // Aria label
        if (normAria === normAlias) {
          score = Math.max(score, 0.85);
        } else if (aliasLen > 3 && normAria.includes(normAlias)) {
          score = Math.max(score, 0.75);
        }

        // Placeholder
        if (normPlaceholder === normAlias) {
          score = Math.max(score, 0.70);
        } else if (aliasLen > 3 && normPlaceholder.includes(normAlias)) {
          score = Math.max(score, 0.60);
        }
      }

      if (score > maxScore) {
        maxScore = score;
        bestField = field;
      }
    }

    // Thresholds: >= 0.6 is a confident match
    if (maxScore >= 0.6 && bestField) {
      return { canonicalField: bestField, confidence: maxScore };
    }

    return { confidence: maxScore };
  }

  static normalize(str: string): string {
    return (str || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]/gu, ' ')
      .replace(/\blinked\s*in\b/g, 'linkedin')
      .replace(/\bface\s*book\b/g, 'facebook')
      .replace(/\bgit\s*hub\b/g, 'github')
      .replace(/\s+/g, ' ')
      .trim();
  }
}
