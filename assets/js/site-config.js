/* =============================================================================
   CENTRAL SITE CONFIGURATION
   - Default business details, theme and settings for every page.
   - Per-customer values come from tenants.xlsx -> data/tenants.js (see README).
   - Customer edits published from the admin dashboard live in data/overrides/<slug>.json
   Precedence: SITE.defaults  <  TENANTS[slug]  <  overrides/<slug>.json
   ============================================================================= */
window.SITE = {
  version: '1.0.0',
  defaultTenant: 'demo',

  /* Copy-protection deterrents. See README "What protection can and cannot do". */
  protect: {
    enabled: true,
    // Hosts allowed to render the site. '*.github.io' covers GitHub Pages.
    // Add your custom domain here, e.g. 'www.yourstudio.in'.
    allowedHosts: ['*.github.io', 'localhost', '127.0.0.1'],
    // true lets the site open straight from the ZIP (file://). Set to false after you deploy,
    // so copies saved with "Save page as" or mirroring tools stop rendering.
    allowFile: true
  },

  /* Owner (you) master login for the admin dashboard: SHA-256 of "owner:<password>".
     Default password is "change-me-now". Generate a new hash in Admin > Owner tools. */
  ownerHash: '595ca79dc52adeb9251792fca3b8d6c7d3d6bb16a8a6175e44c22d82635a91ac',

  /* Media allowance per customer. Extra media is billed; raise per customer in tenants.xlsx. */
  quota: { images: 200, videos: 30, bytes: 1073741824, maxImageBytes: 4194304, maxVideoBytes: 52428800 },

  /* Optional: free form service (Formspree / Web3Forms). Leave blank to send enquiries via WhatsApp. */
  formEndpoint: '',

  /* Fonts available in the admin theme editor (all self-hosted in assets/fonts). */
  fonts: ['Oswald', 'Poppins', 'Cormorant Garamond', 'Jost', 'Playfair Display', 'Inter', 'Marcellus', 'Mulish', 'DM Serif Display', 'DM Sans'],

  /* Ready-made colour themes. Customers can pick one or set colours individually. */
  themes: {
    'ivory-brass':  { bg: '#f7f3ec', surface: '#fffdf9', ink: '#16201c', muted: '#58625d', accent: '#a8733a', accent2: '#2f5d50', dark: '#14211d' },
    'sandstone':    { bg: '#f4efe8', surface: '#fbf8f4', ink: '#2a211b', muted: '#6b5f55', accent: '#b5563a', accent2: '#5b3a29', dark: '#241a14' },
    'sage-linen':   { bg: '#f1f3ee', surface: '#fafbf8', ink: '#1d2620', muted: '#5a655d', accent: '#6f8a5b', accent2: '#304a3a', dark: '#18231c' },
    'midnight-gold':{ bg: '#f5f4f1', surface: '#ffffff', ink: '#131722', muted: '#5b6070', accent: '#b8913c', accent2: '#1f2b4a', dark: '#0f1422' },
    'terracotta':   { bg: '#faf3ee', surface: '#fffaf6', ink: '#2b1b16', muted: '#6e5a52', accent: '#c0603f', accent2: '#7a3b2a', dark: '#2a1712' }
  },

  defaults: {
    business: {
      name: 'Kaveri Living Interiors', initials: 'KL',
      tagline: 'Interior design and turnkey execution for homes, offices and commercial spaces',
      designer: 'Principal designer name',
      phone: '+919876543210', phoneDisplay: '+91 98765 43210', whatsapp: '919876543210',
      email: 'hello@example.com',
      street: 'No. 12, Sample Street, T. Nagar', address: 'No. 12, Sample Street, T. Nagar, Chennai 600017',
      city: 'Chennai', state: 'Tamil Nadu', pincode: '600017', hours: 'Mon–Sat, 10 AM – 7 PM',
      areas: ['Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Salem', 'Tiruppur', 'Erode', 'Vellore', 'Tirunelveli'],
      mapQuery: 'T. Nagar, Chennai, Tamil Nadu',
      mapsUrl: 'https://www.google.com/maps/search/?api=1&query=T.+Nagar,+Chennai',
      facebook: 'https://www.facebook.com/', instagram: 'https://www.instagram.com/', youtube: 'https://www.youtube.com/',
      pinterest: 'https://www.pinterest.com/', linkedin: 'https://www.linkedin.com/'
    },
    theme: { preset: 'ivory-brass', fontHead: 'Oswald', fontBody: 'Poppins' },
    hiddenSections: [],
    hiddenPages: [],
    visiblePages: null,
    content: {}, images: {}, videos: {}, youtube: {}
  }
};
