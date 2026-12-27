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
  type: 'Open-Source Fork Maintainer' | 'Hackathon Team Engineer' | 'Independent Engineering';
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
  category: 'Education' | 'Engineering' | 'Scholarship';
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
    'Final-year Computer Science student at the University of Leeds building reliable AI systems, multi-region LLM infrastructure, and on-device tools.',
  shortBio:
    'I am a final-year BSc Computer Science student at the University of Leeds (graduating 2027), supported by the Azerbaijan State Programme scholarship after completing my first two years of Computer Engineering at Azerbaijan Technical University. I focus on data science, applied machine learning, and the systems engineering required to make AI agents and LLM pipelines dependable under real-world failure modes.',
  targetRole: 'Data Science & AI Engineering (MSc applications in progress)',
  locations: 'Leeds (term time) · Baku (breaks)',
  scholarship: 'Azerbaijan State Programme Scholarship',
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
    degree: 'BSc Computer Science (Final Year, expected 2027)',
    period: 'Expected graduation 2027',
    location: 'Leeds, United Kingdom',
    details: [
      'Funded by the Azerbaijan State Programme scholarship for overseas study.',
      'Focus areas: data science, machine learning, neural networks, and AI systems engineering.',
      'Applying for MSc programmes in Data Science and Artificial Intelligence.',
    ],
  },
  {
    institution: 'Azerbaijan Technical University',
    degree: 'BEng Computer Engineering (First Two Years)',
    period: 'First two undergraduate years (prior to Leeds)',
    location: 'Baku, Azerbaijan',
    details: [
      'Completed foundational coursework in computer engineering, mathematics, programming, and systems fundamentals before transferring to the University of Leeds.',
    ],
  },
];

// Only verified open-source, team hackathon, and engineering contributions backed by public git history.
// No invented employment or internship entries.
export const EXPERIENCE: ExperienceItem[] = [
  {
    role: 'Fork Maintainer & Android / AI Systems Contributor',
    organisation: 'Mika 2 (fork of wangzan101/Mika)',
    period: 'Nov 2026 – Present',
    location: 'Open source · GitHub',
    type: 'Open-Source Fork Maintainer',
    summary:
      'Maintain a long-lived public Android AI agent fork (com.wangzan101.mika2) with Vertex AI support and Pause Mika, synchronising over 1,700 upstream commits across 16 merges.',
    bullets: [
      'Implemented the Vertex AI provider in Kotlin (VertexModel, VertexAuth service-account JWT signing, VertexPricing, and shared GeminiCodec JSON schema sanitisation) with unit test coverage.',
      'Built Pause Mika (originally PR #804 Banking Mode), a persistent single-source-of-truth pause flag gating tasks, triggers, MCP, and the built-in shell helper so banking apps open cleanly without unpairing.',
      'Maintained fork parity across 16 upstream merges totalling 1,733 incoming commits (up to 593 commits and 3,031 files in a single merge), resolving interface drift, locale checks across 14 string sets, and CI regressions.',
    ],
    repoUrl: 'https://github.com/Razor573/Mika',
  },
  {
    role: 'AI Reliability & Desktop Systems Contributor',
    organisation: 'cue (fork of Blueturboguy07/cue) & Nūs Companion (fork of potlakai/nus-companion)',
    period: 'Oct 2026 – Dec 2026',
    location: 'Open source · GitHub',
    type: 'Open-Source Fork Maintainer',
    summary:
      'Built multi-region LLM streaming resilience, low-latency routing, and Model Context Protocol (MCP) server infrastructure across two Electron desktop AI assistants.',
    bullets: [
      'Engineered hedged parallel Vertex AI streaming in cue (35 commits): concurrent regional requests, abort-aware SSE consumption, 20 s first-chunk deadline with single retry, 15 s watchdog keep-alive, and 45 s non-streaming fallback.',
      'Routed cross-provider decision calls in cue through Gemini Decision 1 with a 1,200 ms timeout and added grounded company dossier extraction plus a browser companion extension.',
      'Built a 9-tool MCP server for Nūs Companion (+2,443 lines across 21 files) supporting Streamable HTTP, stdio, OAuth 2.1 with PKCE S256, opt-in Cloudflare Quick Tunnel exposure, and a Vertex AI provider with unit tests.',
    ],
    repoUrl: 'https://github.com/Razor573/cue',
  },
  {
    role: 'Frontend, Astrometry & Live Backend Engineer',
    organisation: 'PROJECT SPECTRALx — NASA International Space Apps Challenge 2026',
    period: 'Nov 2026',
    location: 'Team hackathon · Planet X and SPHEREx Challenge',
    type: 'Hackathon Team Engineer',
    summary:
      'Built a time-domain near-infrared sky explorer visualising multi-epoch NASA SPHEREx observations for moving-object detection.',
    bullets: [
      'Developed the browser sky viewer with an interactive epoch time-slider, high-speed Blink Comparator, stale-response guards, and instant local dataset rendering with background live-data merging.',
      'Integrated the Python REST microservice querying NASA/IPAC IRSA TAP (spherex.obscore ADQL) with on-disk JSON cache seeding, offline fallback, Docker containerisation, and automated behavioural verification.',
    ],
    repoUrl: 'https://github.com/Razor573/spectralx',
  },
];

