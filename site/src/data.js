// All content for the metro ride. Each stop is one station on the line; the 3D city and the side panel both read it.

export const profile = {
  name: 'Suresh',
  fullName: 'Lingala Suresh',
  email: 'lingalasuresh0606@gmail.com',
  linkedin: 'https://www.linkedin.com/in/lingalasuresh',
  github: 'https://github.com/suresh123-git',
  resume: './resume/Suresh_Lingala_AI_Engineer.pdf',
  resumeFile: 'Suresh_Lingala_AI_Engineer.pdf',
  // The classic, scrollable portfolio.
  portfolio: 'https://sureshlingala.onrender.com',
  // the same career as a 3D supermarket to walk through (repo: suresh-portfolio-store)
  store: 'https://suresh-portfolio-store.onrender.com',
  // shown at the Entrance and the Checkout, and on the plain page
  hiring: {
    headline: 'Open to senior backend and agentic AI roles',
    details: ['Senior Software Engineer · Backend', 'Agentic AI engineer', 'Based in Hyderabad, India'],
  },
}

export const colors = {
  sun: '#ffcf4d',
  sunDeep: '#ffb41f',
  teal: '#0f9b8e',
  tomato: '#ff5a36',
  plum: '#7b4fd6',
  ink: '#2b1d16',
  cream: '#fdf6e3',
  creamDeep: '#f3e4c2',
  paper: '#ffffff',
}

// "How this store was built": shown on a staff-only board by the entrance and in the entrance panel.
export const build = {
  title: 'How this city was built',
  lines: [
    ['Engine', 'React 19 + React Three Fiber (three.js)'],
    ['3D models', 'Modelled in Blender from Python scripts, with CC0 scans from Poly Haven'],
    ['Materials', 'Photo-scanned textures and a real sky for lighting'],
    ['Motion', 'the train glides one station per gesture'],
    ['Content', 'one data file drives the city and the side panel'],
  ],
  repo: 'https://github.com/suresh123-git',
}

export const ticker =
  'NOW HIRING? ME.   ·   4+ YEARS OF BACKEND   ·   KAFKA · NESTJS · AWS   ·   LANGGRAPH · MCP · RAG   ·   RUNNER-UP, GOOGLE BUILD WITH AI 2026   ·   FRESH CODE DAILY   ·   '

