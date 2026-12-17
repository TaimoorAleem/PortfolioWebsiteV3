import { pic, pics, slides } from './media';
// Portfolio content. Ported from the Claude Design project (Portfolio.dc.html)
// so the mobile site and the desktop design share one source of truth.

export interface Seg {
  t: string;
  /** Highlighted in link blue (prize tracks, orgs). */
  hl?: boolean;
  /** Makes the segment a link (opens in a new tab). */
  href?: string;
}

export interface Stat {
  label: string;
  value: string;
  caption: string;
  tech: string[];
}

export interface ActionLink {
  label: string;
  /** Missing href renders the button disabled until a real link exists. */
  href?: string;
}

/** One image in a slideshow or gallery; without `src` it renders as a labelled placeholder. */
export interface SlideData {
  src?: string;
  label: string;
  /** YouTube video id: the slide plays the video instead of showing an image. */
  video?: string;
}

export type ProjectGroup = 'personal' | 'academic' | 'hackathons';

export interface Project {
  id: string;
  name: string;
  short: string;
  /** Shows in the Featured tab and gets the gold corner. */
  featured?: boolean;
  isNew?: boolean;
  /** Which of the Personal / Academic / Hackathons tabs it appears in. */
  groups: ProjectGroup[];
  gold: string;
  blue: string;
  desc: Seg[];
  cards: [string, string][];
  stats: Stat[];
  stack: string[];
  /** Buttons appear only for links that are set. Awards are listed from AWARDS (by `project`). */
  links: { github?: string; devpost?: string; article?: string; demo?: string; video?: string; report?: string };
  /** Placeholder caption, and alt text for the images. */
  media: string;
  /** Slideshow images, read from media/projects/<id>/. Landscape, 16:9 works best. */
  images?: string[];
}

export const IGNISXR_SITE = 'https://www.ignisxr.com/';
export const GH = 'https://github.com/TaimoorAleem';
export const EMAIL = 'taimooraleem01@gmail.com';
/** Google Drive file id of the resume. The site always shows the file's current version. */
const RESUME_DRIVE_ID = '1ih7eesc2ERyomhJ1jvsg87G3FWbXinxY'; // also in api/resume-source.js

/**
 * Site-wide images: the first photo in each folder (see media/README.md). Empty folder = placeholder.
 */
export const MEDIA = {
  /** Profile portrait. */
  portrait: pic('profile/portrait'),
  /** Desktop home "LATEST" card (Ember team photo). */
  latest: pic('home/latest'),
  /** Desktop home tile: BearHacks 2026. */
  bearhacks: pic('home/bearhacks'),
  /** Desktop home tile: AI Cricket Coach. */
  cricket: pic('home/cricket'),
};

export const CODE: Record<string, string> = {
  Coral: 'TPU', OpenCV: 'CV', Linux: 'LNX', 'C++': 'C++', Python: 'PY', Kotlin: 'KT', 'Wear OS': 'WOS',
  PyTorch: 'PT', 'scikit learn': 'SKL', MLflow: 'MLF', DVC: 'DVC', Flutter: 'FLT', GCP: 'GCP', Terraform: 'TF',
  Kafka: 'KFK', 'Spring Boot': 'SPR', Keycloak: 'KC', Prometheus: 'PRM', 'Next.js': 'NXT', Ollama: 'OLM',
  Vultr: 'VLT', FastAPI: 'API', Snowflake: 'SNF', Langflow: 'LF', watsonx: 'WX', Db2: 'DB2', Angular: 'NG',
  Docker: 'DKR', Kubernetes: 'K8S', TypeScript: 'TS', 'Gemini API': 'GEM', ElevenLabs: '11L', Supabase: 'SB',
  RabbitMQ: 'RMQ', PostgreSQL: 'PG', MySQL: 'SQL', MongoDB: 'MDB', Java: 'JV', YOLOv8: 'YLO', Mixtral: 'MIX',
};

export const techCode = (n: string) => CODE[n] ?? n.slice(0, 3).toUpperCase();

/** Medium post about AI Cricket Coach (also on the Blogs page). */
export const CAPSTONE_POST = 'https://medium.com/@taimooraleem01/my-capstones-journey-from-eoi-to-the-first-place-award-3cf3036c84ad';

