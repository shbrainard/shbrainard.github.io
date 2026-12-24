// Facts about the site that more than one component shows.
export const site = {
  name: 'Scott Brainard',
  tagline: 'Tree crop genetics',
  // Two positions of equal standing, each on its own line of the profile.
  affiliations: [
    { name: 'University of Wisconsin-Madison', type: 'CollegeOrUniversity' },
    { name: 'Savanna Institute', type: 'NGO' },
  ],
  email: 'shbrainard@wisc.edu',
  orcid: '0000-0001-7678-3716',
};

// The pages, in the order of the navigation bar. The sitemap lists the same pages.
export const navLinks = [
  { href: '/', label: 'About' },
  { href: '/publications/', label: 'Publications' },
  { href: '/teaching/', label: 'Teaching' },
  { href: '/software/', label: 'Software' },
  { href: '/cv/', label: 'CV' },
];
