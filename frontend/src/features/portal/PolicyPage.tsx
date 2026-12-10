import type { ReactNode } from "react";
import { Link, useParams } from "react-router";
import { SITE, LAST_UPDATED } from "./site";

/**
 * Website policies and help pages required by GIGW 3.0. Wording follows the usual government-website
 * pattern, adapted to what this app actually does. Owner details come from site.ts; anything not yet
 * supplied falls back to neutral wording.
 */

const Owner = () => <>{SITE.department ?? "the owning department"}</>;
const Email = () => (SITE.webInformationManager.email ? <a href={`mailto:${SITE.webInformationManager.email}`}>{SITE.webInformationManager.email}</a> : <Link to="/policies/contact">contact page</Link>);

const PAGES: Record<string, { title: string; body: ReactNode }> = {
  copyright: {
    title: "Copyright policy",
    body: <>
      <p>Material on this website may be reproduced free of charge after taking proper permission by writing to the Web Information Manager (<Email />). The material must be reproduced accurately and not used in a derogatory manner or in a misleading context. Where it is published or issued to others, the source must be prominently acknowledged.</p>
      <p>This permission does not extend to material identified as the copyright of a third party. The reference pictures are taken from the DEWATS operation and maintenance manual; permission to reproduce them must be obtained from the manual's copyright holder.</p>
    </>,
  },
  hyperlinking: {
    title: "Hyperlinking policy",
    body: <>
      <h2>Links to external websites</h2>
      <p>This website may link to other websites for your convenience. <Owner /> is not responsible for the contents or reliability of linked websites and does not necessarily endorse the views expressed in them. A link does not imply endorsement, and we cannot guarantee that these links will work all the time.</p>
      <h2>Links to this website from other websites</h2>
      <p>We do not object to you linking directly to information on this website, and no prior permission is needed. We would like you to inform us of any such links so that you can be told of changes. We do not permit our pages to be loaded into frames on your site: they must open in a new browser window or tab.</p>
    </>,
  },
  privacy: {
    title: "Privacy policy",
    body: <>
      <h2>Public pages</h2>
      <p>The public pages of this website do not ask for or record personal information such as your name, phone number or email address. The hosting service keeps standard technical logs (such as the address of your computer and the time of your visit) for security; these are not used to identify visitors except where the law requires.</p>
      <h2>The monitoring app (signed-in users)</h2>
      <p>Only people registered by the CDD Admin can sign in. To run operation and maintenance monitoring, the app keeps:</p>
      <ul>
        <li>your name, mobile number, role and the sites or area you are assigned to;</li>
        <li>the work you record: task completions, readings, photos (with the time and location they were taken), voice-notes and their transcripts, and problem flags;</li>
        <li>the time on your phone and the time the server received each record, and a log of changes (audit trail).</li>
      </ul>
      <p>This information is used only to plan, check and follow up the maintenance of treatment systems. It is seen only by the people whose role allows it: your supervisor, CDD staff and the officials for your area. It is not sold or shared for any other purpose.</p>
      <p>Voice-notes are sent to a speech-to-text service to be written down and translated into English. WhatsApp messages are sent only if you have agreed to receive them. Your app PIN is never sent to or stored on the server. All data is stored in India.</p>
      <p>Records are kept for the period set by the owning department.</p>
      <h2>Cookies and storage in your browser</h2>
      <p>This website does not use advertising or tracking cookies. It stores a few settings in your browser (text size, contrast and language), and, for signed-in users, what the app needs to work offline on that device.</p>
    </>,
  },
  terms: {
    title: "Terms and conditions",
    body: <>
      <p>This website is designed, developed and maintained for <Owner />. Though all efforts have been made to ensure the accuracy and currency of the content, it should not be construed as a statement of law or used for any legal purposes. In case of any ambiguity or doubt, users are advised to verify with the department and obtain appropriate professional advice.</p>
      <p>Under no circumstances will the department be liable for any expense, loss or damage, including indirect or consequential loss or damage, or any expense, loss or damage whatsoever arising from the use, or loss of use, of data, arising out of or in connection with the use of this website.</p>
      <p>The monitoring app may be used only by people registered for the programme, only for its purpose, and with their own account. Sharing your account or PIN is not allowed.</p>
      <p>These terms and conditions are governed by and construed in accordance with Indian laws. Any dispute arising under them is subject to the jurisdiction of the courts of India.</p>
    </>,
  },
  accessibility: {
    title: "Accessibility statement",
    body: <>
      <p>We are committed to making this website and the monitoring app usable by everyone, whatever device, technology or ability. We aim to meet the Guidelines for Indian Government Websites (GIGW 3.0) and WCAG 2.1 level AA.</p>
      <h2>What this website offers</h2>
      <ul>
        <li>"Skip to main content" link and keyboard access to every link and button;</li>
        <li>text size buttons (A-, A, A+) and a high-contrast mode, at the top of every page;</li>
        <li>language choice: Kannada and English;</li>
        <li>text alternatives for pictures, and headings and landmarks for screen readers;</li>
        <li>in the app: large buttons, pictures for every step, and voice-notes instead of typing.</li>
      </ul>
      <h2>Known limitations</h2>
      <ul>
        <li>Kannada text for these pages is being prepared and is not yet complete.</li>
        <li>Some reference pictures from the O&amp;M manual contain text inside the image; their captions describe what they show, but not every label in the picture.</li>
        <li>The independent accessibility audit (STQC) has not been done yet.</li>
      </ul>
      <p>If you have a problem using any part of this website, please contact the Web Information Manager (<Email />) with the page address and the problem, so we can help and fix it.</p>
    </>,
  },
  "screen-reader": {
    title: "Screen reader access",
    body: <>
      <p>This website follows accessibility guidelines so that people using screen readers can use it. These screen readers can be used:</p>
      <div className="gov-table-wrap">
        <table className="gov-table">
          <thead><tr><th>Screen reader</th><th>Where</th><th>Free or paid</th></tr></thead>
          <tbody>
            <tr><td>NVDA (NonVisual Desktop Access)</td><td>Windows</td><td>Free</td></tr>
            <tr><td>Narrator</td><td>Windows (built in)</td><td>Free</td></tr>
            <tr><td>JAWS</td><td>Windows</td><td>Paid</td></tr>
            <tr><td>VoiceOver</td><td>iPhone, iPad and Mac (built in)</td><td>Free</td></tr>
            <tr><td>TalkBack</td><td>Android phones (built in)</td><td>Free</td></tr>
          </tbody>
        </table>
      </div>
    </>,
  },
  help: {
    title: "Help",
    body: <>
      <h2>Finding your way</h2>
      <p>Use the menu below the header, or the links in the footer. The Sitemap lists every page. Use the A-, A and A+ buttons at the top to change the text size, and "High contrast" for light text on a dark background.</p>
      <h2>Signing in</h2>
      <p>Sign in with the mobile number your CDD Admin registered. You get a one-time SMS code; after that, a 4-digit PIN opens the app on your phone. If you forget your PIN, sign in again with your phone number. If you have no account, ask your CDD Admin.</p>
      <h2>Putting the app on your phone</h2>
      <p>Open this website in Chrome on Android, or Safari on iPhone, and choose "Add to Home screen" (on Android you may see "Install app"). The app then opens like any other app and works without network.</p>
      <h2>Operators</h2>
      <p>For help with a task, open the task: each step has a picture. For a problem at the site, use "Flag a problem" in the app, or call your supervisor.</p>
    </>,
  },
  sitemap: {
    title: "Sitemap",
    body: <>
      <ul>
        <li><Link to="/">Home</Link>
          <ul>
            <li><Link to="/#about">About the programme</Link></li>
            <li><Link to="/#how">How it works</Link></li>
            <li><Link to="/#roles">Who uses it</Link></li>
            <li><Link to="/#pictures">Reference pictures</Link></li>
            <li><Link to="/#data">What the app keeps track of</Link></li>
            <li><Link to="/#faq">Frequently asked questions</Link></li>
          </ul>
        </li>
        <li><Link to="/modules-and-tasks">Modules and tasks</Link>
          <ul>
            <li><Link to="/modules-and-tasks">Module types</Link></li>
            <li><Link to="/modules-and-tasks?tab=tasks">Task catalogue</Link></li>
          </ul>
        </li>
        <li><Link to="/sign-in">Staff login</Link></li>
        <li>Website policies
          <ul>
            <li><Link to="/policies/copyright">Copyright policy</Link></li>
            <li><Link to="/policies/hyperlinking">Hyperlinking policy</Link></li>
            <li><Link to="/policies/privacy">Privacy policy</Link></li>
            <li><Link to="/policies/terms">Terms and conditions</Link></li>
            <li><Link to="/policies/accessibility">Accessibility statement</Link></li>
          </ul>
        </li>
        <li><Link to="/policies/help">Help</Link></li>
        <li><Link to="/policies/screen-reader">Screen reader access</Link></li>
        <li><Link to="/policies/contact">Contact us</Link></li>
        <li><Link to="/policies/feedback">Feedback</Link></li>
      </ul>
    </>,
  },
  contact: {
    title: "Contact us",
    body: <>
      <h2>Programme staff and operators</h2>
      <p>For anything about your site or your tasks, contact your supervisor first. Supervisors contact the CDD Engineer or CDD Admin for their area.</p>
      <h2>Owning department</h2>
      {SITE.contact.email || SITE.contact.phone || SITE.contact.address ? (
        <div className="gov-table-wrap">
          <table className="gov-table">
            <tbody>
              {SITE.department && <tr><th scope="row">Department</th><td>{SITE.department}</td></tr>}
              {SITE.contact.officer && <tr><th scope="row">Officer</th><td>{SITE.contact.officer}{SITE.contact.designation ? `, ${SITE.contact.designation}` : ""}</td></tr>}
              {SITE.contact.email && <tr><th scope="row">Email</th><td><a href={`mailto:${SITE.contact.email}`}>{SITE.contact.email}</a></td></tr>}
              {SITE.contact.phone && <tr><th scope="row">Phone</th><td>{SITE.contact.phone}</td></tr>}
              {SITE.contact.address && <tr><th scope="row">Address</th><td>{SITE.contact.address}</td></tr>}
            </tbody>
          </table>
        </div>
      ) : <p>Contact details of the owning department will be published here.</p>}
      {SITE.webInformationManager.email && <>
        <h2>Web Information Manager</h2>
        <p>For questions about this website's content: {SITE.webInformationManager.name}, <Email />.</p>
      </>}
    </>,
  },
  feedback: {
    title: "Feedback",
    body: <>
      <p>We welcome suggestions and corrections about this website and the monitoring app. Please write to us using the details on the <Link to="/policies/contact">contact page</Link>, with the page address if your feedback is about a page.</p>
      <p>Operators and supervisors can also send feedback through their supervisor or CDD Engineer.</p>
    </>,
  },
};

export function PolicyPage() {
  const { slug = "" } = useParams();
  const page = PAGES[slug];
  return (
    <main className="policy">
      <div className="portal__wrap">
        <nav className="policy__crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link> › {page?.title ?? "Page not found"}</nav>
        <article>
          <h1>{page?.title ?? "Page not found"}</h1>
          {page?.body ?? <p>This page does not exist. See the <Link to="/policies/sitemap">sitemap</Link>.</p>}
          {page && <p className="caption">Last updated: {LAST_UPDATED}</p>}
        </article>
      </div>
    </main>
  );
}
