import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://scottbrainard.net',
  trailingSlash: 'always',
  // The tutorials page was at /teaching/ until December 2026.
  redirects: {
    '/teaching/': '/tutorials/',
  },
  // Links marked with data-astro-prefetch are fetched before they are clicked.
  prefetch: true,
  security: {
    // Each page states which scripts, styles and images it may load.
    // connect-src is for prefetching, which Safari does with fetch().
    csp: {
      directives: [
        "default-src 'none'",
        "img-src 'self'",
        "connect-src 'self'",
        "manifest-src 'self'",
        "base-uri 'none'",
        "form-action 'none'",
      ],
    },
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
