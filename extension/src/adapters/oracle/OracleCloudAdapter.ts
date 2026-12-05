/*
 * Purpose: Specialized FormAdapter for Oracle Cloud HCM Candidate Experience portals, handling Oracle JET custom components (oj-select-single, oj-combobox-one, .oj-radioset) and numeric pay sanitization.
 * Main exports/functions: OracleCloudAdapter class (isSupported, scanForm, fillField, fillFields, getMetadata).
 * Connections: Implements FormAdapter; uses domScanner and autofillEngine; registered in adapterRegistry.ts.
 * Assumptions/risks: Oracle JET popup listboxes render asynchronously; click/input simulation assumes JET DOM structure.
 */
import { FormAdapter } from '../FormAdapter';
import { DetectedField, FillResult, WebsiteMetadata } from '../../types/messaging';
import { domScanner } from '../../content/domScanner';
import { autofillEngine } from '../../content/autofillEngine';

export class OracleCloudAdapter implements FormAdapter {
  readonly name = 'Oracle Cloud HCM';

  isSupported(url: string, doc: Document): boolean {
    return (
      url.includes('oraclecloud.com') ||
      url.includes('oracle.com') ||
      !!doc.querySelector('oj-form-layout, [class*="oj-form"], [class*="oj-text-field"], [class*="oj-select"]')
    );
  }