export const SKILL_GROUPS: SkillGroup[] = [
  {
    category: 'Programming Languages',
    description: 'Languages verified directly in my public repositories and test suites.',
    items: [
      {
        name: 'Python',
        evidence: 'ML pipelines (scikit-learn, XGBoost, pandas), IRSA TAP HTTP microservice, pixel-level verification scripts',
        projectSlug: 'credit-card-fraud-detection',
      },
      {
        name: 'Kotlin',
        evidence: 'Android agent core & UI (Mika fork), Jetpack Compose privacy-first usage engine (Quietly), Morphe patch',
        projectSlug: 'mika',
      },
      {
        name: 'JavaScript (Node.js & Browser)',
        evidence: 'Electron main/preload/renderer apps, hedged Vertex AI client, MCP server with OAuth 2.1, SPHEREx sky viewer',
        projectSlug: 'cue',
      },
      {
        name: 'SQL (SQLite / Room & ADQL)',
        evidence: 'Room v6 schema migrations & covering indices (Quietly); astronomical ADQL cone queries against IRSA TAP (SPECTRALx)',
        projectSlug: 'quietly',
      },
      {
        name: 'HTML & CSS',
        evidence: 'Semantic single-page sky explorer, accessible responsive interfaces, custom print stylesheets',
        projectSlug: 'spectralx',
      },
    ],
  },
  {
    category: 'AI & LLM Systems Engineering',
    description: 'Practical reliability, auth, protocol, and routing infrastructure for production LLM use.',
    items: [
      {
        name: 'Google Cloud Vertex AI',
        evidence: 'Service-account RS256 JWT exchange, ADC fallback, regional hedging, tool-schema sanitisation, usage tariff accounting',
        projectSlug: 'cue',
      },
      {
        name: 'Model Context Protocol (MCP)',
        evidence: 'Streamable HTTP & stdio server (@modelcontextprotocol/sdk, zod), 9 desktop tools, OAuth 2.1 + PKCE S256',
        projectSlug: 'nus-companion',
      },
      {
        name: 'Streaming & Tail-Latency Control',
        evidence: 'Hedged parallel SSE streams, abort-aware readers, first-chunk deadlines, watchdog keep-alives, 1,200 ms decision routing',
        projectSlug: 'cue',
      },
      {
        name: 'Agent Safety & Device Control',
        evidence: 'Persistent PauseFlag gating tasks, accessibility services, wireless debugging, triggers, and shell recovery loops',
        projectSlug: 'mika',
      },
    ],
  },
  {
    category: 'Data Science & Machine Learning',
    description: 'Evaluation methodology, imbalanced classification, and on-device adaptive modelling.',
    items: [
      {
        name: 'Imbalanced Classification & Evaluation',
        evidence: 'PR-AUC / ROC-AUC framing, leakage-safe SMOTE inside imblearn.Pipeline, XGBoost scale_pos_weight, cost simulation',
        projectSlug: 'credit-card-fraud-detection',
      },
      {
        name: 'On-Device Calibration & Behavioural Modelling',
        evidence: 'Regularised multi-feature screen-time calibration, diurnal trajectory forecasting, attention fragmentation scoring',
        projectSlug: 'quietly',
      },
      {
        name: 'Scientific Data & Visualisation',
        evidence: 'NASA/IPAC IRSA TAP ADQL queries, multi-epoch infrared Blink Comparator, matplotlib & seaborn EDA pipelines',
        projectSlug: 'spectralx',
      },
    ],
  },
  {
    category: 'Mobile, Desktop & Infrastructure',
    description: 'Client engineering, local storage security, testing, and CI/CD.',
    items: [
      {
        name: 'Android (Jetpack Compose, Room, Hilt, WorkManager)',
        evidence: 'Full Compose apps, UsageEvents session aggregation, Android Keystore AES-256-GCM EncryptedSharedPreferences',
        projectSlug: 'quietly',
      },
      {
        name: 'Electron & Browser Extensions',
        evidence: 'IPC bridges, safeStorage encryption, desktopCapturer, Manifest V3 companion extension with localhost redaction',
        projectSlug: 'cue',
      },
      {
        name: 'Testing, Git Stewardship & CI/CD',
        evidence: 'JUnit/Coroutine tests, Node test runner, Playwright & Python behavioural checks, GitHub Actions, Docker, large upstream fork merges',
        projectSlug: 'mika',
      },
    ],
  },
];