export const PROJECTS: Project[] = [
  {
    id: 'ember', name: 'Ember (IgnisXR)', short: 'Ember', featured: true,
    gold: 'XR FIREFIGHTER HELMET', blue: 'Edge ML and sensor fusion',
    desc: [
      { t: 'A helmet system that lets firefighters see through smoke. Built at ' },
      { t: 'Hack Canada', hl: true, href: 'https://hackcanada.org/#last-year' },
      { t: ' and now scaling into a startup called ' },
      { t: 'IgnisXR', hl: true, href: IGNISXR_SITE },
      { t: '.' },
    ],
    // Features from the helmet build: github.com/georgef166/EmberRaspberryPI
    cards: [
      ['SEES THROUGH SMOKE', "A Time-of-Flight depth camera maps the room's geometry in dense smoke, where optical and thermal cameras fail, drawn as a wireframe on a hands-free helmet HUD."],
      ['ON-DEVICE VICTIM DETECTION', 'TensorFlow Lite runs person detection fully on the Raspberry Pi with no network; a Google Coral Edge TPU takes it from 8 to 70+ FPS.'],
      ['THERMAL CHANNEL', 'An MLX90640 thermal array adds a heat overlay, a fire warning above 60 C and a warm-body victim detector, all depth-validated.'],
      ['COMMANDER CONSOLE', "The HUD streams to the commander's browser, where breadcrumbs, door markers and arrows they draw appear on the firefighter's display."],
    ],
    stats: [
      { label: 'Inference', value: '7x', caption: '10 to 70 FPS', tech: ['Coral', 'OpenCV', 'Linux'] },
      { label: 'Sensors', value: '3', caption: 'depth, thermal, vision', tech: ['C++', 'Python'] },
      { label: 'Wearable', value: '1 Hz', caption: 'biometric stream', tech: ['Kotlin', 'Wear OS'] },
    ],
    stack: ['Next.js', 'TypeScript', 'FastAPI', 'WebRTC', 'Three.js', 'Kotlin', 'Wear OS', 'Coral'],
    links: {
      github: `${GH}/Ember`, devpost: 'https://devpost.com/software/ember-xwdyzl',
      // Sheridan newsroom feature on Ember and the Google Solution Challenge top-three finish.
      article: 'https://www.sheridancollege.ca/newsroom/articles/science-technology/ignisxr-student-team-ember-firefighting-lidar-helmet-google-award',
    },
    media: 'Ember', groups: ['hackathons'], images: pics('projects/ember'),
  },
  {
    id: 'proprio', name: 'Proprio', short: 'Proprio',
    gold: 'ML PIPELINE', blue: 'MLOps and sensor ML',
    desc: [
      { t: 'Recognizes barbell exercises and counts reps from a smartwatch on your wrist. ' }
    ],
    cards: [
      ['EXERCISE RECOGNITION', 'Tells bench press, squat, deadlift, overhead press and row apart: 96 to 99% of sets right on people it never saw.'],
      ['REP COUNTING', 'Counts reps from the same accelerometer and gyroscope stream the watch records.'],
      ['WATCH AND PHONE APPS', 'A Wear OS recorder logs whole sessions at 50 Hz with zero gaps; the phone app labels sets and uploads them.'],
      ['ANY WATCH, ANY ANGLE', "A shared sensor format converts other watches' data with no accuracy loss, and still works with the watch 15 deg off."],
    ],
    stats: [
      { label: 'Accuracy', value: '96.3%', caption: 'honest LOOCV, from 99.9%', tech: ['scikit learn', 'PyTorch'] },
      { label: 'Benchmark', value: '98.6%', caption: '7,360 windows', tech: ['Python'] },
      { label: 'Robustness', value: '7x', caption: 'misalignment tolerance', tech: ['PyTorch'] },
    ],
    stack: ['Python', 'PyTorch', 'scikit learn', 'MLflow', 'DVC', 'Kotlin', 'Wear OS', 'Spring Boot', 'RabbitMQ', 'PostgreSQL'],
    links: { github: `${GH}/Proprio`, article: 'https://dev.to/taimooraleem/building-proprio-bbb' },
    media: 'Proprio', groups: ['personal'], images: pics('projects/proprio'),
  },
  {
    id: 'mercato', name: 'Mercato', short: 'Mercato',
    gold: 'DISTRIBUTED COMMERCE PLATFORM', blue: 'Microservices platform',
    desc: [{ t: 'An online store built as an Angular storefront in front of five Spring Boot services: gateway, products, orders, inventory and notifications.' }],
    cards: [
      ['SIGN IN ONCE', 'Keycloak login in the storefront; the gateway checks every token, so the services never handle auth themselves.'],
      ['STOCK-CHECKED ORDERS', 'An order is only accepted after a live inventory check, guarded by a circuit breaker, retries and a time limit.'],
      ['HONEST FAILURES', 'Out of stock and inventory down come back as different errors (409 vs 503) instead of one misleading "no".'],
      ['ORDER EMAILS', 'Each order publishes an Avro event on Kafka, which a notification service turns into a confirmation email.'],
    ],
    stats: [
      { label: 'Gateway', value: 'JWT', caption: 'Keycloak and OIDC', tech: ['Spring Boot', 'Keycloak'] },
      { label: 'Events', value: 'Kafka', caption: 'async between services', tech: ['Kafka'] },
      { label: 'Services', value: '5', caption: 'behind one gateway', tech: ['Spring Boot', 'Docker'] },
    ],
    stack: ['Java', 'Spring Boot', 'Kafka', 'Keycloak', 'Angular', 'MySQL', 'MongoDB', 'Docker'],
    links: { github: `${GH}/Mercato` },
    media: 'Mercato', groups: ['personal'], images: pics('projects/mercato'),
  },
  {
    id: 'vouch', name: 'Vouch', short: 'Vouch', isNew: true,
    gold: 'HACK AI x STAN, TOP 6 FINALIST', blue: 'Warm intros over iMessage',
    desc: [
      { t: "Text Vouch who you want to meet and it finds the friend who can introduce you: one hop out, through your contacts, your calendar and the events you're at. Built at " },
      { t: 'Hack AI x Stan', hl: true, href: 'https://hackai-toronto.devpost.com/' },
      { t: ", Canada's most exclusive AI hackathon." },
    ],
    cards: [
      ['TEXT WHO YOU WANT TO MEET', "Ask in iMessage; Vouch searches your friends' contacts and their friends for the right person, with polls, tapbacks and contact cards."],
      ['TRIPLE OPT-IN', 'You, the friend in the middle and the person you want to meet all confirm before any name or number is shared.'],
      ['THREE SIGNALS', 'Matches on mutual contacts (stored only as HMAC hashes), Google Calendar events and geofenced presence at event venues.'],
      ['ONE MESSAGE ONBOARDING', 'A lightweight model reads your name, role, location and target from one text, with a regex fallback if the model is down.'],
    ],
    stats: [
      { label: 'Placement', value: 'Top 6', caption: 'Hack AI x Stan finalists', tech: ['Next.js'] },
      { label: 'Opt-ins', value: '3', caption: 'before any introduction', tech: ['TypeScript'] },
      { label: 'Signals', value: '3', caption: 'contacts, calendar, presence', tech: ['Supabase'] },
    ],
    stack: ['TypeScript', 'Next.js', 'React', 'Expo', 'Swift', 'Supabase', 'PostgreSQL', 'OpenRouter', 'Linq', 'Google Calendar API'],
    links: { devpost: 'https://devpost.com/software/vouch-73oncs' },
    media: 'Vouch', groups: ['hackathons'], images: pics('projects/vouch'),
  },
  {
    id: 'rocky', name: 'Rocky', short: 'Rocky', featured: true,
    gold: 'DEERHACKS, 2ND PLACE', blue: 'Real time child safety monitor',
    desc: [{ t: 'A wearable concept that looks out for kids: it picks up bullying, a fall or a panic spike, and tells the parent what happened and what to do next.' }],
    cards: [
      ['LISTENS FOR TROUBLE', 'Audio is transcribed in 30 second chunks and screened against 180+ distress phrases; clean audio is thrown away.'],
      ['PRIVATE AI REVIEW', 'Flagged moments go to a self-hosted Mixtral 8x22B on Vultr, with heart rate, motion and location, for a severity call.'],
      ['PARENT ALERTS', 'Gemini writes a plain-language report with next steps, pushed to the dashboard and the OS the moment it lands.'],
      ['SIMULATION STUDIO', "No wearable yet, so a studio uses your laptop's mic and location plus simulated falls to run the whole pipeline."],
    ],
    stats: [
      { label: 'Placement', value: '2nd', caption: 'DeerHacks, UofT', tech: ['Next.js'] },
      { label: 'Phrases', value: '180+', caption: 'distress keyword filter', tech: ['ElevenLabs'] },
      { label: 'Model', value: '8x22B', caption: 'Mixtral on Vultr', tech: ['Ollama', 'Vultr'] },
    ],
    stack: ['Next.js', 'TypeScript', 'Supabase', 'ElevenLabs', 'Ollama', 'Vultr', 'Gemini API'],
    links: { github: `${GH}/Rocky`, devpost: 'https://devpost.com/software/lumo-2hd6ka' },
    media: 'Rocky', groups: ['hackathons'], images: pics('projects/rocky'),
  },
  {
    id: 'prismarine', name: 'Prismarine', short: 'Prismarine',
    gold: 'YORKU HACKATHON, 5TH OF 60', blue: 'AI research discovery tool',
    desc: [{ t: 'A visual search engine for research: it finds papers related by meaning across arXiv, PubMed Central and Semantic Scholar, and lays them out in 3D.' }],
    cards: [
      ['3D PAPER UNIVERSE', 'Explore related papers as an interactive 3D graph you can zoom, rotate and click through.'],
      ['RELATED BY MEANING', 'Links papers by Gemini embeddings and nearest neighbours, so it finds connections citations miss.'],
      ['LISTEN TO PAPERS', 'ElevenLabs reads paper summaries aloud.'],
      ['PLAIN LANGUAGE', 'Snowflake Cortex rewrites jargon into everyday or code-mixed language, like Hinglish, keeping key terms.'],
    ],
    stats: [
      { label: 'Placement', value: '5th', caption: 'of 60 teams', tech: ['FastAPI'] },
      { label: 'Sources', value: '3', caption: 'arXiv, PMC, Semantic Scholar', tech: ['Gemini API', 'Snowflake'] },
    ],
    stack: ['Python', 'FastAPI', 'Next.js', 'Three.js', 'Gemini API', 'Snowflake', 'ElevenLabs', 'MongoDB'],
    links: { github: `${GH}/Prismarine`, devpost: 'https://devpost.com/software/prismarine', demo: 'https://prismarine.yvesdonato.com/' },
    media: 'Prismarine', groups: ['hackathons'], images: pics('projects/prismarine'),
  },
  {
    id: 'voxel', name: 'Voxel', short: 'Voxel', featured: true,
    gold: 'BEST AI HACK USING IBM TECH', blue: 'AR and generative AI for learning',
    desc: [{ t: 'An AR learning headset concept: students explore 3D models in the room around them instead of on a textbook page. Built with my team at GenAI Genesis, UofT.' }],
    cards: [
      ['TEXT TO 3D', 'Describe an object and the app generates a 3D model you can place on a real surface in AR.'],
      ['SATURN V EXPLORER', 'Place a full Saturn V in the room, learn what each stage does, then watch it launch.'],
      ['LABELLED AR DIAGRAM', 'Floating cards point to each part of the rocket, so students learn by walking around it.'],
      ['KEYS STAY SAFE', "A small Dart server runs the 3D generation steps, so the API key never ships on the phone."],
    ],
    stats: [
      { label: 'Award', value: 'IBM', caption: 'Best AI Hack', tech: ['Flutter'] },
      { label: 'Modes', value: '3', caption: 'generate, explore, diagram', tech: ['Flutter', 'Dart'] },
    ],
    stack: ['Flutter', 'Dart', 'ARCore', 'ARKit', 'Meshy API'],
    links: { github: `${GH}/Voxel`, devpost: 'https://devpost.com/software/voxel-pnxmlc' },
    media: 'Voxel', groups: ['hackathons'], images: pics('projects/voxel'),
  },
  {
    id: 'cricket', name: 'AI Cricket Coach', short: 'AI Cricket Coach', featured: true,
    gold: 'FIRST PLACE CAPSTONE', blue: 'Computer vision coaching app',
    desc: [{ t: 'A mobile app that watches a practice delivery and tells the batter which shot to play. I led our team of four as project lead and lead mobile developer.' }],
    cards: [
      ['VIDEO UPLOAD', "Players record practice deliveries from the umpire's view and upload them straight from the app."],
      ['BALL TRAJECTORY', 'Computer vision pulls out ball speed, line, length and batter position from each video.'],
      ['IDEAL SHOT', 'A trained Random Forest model recommends the best shot for each delivery.'],
      ['PROGRESS AND COACHING', 'Players track shot quality and ball speed across sessions; coaches leave feedback on each delivery.'],
    ],
    stats: [
      { label: 'Ball tracking', value: '0.995', caption: 'YOLOv8 mAP@50', tech: ['Python', 'OpenCV'] },
      { label: 'Shot model', value: '87.9%', caption: '23 shot classes', tech: ['Python'] },
      { label: 'Latency', value: '<10 s', caption: 'end to end', tech: ['Flutter', 'GCP'] },
    ],
    stack: ['Flutter', 'Dart', 'Python', 'OpenCV', 'scikit learn', 'GCP', 'Cloud Run', 'Firestore'],
    links: {
      github: `${GH}/AICricketCoach_CapstoneProject`,
      article: CAPSTONE_POST,
      video: 'https://www.youtube.com/watch?v=KgE6Eg26K0g',
      report: 'https://drive.google.com/file/d/16nV_F1458UqtXBYLwEqJtoV6RG1xtwq-/view?usp=sharing',
    },
    media: 'AI Cricket Coach', groups: ['academic'], images: pics('projects/cricket'),
  },
];

