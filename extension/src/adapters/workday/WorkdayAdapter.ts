/*
 * Purpose: Specialized FormAdapter for Workday Career Portals (*.myworkdayjobs.com), handling data-automation-id attributes, multi-step wizard detection, and custom listbox/search prompt buttons.
 * Main exports/functions: WorkdayAdapter class (isSupported, getCurrentStepTitle, scanForm, fillField, fillFields, getMetadata).
 * Connections: Implements FormAdapter; uses domScanner, autofillEngine, and matchSubdivisionOption (data/subdivisions.ts); registered in adapterRegistry.ts and queried by content.ts.
 * Assumptions/risks: Custom Workday button dropdowns open asynchronous portal popups; relies on DOM polling/timeouts and data-automation-id conventions.
 */
import { FormAdapter } from '../FormAdapter';
import { DetectedField, FillResult, WebsiteMetadata } from '../../types/messaging';
import { domScanner } from '../../content/domScanner';
import { autofillEngine } from '../../content/autofillEngine';
import { matchSubdivisionOption } from '../../data/subdivisions';

export class WorkdayAdapter implements FormAdapter {
  readonly name = 'Workday Career Portal';

  isSupported(url: string, doc: Document): boolean {
    return (
      url.includes('myworkdayjobs.com') ||
      url.includes('workday.com') ||
      !!doc.querySelector('[data-automation-id*="form"], [data-automation-id*="apply"]')
    );
  }

