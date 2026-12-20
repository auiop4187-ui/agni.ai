import type { PlanDefinition, TierId } from '../types.ts';

export const PLANS: PlanDefinition[] = [
  {
    id: 'balance',
    name: 'Agni Balance',
    tagline: 'Instant, clear answers on any topic — fast and free.',
    audience: 'For everyday questions & quick help',
    monthlyPrice: 0,
    annualPrice: 0,
    dailyLimitLabel: '20 queries / day',
    thinkingLabel: 'Instant speed',
    accuracyLabel: 'Fast answer',
    shortSpec: 'Instant · Fast',
    responseDepth: 'Concise, direct solutions',
    sourcesLabel: 'Optional Web Search toggle',
    highlights: [
      'Fastest responses across science, coding, writing, and more',
      'Full general-knowledge assistant with zero topic limits',
      'Personal Agni ID and saved local chats',
      'Voice input, read-aloud, and light/dark themes',
    ],
  },
  {
    id: 'plus',
    name: 'Agni Plus',
    tagline: 'Faster step-by-step reasoning with richer context and examples.',
    audience: 'For learners, builders & creators',
    monthlyPrice: 9,
    annualPrice: 7,
    dailyLimitLabel: '120 queries / day',
    thinkingLabel: 'Balanced reasoning',
    accuracyLabel: 'Verified detail',
    shortSpec: 'Balanced · Deeper',
    responseDepth: 'Structured guides, code & explanations',
    sourcesLabel: 'Web Search + automatic URL reading',
    highlights: [
      'Balanced thinking depth with fast streaming',
      'Clear step-by-step logic, examples, and edge cases',
      'File uploads for images, PDFs, and text documents',
      'Interactive Study Studio quizzes and flashcards',
    ],
  },
  {
    id: 'pro',
    name: 'Agni Pro',
    tagline: 'Fast deep reasoning for complex questions, analysis, and strategy.',
    audience: 'For researchers, engineers & analysts',
    monthlyPrice: 24,
    annualPrice: 19,
    dailyLimitLabel: 'Unlimited queries',
    thinkingLabel: 'Deep reasoning',
    accuracyLabel: 'High accuracy',
    shortSpec: 'Deep · High accuracy',
    responseDepth: 'Thorough analysis, tables & trade-offs',
    sourcesLabel: 'Web Search + URL context + Imagine Studio',
    highlights: [
      'Highest accuracy and depth while still streaming fast',
      'Multi-perspective analysis, trade-offs, and comparison tables',
      'Full access to Agni Imagine vector artwork generator',
      'Markdown export and saved notes across chats',
    ],
  },
];

export const PLAN_MAP: Record<TierId, PlanDefinition> = {
  balance: PLANS[0],
  plus: PLANS[1],
  pro: PLANS[2],
};

export const QUICK_PROMPTS = [
  {
    era: 'Science & Ideas',
    text: 'Explain how quantum computing differs from classical computing using a simple analogy.',
  },
  {
    era: 'Code & Tech',
    text: 'Write a clean Python function to check if a string is a palindrome and explain its complexity.',
  },
  {
    era: 'Writing & Strategy',
    text: 'Help me draft a concise, persuasive 1-paragraph email pitching a new project idea.',
  },
  {
    era: 'Everyday Learning',
    text: 'Give me a practical 7-day plan to build a consistent deep-focus study routine.',
  },
];