export const stops = [
  {
    id: 'entrance',
    no: '00',
    label: 'Entrance',
    color: 'sun',
    kicker: 'Station 00 · Welcome aboard',
    title: "I'm Suresh.",
    role: 'Senior Software Engineer · Backend & Agentic AI',
    summary:
      'Seven stops, 4+ years of backends that hold up under load and AI agents that think. Press Next to ride to the next station, drag to look around, or press Auto ride for the full tour.',
    items: [
      { tag: 'Experience', price: '4+ yrs', text: 'Cloud-native backends in Node.js, NestJS, Kafka and AWS, and now agentic AI with LangGraph, MCP and RAG.' },
      { tag: 'Now at', price: 'Coforge', text: 'Senior Software Engineer at Coforge, building for Eli Lilly. Before that, nearly four years at Akrivia Automation.' },
      { tag: 'Based in', price: 'Hyderabad', text: 'Hyderabad, India. Open to senior backend and agentic AI roles.' },
      { tag: 'Also built', price: '10+ modules', text: 'mYuktra (myuktra.com): a cloud-based school management SaaS with 10+ modules across web and mobile, on Angular, NestJS and PostgreSQL, with an end-to-end notification service on BullMQ and Redis.' },
    ],
    link: { label: 'Visit mYuktra (myuktra.com)', href: 'https://myuktra.com/' },
  },
  {
    id: 'coforge',
    no: '01',
    label: 'Coforge',
    color: 'sun',
    prop: 'printer',
    brands: ['Node.js', 'ECS', 'DynamoDB', 'S3', 'Fargate', 'LangGraph', 'MCP', 'RAG', 'LangSmith', 'IAM', 'Agentic AI', 'Sitemaps', 'PDF render', 'Crawling', 'Mentoring', 'Code review'],
    kicker: 'Station 01 · 2026 – now',
    title: 'Coforge',
    role: 'Senior Software Engineer · for Eli Lilly',
    summary: 'A global IT services company. I build for Eli Lilly, lead agentic AI work and mentor the engineers around me.',
    items: [
      {
        tag: 'Sitemap to PDF',
        price: '2h → 10 min',
        text: 'Designed and built a Node.js and React service that crawls website sitemaps and renders industry-standard PDFs with Playwright. A manual process that took 2 hours now runs in 10 minutes.',
        story: {
          title: 'Websites to PDFs, thousands a day',
          kicker: 'Case study · Coforge, for Eli Lilly',
          problem: [
            'Website pages had to be captured as industry-standard PDFs, and capturing them was largely manual work.',
            'Crawl load comes in bursts, and the team did not want to run a database server for it.',
          ],
          design: [
            'I own the design and core build: a Node.js tool that reads a website\'s sitemap, crawls every page and renders each one to PDF.',
            'It runs as tasks on AWS ECS/Fargate, and the finished PDFs are stored in S3.',
            'Crawl and render state lives in DynamoDB: serverless, scales on demand, and its fast key lookups suit how the state is tracked.',
            'Fargate tasks reach DynamoDB and S3 through IAM roles, with no database credentials to manage.',
          ],
          flow: [
            ['Website sitemap'],
            ['Crawler|Node.js on Fargate'],
            ['PDF renderer'],
            ['S3|the PDFs', 'DynamoDB|crawl state'],
          ],
          result: [
            ['2h → 10m', 'for the sitemap-to-PDF job'],
            ['1000s', 'of PDFs generated a day'],
            ['0', 'database servers or credentials to run'],
          ],
        },
      },
      { tag: 'At scale', price: '1000s/day', text: 'Runs on AWS ECS/Fargate, DynamoDB and S3, generating thousands of PDFs a day, shipped through GitHub Actions and CloudFormation with Azure AD SSO and role-based access.' },
      {
        tag: 'Why DynamoDB?',
        price: 'Serverless',
        text: "Crawl load comes in bursts and we didn't want to run a database server. DynamoDB is serverless and scales on demand, its fast key lookups suit how we track crawl and render state, and Fargate tasks reach it through IAM roles with no database credentials to manage.",
      },
      { tag: 'Agentic AI', price: 'LangGraph', text: 'Design multi-level agentic AI workflows in LangGraph that integrate the team\'s applications as MCP servers under one orchestration layer, with RAG for context and LangSmith for observability.' },
      { tag: 'Mentoring', price: 'Code review', text: 'Mentor junior engineers and review their pull requests.' },
    ],
  },
  {
    id: 'akrivia',
    no: '02',
    label: 'Akrivia',
    color: 'teal',
    prop: 'kafka',
    brands: ['NestJS', 'Kafka', 'Redis', 'GraphQL', 'Lambda', 'Jest', 'Express', 'Docker', 'Node.js', 'TypeScript', 'REST', 'Microservices', 'CI/CD', 'Caching', 'Events', 'Indexing'],
    kicker: 'Station 02 · 2021 – 2026',
    title: 'Akrivia Automation',
    sign: 'Akrivia',
    role: 'Intern → Software Development Engineer',
    summary:
      'An HR and workforce platform for large organisations. I started on features and moved into the plumbing: services, events, caching and the cloud bill.',
    items: [
      { tag: 'Microservices', price: '−40% deploys', text: 'Migrated an Express.js monolith to NestJS microservices. Deployment time dropped by 40%.' },
      {
        tag: 'Kafka',
        price: '100K+/day',
        text: 'Rebuilt scheduling on Apache Kafka so 100K+ daily transactions sync through events, automating 95% of workflows.',
        story: {
          title: 'From a monolith to events',
          kicker: 'Case study · Akrivia Automation',
          problem: [
            'An HR and workforce platform for large organisations ran on an Express.js monolith, and every release meant deploying all of it.',
            'Thousands of records a second arrived from microservices and biometric devices, and every one had to be kept and replayable.',
          ],
          design: [
            'Split the monolith into NestJS microservices, so each part of the platform deploys on its own.',
            'Rebuilt scheduling on Apache Kafka: services publish events and others consume them, instead of calling each other directly.',
            "Chose Kafka over SQS and RabbitMQ, which drop a message once it's consumed, and over Redis, which keeps data in memory. Kafka's partitioned, durable log gives throughput, ordering per key, and a history that a new service can replay.",
            'Added indexes and Redis caching on the hottest REST endpoints.',
          ],
          flow: [
            ['Biometric devices', 'Microservices'],
            ['Kafka topics|partitioned, durable log'],
            ['Scheduling service', 'Other consumers', 'New services replay'],
          ],
          result: [
            ['−40%', 'deployment time after the move to microservices'],
            ['100K+', 'transactions a day synced through events'],
            ['95%', 'of scheduling workflows automated'],
            ['<200 ms', 'API responses with indexes and Redis caching'],
          ],
        },
      },
      {
        tag: 'Why Kafka?',
        price: 'Replayable',
        text: "Thousands of records a second arrive from microservices and biometric devices, and every one had to be kept and replayable. SQS and RabbitMQ drop a message once it's consumed, and Redis keeps data in memory. Kafka's partitioned, durable log gave us throughput, per-key ordering and a history new services can replay.",
      },
      { tag: 'REST + Redis', price: '<200 ms', text: 'Restructured queries, added indexes and Redis caching. Responses went from seconds to under 200 ms with 3× throughput.' },
      { tag: 'GraphQL', price: '−80% errors', text: 'Built GraphQL APIs for a SaaS mobile platform serving 100K+ daily requests: 40% faster, 80% fewer errors.' },
      { tag: 'AWS Lambda', price: '−30% cost', text: 'Moved workloads to AWS Lambda and cut infrastructure cost by 30%.' },
      { tag: 'Jest + CI', price: '90%+', text: 'Introduced Jest unit tests and wired them into CI/CD, reaching 90%+ coverage.' },
      { tag: 'Timesheet', price: '50K+ users', text: 'As an intern, designed and shipped the Timesheet module end to end, with caching on its hottest APIs. 50K+ people use it.' },
    ],
  },
  {
    id: 'ailab',
    no: '03',
    label: 'AI Lab',
    color: 'tomato',
    prop: 'robot',
    brands: ['Vertex AI', 'Chirp', 'LangGraph', 'MongoDB', 'NestJS', 'React', 'GCP', 'RAG', 'MCP', 'Voice agent', 'Forecasting', 'Inventory', 'Multilingual', 'Speech-to-text', 'Text-to-speech', 'Smart Health'],
    kicker: 'Station 03 · Google Build with AI 2026',
    title: 'Runner-up, nationally',
    sign: 'AI Lab',
    role: 'Smart Health track · Team GHC',
    summary:
      'Government Health Connect: an AI platform for public health centres, built by a six-person team. It started as a hackathon project, went on as a pilot, and placed 2nd nationally at Google Build with AI: Code for Communities.',
    items: [
      { tag: 'Backend', price: 'NestJS', text: 'Architected the inventory management system for a multi-hospital pilot, on NestJS, React and MongoDB on Google Cloud.' },
      { tag: 'Stockouts', price: 'AI forecast', text: 'Built AI-based inventory prediction that flags critical stockouts and recommends medicine redistribution across rural healthcare facilities.' },
      { tag: 'Voice agent', price: 'Multilingual', text: 'Built LangGraph agent nodes for a multi-agent assistant on Vertex AI with a RAG pipeline, and added multilingual voice with Google Chirp speech-to-text and text-to-speech.' },
      { tag: 'Result', price: '2nd in India', text: 'Runner-up, Track 03 Public Health / Smart Health, at Google Build with AI: Code for Communities Demo Day.' },
    ],
    photos: [
      { src: './photos/team-1.jpg', caption: 'Team GHC at Demo Day' },
      { src: './photos/booklet.jpg', caption: 'Runner-up, in the official booklet', tall: true },
      { src: './photos/team-3.jpg', caption: 'After the demo' },
    ],
  },
  {
    id: 'moonlight',
    no: '04',
    label: 'Moonlight',
    color: 'plum',
    prop: 'moon',
    brands: ['/review', '/design', '/ship', 'Skills', 'Rules', 'Cursor', 'Copilot', 'Codex', 'Claude Code', 'Windsurf', '42 commands', '33 skills', 'Standards', 'Adapters', '0 deps', 'MIT'],
    kicker: 'Station 04 · Open source',
    title: 'moonlight',
    role: 'A Claude Code plugin for engineering standards',
    summary:
      'One canonical toolkit of slash commands, skills, rules and standards, with an adapter per IDE, so AI assistants code like a disciplined senior engineer.',
    items: [
      { tag: 'Commands', price: '42', text: 'Slash commands like /review, /design and /production-check.' },
      { tag: 'Skills', price: '33', text: '33 skills, 24 of them stack-aware.' },
      { tag: 'IDEs', price: '5', text: 'Adapters for Claude Code, Cursor, GitHub Copilot, Windsurf and Codex.' },
      { tag: 'Dependencies', price: '0', text: 'Zero runtime dependencies. MIT licensed.' },
    ],
    link: { label: 'View on GitHub', href: 'https://github.com/suresh123-git/engineering-standards-plugin' },
    install: '/plugin marketplace add suresh123-git/engineering-standards-plugin\n/plugin install moonlight@moonlight',
  },
  {
    id: 'stack',
    no: '05',
    label: 'Stack',
    color: 'teal',
    prop: 'jars',
    brands: ['TypeScript', 'RabbitMQ', 'BigQuery', 'Redshift', 'Grafana', 'CloudFront', 'EC2', 'Claude Code', 'LangChain', 'Prometheus', 'BullMQ', 'Vector DB', 'MongoDB', 'Express', 'Copilot', 'Docker'],
    kicker: 'Station 05 · The bazaar',
    title: 'The stack',
    sign: 'Stack',
    role: 'What I reach for, by shelf',
    summary: 'Every tool here has shipped to production with me. One stall per shelf of the toolbox.',
    items: [
      { tag: 'Backend', price: '4 in stock', text: 'Node.js, NestJS, Express.js, TypeScript' },
      { tag: 'APIs & messaging', price: '5 in stock', text: 'REST, GraphQL, Apache Kafka, RabbitMQ, BullMQ' },
      { tag: 'Agentic AI', price: '6 in stock', text: 'LangChain, LangGraph, LangSmith, MCP, RAG, vector databases' },
      { tag: 'AI & voice', price: '3 in stock', text: 'Google Vertex AI, Google Chirp, multilingual agents' },
      { tag: 'Data & caching', price: '6 in stock', text: 'MongoDB, PostgreSQL, DynamoDB, Redis, Redshift, BigQuery' },
      { tag: 'Cloud & DevOps', price: '9 in stock', text: 'AWS Lambda, ECS/Fargate, S3, EC2, CloudFront, GCP, Docker, CloudFormation, GitHub Actions' },
      { tag: 'Testing', price: '4 in stock', text: 'Jest (90%+ coverage), Prometheus, Grafana, LangSmith' },
      { tag: 'AI-assisted dev', price: '4 in stock', text: 'Claude Code, Claude Code plugins, Cursor, GitHub Copilot' },
    ].map((i) => ({ ...i, kicker: 'Stall' })),
  },
  {
    id: 'reviews',
    no: '06',
    label: 'Reviews',
    color: 'plum',
    prop: 'star',
    brands: ['Ownership', 'Calm', 'Mentor', 'Reliable', 'Resilient', 'Tested', 'Clean code', 'Teamwork', 'Architecture', 'Confident', 'Helpful', 'Clear thinking', 'Delivers', 'Leadership', 'Problem solver', 'Focused'],
    kicker: 'Station 06 · The park',
    title: 'Outside voices',
    sign: 'Reviews',
    role: '5 out of 5, from people I have built with',
    summary: 'Four engineers I have worked with, in their own words.',
    reviews: true,
    items: [
      {
        tag: 'Raghu Nodagala',
        price: 'Technical leadership',
        role: 'Senior Software Engineer, Concentrix',
        text: 'Working with Suresh on GHC was a great experience. He naturally took ownership of the architecture, made thoughtful technical decisions with confidence, and never hesitated to help the team through challenging problems. His ability to stay calm, think clearly, and deliver under pressure made him someone we could always rely on.',
      },
      {
        tag: 'LavaRaju Koruprolu',
        price: 'Engineering excellence',
        role: 'Senior Software Engineer, Innovaptive Global Solutions',
        text: "Suresh brings a strong sense of engineering discipline to everything he builds. His code is production-ready, thoughtfully tested, performance-conscious, and maintainable. Beyond his technical contributions, he's generous with code reviews and always willing to share knowledge, helping junior engineers grow along the way.",
      },
      {
        tag: 'Dinesh Mathsa',
        price: 'Innovation & ownership',
        role: 'Senior Software Engineer, American Airlines',
        text: 'Suresh played a pivotal role in bringing our Smart Health platform to life. He architected the backend, drove critical inventory and stockout prediction capabilities, and helped deliver a voice assistant supporting seven languages. Even under intense hackathon deadlines, he kept the team aligned and focused. Our national runner-up achievement speaks to the impact of his contributions.',
      },
      {
        tag: 'Rukmesh Pilla',
        price: 'System architecture',
        role: 'Senior Software Engineer, Etihad Airways',
        text: 'Suresh is the person you want tackling your most challenging backend problems. When our monolithic architecture became a deployment bottleneck, he took the lead in transitioning to NestJS microservices and Kafka, significantly improving deployment efficiency. What sets him apart is his ability to anticipate failure scenarios and design systems that are resilient from the ground up.',
      },
    ].map((i) => ({ ...i, kicker: 'Customer review' })),
  },
  {
    id: 'checkout',
    no: '07',
    label: 'Checkout',
    color: 'tomato',
    prop: 'counter',
    kicker: 'Last stop of the loop · Express hiring',
    title: 'Ready to check out?',
    sign: 'Express hiring',
    role: 'Total: 4+ years of backend & agentic AI',
    summary: 'Last stop before the loop brings you back to the start. Pick a ticket counter to reach me.',
    items: [],
    checkout: true,
  },
]