/** Tabs on the Projects page and under PROJECTS on the home menu. */
export const PROJECT_TABS = [
  { id: 'featured', label: 'Featured' },
  { id: 'personal', label: 'Personal' },
  { id: 'academic', label: 'Academic' },
  { id: 'hackathons', label: 'Hackathons' },
] as const;

export const allIds = () => PROJECTS.map((p) => p.id);
export const projectById = (id: string) => PROJECTS.find((p) => p.id === id);

/** Project ids in a tab (index into PROJECT_TABS). */
export function tabIds(tab: number): string[] {
  const id = PROJECT_TABS[tab]?.id ?? 'featured';
  return PROJECTS.filter((p) => (id === 'featured' ? p.featured : p.groups.includes(id))).map((p) => p.id);
}

/** Best tab for a project: the current one if it's there, otherwise the first that has it. */
export function tabFor(id: string, current = 0): number {
  if (tabIds(current).includes(id)) return current;
  const i = PROJECT_TABS.findIndex((_, t) => tabIds(t).includes(id));
  return i < 0 ? 0 : i;
}

/** Link buttons for a project, in display order; only links that are set. */
export function projectLinks(p: Project): { label: string; href: string }[] {
  const out: { label: string; href: string }[] = [];
  if (p.links.github) out.push({ label: 'GITHUB', href: p.links.github });
  if (p.links.devpost) out.push({ label: 'DEVPOST', href: p.links.devpost });
  if (p.links.article) out.push({ label: 'READ ARTICLE', href: p.links.article });
  if (p.links.demo) out.push({ label: 'LIVE DEMO', href: p.links.demo });
  if (p.links.video) out.push({ label: 'WATCH DEMO', href: p.links.video });
  if (p.links.report) out.push({ label: 'PROJECT REPORT', href: p.links.report });
  return out;
}

/** Slides for a project: its images, or one placeholder until images are added. */
export const projectSlides = (p: Project): SlideData[] =>
  p.images?.length ? p.images.map((src, i) => ({ src, label: `${p.media} ${i + 1}` })) : [{ label: p.media }];

export interface Chapter {
  name: string;
  /** Highlight the first log entry in gold: only when it clearly outranks the rest. */
  lead?: boolean;
  num: string;
  company: string;
  meta: string;
  section: string;
  cards: [string, string][];
  extra?: string;
  /** A short paragraph shown above the log, e.g. what the company makes. */
  intro?: string;
  btn?: ActionLink;
  /** Gallery photos, read from media/experience|leadership/<id>/. Placeholders show until set. */
  images?: string[];
  /** Square logo shown left of the name; a monogram shows when unset. */
  logo?: string;
  /** YouTube video shown first in the gallery; it plays in the photo viewer. */
  video?: { id: string; label: string };
  /** Second column: events organized, newest first. */
  events?: { name: string; date: string; note?: string; href?: string }[];
  /** Not happened yet: a COMING SOON tag shows beside the name. */
  soon?: boolean;
  /** A line with a link at its end, e.g. a call for sponsors. */
  call?: { text: string; link: string; href: string };
  /** The chapter's numbers, shown big at the top: the few figures that say the most. */
  stats?: Figure[];
}

/** A headline number: "7x" over "faster inference". */
export interface Figure { value: string; label: string; caption?: string }

/** First sentence of a block of text. */
export const firstSentence = (t: string) => (t.match(/^[\s\S]*?[.!?](?=\s|$)/)?.[0] ?? t).trim();

/** A project in one sentence: the first sentence of its description. */
export const projectLine = (p: Project) => firstSentence(p.desc.map((d) => d.t).join(''));

/** A project's headline numbers. */
export const projectFigures = (p: Project): Figure[] => p.stats.map((x) => ({ value: x.value, label: x.label, caption: x.caption }));

/** A chapter's headline numbers. */
export const chapterFigures = (c: Chapter): Figure[] => c.stats ?? [];

/** The short name of a chapter, without its "Chapter 2 /" prefix. */
export const chapterTitle = (c: Chapter) => c.name.replace(/^(Chapter \d+|Prologue) \/ /, '');

const YEAR = /\b(19|20)\d{2}\b/g;
/** The years a chapter spans, e.g. "2025" or "2021-26", from its dates, name or events. */
export function chapterYears(c: Chapter): string {
  const found = (c.meta.match(YEAR) ?? c.name.match(YEAR) ?? (c.events ?? []).flatMap((e) => e.date.match(YEAR) ?? [])).map(Number);
  if (!found.length) return '';
  const lo = Math.min(...found), hi = Math.max(...found);
  return lo === hi ? String(lo) : `${lo}-${String(hi).slice(2)}`;
}

/** A chapter's meta line split up: the role, and the rest (dates, place) as one line. */
export function chapterMeta(c: Chapter): { role: string; rest: string } {
  const parts = c.meta.split(' / ').map((x) => x.trim()).filter(Boolean);
  const dated = (x: string) => /\b(19|20)\d{2}\b/.test(x);
  const role = parts.length && !dated(parts[0]) ? parts.shift()! : '';
  return { role, rest: parts.map((x) => x.replace(' to ', ' - ')).join('  /  ') };
}

/** Gallery slides for a chapter (four placeholders until images are added). */
/** A chapter's gallery: its video (if any) then its photos. Empty when it has neither, and the
    page then leaves the gallery out. */
export const chapterSlides = (c: Chapter): SlideData[] => {
  const photos = (c.images ?? []).map((src, i) => ({ src, label: `${c.name} ${i + 1}` }));
  return c.video ? [{ label: c.video.label, video: c.video.id }, ...photos] : photos;
};

