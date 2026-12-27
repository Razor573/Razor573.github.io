export interface EducationItem {
  institution: string;
  degree: string;
  period: string;
  location: string;
  details: string[];
}

export interface ExperienceItem {
  role: string;
  organisation: string;
  period: string;
  location: string;
  type: 'Open-source maintenance' | 'Hackathon team' | 'Independent work';
  summary: string;
  bullets: string[];
  repoUrl?: string;
}

export interface SkillGroup {
  category: string;
  description: string;
  items: {
    name: string;
    evidence: string;
    projectSlug?: string;
  }[];
}

export interface TimelineEntry {
  period: string;
  title: string;
  subtitle: string;
  category: 'Education' | 'Project';
  description: string;
  href?: string;
}

export const PROFILE = {
  name: 'Vagif Novruzov',
  handle: 'Razor573',
  siteUrl: 'https://razor573.github.io',
  githubUrl: 'https://github.com/Razor573',
  linkedinUrl: 'https://www.linkedin.com/in/vagif-novruzov',
  oneLiner:
    "Final-year Computer Science student at the University of Leeds, graduating in 2027. I'm focusing on data science and AI engineering, mostly building things around LLM reliability, applied ML, and on-device tools.",
  targetRole: 'Data science and AI engineering (MSc applications in progress)',
  locations: 'Leeds in term time · Baku in breaks',
  scholarship: 'Azerbaijan State Programme scholarship',
  languages: [
    { name: 'Azerbaijani', level: 'Native' },
    { name: 'English', level: 'Fluent' },
    { name: 'Russian', level: 'Fluent' },
    { name: 'Spanish', level: 'Learning towards B2' },
  ],
} as const;

export const EDUCATION: EducationItem[] = [
  {
    institution: 'University of Leeds',
    degree: 'BSc Computer Science (Final Year, graduating 2027)',
    period: 'Graduating 2027',
    location: 'Leeds, UK',
    details: [
      'Funded by the Azerbaijan State Programme scholarship.',
      'Focusing on data science, machine learning, neural networks, and AI systems.',
      'Currently applying for Master’s programmes in data science and AI.',
    ],
  },
  {
    institution: 'Azerbaijan Technical University',
    degree: 'Computer Engineering (First Two Years)',
    period: 'First two years of degree',
    location: 'Baku, Azerbaijan',
    details: [
      'Completed the first two years in computer engineering before continuing my degree at the University of Leeds.',
    ],
  },
];

// Only verified work backed by public git history. No made-up employers or roles.
export const EXPERIENCE: ExperienceItem[] = [
  {
    role: 'Maintainer (Fork)',
    organisation: 'Mika 2 — fork of wangzan101/Mika',
    period: 'Nov 2026 – Present',
    location: 'Open source · GitHub',
    type: 'Open-source maintenance',
    summary:
      'Maintain a public fork of an Android AI agent (com.wangzan101.mika2) with Vertex AI support and Pause Mika, keeping up with fast-moving upstream releases.',
    bullets: [
      'Built the Google Cloud Vertex AI provider in Kotlin (VertexModel, service-account JWT signing in VertexAuth, USD pricing tables, and shared GeminiCodec tool-schema sanitisation).',
      'Built Pause Mika (originally PR #804 Banking Mode): one persisted flag that stops tasks, triggers, MCP calls, accessibility, and wireless debugging so banking apps open without breaking pairing.',
      'Merged 1,733 incoming upstream commits across 16 merges (up to 593 commits and 3,031 files in one merge) while keeping fork exceptions, 14 locale string sets, and CI unit tests green.',
    ],
    repoUrl: 'https://github.com/Razor573/Mika',
  },
  {
    role: 'Creator & Maintainer',
    organisation: 'Meridian (standalone GPL-3.0 hard fork of Blueturboguy07/cue)',
    period: 'Oct 2026 – Dec 2026',
    location: 'Open source · GitHub',
    type: 'Open-source maintenance',
    summary:
      'Expanded a ~24k LOC Electron desktop overlay by +29,064 lines across 78 files and 46 commits into a standalone app with 568 passing unit tests.',
    bullets: [
      'Rebuilt the Vertex AI client (src/vertex-ai.js) to race candidate regions in parallel with abort-aware SSE reading, a 20 s first-chunk deadline, a 15 s watchdog keep-alive, and a 45 s non-streaming fallback.',
      'Routed lightweight decision calls through Gemini Decision 1 with a 1,200 ms timeout and added grounded company dossiers, dual-speaker STT cross-talk isolation, a Manifest V3 browser companion, and security/lifecycle hardening.',
    ],
    repoUrl: 'https://github.com/Razor573/meridian',
  },
  {
    role: 'Frontend, Astrometry & Live Backend Engineer',
    organisation: 'PROJECT SPECTRALx — NASA Space Apps Challenge 2026',
    period: 'Nov 2026',
    location: 'Team hackathon · Planet X and SPHEREx',
    type: 'Hackathon team',
    summary:
      'Built a browser sky viewer for multi-epoch NASA SPHEREx infrared imagery with a Python backend querying live IRSA TAP data.',
    bullets: [
      'Built the interactive epoch time-slider, Blink Comparator, stale-response guards, and instant local dataset rendering that merges live data in the background once the backend wakes.',
      'Wired the Python REST service to query NASA/IPAC IRSA TAP (spherex.obscore ADQL) with disk cache seeding, Docker packaging, and automated Playwright + pixel-level checks.',
    ],
    repoUrl: 'https://github.com/Razor573/spectralx',
  },
];