export const TIMELINE: TimelineEntry[] = [
  {
    period: 'Nov – Dec 2026',
    title: 'Mika 2 Fork: Vertex AI, Pause Mika & 1,733 Upstream Commits Merged',
    subtitle: 'Razor573/Mika · Kotlin & Android',
    category: 'Engineering',
    description:
      'Built and maintained the Vertex AI provider and Pause Mika (originating as PR #804 Banking Mode) across 16 upstream merges, keeping fork exceptions and CI green up to v75 (0.1.74).',
    href: '/projects/mika',
  },
  {
    period: 'Nov 2026',
    title: 'Nūs Companion MCP Server & Vertex AI Integration',
    subtitle: 'Razor573/nus-companion · Node.js, Electron, MCP SDK',
    category: 'Engineering',
    description:
      'Added a full Model Context Protocol server (Streamable HTTP, stdio, OAuth 2.1 PKCE, optional Cloudflare Quick Tunnel, 9 tools) and Vertex AI provider with 3 unit test suites.',
    href: '/projects/nus-companion',
  },
  {
    period: 'Nov 2026',
    title: 'SPECTRALx — NASA International Space Apps Challenge 2026',
    subtitle: 'Razor573/spectralx · JavaScript, Python, IRSA TAP',
    category: 'Engineering',
    description:
      'Built a browser-based SPHEREx near-infrared sky explorer with Blink Comparator, live NASA/IPAC IRSA TAP backend, disk cache seeding, Docker packaging, and automated behavioural verification.',
    href: '/projects/spectralx',
  },
  {
    period: 'Oct – Dec 2026',
    title: 'cue Fork: Hedged Parallel Vertex Regions & Decision Routing',
    subtitle: 'Razor573/cue · JavaScript, Electron, Vertex AI',
    category: 'Engineering',
    description:
      'Engineered multi-region hedged Vertex AI streaming with abort-aware SSE reads, 1,200 ms Gemini Decision 1 fast-path routing, grounded company dossiers, and dual-speaker STT isolation.',
    href: '/projects/cue',
  },
  {
    period: 'Jul – Sep 2026',
    title: 'Quietly — Privacy-First Android App-Importance Assistant',
    subtitle: 'Razor573/Quietly · Kotlin, Jetpack Compose, Room, Hilt',
    category: 'Engineering',
    description:
      'Built a local-only Android app with a 90-day weighted importance engine, timezone-safe UsageEvents session aggregation, adaptive ML calibration, and habit trajectory forecasting.',
    href: '/projects/quietly',
  },
  {
    period: 'Mar – Jun 2026',
    title: 'Credit Card Fraud Detection — Imbalanced ML Pipeline',
    subtitle: 'Razor573/Credit-Card-Fraud-Detection · Python, scikit-learn, XGBoost',
    category: 'Engineering',
    description:
      'Built an end-to-end imbalanced classification study comparing Logistic Regression, Random Forest, and XGBoost using PR-AUC, leakage-safe SMOTE pipelines, and a business-impact simulation.',
    href: '/projects/credit-card-fraud-detection',
  },
  {
    period: 'Present – 2027 (Expected)',
    title: 'BSc Computer Science — University of Leeds',
    subtitle: 'Final-year undergraduate · Azerbaijan State Programme Scholar',
    category: 'Education',
    description:
      'Studying Computer Science in Leeds on the Azerbaijan State Programme scholarship, preparing MSc applications in Data Science and AI Engineering.',
  },
  {
    period: 'First two years of study',
    title: 'BEng Computer Engineering — Azerbaijan Technical University',
    subtitle: 'Baku, Azerbaijan',
    category: 'Education',
    description:
      'Completed the first two years of undergraduate Computer Engineering before continuing at the University of Leeds.',
  },
];