export const EXPERIENCE: Chapter[] = [
  {
    logo: pic('experience/ignisxr', 'logo'),
    images: pics('experience/ignisxr'),
    intro: 'IgnisXR builds Ember, a hands-free heads-up display that clips onto the SCBA masks firefighters already wear. A depth sensor maps the room through smoke where cameras go blind, on-device AI picks out victims, and the incident commander sees what each firefighter sees.',
    name: 'Chapter 3 / IgnisXR', num: '03', company: 'IGNISXR', section: 'MISSION LOG',
    meta: 'Founding Engineer / Mar 2026 to Present / Toronto, ON',
    cards: [
      ['EDGE TPU', 'Integrated a Google Coral Edge TPU: 7x faster inference, from 10 to 70 FPS.'],
      ['TOF DETECTION', 'ToF person and door detection at 32 FPS with distance and bearing.'],
      ['VISION AND THERMAL', 'MobileNet SSD detections validated against live depth, plus thermal victim detection on an MLX90640 array.'],
      ['SENSOR FUSION', 'Multi threaded sensor fusion on Linux.'],
    ],
    stats: [{ value: '7x', label: 'faster inference' }, { value: '70 FPS', label: 'on a Coral Edge TPU' }, { value: '32 FPS', label: 'ToF person and door detection' }],
    btn: { label: 'IGNISXR WEBSITE', href: IGNISXR_SITE },
    video: { id: 'XF6IxtTOes8', label: 'IgnisXR demo' },
  },
  {
    logo: pic('experience/dayforce', 'logo'),
    images: pics('experience/dayforce'),
    name: 'Chapter 2 / Dayforce', num: '02', company: 'DAYFORCE', section: 'MISSION LOG',
    meta: 'Software Developer Intern / Jan 2025 to Dec 2025 / Toronto, ON',
    cards: [
      ['REST APIS', 'Optimized C#/.NET REST APIs for Wallet Gateway microservices with Azure DevOps CI/CD.'],
      ['KAFKA ETL', 'Maintained event driven Kafka ETL pipelines for live POS tips on a platform with $5B+ in disbursements.'],
      ['FAILURE RECOVERY', 'Cut failed tip transactions by 90% with retries, timeouts and Kafka re queuing.'],
      ['AUTOMATION', 'Cut manual recovery by 80% with Azure Functions automation.'],
    ],
    extra: 'Demoed features to 50+ senior engineers and managers; ran Agile ceremonies in Jira and Confluence.',
    stats: [{ value: '90%', label: 'fewer failed tip transactions' }, { value: '80%', label: 'less manual recovery' }, { value: '$5B+', label: 'in disbursements on the platform' }],
  },
  {
    logo: pic('experience/skill-squirrel', 'logo'),
    images: pics('experience/skill-squirrel'),
    name: 'Chapter 1 / Skill Squirrel', num: '01', company: 'SKILL SQUIRREL', section: 'MISSION LOG',
    meta: 'Jr. Software Developer / May 2024 to Nov 2024 / Mississauga, ON',
    cards: [
      ['GENAI PIPELINE', 'Python GenAI pipeline with Azure AI Vision and Azure OpenAI for badge enhancement via OCR and image generation.'],
      ['BADGE MAKER UI', 'React and TypeScript Badge Maker UI with live previews and state driven customization.'],
    ],
  },
  {
    logo: pic('experience/sheridan-college', 'logo'),
    images: pics('experience/sheridan-college'),
    lead: true,
    name: 'Prologue / Sheridan College', num: '00', company: 'SHERIDAN COLLEGE', section: 'PROLOGUE',
    meta: 'Honours Bachelor of Computer Science, Data Analytics / Sep 2021 to Apr 2026 / Oakville, ON',
    cards: [
      ['DEGREE', 'Honours Bachelor of Computer Science, Data Analytics.'],
      ['HONOURS', "Valedictorian Nominee, Batch of '26."],
      ['LEADERSHIP AWARDS', '2026 Student Leadership Award and Bruno Team Leadership Award nominee.'],
    ],
  },
];

export interface Award {
  event: string;
  result: string;
  team: string;
  year: string;
  /** Shown when the row is expanded. */
  details: string;
  /** Project id: links the row to that project and lists the award on the project. */
  project?: string;
  /** Show the award title in gold (top results). */
  highlight?: boolean;
  /** Shows a green NEW tag on the Awards page. */
  isNew?: boolean;
  /** Icon on the project page: a trophy (default) or a diamond (finalist / placement results). */
  icon?: 'trophy' | 'diamond';
  /** Photos, read from media/awards/<id>/. Click to view them in an overlay. Placeholder until set. */
  images?: string[];
}

/** One row per award; an event with two prizes gets two rows. */
export const AWARDS: Award[] = [
  {
    event: 'CS Capstone, Sheridan', result: 'First Place', team: 'Capstone team', year: '2025', project: 'cricket', highlight: true,
    details: 'AI Cricket Coach ranked first among all 2025 CS capstones at Sheridan, across Data Analytics, Cloud Computing and Game Engineering, by student votes and faculty evaluation.',
    // AI Cricket Coach's first project image leads, so it shows on the award row; then this award's own photos.
    images: [pic('projects/cricket'), ...pics('awards/capstone-first-place')].filter((x): x is string => !!x),
  },
  {
    event: 'Google Solution Challenge', result: 'Top 3, North America', team: 'IgnisXR team', year: '2026', project: 'ember', highlight: true,
    details: 'Ember: our XR firefighter helmet, placed in the top 3 in North America: the only Canadian team and the only hardware project in the top three. Google flew us out to New York City where we presented it to Google Engineers.',
    images: pics('awards/gsc-top-3-north-america'),
  },
  {
    event: 'Hack Canada', result: 'Google Build With AI track', team: 'IgnisXR team', year: '2026', project: 'ember',
    details: "Ember won Google's Build With AI prize track.",
    images: pics('awards/hack-canada-google-build-with-ai'),
  },
  {
    event: 'Hack Canada', result: 'SPUR startup track', team: 'IgnisXR team', year: '2026', project: 'ember',
    details: 'Ember also won the Build a Real Canadian Startup track, sponsored by the SPUR Innovation Center, out of 600+ hackers.',
    images: pics('awards/hack-canada-spur-startup'),
  },
  {
    event: 'DeerHacks, UofT', result: '2nd Place', team: 'Rocky team', year: '2026', project: 'rocky',
    details: 'Rocky, a real time child safety monitor, took 2nd place overall.',
    images: pics('awards/deerhacks-2nd-place'),
  },
  {
    event: 'DeerHacks, UofT', result: 'Best Use of Vultr', team: 'Rocky team', year: '2026', project: 'rocky',
    details: "Rocky's private AI review runs Mixtral 8x22B on our own Vultr server, which won Best Use of Vultr.",
    images: pics('awards/deerhacks-best-use-of-vultr'),
  },
  {
    event: 'GenAI Genesis, UofT', result: 'Best AI Hack using IBM Tech', team: 'Voxel team', year: '2026', project: 'voxel',
    details: "Voxel, an AR learning headset concept with generative 3D models, won Best AI Hack using IBM Tech. The prize was a tour of IBM's Markham office.",
    images: pics('awards/genai-genesis-ibm'),
  },
  {
    event: 'Hack AI x Stan', result: 'Top 6 Finalist', team: 'Vouch team', year: '2026', project: 'vouch', icon: 'diamond', isNew: true,
    details: "Vouch, an iMessage agent for warm introductions, was one of six finalists at Hack AI x Stan, Canada's most competitive AI hackathon.",
    images: [...pics('awards/hack-ai-top-6'), pic('projects/vouch')].filter((x): x is string => !!x),
  },
  {
    event: 'CTRL+HACK+DEL 2.0, YorkU', result: '5th of 60', team: 'Prismarine team', year: '2026', project: 'prismarine', icon: 'diamond',
    details: 'Prismarine, a 3D visual search engine for research papers, placed 5th of 60 teams.',
    images: pics('awards/ctrl-hack-del-5th'),
  },
  {
    event: 'Hackville', result: 'Best UI Design', team: 'BuddyFinder team', year: '2024',
    details: 'Won Best UI Design (valued at $400) with BuddyFinder, as the team\'s only front-end developer.',
    images: pics('awards/hackville-best-ui'),
  },
];

