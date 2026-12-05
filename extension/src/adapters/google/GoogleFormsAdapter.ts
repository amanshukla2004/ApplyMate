/*
 * Purpose: Specialized FormAdapter for Google Forms (docs.google.com/forms), handling .Qr7Oae question cards, custom ARIA radio/checkbox groups, and multi-select word-boundary clicking.
 * Main exports/functions: GoogleFormsAdapter class (isSupported, scanForm, fillField, fillFields, getMetadata).
 * Connections: Implements FormAdapter; uses domScanner, FieldMatcher, LabelExtractor, and autofillEngine; registered in adapterRegistry.ts.
 * Assumptions/risks: Relies on Google Forms obfuscated class names (.Qr7Oae, .M7eMe, .geS5n) and ARIA roles; cross-origin embeds require all_frames: true.
 */
import { FormAdapter } from '../FormAdapter';
import { DetectedField, FillResult, WebsiteMetadata } from '../../types/messaging';
import { domScanner } from '../../content/domScanner';
import { FieldMatcher } from '../../content/fieldMatcher';

export class GoogleFormsAdapter implements FormAdapter {
  readonly name = 'Google Forms';

  isSupported(url: string, doc: Document): boolean {
    return (
      url.includes('docs.google.com/forms') ||
      url.includes('/forms/d/e/') ||
      url.includes('/forms/u/') ||
      url.includes('forms.gle') ||
      (url.includes('google.com') &&
        !!doc.querySelector('.freebirdFormviewerViewFormCard, [role="listitem"] .M7eMe, .geS5n, form[action*="forms/d/e"]'))
    );
  }