export const SKILL_GROUPS: SkillGroup[] = [
  {
    category: 'Languages',
    description: 'The languages I actually write day to day across my public repos.',
    items: [
      {
        name: 'Python',
        evidence: 'scikit-learn, XGBoost, pandas, and matplotlib pipelines; Python HTTP/IRSA TAP backend; Pillow/NumPy image checks',
        projectSlug: 'credit-card-fraud-detection',
      },
      {
        name: 'Kotlin',
        evidence: 'Mika Android agent fork (core + Compose UI), Quietly usage engine and Compose screens, Morphe installer patch',
        projectSlug: 'mika',
      },
      {
        name: 'JavaScript (Node.js & Browser)',
        evidence: 'Electron main/renderer code and hedged Vertex AI streaming in Meridian; vanilla JS sky viewer and Blink Comparator in SPECTRALx',
        projectSlug: 'meridian',
      },
      {
        name: 'SQL (SQLite / Room & ADQL)',
        evidence: 'Room v6 schema migrations and covering indices in Quietly; ADQL cone queries against NASA IRSA TAP in SPECTRALx',
        projectSlug: 'quietly',
      },
      {
        name: 'HTML & CSS',
        evidence: 'Static sites, semantic layouts, responsive styling, print stylesheets',
        projectSlug: 'spectralx',
      },
    ],
  },
  {
    category: 'AI & LLM systems',
    description: 'Where most of my recent work sits: auth, streaming resilience, and making agents behave safely on real devices.',
    items: [
      {
        name: 'Google Cloud Vertex AI',
        evidence: 'Service-account RS256 JWT exchange, ADC fallback, regional hedging, tool-schema sanitisation, tariff tracking',
        projectSlug: 'meridian',
      },
      {
        name: 'Streaming & latency handling',
        evidence: 'Parallel hedged SSE streams, abort-aware readers, first-chunk deadlines, watchdog keep-alives, 1,200 ms decision routing',
        projectSlug: 'meridian',
      },
      {
        name: 'On-device agent control',
        evidence: 'Persisted PauseFlag gating tasks, triggers, MCP calls, accessibility, and wireless debugging without unpairing',
        projectSlug: 'mika',
      },
    ],
  },
  {
    category: 'Data science & ML',
    description: 'Evaluation framing, imbalanced classification, and local behavioural modelling.',
    items: [
      {
        name: 'Imbalanced classification',
        evidence: 'PR-AUC over accuracy, SMOTE inside imblearn.Pipeline to avoid test leakage, XGBoost vs Random Forest vs Logistic Regression',
        projectSlug: 'credit-card-fraud-detection',
      },
      {
        name: 'On-device calibration & heuristics',
        evidence: 'Regularised screen-time calibration from user anchors, diurnal end-of-day forecasting, attention fragmentation scoring',
        projectSlug: 'quietly',
      },
      {
        name: 'Scientific data & visualisations',
        evidence: 'IRSA TAP VOTABLE parsing, multi-epoch infrared Blink Comparator, matplotlib and seaborn EDA figures',
        projectSlug: 'spectralx',
      },
    ],
  },
  {
    category: 'Android, desktop & tooling',
    description: 'Storage, tests, packaging, and keeping messy codebases running in CI.',
    items: [
      {
        name: 'Android (Jetpack Compose, Room, Hilt, WorkManager)',
        evidence: 'UsageEvents session tracking across timezones, Room v6 migrations, Keystore AES-256-GCM EncryptedSharedPreferences',
        projectSlug: 'quietly',
      },
      {
        name: 'Electron & browser extensions',
        evidence: 'IPC bridges, Manifest V3 companion extension with localhost secret redaction',
        projectSlug: 'meridian',
      },
      {
        name: 'Testing, Git & CI',
        evidence: 'JUnit/Coroutine tests, Node test runner, Playwright + Python checks, GitHub Actions, Docker, large upstream fork merges',
        projectSlug: 'mika',
      },
    ],
  },
];