/** Achievements > Nominations, listed under the awards. `leadership` links the row to that
    Leadership chapter (by name); `experience` to that Experience chapter (by company). */
export interface Nomination {
  title: string;
  by: string;
  year: string;
  details: string;
  leadership?: string;
  experience?: string;
  /** Certificates and photos, opened in the photo viewer. */
  images?: string[];
}

export const NOMINATIONS: Nomination[] = [
  {
    title: 'Valedictorian Nominee', by: "Sheridan College, Batch of '26", year: '2026', experience: 'SHERIDAN COLLEGE',
    details: "Nominated as valedictorian for Sheridan's graduating class of 2026.",
  },
  {
    title: 'Dare to Care Student Leadership Award', by: 'Sheridan College, Student Choice', year: '2026', experience: 'SHERIDAN COLLEGE',
    details: "Nominated by fellow Sheridan students for the Dare to Care Student Leadership Award (Student Choice), which recognizes one student leader who makes a meaningful, positive impact on the student experience at Sheridan.",
    images: pics('experience/sheridan-college').filter((p) => /dare-to-care/i.test(p)),
  },
  {
    title: 'Bruno Team Leadership Award', by: 'BearHacks 2026', year: '2026', leadership: 'BearHacks 2026',
    details: "The BearHacks team was nominated for the Bruno Team Leadership Award for running BearHacks 2026, Mississauga's largest hackathon, which I co-directed.",
    images: [...pics('leadership/bearhacks-2026').filter((p) => /bruno/i.test(p)), ...pics('experience/sheridan-college').filter((p) => /bruno/i.test(p))],
  },
];

/** Awards won by a project, in AWARDS order. */
export const projectAwards = (id: string) => AWARDS.filter((a) => a.project === id);

/** Slides for an award's photos (placeholder until images are added). */
export const awardSlides = (a: Award): SlideData[] =>
  a.images?.length ? a.images.map((src, i) => ({ src, label: `${a.event} ${i + 1}` })) : [{ label: `${a.event} photo` }];

/** Experience > Leadership. Same shape and layout as the professional chapters. */
/** Index of a Leadership chapter by name (0 if missing), so links survive reordering. */
export const leadershipIndex = (name: string) => Math.max(0, LEADERSHIP.findIndex((c) => c.name === name));
/** Index of an Experience chapter by its company, e.g. experienceIndex('IGNISXR'). */
export const experienceIndex = (company: string) => Math.max(0, EXPERIENCE.findIndex((c) => c.company === company));

