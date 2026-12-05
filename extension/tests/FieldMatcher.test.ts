import { describe, it, expect } from 'vitest';
import { FieldMatcher } from '../src/content/fieldMatcher';

describe('FieldMatcher', () => {
  it('correctly matches First Name attributes', () => {
    const res = FieldMatcher.match('first_name', 'candidate_first_name', 'First Name', 'Enter your given name');
    expect(res.canonicalField).toBe('FIRST_NAME');
    expect(res.confidence).toBeGreaterThanOrEqual(0.8);
  });

  it('correctly matches Last Name attributes', () => {
    const res = FieldMatcher.match('lastName', 'surname', 'Last Name');
    expect(res.canonicalField).toBe('LAST_NAME');
    expect(res.confidence).toBeGreaterThanOrEqual(0.8);
  });

  it('correctly matches Email with autocomplete', () => {
    const res = FieldMatcher.match('user_email', 'email', 'Work Email', '', 'email');
    expect(res.canonicalField).toBe('EMAIL');
    expect(res.confidence).toBeGreaterThanOrEqual(0.9);
  });

  it('correctly matches Phone Number', () => {
    const res = FieldMatcher.match('mobile', 'phone_number', 'Cell Phone / Mobile', '+1 (555) 000-0000');
    expect(res.canonicalField).toBe('PHONE');
    expect(res.confidence).toBeGreaterThanOrEqual(0.8);
  });

  it('correctly matches LinkedIn URL', () => {
    const res = FieldMatcher.match('urls[LinkedIn]', 'linkedin_profile', 'LinkedIn URL');
    expect(res.canonicalField).toBe('LINKEDIN_URL');
    expect(res.confidence).toBeGreaterThanOrEqual(0.85);
  });

  it('correctly matches Resume upload input', () => {
    const res = FieldMatcher.match('resume', 'attach_resume', 'Upload Resume / CV');
    expect(res.canonicalField).toBe('RESUME');
    expect(res.confidence).toBeGreaterThanOrEqual(0.85);
  });

  it('correctly matches University NOC question to UNIVERSITY_NOC and NOT COLLEGE', () => {
    const res = FieldMatcher.match('', '', 'Are your university will be able to provide an "No Objection Certificate" *');
    expect(res.canonicalField).toBe('UNIVERSITY_NOC');
    expect(res.canonicalField).not.toBe('COLLEGE');
    expect(res.confidence).toBeGreaterThanOrEqual(0.8);
  });

  it('matches College when specifically asking for institution name', () => {
    const res = FieldMatcher.match('school', 'college', 'College / University');
    expect(res.canonicalField).toBe('COLLEGE');
    expect(res.confidence).toBeGreaterThanOrEqual(0.8);
  });

  it('returns low confidence for unknown custom question', () => {
    const res = FieldMatcher.match('custom_prompt_xyz', 'q99', 'What is your favorite book?');
    expect(res.confidence).toBeLessThan(0.6);
  });

  it('never matches long narrative essay questions containing "website" to PORTFOLIO_URL', () => {
    const res = FieldMatcher.match(
      '',
      '',
      'Tell us about a product or an app or a website that you built or participated in building as a side project or as a part of an internship? What was the problem that you were solving? What was the result/ impact. Please ensure you share the numerical impact? *'
    );
    expect(res.canonicalField).not.toBe('PORTFOLIO_URL');
  });

  it('correctly matches social fields LinkedIn and Facebook despite casing or spacing variants', () => {
    const r1 = FieldMatcher.match('', '', 'LinkedIn');
    expect(r1.canonicalField).toBe('LINKEDIN_URL');
    expect(r1.confidence).toBeGreaterThanOrEqual(0.85);

    const r2 = FieldMatcher.match('', '', 'Linked In S');
    expect(r2.canonicalField).toBe('LINKEDIN_URL');
    expect(r2.confidence).toBeGreaterThanOrEqual(0.85);

    const r3 = FieldMatcher.match('', '', 'Facebook S');
    expect(r3.canonicalField).toBe('FACEBOOK_URL');
    expect(r3.confidence).toBeGreaterThanOrEqual(0.85);
  });

  it('correctly matches Resume Drive Link and Google Drive URL', () => {
    const r1 = FieldMatcher.match('resume_link', 'resume_url', 'Resume Link');
    expect(r1.canonicalField).toBe('RESUME_URL');
    expect(r1.confidence).toBeGreaterThanOrEqual(0.85);

    const r2 = FieldMatcher.match('', '', 'Google Drive link to resume *');
    expect(r2.canonicalField).toBe('RESUME_URL');
    expect(r2.confidence).toBeGreaterThanOrEqual(0.85);
  });

  it('correctly distinguishes Address Line 1, Address Line 2, and Address Line 3', () => {
    const a1 = FieldMatcher.match('', '', 'Address Line 1 - Local');
    expect(a1.canonicalField).toBe('ADDRESS');

    const a2 = FieldMatcher.match('', '', 'Address Line 2 - Local');
    expect(a2.canonicalField).toBe('ADDRESS_LINE_2');
    expect(a2.canonicalField).not.toBe('ADDRESS');

    const a3 = FieldMatcher.match('', '', 'Address Line 3 - Local');
    expect(a3.canonicalField).toBe('ADDRESS_LINE_3');
    expect(a3.canonicalField).not.toBe('ADDRESS');
    expect(a3.canonicalField).not.toBe('ADDRESS_LINE_2');
  });

  it('never matches company name attributes to FULL_NAME', () => {
    const res = FieldMatcher.match('companyName', 'company', 'Company *');
    expect(res.canonicalField).toBe('COMPANY_NAME');
    expect(res.canonicalField).not.toBe('FULL_NAME');
    expect(res.canonicalField).not.toBe('FIRST_NAME');
    expect(res.canonicalField).not.toBe('LAST_NAME');
  });

  it('correctly matches Minimum Pay to EXPECTED_CTC and never to ROLE_DESCRIPTION', () => {
    const res = FieldMatcher.match('minPay', 'minimum_pay', 'Minimum Pay');
    expect(res.canonicalField).toBe('EXPECTED_CTC');
    expect(res.canonicalField).not.toBe('ROLE_DESCRIPTION');
    expect(res.confidence).toBeGreaterThanOrEqual(0.8);
  });

  it('never matches compensation or salary fields to ROLE_DESCRIPTION or COVER_LETTER', () => {
    const res1 = FieldMatcher.match('salary', 'desired_salary', 'Desired Salary');
    expect(res1.canonicalField).not.toBe('ROLE_DESCRIPTION');
    expect(res1.canonicalField).not.toBe('COVER_LETTER');

    const res2 = FieldMatcher.match('payRate', 'pay_wage', 'Pay Wage');
    expect(res2.canonicalField).not.toBe('ROLE_DESCRIPTION');
    expect(res2.canonicalField).not.toBe('COVER_LETTER');
  });

  it('correctly matches 10th and 12th grade percentage fields without falling back to generic CGPA', () => {
    const r10 = FieldMatcher.match('', '', '10th Grade Percentage');
    expect(r10.canonicalField).toBe('CLASS_10_PERCENTAGE');
    expect(r10.canonicalField).not.toBe('CGPA');

    const r12 = FieldMatcher.match('', '', '12th Grade Percentage');
    expect(r12.canonicalField).toBe('CLASS_12_PERCENTAGE');
    expect(r12.canonicalField).not.toBe('CGPA');

    const cgpa = FieldMatcher.match('', '', 'CGPA / Percentage');
    expect(cgpa.canonicalField).toBe('CGPA');
  });

  it('does not match unrelated placeholder/aria-label substrings via 1-3 char aliases (F-16)', () => {
    const res = FieldMatcher.match(
      'custom_q',
      'custom_q',
      'Additional Comments',
      'Max 500 chars',
      undefined,
      'Provide context'
    );
    expect(res.confidence).toBeLessThan(0.6);
    expect(res.canonicalField).toBeUndefined();
  });
});
