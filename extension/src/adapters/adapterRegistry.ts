/*
 * Purpose: Priority-ordered registry that selects the matching FormAdapter for the current URL and DOM, falling back to GenericAdapter.
 * Main exports/functions: AdapterRegistry class and singleton `adapterRegistry` (getActiveAdapter).
 * Connections: Imports FormAdapter and all 9 adapter classes (GoogleForms, Greenhouse, Lever, Workday, OracleCloud, LinkedIn, Ashby, ZohoRecruit, Generic); imported by content.ts and Adapters.test.ts.
 * Assumptions/risks: First matching adapter wins; URL/DOM heuristics must not falsely match unrelated sites.
 */
import { FormAdapter } from './FormAdapter';
import { GenericAdapter } from './generic/GenericAdapter';
import { GreenhouseAdapter } from './greenhouse/GreenhouseAdapter';
import { LeverAdapter } from './lever/LeverAdapter';
import { WorkdayAdapter } from './workday/WorkdayAdapter';
import { LinkedInAdapter } from './linkedin/LinkedInAdapter';
import { GoogleFormsAdapter } from './google/GoogleFormsAdapter';
import { AshbyAdapter } from './ashby/AshbyAdapter';
import { ZohoRecruitAdapter } from './zohorecruit/ZohoRecruitAdapter';
import { OracleCloudAdapter } from './oracle/OracleCloudAdapter';

export class AdapterRegistry {
  private adapters: FormAdapter[] = [
    new GoogleFormsAdapter(),
    new GreenhouseAdapter(),
    new LeverAdapter(),
    new AshbyAdapter(),
    new ZohoRecruitAdapter(),
    new WorkdayAdapter(),
    new OracleCloudAdapter(),
    new LinkedInAdapter(),
  ];

  private fallback = new GenericAdapter();

  getActiveAdapter(url: string = window.location.href, doc: Document = document): FormAdapter {
    for (const adapter of this.adapters) {
      if (adapter.isSupported(url, doc)) {
        return adapter;
      }
    }
    return this.fallback;
  }
}

export const adapterRegistry = new AdapterRegistry();