export const LEADERSHIP: Chapter[] = [
  {
    logo: pic('leadership/gdg-sheridan', 'logo'),
    images: pics('leadership/gdg-sheridan'),
    name: 'GDG Sheridan', num: '', company: 'GOOGLE DEVELOPER GROUP SHERIDAN', section: 'COMMAND LOG',
    meta: 'Vice President',
    cards: [],
    btn: { label: 'GDG COMMUNITY PAGE', href: 'https://gdg.community.dev/gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada/' },
    events: [
      { name: 'BearHacks 2026', date: 'Apr 2026', note: 'Missisauga\'s Largest Hackathon', href: 'https://gdg.community.dev/events/details/google-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada-presents-build-with-ai-bearhacks-2026/' },
      { name: 'Google Solutions Challenge Kick-Off Session', date: 'Mar 2026', note: 'Virtual info session for Google\'s largest regional hackathon.', href: 'https://gdg.community.dev/events/details/google-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada-presents-google-solutions-challenge-kick-off/' },
      { name: 'Founders Fireside Chat', date: 'Mar 2026', note: 'Fireside chat with founders and speed networking.', href: 'https://gdg.community.dev/events/details/google-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada-presents-founders-fireside-chat/' },
      { name: 'Hackville 2025', date: 'Jan 2026', note: 'Canada\'s first college-run hackathon.', href: 'https://gdg.community.dev/events/details/google-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada-presents-hackville-build-with-ai/' },
      { name: 'Intern Fireside Chat', date: 'Jan 2026', note: 'Partnered with SCSC: panel session of current and former student interns.', href: 'https://gdg.community.dev/events/details/google-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada-presents-intern-fireside-chat/cohost-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada/' },
      { name: 'DevFest 2025', date: 'Nov 2025', note: 'Partnered with GDG Mississauga.', href: 'https://gdg.community.dev/events/details/google-gdg-mississauga-presents-gdg-mississauga-x-gdg-sheridan-devfest-2025/cohost-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada/' },
      { name: 'Sheridan Datathon 2025', date: 'Nov 2025', note: 'Founder. 24-hour data science and AI hackathon: 200+ participants, 37 projects.', href: 'https://gdg.community.dev/events/details/google-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada-presents-sheridan-datathon-2025-build-with-ai/' },
      { name: 'Why Your AI App Breaks at Scale', date: 'Oct 2025', note: 'System Design Workshop paired with \'Social Battery\' networking right after.', href: 'https://gdg.community.dev/events/details/google-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada-presents-system-design-workshop-why-your-ai-app-breaks-at-scale-and-how-to-fix-it/' },
      { name: 'Design Workshop: Foundations of UI/UX', date: 'Oct 2025', note: 'Hands-on intro to UI/UX design.', href: 'https://gdg.community.dev/events/details/google-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada-presents-design-workshop-foundations-of-uiux/cohost-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada/' },
      { name: 'Building Scalable Social Features with Serverless', date: 'Sep 2025', note: 'System Design Workshop.', href: 'https://gdg.community.dev/events/details/google-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada-presents-building-scalable-social-features-with-serverless-architecture/cohost-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada/' },
      { name: 'Foundations of Language Processing: Tokens to ASTs', date: 'Jul 2025', note: 'Virtual workshop.', href: 'https://gdg.community.dev/events/details/google-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada-presents-foundations-of-language-processing-from-tokens-to-asts/cohost-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada/' },
      { name: 'Intro to Blockchain and Polkadot', date: 'Jun 2025', note: 'Beginner-friendly blockchain workshop.', href: 'https://gdg.community.dev/events/details/google-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada-presents-blockchain-gdg-on-campus-sheridan-college-presents-intro-to-blockchain-and-polkadot/cohost-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada/' },
      { name: 'BearHacks 2025', date: 'Mar 2025', note: 'Sheridan\'s first hybrid hackathon. All preparations done within a month.', href: 'https://gdg.community.dev/events/details/google-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada-presents-build-with-ai-bearhacks-2025/' },
      { name: 'Google Solution Challenge 2025 Info Session', date: 'Mar 2025', note: 'Virtual: forming teams and tackling real-world problems.', href: 'https://gdg.community.dev/events/details/google-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada-presents-google-solution-challenge-2025-north-america-info-session/' },
      { name: 'Blind LeetCode 75 Jam', date: 'Mar 2025', note: 'Group session on the Blind 75 problems.', href: 'https://gdg.community.dev/events/details/google-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada-presents-gdg-on-campus-sheridan-college-blind-leetcode-75-jam/' },
      { name: 'March Monthly Meetup: Kaggle Workshop', date: 'Mar 2025', note: 'Hands-on Kaggle AI and ML workshop, then a LeetCode competition.', href: 'https://gdg.community.dev/events/details/google-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada-presents-gdg-on-campus-sheridan-college-monthly-meetup-build-with-ai-1/' },
      { name: 'Kaggle Week 2: Build with AI', date: 'Feb 2025', note: 'Pandas and intermediate ML, part of the ML Study Jam.', href: 'https://gdg.community.dev/events/details/google-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada-presents-gdg-on-campus-kaggle-week-2-build-with-ai/' },
      { name: 'February Monthly Meetup: ML Study Jam Kickoff', date: 'Feb 2025', note: 'Kickoff for the ML Study Jam and Kaggle path.', href: 'https://gdg.community.dev/events/details/google-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada-presents-gdg-on-campus-sheridan-college-monthly-meetup-build-with-ai/' },
      { name: 'Hackville 2025', date: 'Jan 2025', note: 'Organized TensorFlow workshop and crafted Google Cloud prize track.', href: 'https://gdg.community.dev/events/details/google-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada-presents-build-with-ai-hackville-2025/' },
      { name: 'November Monthly Meetup: Google Cloud Lab', date: 'Nov 2024', note: 'Google Cloud lab and Launchpad insights.', href: 'https://gdg.community.dev/events/details/google-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada-presents-gdg-on-campus-sheridan-college-monthly-meetup/' },
      { name: 'DevFest 2024', date: 'Nov 2024', note: 'Partnered with GDG Mississauga', href: 'https://gdg.community.dev/events/details/google-gdg-mississauga-presents-gdg-mississauga-x-gdg-sheridan-devfest-2024/cohost-gdg-on-campus-sheridan-college-trafalgar-road-campus-oakville-canada/' },
    ],
  },
  {
    logo: pic('leadership/visionhacks', 'logo'),
    images: pics('leadership/visionhacks'),
    name: 'VisionHacks', num: '05', company: 'VISIONHACKS', section: 'COMMAND LOG',
    meta: 'Jan 30, 2027 / Sheridan College, Oakville',
    soon: true,
    intro: "Ontario's largest computer vision hackathon.",
    call: {
      text: 'Want to sponsor or partner with us? Reach out at',
      link: 'visionhacks.team@gmail.com',
      href: 'mailto:visionhacks.team@gmail.com?subject=VisionHacks%20Partnership',
    },
    cards: [],
    btn: { label: 'VISIONHACKS WEBSITE', href: 'https://www.visionhacks.com/' },
  },
  {
    logo: pic('leadership/bearhacks-2026', 'logo'),
    images: pics('leadership/bearhacks-2026'),
    lead: true,
    name: 'BearHacks 2026', num: '04', company: 'BEARHACKS 2026', section: 'COMMAND LOG',
    meta: 'Co-Director',
    cards: [
      ['EVENT', "Co-directed Mississauga's largest hackathon; leading 7 teams of 41 organizers to host 300+ participants over 36 hours."],
      ['RECORD TURNOUT', '700+ applications, and 100+ RSVPs within an hour of sending acceptances, a record for hackathons at Sheridan.'],
      ['SPONSORS', '22 sponsors, including the City of Mississauga, Scotiabank, Tangerine, ElevenLabs, siberX and Red Bull, and $10,000 in prizes.'],
      ['RECOGNITION', 'Nominated for the Bruno Team Leadership Award; covered by INSAUGA.'],
    ],
    // INSAUGA's coverage of the event.
    stats: [{ value: '300+', label: 'hackers' }, { value: '700+', label: 'applications' }, { value: '22', label: 'sponsors' }, { value: '$10K', label: 'in prizes' }],
    btn: { label: 'INSAUGA ARTICLE', href: 'https://www.insauga.com/36-hour-hackathon-draws-200-participants-to-mississauga/' },
  },
  {
    logo: pic('leadership/sheridan-datathon-2025', 'logo'),
    images: pics('leadership/sheridan-datathon-2025'),
    lead: true,
    name: 'Sheridan Datathon 2025', num: '03', company: 'SHERIDAN DATATHON 2025', section: 'COMMAND LOG',
    meta: 'Founder',
    cards: [
      ['FOUNDED', 'Founded and led the largest event in GDG Sheridan history over eight months. Managed 50+ organizers and volunteers, and handling sponsorships, design, workshops, prize tracks, budget and logistics.'],
      ['TURNOUT', '200+ participants and 37 projects. RSVPs passed 300 and check-ins hit the 200-person venue cap within 2 hours.'],
      ['THEME', 'Data Science for Social Good, built around the 17 UN Sustainable Development Goals.'],
      ['JUDGING', 'Recruited and briefed 12 judges and 8 mentors, and ran 5 workshops and the demos for all 37 teams.'],
    ],
    extra: '',
    stats: [{ value: '200+', label: 'participants' }, { value: '37', label: 'projects' }, { value: '50+', label: 'organizers and volunteers' }, { value: '12', label: 'judges' }],
    btn: { label: 'READ THE BEHIND THE SCENES', href: 'https://www.linkedin.com/pulse/organizing-sheridan-datathon-2025-behind-the-scenes-aleem-dcdwe/' },
  },
  {
    logo: pic('leadership/bearhacks-2025', 'logo'),
    images: pics('leadership/bearhacks-2025'),
    lead: true,
    name: 'BearHacks 2025', num: '02', company: 'BEARHACKS 2025', section: 'COMMAND LOG',
    meta: 'Co-organizer and mentor / GDG Sheridan Outreach Lead / Apr 2025',
    cards: [
      ['GOOGLE SPONSORSHIP', 'Secured $1,750+ from Google and set up the Best Use of TensorFlow prize track and two technical workshops.'],
      ['LOGISTICS', "Ran registrations and participant check-in for 260+ hackers at Sheridan's first hybrid hackathon."],
      ['MENTORING', 'Mentored teams on ASP.NET Core and React.'],
    ],
    extra: 'Co-organized by GDG Sheridan, the Sheridan Computer Science Club and the Pixel Perfect Club, and prepared in a month.',
    stats: [{ value: '260+', label: 'hackers checked in' }, { value: '$1,750+', label: 'raised from Google' }],
  },
  {
    logo: pic('leadership/hackville-2025', 'logo'),
    images: pics('leadership/hackville-2025'),
    name: 'Hackville 2025', num: '01', company: 'HACKVILLE 2025', section: 'COMMAND LOG',
    meta: 'VP of Technology / Sheridan Hackademics Club / Mar 2024 to Jan 2025',
    cards: [
      ['WEBSITE', "On the technology team that built hackville.io for Sheridan's flagship 36-hour hackathon."],
      ['GOOGLE SPONSORSHIP', 'Helped secure Google as a sponsor: a TensorFlow workshop and a Best Use of Google Cloud prize track ($520).'],
      ['SPEAKERS AND JUDGING', 'Created the prize track, recruited and prepped speakers, and assisted the judges.'],
      ['CHECK-IN', 'Checked in participants: 15% more than the year before.'],
    ],
    extra: 'Hackville 2023 participant, 2024 winner, 2025 organizer.',
    stats: [{ value: '15%', label: 'more check-ins than the year before' }, { value: '$520', label: 'Google Cloud prize track' }],
  },
];

export interface Blog {
  id: string;
  title: string;
  /** Short name for the post list. */
  short: string;
  /** Publish date, YYYY-MM-DD. */
  date: string;
  /** Where it's published, shown on the read button. */
  site: string;
  href: string;
  /** One line from the post itself, shown as a pull quote. */
  quote?: string;
  summary: string;
  /** The post's section headings, in order. */
  sections: string[];
  /** Cover image. Falls back to the first of `images`, then a placeholder. */
  cover?: string;
  /** 'contain' shows the whole cover (wide diagrams); default fills and crops. */
  coverFit?: 'contain';
  /** Figures from the post, shown as a gallery that opens full screen. */
  images?: SlideData[];
  /** Related project id: adds a button to it, and the project links back. */
  project?: string;
  /** Kept in the data but left off the site (no list entry, no page). */
  hidden?: boolean;
}

/** Blog posts, newest first. Images come from media/blogs/<id>/: `cover.*` is the cover, every other
 *  image is a figure (captions from file names). */