  async scanForm(): Promise<DetectedField[]> {
    const fields = domScanner.scan();

    for (const f of fields) {
      const nameLower = (f.name || '').toLowerCase();
      const labelLower = (f.label || '').toLowerCase();
      const ariaLower = (f.ariaLabel || '').toLowerCase();

      // Country detection
      if (
        labelLower === 'country' ||
        labelLower === 'country *' ||
        ariaLower.includes('country') ||
        nameLower.includes('country')
      ) {
        f.canonicalField = 'COUNTRY';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      }
      // Minimum Pay / Desired Compensation
      else if (
        labelLower.includes('minimum pay') ||
        labelLower.includes('desired pay') ||
        labelLower.includes('pay wage') ||
        nameLower.includes('minimumpay') ||
        ariaLower.includes('minimum pay')
      ) {
        f.canonicalField = 'EXPECTED_CTC';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      }
      // Currency Code
      else if (
        labelLower.includes('currency') ||
        nameLower.includes('currency') ||
        ariaLower.includes('currency')
      ) {
        // Match as generic currency or preferences
        f.canonicalField = undefined;
        f.confidence = 0.95;
      }
      // Willing to relocate
      else if (
        labelLower.includes('willing to relocate') ||
        labelLower.includes('relocation') ||
        nameLower.includes('relocate')
      ) {
        f.canonicalField = 'RELOCATION';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      }
      // Standard personal fields
      else if (labelLower.includes('first name') || nameLower.includes('firstname')) {
        f.canonicalField = 'FIRST_NAME';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (labelLower.includes('last name') || nameLower.includes('lastname')) {
        f.canonicalField = 'LAST_NAME';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (labelLower.includes('email') || nameLower.includes('email')) {
        f.canonicalField = 'EMAIL';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (labelLower.includes('phone') || nameLower.includes('phone')) {
        f.canonicalField = 'PHONE';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (labelLower.includes('city') || nameLower.includes('city')) {
        f.canonicalField = 'CITY';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      } else if (labelLower.includes('postal') || labelLower.includes('zip') || nameLower.includes('postal')) {
        f.canonicalField = 'ZIP_CODE';
        f.confidence = 1.0;
        f.status = 'MATCHED';
      }
    }

    // Scan Oracle JET combobox / select components that might be buttons or custom elements
    const ojSelects = Array.from(
      document.querySelectorAll<HTMLElement>(
        'oj-select-single, oj-combobox-one, [class*="oj-select-choice"], [class*="oj-combobox"]'
      )
    );

    for (const oj of ojSelects) {
      const innerInput = oj.querySelector<HTMLElement>('input, [role="combobox"]');
      const targetEl = innerInput || oj;
      const alreadyRegistered = fields.some((f) => domScanner.getElement(f.id) === targetEl);
      if (alreadyRegistered) continue;

      const parentContainer = oj.closest('.oj-text-field-container, .oj-form-layout, div') || oj;
      const labelEl = parentContainer.querySelector('label, [class*="oj-label"]');
      const labelText = (labelEl?.textContent || oj.getAttribute('aria-label') || '').trim();
      const labelLower = labelText.toLowerCase();

      let canon: any = undefined;
      if (labelLower.includes('country')) canon = 'COUNTRY';
      else if (labelLower.includes('state') || labelLower.includes('province')) canon = 'STATE';

      const fieldId = domScanner.registerElement(targetEl);
      fields.push({
        id: fieldId,
        tagName: targetEl.tagName.toUpperCase(),
        fieldType: 'select',
        label: labelText || 'Select Option',
        required: labelText.includes('*'),
        confidence: canon ? 1.0 : 0.9,
        status: 'MATCHED',
        canonicalField: canon,
      });
    }

    // Scan Work Preferences toggle options (Travel Domestically, Travel Internationally, Willing to Relocate)
    const preferenceSections = Array.from(
      document.querySelectorAll<HTMLElement>('.oj-radioset, [role="radiogroup"], fieldset')
    );
    for (const sec of preferenceSections) {
      const legend = sec.querySelector('legend, label, [class*="oj-label"]')?.textContent?.trim() || '';
      const legendLower = legend.toLowerCase();
      if (
        legendLower.includes('travel') ||
        legendLower.includes('relocate') ||
        legendLower.includes('domestic') ||
        legendLower.includes('international')
      ) {
        const buttons = Array.from(sec.querySelectorAll<HTMLElement>('input[type="radio"], [role="radio"], button'));
        if (buttons.length > 0) {
          const firstBtn = buttons[0];
          const already = fields.some((f) => domScanner.getElement(f.id) === firstBtn);
          if (!already) {
            const fieldId = domScanner.registerElement(firstBtn);
            fields.push({
              id: fieldId,
              tagName: 'BUTTON',
              fieldType: 'radio',
              label: legend,
              required: legend.includes('*'),
              confidence: 0.95,
              status: 'MATCHED',
              canonicalField: legendLower.includes('relocate') ? 'RELOCATION' : undefined,
              options: [
                { label: 'No', value: 'No' },
                { label: 'Yes', value: 'Yes' },
              ],
            });
          }
        }
      }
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

    const normVal = String(value).trim();
    const isPayOrSalary = (el.getAttribute('id') || '').toLowerCase().includes('pay') ||
      (el.getAttribute('name') || '').toLowerCase().includes('pay');

    // If filling pay/salary, ensure only clean whole numbers are inserted
    if (isPayOrSalary) {
      const numericVal = normVal.replace(/[^\d.]/g, '');
      const wholeNumber = numericVal ? Math.round(parseFloat(numericVal)).toString() : '';
      if (wholeNumber) {
        return autofillEngine.fillField(fieldId, wholeNumber);
      }
    }

    // Check if element is inside or is an Oracle JET select/combobox
    const ojContainer = el.closest('oj-select-single, oj-combobox-one, [class*="oj-select"]') || el;
    const isOjSelect = ojContainer.tagName.toUpperCase().startsWith('OJ-') || ojContainer.className.includes('oj-select');

    if (isOjSelect) {
      try {
        // 1. Focus and click to trigger JET popup
        el.focus();
        el.click();
        await new Promise((r) => setTimeout(r, 200));

        // 2. Look for Oracle JET dropdown popup container
        const popup = document.querySelector<HTMLElement>(
          '.oj-listbox-drop, oj-list-view, [role="listbox"], [class*="oj-popup"]'
        );

        if (popup) {
          // If search filter exists inside dropdown, type search query
          const searchInput = popup.querySelector<HTMLInputElement>('input, [class*="oj-listbox-search"]');
          if (searchInput) {
            searchInput.focus();
            const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
            if (descriptor?.set) {
              descriptor.set.call(searchInput, normVal);
            } else {
              searchInput.value = normVal;
            }
            searchInput.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
            await new Promise((r) => setTimeout(r, 200));
          }

          // 3. Find matching option in popup
          const options = Array.from(
            popup.querySelectorAll<HTMLElement>('[role="option"], li, .oj-listbox-result')
          );
          const targetOpt = options.find((opt) => {
            const text = (opt.textContent || '').toLowerCase().trim();
            return text === normVal.toLowerCase() || text.includes(normVal.toLowerCase());
          });

          if (targetOpt) {
            targetOpt.click();
            return { fieldId, success: true, message: 'Oracle JET option selected' };
          }
        }
      } catch (err) {
        console.warn('[happlied Oracle] JET select interaction warning:', err);
      }
    }

    // Handle radio/pill selection (e.g. Yes/No toggles)
    const radioContainer = el.closest('.oj-radioset, [role="radiogroup"], fieldset');
    if (radioContainer) {
      const targetRadio = Array.from(
        radioContainer.querySelectorAll<HTMLElement>('input[type="radio"], [role="radio"], button, label')
      ).find((r) => (r.textContent || (r as HTMLInputElement).value || '').trim().toLowerCase() === normVal.toLowerCase());

      if (targetRadio) {
        targetRadio.click();
        return { fieldId, success: true, message: 'Oracle preference toggled' };
      }
    }

    return autofillEngine.fillField(fieldId, normVal);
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

  getMetadata(): WebsiteMetadata {
    return {
      url: window.location.href,
      hostname: window.location.hostname,
      adapterName: this.name,
      title: document.title,
    };
  }
}