// ---- the cities across the water: a station's story told in three stops. Their words and figures come from the
// stations above; `color` marks the way in. Stops are numbered straight through all cities, from 1.
const station = (id) => stops.find((s) => s.id === id)
const item = (id, tag) => station(id).items.find((i) => i.tag === tag)
const fromStory = (id, tag, prefix, names) => {
  const { problem, design, flow, result } = item(id, tag).story
  return [
    { id: `${id}-problem`, no: `${prefix}1`, label: 'Problem', title: names[0], text: problem },
    { id: `${id}-design`, no: `${prefix}2`, label: 'Design', title: names[1], flow, list: design },
    { id: `${id}-result`, no: `${prefix}3`, label: 'Result', title: names[2], result },
  ]
}
export const cities = [
  { from: 'akrivia', label: 'Akrivia city', about: 'the Kafka story', stops: fromStory('akrivia', 'Kafka', 'A', ['The monolith', 'The Kafka hub', 'The result']) },
  { from: 'coforge', label: 'Coforge city', about: 'the Sitemap to PDF story', stops: fromStory('coforge', 'Sitemap to PDF', 'C', ['The paper pile', 'The PDF pipeline', 'The result']) },
  {
    from: 'ailab',
    label: 'AI Lab city',
    about: 'the Government Health Connect story',
    stops: [
      { id: 'ailab-centres', no: 'L1', label: 'Centres', title: 'The health centres', text: [station('ailab').summary.split(' It placed')[0], item('ailab', 'Backend').text] },
      {
        id: 'ailab-forecast', no: 'L2', label: 'Forecast', title: 'The forecast and the voice',
        flow: [['Shared inventory|NestJS, MongoDB'], ['AI forecast|before shelves run empty'], ['Move medicine|between facilities']],
        list: [item('ailab', 'Stockouts').text, item('ailab', 'Voice agent').text],
      },
      {
        id: 'ailab-demo', no: 'L3', label: 'Demo Day', title: 'Demo Day', text: [item('ailab', 'Result').text],
        result: [['2nd', 'in India, Smart Health track'], ['Voice', 'multilingual assistant, speech in and out'], ['6', 'people on the team']],
        photos: station('ailab').photos,
      },
    ],
  },
  {
    from: 'moonlight',
    label: 'Moonlight city',
    about: 'the open-source toolkit',
    stops: [
      { id: 'moonlight-toolkit', no: 'M1', label: 'Toolkit', title: 'One toolkit', text: [station('moonlight').summary, item('moonlight', 'Commands').text, item('moonlight', 'Skills').text] },
      {
        id: 'moonlight-adapters', no: 'M2', label: 'Adapters', title: 'The adapters',
        flow: [['moonlight|commands, skills, rules, standards'], ['Adapter|one per IDE'], ['Claude Code', 'Cursor', 'GitHub Copilot', 'Windsurf', 'Codex']],
        text: ['The standards are kept in one place. Each assistant gets them through an adapter of its own.'],
      },
      {
        id: 'moonlight-open', no: 'M3', label: 'Open source', title: 'Open source',
        result: [['42', 'slash commands'], ['33', 'skills, 24 of them stack-aware'], ['5', 'IDEs with an adapter'], ['0', 'runtime dependencies, MIT licensed']],
        link: station('moonlight').link, install: station('moonlight').install,
      },
    ],
  },
]
const PER_CITY = 3
export const cityOf = (n) => (n ? cities[Math.floor((n - 1) / PER_CITY)] : null)
export const cityStop = (n) => cityOf(n)?.stops[(n - 1) % PER_CITY]
export const firstStop = (city) => cities.indexOf(city) * PER_CITY + 1

// What a link's #name asks for: the city stop's number (or 0) and the station it belongs to
export const cityStopFor = (hash) => cities.flatMap((c) => c.stops).findIndex((s) => '#' + s.id === hash) + 1
export const stationFor = (hash) => station(cityOf(cityStopFor(hash))?.from ?? hash.slice(1)) || stops[0]
