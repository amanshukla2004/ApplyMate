import { describe, it, expect } from 'vitest';
import {
  GLOBAL_COUNTRIES,
  getCountryByCode,
  getCountryByName,
  findDialCodeForCountry,
} from '../src/data/countries';
import {
  getSubdivisionsForCountry,
  findMatchingSubdivision,
} from '../src/data/subdivisions';
import { domScanner } from '../src/content/domScanner';
import { autofillEngine } from '../src/content/autofillEngine';

describe('Global Release Reference Data Suite', () => {
  it('contains comprehensive global countries with ISO codes and E.164 dial codes', () => {
    expect(GLOBAL_COUNTRIES.length).toBeGreaterThan(70);

    const us = getCountryByCode('US');
    expect(us).toBeDefined();
    expect(us?.dialCode).toBe('+1');
    expect(us?.name).toBe('United States');

    const inCountry = getCountryByCode('IN');
    expect(inCountry).toBeDefined();
    expect(inCountry?.dialCode).toBe('+91');
    expect(inCountry?.name).toBe('India');

    const uk = getCountryByCode('GB');
    expect(uk).toBeDefined();
    expect(uk?.dialCode).toBe('+44');

    const de = getCountryByCode('DE');
    expect(de).toBeDefined();
    expect(de?.dialCode).toBe('+49');

    const ca = getCountryByCode('CA');
    expect(ca).toBeDefined();
    expect(ca?.dialCode).toBe('+1');
  });

  it('correctly resolves country by name or common alias', () => {
    expect(getCountryByName('United States')?.code).toBe('US');
    expect(getCountryByName('US')?.name).toBe('United States');
    expect(getCountryByName('Germany')?.dialCode).toBe('+49');
    expect(getCountryByName('Canada')?.code).toBe('CA');
    expect(getCountryByName('India')?.dialCode).toBe('+91');
  });

  it('correctly maps dial codes from country names', () => {
    expect(findDialCodeForCountry('United States')).toBe('+1');
    expect(findDialCodeForCountry('India')).toBe('+91');
    expect(findDialCodeForCountry('United Kingdom')).toBe('+44');
    expect(findDialCodeForCountry('Germany')).toBe('+49');
  });

  it('retrieves accurate subdivisions for global hiring regions', () => {
    // US 50 states + DC + PR
    const usStates = getSubdivisionsForCountry('United States');
    expect(usStates.length).toBe(52);
    expect(usStates.some((s) => s.name === 'California' && s.code === 'CA')).toBe(true);
    expect(usStates.some((s) => s.name === 'New York' && s.code === 'NY')).toBe(true);

    // Canada
    const caProvinces = getSubdivisionsForCountry('Canada');
    expect(caProvinces.length).toBe(13);
    expect(caProvinces.some((p) => p.name === 'Ontario' && p.code === 'ON')).toBe(true);

    // India
    const inStates = getSubdivisionsForCountry('India');
    expect(inStates.length).toBe(32);
    expect(inStates.some((s) => s.name === 'Karnataka' && s.code === 'KA')).toBe(true);
    expect(inStates.some((s) => s.name === 'Uttar Pradesh' && s.code === 'UP')).toBe(true);

    // Australia
    const auStates = getSubdivisionsForCountry('Australia');
    expect(auStates.length).toBe(8);
    expect(auStates.some((s) => s.code === 'NSW')).toBe(true);
  });

  it('finds subdivisions by either name or abbreviation code', () => {
    const calMatch = findMatchingSubdivision('US', 'CA');
    expect(calMatch?.name).toBe('California');

    const nyMatch = findMatchingSubdivision('US', 'New York');
    expect(nyMatch?.code).toBe('NY');

    const ontMatch = findMatchingSubdivision('CA', 'ON');
    expect(ontMatch?.name).toBe('Ontario');

    const karMatch = findMatchingSubdivision('IN', 'KA');
    expect(karMatch?.name).toBe('Karnataka');
  });
});

describe('Global International Autofill Integration Suite', () => {
  it('autofills US dial code into international phone dropdown', async () => {
    document.body.innerHTML = `
      <form id="global-phone-app">
        <label for="country_code">Country Dial Code</label>
        <select id="country_code" name="phoneCountryCode">
          <option value="">Select country</option>
          <option value="+1">United States (+1)</option>
          <option value="+44">United Kingdom (+44)</option>
          <option value="+49">Germany (+49)</option>
          <option value="+91">India (+91)</option>
        </select>
        <input id="phone_num" name="phone" type="tel" />
      </form>
    `;

    const detected = domScanner.scan();
    const selectField = detected.find((f) => f.elementId === 'country_code')!;
    expect(selectField).toBeDefined();

    const selectEl = document.getElementById('country_code') as HTMLSelectElement;

    // Autofill with US dial code
    const res = await autofillEngine.fillField(selectField.id, '+1');
    expect(res.success).toBe(true);
    expect(selectEl.value).toBe('+1');
  });

  it('autofills UK dial code into international phone dropdown', async () => {
    document.body.innerHTML = `
      <form id="uk-phone-app">
        <select id="country_code" name="phoneCountry">
          <option value="">Select country</option>
          <option value="+1">United States (+1)</option>
          <option value="+44">United Kingdom (+44)</option>
        </select>
      </form>
    `;

    const detected = domScanner.scan();
    const selectField = detected.find((f) => f.elementId === 'country_code')!;
    const selectEl = document.getElementById('country_code') as HTMLSelectElement;

    await autofillEngine.fillField(selectField.id, '+44');
    expect(selectEl.value).toBe('+44');
  });

  it('autofills dynamic country and state dropdowns matching ISO abbreviations', async () => {
    document.body.innerHTML = `
      <form id="address-app">
        <label for="country_sel">Country</label>
        <select id="country_sel" name="country">
          <option value="">Select</option>
          <option value="US">United States</option>
          <option value="CA">Canada</option>
          <option value="IN">India</option>
        </select>

        <label for="state_sel">State</label>
        <select id="state_sel" name="state">
          <option value="">Select</option>
          <option value="CA">California</option>
          <option value="NY">New York</option>
          <option value="TX">Texas</option>
        </select>
      </form>
    `;

    const detected = domScanner.scan();
    const countryField = detected.find((f) => f.elementId === 'country_sel')!;
    const stateField = detected.find((f) => f.elementId === 'state_sel')!;

    const countryEl = document.getElementById('country_sel') as HTMLSelectElement;
    const stateEl = document.getElementById('state_sel') as HTMLSelectElement;

    await autofillEngine.fillField(countryField.id, 'United States');
    expect(countryEl.value).toBe('US');

    await autofillEngine.fillField(stateField.id, 'California');
    expect(stateEl.value).toBe('CA');
  });
});