  async scanForm(): Promise<DetectedField[]> {
    const fields = domScanner.scan();

    // Refine Google Forms fields
    for (const f of fields) {
      const el = domScanner.getElement(f.id);
      if (!el) continue;

      let questionTitle = '';

      // In Google Forms, label comes from question container header
      const formItem = el.closest(
        '[role="listitem"], .Qr7Oae, .geS5n, [data-item-id], .freebirdFormviewerViewNumberedItemContainer, .freebirdFormviewerViewItemsItemItem'
      );
      if (formItem) {
        const titleEl = formItem.querySelector(
          '[role="heading"], .M7eMe, .FwR7Pc, .HoGqGc, .freebirdFormviewerViewItemsItemItemTitle, [aria-level="3"]'
        );
        if (titleEl && titleEl.textContent) {
          questionTitle = titleEl.textContent.trim();
        }
      }

      // Fallback 1: check aria-labelledby
      if (!questionTitle) {
        const ariaLabelledBy = el.getAttribute('aria-labelledby');
        if (ariaLabelledBy) {
          const ids = ariaLabelledBy.split(/\s+/).filter(Boolean);
          const parts = ids
            .map((id) => document.getElementById(id)?.textContent?.trim())
            .filter(Boolean);
          if (parts.length > 0) {
            questionTitle = parts.join(' ');
          }
        }
      }

      // Fallback 2: check aria-label
      if (!questionTitle) {
        questionTitle = el.getAttribute('aria-label') || '';
      }

      if (questionTitle) {
        if (questionTitle.includes('*') || formItem?.querySelector('.v3Duub') !== null) {
          f.required = true;
        }
        // Strip asterisks and whitespace
        f.label = questionTitle.replace(/\*/g, '').replace(/[\n\r\t]+/g, ' ').trim();

        const match = FieldMatcher.match(
          f.name || '',
          f.elementId || '',
          f.label,
          f.placeholder || '',
          f.autocomplete || '',
          f.ariaLabel || ''
        );

        if (match.canonicalField) {
          f.canonicalField = match.canonicalField;
          f.confidence = Math.round(match.confidence * 100) / 100;
          f.status = match.confidence >= 0.75 ? 'MATCHED' : 'NEEDS_REVIEW';
        } else {
          f.canonicalField = undefined;
          f.confidence = 0;
          f.status = 'UNMATCHED';
        }
      }
    }

    // Scan Google Forms custom radio & checkbox question cards
    const questionCards = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[role="listitem"], .Qr7Oae, .geS5n, .freebirdFormviewerViewNumberedItemContainer'
      )
    );
    const seenOptionNodes = new Set<HTMLElement>();

    for (const card of questionCards) {
      const radioOptions = Array.from(card.querySelectorAll<HTMLElement>('[role="radio"]'));
      const checkboxOptions = Array.from(card.querySelectorAll<HTMLElement>('[role="checkbox"]'));

      if (radioOptions.length === 0 && checkboxOptions.length === 0) continue;

      const isRadio = radioOptions.length > 0;
      const optionElements = isRadio ? radioOptions : checkboxOptions;

      // Avoid duplicating nested wrappers (e.g. .geS5n inside [role="listitem"])
      if (seenOptionNodes.has(optionElements[0])) continue;
      for (const opt of optionElements) {
        seenOptionNodes.add(opt);
      }

      const titleEl = card.querySelector(
        '[role="heading"], .M7eMe, .FwR7Pc, .HoGqGc, .freebirdFormviewerViewItemsItemItemTitle, [aria-level="3"]'
      );
      const rawTitle = titleEl?.textContent?.trim() || '';
      const cleanTitle = rawTitle.replace(/\*/g, '').replace(/[\n\r\t]+/g, ' ').trim() || `Choice Question #${fields.length + 1}`;
      const isRequired = rawTitle.includes('*') || card.querySelector('.v3Duub') !== null;

      const optionsList = optionElements.map((opt) => {
        const label =
          opt.getAttribute('aria-label') ||
          opt.getAttribute('data-value') ||
          opt.closest('.docssharedWizToggleLabeledContainer')?.querySelector('.aDTYNe, .docssharedWizToggleLabeledContent')?.textContent?.trim() ||
          opt.textContent?.trim() ||
          'Option';
        return {
          label: label.trim(),
          value: label.trim(),
        };
      });

      const fieldId = domScanner.registerElement(card);
      const match = FieldMatcher.match('', '', cleanTitle, '', '', '');

      fields.push({
        id: fieldId,
        tagName: 'DIV',
        fieldType: isRadio ? 'radio' : 'checkbox',
        label: cleanTitle,
        required: isRequired,
        options: optionsList,
        canonicalField: match.canonicalField,
        confidence: match.canonicalField ? Math.round(match.confidence * 100) / 100 : 0.8,
        status: match.canonicalField && match.confidence >= 0.75 ? 'MATCHED' : 'NEEDS_REVIEW',
      });
    }

    return fields;
  }

  async fillField(fieldId: string, value: string): Promise<FillResult> {
    const el = domScanner.getElement(fieldId);
    if (!el) {
      return {
        fieldId,
        success: false,
        message: 'Google Forms input not found in DOM',
        errorCode: 'ELEMENT_NOT_FOUND',
      };
    }

    try {
      // Check if element is a question container containing radio or checkbox
      const radioOptions = Array.from(el.querySelectorAll<HTMLElement>('[role="radio"]'));
      const checkboxOptions = Array.from(el.querySelectorAll<HTMLElement>('[role="checkbox"]'));

      const getOptLabel = (opt: HTMLElement): string =>
        (
          opt.getAttribute('aria-label') ||
          opt.getAttribute('data-value') ||
          opt.closest('.docssharedWizToggleLabeledContainer')?.querySelector('.aDTYNe, .docssharedWizToggleLabeledContent')?.textContent ||
          opt.textContent ||
          ''
        )
          .toLowerCase()
          .trim();

      if (radioOptions.length > 0) {
        const targetVal = value.toLowerCase().trim();
        let matched = radioOptions.find((opt) => getOptLabel(opt) === targetVal);
        if (!matched && targetVal.length >= 2) {
          matched = radioOptions.find((opt) => {
            const lbl = getOptLabel(opt);
            return lbl.includes(targetVal) || (lbl.length >= 2 && targetVal.includes(lbl));
          });
        }
        if (matched) {
          if (matched.getAttribute('aria-checked') !== 'true') {
            matched.click();
          }
          matched.dispatchEvent(new Event('change', { bubbles: true }));
          matched.dispatchEvent(new Event('input', { bubbles: true }));
          return {
            fieldId,
            success: true,
            message: `Selected choice: ${value}`,
          };
        }
      } else if (checkboxOptions.length > 0) {
        const fullTarget = value.toLowerCase().trim();
        const exactFullMatch = checkboxOptions.find((opt) => getOptLabel(opt) === fullTarget);
        const targets = exactFullMatch
          ? [fullTarget]
          : value
              .split(/[,\n]+/)
              .map((s) => s.toLowerCase().trim())
              .filter(Boolean);
        const clickedLabels: string[] = [];

        for (const t of targets) {
          let matched = checkboxOptions.find((opt) => getOptLabel(opt) === t);
          if (!matched && t.length >= 2) {
            const escaped = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const boundaryRegex = new RegExp(`(?:^|[^a-z0-9+#.])${escaped}(?:$|[^a-z0-9+#.])`, 'i');
            matched = checkboxOptions.find((opt) => boundaryRegex.test(getOptLabel(opt)));
          }
          if (matched) {
            if (matched.getAttribute('aria-checked') !== 'true') {
              matched.click();
            }
            matched.dispatchEvent(new Event('change', { bubbles: true }));
            matched.dispatchEvent(new Event('input', { bubbles: true }));
            clickedLabels.push(getOptLabel(matched));
          }
        }

        if (clickedLabels.length > 0) {
          return {
            fieldId,
            success: true,
            message: `Selected choices: ${clickedLabels.join(', ')}`,
          };
        }
      }

      // If el is a container DIV, locate the nested input or textarea
      let targetInput: HTMLInputElement | HTMLTextAreaElement | null = null;
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
        targetInput = el as HTMLInputElement | HTMLTextAreaElement;
      } else {
        targetInput = el.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea');
      }

      if (!targetInput) {
        return {
          fieldId,
          success: false,
          message: 'No interactive input element found inside container',
          errorCode: 'INPUT_NOT_FOUND',
        };
      }

      targetInput.focus();

      // Native prototype setter on proper element
      const proto = targetInput.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
      if (descriptor && descriptor.set) {
        descriptor.set.call(targetInput, value);
      } else {
        targetInput.value = value;
      }

      // Google Forms reactive listeners
      try {
        targetInput.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true, inputType: 'insertText', data: value }));
      } catch {
        // Fallback if InputEvent constructor not supported
      }
      targetInput.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
      targetInput.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
      targetInput.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: ' ' }));
      targetInput.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, cancelable: true, key: ' ' }));
      targetInput.dispatchEvent(new Event('blur', { bubbles: true, cancelable: true }));

      // Visual highlight with brand sage #AEAC78
      const origBorder = targetInput.style.border;
      targetInput.style.border = '2px solid #AEAC78';
      setTimeout(() => {
        targetInput.style.border = origBorder;
      }, 1500);

      return {
        fieldId,
        success: true,
        message: 'Successfully filled Google Forms field',
      };
    } catch (err) {
      return {
        fieldId,
        success: false,
        message: (err as Error).message,
        errorCode: 'GOOGLE_FORM_FILL_ERROR',
      };
    }
  }

  async fillFields(values: Record<string, string>): Promise<FillResult[]> {
    const results: FillResult[] = [];
    for (const [id, val] of Object.entries(values)) {
      results.push(await this.fillField(id, val));
    }
    return results;
  }

  getMetadata(): WebsiteMetadata {
    return {
      url: window.location.href,
      hostname: 'docs.google.com',
      adapterName: this.name,
      title: document.title || 'Google Form',
    };
  }
}
