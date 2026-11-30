// Structured data, built from the same copy the pages render (so it never drifts from them). Organization (with `@id`
// ORG_ID) is emitted by layouts/Layout.astro on every page; the other blocks refer to it by that id. Home page: WebSite
// (the site name Google shows in results), SoftwareApplication (what Cargo Navis is) and FAQPage (the Česta pitanja
// section). About page: AboutPage.
import { ABOUT_PATH, DEMO_PATH, LEGAL, META, ORG_ID, SITE, WEBSITE_ID } from '../consts';
import { localizePath } from '../i18n/utils';
import { getCopy, siteLocale } from './locale';

/** The company: legal details, address and how to reach it (contactPoint), so assistants can verify and contact it. */
export const organizationJsonLd = (): Record<string, unknown> => ({
  '@context': 'https://schema.org',
  '@type': 'Organization',
  '@id': ORG_ID,
  name: SITE.name,
  url: SITE.url,
  sameAs: SITE.profiles,
  logo: new URL('/android-chrome-512x512.png', SITE.url).href,
  email: SITE.contactEmail,
  legalName: LEGAL.companyName,
  vatID: `HR${LEGAL.oib}`,
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'Županjska ulica 21',
    postalCode: '10000',
    addressLocality: 'Zagreb',
    addressCountry: 'HR',
  },
  contactPoint: [
    {
      '@type': 'ContactPoint',
      contactType: 'sales',
      email: SITE.contactEmail,
      url: new URL(`/en${DEMO_PATH}`, SITE.url).href,
      availableLanguage: ['hr', 'en'],
    },
    {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      email: SITE.contactEmail,
      availableLanguage: ['hr', 'en'],
    },
  ],
});

export const aboutJsonLd = (url: URL): Record<string, unknown>[] => {
  const locale = siteLocale(url);
  const { about } = getCopy(url);
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'AboutPage',
      name: about.metaTitle,
      description: about.metaDescription,
      url: new URL(localizePath(ABOUT_PATH, locale), SITE.url).href,
      inLanguage: locale === 'hr' ? 'hr-HR' : 'en',
      isPartOf: { '@id': WEBSITE_ID },
      about: { '@id': ORG_ID },
      mainEntity: { '@id': ORG_ID },
    },
  ];
};

export const homeJsonLd = (url: URL): Record<string, unknown>[] => {
  const locale = siteLocale(url);
  const { faq } = getCopy(url);
  const home = new URL(locale === 'hr' ? '/' : '/en/', SITE.url).href;
  const inLanguage = locale === 'hr' ? 'hr-HR' : 'en';
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      '@id': WEBSITE_ID,
      name: SITE.name,
      alternateName: 'CargoNavis',
      url: new URL('/', SITE.url).href,
      inLanguage: ['hr-HR', 'en'],
      publisher: { '@id': ORG_ID },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: SITE.name,
      url: home,
      description: META[locale].description,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web',
      inLanguage,
      publisher: { '@id': ORG_ID },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      inLanguage,
      mainEntity: faq.items.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: { '@type': 'Answer', text: item.a },
      })),
    },
  ];
};