  async scanForm(): Promise<DetectedField[]> {
    const fields = domScanner.scan();

    for (const f of fields) {
      const el = domScanner.getElement(f.id);
      const autoId = (el?.getAttribute('data-automation-id') || '').toLowerCase();
      const labelLower = (f.label || '').toLowerCase();

      if (autoId.includes('firstname') || autoId.includes('legalname_first')) {
        f.canonicalField = 'FIRST_NAME';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (autoId.includes('lastname') || autoId.includes('legalname_last')) {
        f.canonicalField = 'LAST_NAME';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (autoId.includes('email')) {
        f.canonicalField = 'EMAIL';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (autoId.includes('phone')) {
        f.canonicalField = 'PHONE';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (autoId.includes('addresssection_addressline1') || autoId.includes('addressline1')) {
        f.canonicalField = 'ADDRESS';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (autoId.includes('addresssection_addressline2') || autoId.includes('addressline2')) {
        f.canonicalField = 'ADDRESS_LINE_2';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (autoId.includes('addresssection_addressline3') || autoId.includes('addressline3')) {
        f.canonicalField = 'ADDRESS_LINE_3';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (autoId.includes('city')) {
        f.canonicalField = 'CITY';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (
        autoId.includes('countrysubdivision') ||
        autoId.includes('subdivision') ||
        autoId.includes('countryregion') ||
        autoId.includes('stateprovince') ||
        autoId.includes('state') ||
        autoId.includes('province') ||
        labelLower === 'state' ||
        labelLower.startsWith('state ') ||
        labelLower.includes('state /') ||
        labelLower.includes('state/') ||
        labelLower.includes('province') ||
        labelLower.includes('subdivision')
      ) {
        f.canonicalField = 'STATE';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (
        autoId.includes('addresssection_country') ||
        autoId === 'country' ||
        labelLower === 'country' ||
        labelLower.startsWith('country *')
      ) {
        f.canonicalField = 'COUNTRY';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (autoId.includes('postalcode')) {
        f.canonicalField = 'ZIP_CODE';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (autoId.includes('degree') || labelLower.includes('degree')) {
        f.canonicalField = 'DEGREE';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (autoId.includes('fieldofstudy') || labelLower.includes('field of study') || labelLower.includes('major')) {
        f.canonicalField = 'BRANCH';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (autoId.includes('skill') || labelLower.includes('skill')) {
        f.canonicalField = 'SKILLS';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (autoId.includes('school') || labelLower.includes('school') || labelLower.includes('university')) {
        f.canonicalField = 'COLLEGE';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (autoId.includes('jobtitle') || labelLower === 'job title' || labelLower.startsWith('job title')) {
        f.canonicalField = 'JOB_TITLE';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (
        autoId.includes('company') ||
        labelLower === 'company' ||
        labelLower.startsWith('company') ||
        labelLower.includes('employer')
      ) {
        f.canonicalField = 'COMPANY_NAME';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (
        autoId.includes('currentlyworkhere') ||
        autoId.includes('iscurrent') ||
        labelLower.includes('currently work here')
      ) {
        f.canonicalField = 'CURRENTLY_WORKING';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (
        autoId.includes('startdate') ||
        (autoId.includes('date') && labelLower.startsWith('from')) ||
        labelLower === 'from' ||
        labelLower.startsWith('from *')
      ) {
        f.canonicalField = 'JOB_START_DATE';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (
        autoId.includes('enddate') ||
        (autoId.includes('date') && labelLower.startsWith('to')) ||
        labelLower === 'to' ||
        labelLower.startsWith('to *')
      ) {
        f.canonicalField = 'JOB_END_DATE';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (
        autoId.includes('roledescription') ||
        labelLower.includes('role description') ||
        labelLower.includes('job description') ||
        (f.fieldType === 'textarea' && autoId.includes('description'))
      ) {
        f.canonicalField = 'ROLE_DESCRIPTION';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (
        autoId.includes('location') ||
        labelLower === 'location' ||
        labelLower.startsWith('location')
      ) {
        // If not personal address section, it's work experience location
        if (!autoId.includes('addresssection')) {
          f.canonicalField = 'JOB_LOCATION';
          f.confidence = 0.95;
          f.status = 'MATCHED';
        }
      }
    }

    // Scan Workday Questionnaire & Custom Application Questions
    const questionLabels = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-automation-id="formLabel"], label[id*="prompt"], [data-automation-id*="question"]'
      )
    );

    for (const qLabel of questionLabels) {
      const rawText = qLabel.textContent?.trim();
      if (!rawText || rawText.length < 5) continue;

      const container =
        qLabel.closest(
          '[data-automation-id*="formField"], div[id*="question"], div[data-uxi-element-id*="formField"]'
        ) || qLabel.parentElement;
      if (!container) continue;

      const control = container.querySelector<HTMLElement>(
        'button[data-automation-id="searchBox"], button[aria-haspopup="listbox"], [data-automation-id="select-box"], input:not([type="hidden"]), select, textarea'
      );

      if (control) {
        const alreadyRegistered = fields.some((f) => domScanner.getElement(f.id) === control);
        if (!alreadyRegistered) {
          const isButton = control.tagName.toUpperCase() === 'BUTTON';
          const fieldId = domScanner.registerElement(control);
          const cleanText = rawText.replace(/\s*\*+\s*$/, '').trim();
          const cleanLower = cleanText.toLowerCase();

          let canonicalField: any = undefined;
          if (cleanLower.includes('degree')) {
            canonicalField = 'DEGREE';
          } else if (cleanLower.includes('school') || cleanLower.includes('university')) {
            canonicalField = 'COLLEGE';
          } else if (cleanLower.includes('field of study') || cleanLower.includes('major')) {
            canonicalField = 'BRANCH';
          } else if (
            cleanLower === 'state' ||
            cleanLower.startsWith('state ') ||
            cleanLower.includes('state /') ||
            cleanLower.includes('state/') ||
            cleanLower.includes('province') ||
            cleanLower.includes('subdivision')
          ) {
            canonicalField = 'STATE';
          } else if (cleanLower === 'country' || cleanLower.startsWith('country ')) {
            canonicalField = 'COUNTRY';
          }

          let defaultOpt = 'Yes';
          if (
            cleanLower.includes('gap in your employment') ||
            cleanLower.includes('post-graduate') ||
            cleanLower.includes('interview with us before') ||
            cleanLower.includes('kpmg') ||
            cleanLower.includes('overseas citizen')
          ) {
            defaultOpt = 'No';
          }

          fields.push({
            id: fieldId,
            tagName: control.tagName.toUpperCase(),
            fieldType: isButton ? 'select' : (control.getAttribute('type') || 'text').toLowerCase(),
            label: cleanText,
            required: rawText.includes('*') || control.hasAttribute('required'),
            confidence: canonicalField ? 1.0 : 0.95,
            status: 'MATCHED',
            canonicalField,
            options: [
              { label: defaultOpt, value: defaultOpt },
              { label: defaultOpt === 'Yes' ? 'No' : 'Yes', value: defaultOpt === 'Yes' ? 'No' : 'Yes' },
            ],
          });
        }
      }
    }

    // Also scan Workday buttons that act as selects/comboboxes (Degree, School, Field of Study, State, Country)
    const workdayButtons = Array.from(
      document.querySelectorAll<HTMLElement>(
        'button[data-automation-id*="degree"], button[data-automation-id*="school"], button[data-automation-id*="fieldofstudy"], button[data-automation-id*="country"], button[data-automation-id*="subdivision"], button[data-automation-id*="state"], button[data-automation-id*="province"], button[data-automation-id*="region"], button[data-automation-id*="searchBox"], button[data-automation-id*="prompt"], button[aria-haspopup="listbox"], button[aria-haspopup="dialog"], [data-automation-id="promptIcon"]'
      )
    );

    for (const btn of workdayButtons) {
      const alreadyRegistered = fields.some((f) => domScanner.getElement(f.id) === btn);
      if (alreadyRegistered) continue;

      const autoId = (btn.getAttribute('data-automation-id') || '').toLowerCase();
      const parentLabel =
        btn.closest('div, [data-automation-id*="formField"]')?.querySelector('label, [data-automation-id="formLabel"]')?.textContent?.trim() || '';
      const labelLower = parentLabel.toLowerCase();

      let canon: any = undefined;
      if (autoId.includes('degree') || labelLower.includes('degree')) canon = 'DEGREE';
      else if (autoId.includes('school') || labelLower.includes('school') || labelLower.includes('university')) canon = 'COLLEGE';
      else if (autoId.includes('fieldofstudy') || labelLower.includes('field of study') || labelLower.includes('major')) canon = 'BRANCH';
      else if (
        autoId.includes('countrysubdivision') ||
        autoId.includes('subdivision') ||
        autoId.includes('countryregion') ||
        autoId.includes('stateprovince') ||
        autoId.includes('state') ||
        autoId.includes('province') ||
        labelLower.includes('state') ||
        labelLower.includes('province') ||
        labelLower.includes('subdivision')
      ) canon = 'STATE';
      else if (
        autoId.includes('addresssection_country') ||
        autoId === 'country' ||
        labelLower.includes('country')
      ) canon = 'COUNTRY';

      const fieldId = domScanner.registerElement(btn);
      fields.push({
        id: fieldId,
        tagName: 'BUTTON',
        fieldType: 'select',
        label: parentLabel || 'Select Option',
        required: parentLabel.includes('*'),
        confidence: canon ? 1.0 : 0.9,
        status: 'MATCHED',
        canonicalField: canon,
      });
    }

    return fields;
  }

  async fillField(fieldId: string, value: string): Promise<FillResult> {
    if (value === undefined || value === null || String(value).trim() === '') {
      return { fieldId, success: true, message: 'Skipped empty value' };
    }

    const el = domScanner.getElement(fieldId);
    if (!el) {
      return { fieldId, success: false, message: 'Element not found' };
    }

    // Handle checkboxes (e.g. "I currently work here")
    if (el.tagName.toUpperCase() === 'INPUT' && (el as HTMLInputElement).type === 'checkbox') {
      const boolVal = String(value).toLowerCase() === 'true' || String(value) === '1' || String(value).toLowerCase() === 'yes';
      const inputEl = el as HTMLInputElement;
      if (inputEl.checked !== boolVal) {
        inputEl.click();
      }
      return { fieldId, success: true, message: 'Workday checkbox toggled' };
    }

    if (el && el.tagName.toUpperCase() === 'BUTTON') {
      try {
        el.click();
        await new Promise((r) => setTimeout(r, 250));

        const normVal = value.toLowerCase().trim();
        const isBachelor = /b\.?tech|b\.?e\b|bachelor|b\.?s\b|bca|undergraduate/i.test(normVal);
        const isMaster = /m\.?tech|m\.?s\b|master|mba|mca|postgraduate/i.test(normVal);
        const isHighSchool = /12th|10th|high\s*school|secondary|intermediate/i.test(normVal);
        const isAssociate = /associate|\bas\b|\baa\b/i.test(normVal);

        let options = Array.from(
          document.querySelectorAll<HTMLElement>(
            '[role="option"], [data-automation-id*="promptOption"], li[data-uxi-element-id*="select"]'
          )
        );

        // If no options visible, check for a prompt search input inside popup
        if (options.length === 0) {
          const searchInput = document.querySelector<HTMLInputElement>(
            '[data-automation-id="searchBox"], input[data-automation-id*="search"], [role="dialog"] input, [data-automation-id="popup"] input, input[aria-label*="Search"]'
          );
          if (searchInput) {
            searchInput.focus();
            const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
            if (descriptor?.set) {
              descriptor.set.call(searchInput, value);
            } else {
              searchInput.value = value;
            }
            searchInput.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
            searchInput.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
            searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
            await new Promise((r) => setTimeout(r, 300));
            options = Array.from(
              document.querySelectorAll<HTMLElement>(
                '[role="option"], [data-automation-id*="promptOption"], li[data-uxi-element-id*="select"]'
              )
            );
          }
        }

        const targetOpt = options.find((opt) => {
          const text = (opt.textContent || '').toLowerCase().trim();
          const optVal = (opt.getAttribute('data-value') || opt.getAttribute('value') || '').toLowerCase().trim();
          if (!text && !optVal) return false;

          // 1. Exact match
          if (text === normVal || optVal === normVal) return true;

          // 2. Option contains user's full value
          if (text.includes(normVal)) return true;

          // 3. State / Province subdivision matching
          if (matchSubdivisionOption(optVal, text, normVal)) return true;

          // 4. User value contains option (ONLY if option text is 4+ chars or whole word)
          if (
            text.length >= 4 &&
            new RegExp(`\\b${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(normVal)
          ) {
            return true;
          }

          // 5. Semantic degree matching
          if (isBachelor && /bachelor|b\.?tech|b\.?e\b|undergraduate/i.test(text)) return true;
          if (isMaster && /master|m\.?tech|postgraduate/i.test(text)) return true;
          if (isHighSchool && /high\s*school|secondary|intermediate/i.test(text)) return true;
          if (isAssociate && /associate/i.test(text)) return true;

          // 6. Semantic field of study matching
          const isCS = /computer\s*science|information\s*technology|\bcs\b|\binfo\s*tech\b|software|engineering/i.test(normVal);
          if (isCS && /computer\s*science|information\s*technology|computing|engineering/i.test(text)) return true;

          return false;
        });

        if (targetOpt) {
          targetOpt.click();
          return { fieldId, success: true, message: 'Workday option selected' };
        }
      } catch (err) {
        console.warn('Workday button click failed, falling back to standard engine:', err);
      }
    }
    return autofillEngine.fillField(fieldId, value);
  }

  async fillFields(values: Record<string, string>): Promise<FillResult[]> {
    const results: FillResult[] = [];
    for (const [fieldId, val] of Object.entries(values)) {
      if (val !== undefined && val !== null) {
        const res = await this.fillField(fieldId, String(val));
        results.push(res);
      }
    }
    return results;
  }

  getCurrentStepTitle(doc: Document = document): string {
    const stepEl = doc.querySelector(
      '[data-automation-id="pageHeader"], [data-automation-id="stepTitle"], [data-automation-id="progressBar"] [aria-current="step"], [data-automation-id*="step"] h2, [data-automation-id="jobApplicationStep"]'
    );
    if (stepEl && stepEl.textContent?.trim()) {
      return stepEl.textContent.trim().replace(/\s+/g, ' ');
    }

    const headings = Array.from(doc.querySelectorAll('h2, h3, [role="heading"]'));
    for (const h of headings) {
      const text = (h.textContent || '').trim().replace(/\s+/g, ' ');
      if (
        text.includes('Information') ||
        text.includes('Experience') ||
        text.includes('Questionnaire') ||
        text.includes('Questions') ||
        text.includes('Disclosures') ||
        text.includes('Review') ||
        text.includes('Resume')
      ) {
        return text;
      }
    }

    return 'Application Form';
  }

  getMetadata(): WebsiteMetadata {
    const step = this.getCurrentStepTitle();
    return {
      url: window.location.href,
      hostname: window.location.hostname,
      adapterName: step && step !== 'Application Form' ? `Workday (${step})` : this.name,
      title: document.title,
    };
  }
}