const ALL_BLOGS: Blog[] = [
  {
    id: 'building-proprio',
    title: 'Building Proprio',
    short: 'Building Proprio',
    date: '2026-11-13',
    site: 'DEV',
    href: 'https://dev.to/taimooraleem/building-proprio-bbb',
    quote: 'A number that good deserves a hard second look before I build anything on top of it.',
    summary:
      'Part 1 of my build-in-public series on turning a machine learning research project into a real smartwatch product. ' +
      'It starts from a study that recognized barbell exercises and counted reps from a wrist sensor, and from my own rebuild of its pipeline, ' +
      'whose 99.9% accuracy made me suspicious rather than happy. Then it covers the gap between a study and a product, ' +
      'who actually needs one, the five parts of Proprio, and the roadmap from proving it works on a real Galaxy Watch to making it useful.',
    sections: [
      'Where This Started', 'The Original Work', 'How the Original Pipeline Works', 'From Study to Product',
      'Who Actually Needs This', 'Meet Proprio', 'The Roadmap', 'Limitations', "What's Next",
    ],
    cover: pic('blogs/building-proprio', 'cover'),
    coverFit: 'contain',
    images: slides('blogs/building-proprio'),
    project: 'proprio',
    hidden: true,
  },
  {
    id: 'datathon-behind-the-scenes',
    title: 'Organizing Sheridan Datathon 2025: A Behind-The-Scenes Recap',
    short: 'Datathon Recap',
    date: '2025-12-01',
    site: 'LinkedIn',
    href: 'https://www.linkedin.com/pulse/organizing-sheridan-datathon-2025-behind-the-scenes-aleem-dcdwe/',
    quote: '',
    summary:
      'How Sheridan Datathon 2025 went from an idea on a call in April to the largest event GDG Sheridan has hosted: ' +
      '200+ participants, 37 projects, 50+ organizers and volunteers and $3,750 in prizes. ' +
      'It covers building the team, switching from a hackathon to a datathon, the SD card branding, outreach, ' +
      'sponsorships and catering, both event days, and a judging process that pushed the closing ceremony to 9 PM.',
    sections: [
      'Team Formation', 'Ideation', 'Design', 'Outreach', 'Sponsorships', 'Catering',
      'Marketing', 'Day 1: Saturday', 'Day 2: Sunday', 'Demos and Judging', 'Epilogue',
    ],
    cover: pic('blogs/datathon-behind-the-scenes', 'cover'),
    images: slides('blogs/datathon-behind-the-scenes'),
  },
  {
    id: 'capstone-journey',
    title: "My Capstone's Journey from EOI to the First Place Award",
    short: 'Capstone Journey',
    date: '2025-09-10',
    site: 'Medium',
    href: CAPSTONE_POST,
    quote: '',
    summary:
      'How AI Cricket Coach went from an expression of interest, one of 7 approved out of 30, to first place at Sheridan.',
    sections: [
      'Expression of Interest', 'Ideation', 'Domain Research', 'Software Design',
      'Development', 'Testing', 'Challenges and Areas of Improvement', 'Final Remarks',
    ],
    // Hosted on Medium: the cover and figures load from Medium's servers.
    cover: 'https://cdn-images-1.medium.com/max/796/1*Yt9QYGFaLh2eKyN7piY0pw.png',
    images: [
      { src: 'https://cdn-images-1.medium.com/max/1024/1*RQnvEcqm2fz9YJa0Qf2EWA.png', label: 'Brainstorming mind map' },
      { src: 'https://cdn-images-1.medium.com/max/960/1*Oca6dm0OQziUvGY69Gf8UQ.gif', label: 'Speed estimation example' },
      { src: 'https://cdn-images-1.medium.com/max/796/1*Yt9QYGFaLh2eKyN7piY0pw.png', label: 'Trajectory mapped onto the pitch' },
      { src: 'https://cdn-images-1.medium.com/max/1024/1*HkrQha-8aOx9ze2uiV8uzA.png', label: 'Ideal shot logic' },
      { src: 'https://cdn-images-1.medium.com/max/1024/1*MaXlrorzw0CK7haIH4Q0MA.gif', label: 'Testing at the nets' },
    ],
    project: 'cricket',
  },
];

/** The posts shown on the site, newest first. */
export const BLOGS: Blog[] = ALL_BLOGS.filter((b) => !b.hidden);

export const blogCover = (b: Blog) => b.cover ?? b.images?.[0]?.src;
export const blogSlides = (b: Blog): SlideData[] =>
  b.images?.length ? b.images : [{ src: blogCover(b), label: b.title }];
/** '2025-09-10' -> 'SEP 10, 2025' */
export const blogDate = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase();

/** The resume shown on the Resume page, served from Google Drive (shared as "anyone with the link"). */
export const RESUME = {
  label: '',
  note: '',
  /** Same PDF served from this site (api/resume.js), shown in the browser's PDF viewer at full width on desktop. */
  inline: '/api/resume#zoom=100&navpanes=0',
  /** Google Drive's embedded viewer (used on mobile, where browsers can't show PDFs in a frame). */
  preview: `https://drive.google.com/file/d/${RESUME_DRIVE_ID}/preview`,
  /** Drive's rendered image of the (one-page) resume: shown on mobile at the screen's width. */
  image: `https://drive.google.com/thumbnail?id=${RESUME_DRIVE_ID}&sz=w1600`,
  /** Opens in Drive. */
  view: `https://drive.google.com/file/d/${RESUME_DRIVE_ID}/view`,
  /** Direct PDF download. */
  download: `https://drive.google.com/uc?export=download&id=${RESUME_DRIVE_ID}`,
};

/** What each skill was used for in each project: "<skill>|<project>" -> one line. */
export const SKILL_USE: Record<string, string> = {
  'Python|Proprio': 'The workout_ml package: data loading, feature pipelines, leave one person out evaluation, the rep counter and the inference service.',
  'Python|Cricket Coach': 'The computer vision and ML back end: ball tracking, pitch mapping and the shot recommendation model, served on Cloud Run.',
  'Python|Ember': 'Edge inference on a Google Coral TPU: MobileNet SSD detections checked against live depth, plus thermal victim detection.',
  'C# / .NET|Dayforce': 'REST APIs for the Wallet Gateway microservices, with the retry, timeout and re queue handling that cut failed tip transactions by 90%.',
  'Java|Mercato': 'Spring Boot microservices for products, orders, inventory and notifications, behind a Spring Cloud Gateway that validates Keycloak JWTs.',
  'Java|Proprio': 'core-api in Spring Boot: auth, sessions, labels and history, built contract first from an OpenAPI spec.',
  'TypeScript|BearHacks site': 'The BearHacks 2026 event site in React; it reached 12.49k monthly visits across 84 countries.',
  'TypeScript|Rocky': 'The Next.js parent dashboard and the Simulation Studio that drives the alert pipeline from laptop sensors.',
  'TypeScript|Skill Squirrel': 'The React Badge Maker UI with live previews and state driven customization.',
  'C++|Ember': 'HUD compositing over the camera feed with OpenCV, and multi threaded sensor fusion on Linux.',
  'Kotlin|Ember': 'A Wear OS app that streams heart rate, SpO2, skin temperature and heading from the watch to the HUD.',
  'Kotlin|Rocky': 'A Wear OS watch app for heart rate and fall detection.',
  'Kotlin|Proprio': 'The Wear OS recorder and phone app (Jetpack Compose) that capture 50 Hz accelerometer and gyroscope sessions.',
  'SQL|Dayforce': 'Efficient SQL queries behind the Wallet Gateway REST APIs.',
  'PyTorch|Proprio': 'A 1D CNN with on the fly rotation augmentation, exported to ONNX.',
  'scikit learn|Proprio': 'Feature pipelines and classical models, evaluated leave one person out so no lifter leaks between train and test.',
  'scikit learn|Cricket Coach': 'The Random Forest model that recommends the best shot for each delivery.',
  'OpenCV|Ember': 'Compositing detections, vitals and navigation onto the helmet HUD.',
  'OpenCV|Cricket Coach': 'Ball tracking and the perspective transform that maps each delivery onto a top down pitch.',
  'MLflow and DVC|Proprio': 'MLflow tracks runs and models, DVC versions the datasets, and every run records the data hash and git commit.',
  'LLM tooling|Rocky': 'Self hosted Mixtral 8x22B on Vultr through Ollama for private safety analysis, with Gemini writing the parent report.',
  'LLM tooling|Voxel': 'Meshy text to 3D generation through a Dart proxy, placed in AR by the Flutter app.',
  'LLM tooling|Prismarine': 'Gemini embeddings and search grounding, Snowflake Cortex translation and ElevenLabs audio summaries.',
  'Kafka|Dayforce': 'Event driven ETL pipelines for live POS tip transactions.',
  'Kafka|Mercato': 'order-service publishes Avro OrderPlacedEvents that notification-service consumes to send confirmation emails.',
  'Spring Boot|Mercato': 'Four services plus a Spring Cloud Gateway with JWT validation and circuit breaking.',
  'Spring Boot|Proprio': 'core-api for auth, sessions, labels and history.',
  'Docker|Mercato': 'Docker Compose for Keycloak, MongoDB, MySQL, Kafka and the schema registry.',
  'Docker|Proprio': 'A Compose stack for core-api, the inference service, PostgreSQL and RabbitMQ.',
  'GCP and Terraform|Cricket Coach': 'Cloud Run for CV and ML inference, Cloud Storage for videos, and Firestore for users, sessions and feedback.',
  'Azure|Dayforce': 'Azure DevOps CI/CD pipelines, and Azure Functions that cut manual recovery by 80%.',
  'Azure|Skill Squirrel': 'Azure AI Vision OCR and Azure OpenAI image generation for badge enhancement.',
  'RabbitMQ|Proprio': 'Upload to inference events with retries and a dead letter queue.',
};

