/**
 * Who owns and runs the public website (GIGW 3.0: owner identity, contact, policies, last updated).
 *
 * TO BE SUPPLIED BY THE CLIENT before launch. A value left null is simply not shown on the page
 * (see MISSING for the launch checklist). The State Emblem and any department logo are used only with the
 * department's written permission: put the official artwork in /public/brand/ and set the paths here.
 */
export interface SiteOwner {
  /** e.g. "Rural Development and Panchayat Raj Department, Government of Karnataka". */
  department: string | null;
  departmentKn: string | null;
  /** Organisation that runs the programme day to day, e.g. CDD Society. */
  programmeBy: string | null;
  /** /brand/emblem.svg and /brand/department.svg, once supplied with permission. */
  emblemSrc: string | null;
  logoSrc: string | null;
  contact: { officer: string | null; designation: string | null; email: string | null; phone: string | null; address: string | null };
  /** Web Information Manager (GIGW): the officer answerable for the website's content. */
  webInformationManager: { name: string | null; email: string | null };
  developedBy: string | null;
  hostedOn: string;
  domain: string | null;
}

export const SITE: SiteOwner = {
  department: null,
  departmentKn: null,
  programmeBy: null,
  emblemSrc: null,
  logoSrc: null,
  contact: { officer: null, designation: null, email: null, phone: null, address: null },
  webInformationManager: { name: null, email: null },
  developedBy: null,
  hostedOn: "India-region cloud (data stays in India)",
  domain: null,
};

/** Values the client has not supplied yet; listed for the launch checklist, never shown on the page. */
export const MISSING = [
  !SITE.department && "owning department",
  !SITE.emblemSrc && "State emblem (with permission)",
  !SITE.logoSrc && "department logo (with permission)",
  !SITE.contact.email && "contact details",
  !SITE.webInformationManager.email && "Web Information Manager",
].filter(Boolean) as string[];

/** Set at build time (vite.config.ts). */
export const LAST_UPDATED: string = import.meta.env.VITE_BUILD_DATE ?? new Date().toISOString().slice(0, 10);