export const TIMELINE: TimelineEntry[] = [
  {
    period: 'Nov – Dec 2026',
    title: 'Mika 2 fork — Vertex AI, Pause Mika, and 16 upstream merges',
    subtitle: 'Razor573/Mika · Kotlin & Android',
    category: 'Project',
    description:
      'Added Vertex AI and Pause Mika (starting as PR #804 Banking Mode) to wangzan101/Mika and kept the fork synced through 1,733 incoming upstream commits up to v75 (0.1.74).',
    href: '/projects/mika',
  },
  {
    period: 'Nov 2026',
    title: 'SPECTRALx — NASA Space Apps Challenge 2026',
    subtitle: 'Razor573/spectralx · JavaScript & Python',
    category: 'Project',
    description:
      'Built a browser SPHEREx sky viewer with a Blink Comparator, a Python IRSA TAP backend with disk cache seeding, Docker packaging, and automated behavioural tests.',
    href: '/projects/spectralx',
  },
  {
    period: 'Oct – Dec 2026',
    title: 'Meridian — hedged Vertex regions, decision routing & browser companion',
    subtitle: 'Razor573/meridian · JavaScript & Electron',
    category: 'Project',
    description:
      'Expanded a ~24k LOC GPL-3.0 Electron base (Blueturboguy07/cue) by +29,064 lines across 78 files: parallel hedged Vertex AI streaming, 1,200 ms Gemini Decision 1 routing, grounded dossiers, Chrome companion, and 568 passing unit tests.',
    href: '/projects/meridian',
  },
  {
    period: 'Jul – Sep 2026',
    title: 'Quietly — offline Android app-importance assistant',
    subtitle: 'Razor573/Quietly · Kotlin & Jetpack Compose',
    category: 'Project',
    description:
      'Built a local-only Android app with a 90-day importance scoring model, timezone-safe UsageEvents aggregation, adaptive ML calibration, and habit forecasting.',
    href: '/projects/quietly',
  },
  {
    period: 'Mar – Jun 2026',
    title: 'Credit Card Fraud Detection',
    subtitle: 'Razor573/Credit-Card-Fraud-Detection · Python',
    category: 'Project',
    description:
      'Compared Logistic Regression, Random Forest, and XGBoost on 284,807 imbalanced transactions using PR-AUC, leakage-safe SMOTE pipelines, and a dollar recovery simulation.',
    href: '/projects/credit-card-fraud-detection',
  },
  {
    period: 'Now – 2027 (expected)',
    title: 'BSc Computer Science, University of Leeds',
    subtitle: 'Final year · Azerbaijan State Programme scholar',
    category: 'Education',
    description:
      'Finishing my undergraduate degree in Leeds and applying for Master’s programmes in data science and AI engineering.',
  },
  {
    period: 'First two years',
    title: 'Computer Engineering, Azerbaijan Technical University',
    subtitle: 'Baku, Azerbaijan',
    category: 'Education',
    description:
      'Completed my first two undergraduate years in Baku before transferring to the University of Leeds.',
  },
];