export const skillUse = (skill: string, where: string) => SKILL_USE[`${skill}|${where}`] ?? '';

/** Where a "used in" name on the Skills page leads: a project, an Experience chapter or a Leadership chapter. */
export type Place = { project: string } | { experience: number } | { leadership: number };
export function skillPlace(name: string): Place | undefined {
  const project: Record<string, string> = {
    Ember: 'ember', Proprio: 'proprio', Mercato: 'mercato', Rocky: 'rocky', Prismarine: 'prismarine', Voxel: 'voxel', 'Cricket Coach': 'cricket',
  };
  if (project[name]) return { project: project[name] };
  if (name === 'Dayforce') return { experience: experienceIndex('DAYFORCE') };
  if (name === 'Skill Squirrel') return { experience: experienceIndex('SKILL SQUIRREL') };
  if (name === 'BearHacks site') return { leadership: leadershipIndex('BearHacks 2026') };
  return undefined;
}

export const SKILLS: [string, [string, string[]][]][] = [
  ['LANGUAGES', [
    ['Python', ['Proprio', 'Cricket Coach', 'Ember']], ['C# / .NET', ['Dayforce']], ['Java', ['Mercato', 'Proprio']],
    ['TypeScript', ['BearHacks site', 'Rocky', 'Skill Squirrel']], ['C++', ['Ember']], ['Kotlin', ['Ember', 'Rocky', 'Proprio']], ['SQL', ['Dayforce']],
  ]],
  ['ML AND AI', [
    ['PyTorch', ['Proprio']], ['scikit learn', ['Proprio', 'Cricket Coach']], ['OpenCV', ['Ember', 'Cricket Coach']],
    ['MLflow and DVC', ['Proprio']], ['LLM tooling', ['Rocky', 'Voxel', 'Prismarine']],
  ]],
  ['SYSTEMS AND CLOUD', [
    ['Kafka', ['Dayforce', 'Mercato']], ['Spring Boot', ['Mercato', 'Proprio']], ['Docker', ['Mercato', 'Proprio']],
    ['GCP and Terraform', ['Cricket Coach']], ['Azure', ['Dayforce', 'Skill Squirrel']], ['RabbitMQ', ['Proprio']],
  ]],
];

export const PROFILE = {
  name: 'TAIMOOR ALEEM',
  role: 'AI Engineer / Software Developer',
  status: 'Open to new grad roles',
  /** Current quest: the bar under your name (top right) fills one segment per finished phase. Update `done` as phases ship. */
  quest: { name: 'Proprio', done: 5, of: 14, project: 'proprio' },
  bio: '',
  now: {
    title: 'Founding Engineer, IgnisXR',
    text: 'Building Ember: an XR helmet for firefighters: edge AI, multi threaded sensor fusion and AR-powered navigation.',
  },
  stats: [
    // meter: how many of the 10 bar segments under the tile light up.
    { value: '13', label: 'Honours & Awards', caption: 'mostly hackathons', meter: 9 },
    { value: '21', label: 'Events Organized', caption: 'Google Developer Group - Sheridan', meter: 8 },
    { value: '1000+', label: 'Hackers hosted', caption: 'BearHacks / Datathon / Hackville', meter: 10 },
    { value: '22', label: 'Sponsors closed', caption: 'BearHacks 2026', meter: 9 },
  ],
  facts: [
    ['Based in', 'Toronto, ON'],
    ['Education', "Hon. BCS, Data Analytics / Sheridan '26"],
    ['Focus', 'Backend Systems / ML / CV'],
    ['Honours', 'Valedictorian Nominee'],
  ] as [string, string][],
};

export const SOCIAL = {
  spotify: 'https://open.spotify.com/user/jrlooyy8uvskrw9b4fqugh32o',
  youtube: 'https://youtube.com/@taimoorrr',
  strava: 'https://strava.app.link/fI1Nj7S127b',
  vsco: 'https://vsco.co/taimooraleem',
};

/** Icon links under the profile portrait. */
export const PROFILE_LINKS = [
  { id: 'linkedin', label: 'LinkedIn', href: 'https://www.linkedin.com/in/taimooraleem/' },
  { id: 'github', label: 'GitHub', href: GH },
  { id: 'devpost', label: 'Devpost', href: 'https://devpost.com/TaimoorAleem' },
  { id: 'devto', label: 'DEV', href: 'https://dev.to/taimooraleem' },
];

export interface Hobby {
  label: string;
  /** Small line under the label. */
  detail?: string;
  /** Photos for the overlay slideshow. Placeholders show until you add some. */
  images?: string[];
  /** Opens this link instead of a slideshow. */
  href?: string;
  /** Name of the site the link goes to, e.g. 'Spotify'. */
  site?: string;
  /** The background music is muted while the visitor is away at the link (it has its own sound). */
  mutesMusic?: boolean;
  /** A list under the label instead of `detail`; an item with `href` links out on its own. */
  items?: { name: string; href?: string; site?: string }[];
}

/** Profile > Hobbies & interests. */
/** Photo slideshows on hobby tiles. Off for now: photo hobbies show as plain tiles. */
export const HOBBY_PHOTOS = false;

export const HOBBIES: Hobby[] = [
  { label: 'Running', href: SOCIAL.strava, site: 'Strava' },
  { label: 'Photography', href: SOCIAL.vsco, site: 'VSCO' },
  {
    label: 'Gaming', href: SOCIAL.youtube, site: 'YouTube', mutesMusic: true,
    items: [
      { name: 'Titanfall 2' }
    ],
  },
  {
    label: 'Music', href: SOCIAL.spotify, site: 'Spotify',
    items: [{ name: 'Indie Rock' }, { name: 'Metal Rock' }, { name: 'Psychedelic Rock' }],
  },
  { label: 'Sports', items: [{ name: 'Squash' }, { name: 'Cricket' }] },
  { label: 'Cooking', images: [] }
];

export const hobbySlides = (h: Hobby): SlideData[] =>
  h.images?.length
    ? h.images.map((src, i) => ({ src, label: `${h.label} ${i + 1}` }))
    : [1, 2, 3].map((n) => ({ label: `${h.label} photo ${n}` }));

export const LINKS: { label: string; value: string; short: string; href: string; gold?: boolean }[] = [
  { label: 'Email', value: EMAIL, short: EMAIL, href: `mailto:${EMAIL}` },
  { label: 'LinkedIn', value: 'linkedin.com/in/TaimoorAleem', short: 'in/TaimoorAleem', href: 'https://linkedin.com/in/TaimoorAleem' },
  { label: 'Instagram', value: '@taimoorraleem', short: '@taimoorraleem', href: 'https://www.instagram.com/taimoorraleem/' },
];

/** Home page "Currently working on" list. `project` opens that project; `experience` / `leadership`
    open that Experience / Leadership chapter. */
export const NOW_WORKING: { label: string; project?: string; experience?: number; leadership?: number }[] = [
  { label: 'Ember at IgnisXR: Edge AI for firefighter helmets', experience: experienceIndex('IGNISXR') },
  { label: "VisionHacks: Organizing Ontario's Largest Computer Vision hackathon", leadership: leadershipIndex('VisionHacks') },
];
