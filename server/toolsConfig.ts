import { AIToolDefinition } from './types.ts';

export const AI_TOOLS: AIToolDefinition[] = [
  {
    id: 'ai-chat',
    title: 'AI Chat',
    description: 'Chat with AI assistant',
    category: 'Productivity',
    accentColor: '#10B981',
    iconName: 'MessageSquareText',
    placeholder: 'Ask anything — brainstorm ideas, solve problems, or write drafts...',
    samplePrompt: 'Give me 5 creative app monetization ideas for a student productivity app.',
    systemInstruction:
      'You are AI Tool Hub Assistant, a crisp, helpful, practical AI companion. Give clear, structured, actionable answers.',
  },
  {
    id: 'ai-text-generator',
    title: 'AI Text Generator',
    description: 'Create content in seconds',
    category: 'Writing',
    accentColor: '#8B5CF6',
    iconName: 'PenTool',
    placeholder: 'Describe the article, blog post, or copy you want to generate...',
    samplePrompt: 'Write a compelling blog introduction about how small businesses use AI tools to save 10 hours a week.',
    systemInstruction:
      'You are an expert content writer. Produce engaging, well-structured prose with clear headings and zero filler.',
    options: [
      {
        key: 'tone',
        label: 'Tone',
        choices: ['Professional', 'Conversational', 'Persuasive', 'Storytelling'],
        defaultValue: 'Professional',
      },
      {
        key: 'length',
        label: 'Length',
        choices: ['Short', 'Medium', 'Detailed'],
        defaultValue: 'Medium',
      },
    ],
  },
  {
    id: 'ai-summarizer',
    title: 'AI Summarizer',
    description: 'Summarize long texts',
    category: 'Productivity',
    accentColor: '#F59E0B',
    iconName: 'FileText',
    placeholder: 'Paste any long article, meeting transcript, or essay to summarize...',
    samplePrompt:
      'Artificial intelligence has shifted from isolated research labs into everyday mobile applications. Small teams can now deploy multilingual assistants, automated document parsers, and personalized study aids within days instead of years, provided they manage inference costs through smart caching and tiered access models.',
    systemInstruction:
      'You are a precision summarizer. Return a concise TL;DR followed by key bullet takeaways.',
    options: [
      {
        key: 'format',
        label: 'Output Format',
        choices: ['Bullet Points', 'Executive TL;DR', 'One-Paragraph'],
        defaultValue: 'Bullet Points',
      },
    ],
  },
  {
    id: 'ai-rewriter',
    title: 'AI Rewriter',
    description: 'Rewrite content uniquely',
    category: 'Writing',
    accentColor: '#3B82F6',
    iconName: 'RefreshCw',
    placeholder: 'Paste text you want rewritten for clarity, freshness, or a new style...',
    samplePrompt: 'Our software helps users finish their work faster by giving them templates that are easy to use.',
    systemInstruction:
      'You are an editorial rewriter. Rewrite the provided text to improve flow, clarity, and impact while preserving meaning.',
    options: [
      {
        key: 'style',
        label: 'Rewrite Style',
        choices: ['Polished & Clear', 'Simpler & Friendly', 'Formal Executive', 'Punchy Marketing'],
        defaultValue: 'Polished & Clear',
      },
    ],
  },
  {
    id: 'ai-grammar-checker',
    title: 'AI Grammar Checker',
    description: 'Fix grammar & spelling',
    category: 'Writing',
    accentColor: '#22C55E',
    iconName: 'ShieldCheck',
    placeholder: 'Paste text to check grammar, punctuation, spelling, and phrasing...',
    samplePrompt: 'Me and my team is working very hardly to launch the app on playstore next weeks.',
    systemInstruction:
      'You are a strict copyeditor. Provide: 1) The fully corrected text, and 2) A brief numbered list of fixes made and why.',
  },
  {
    id: 'ai-translator',
    title: 'AI Translator',
    description: 'Translate any language',
    category: 'Productivity',
    accentColor: '#0EA5E9',
    iconName: 'Globe',
    placeholder: 'Enter text to translate accurately with natural phrasing...',
    samplePrompt: 'Welcome to AI Tool Hub! Upgrade anytime to enjoy an ad-free experience.',
    systemInstruction:
      'You are a native-level multilingual translator. Translate accurately while preserving tone and cultural nuance.',
    options: [
      {
        key: 'targetLanguage',
        label: 'Target Language',
        choices: ['Bengali', 'Hindi', 'English', 'Spanish', 'French', 'Arabic', 'Japanese'],
        defaultValue: 'Bengali',
      },
    ],
  },
  {
    id: 'ai-email-generator',
    title: 'AI Email Generator',
    description: 'Write emails instantly',
    category: 'Business',
    accentColor: '#EC4899',
    iconName: 'Mail',
    placeholder: 'Describe who you are emailing and the main goal of the message...',
    samplePrompt: 'Write a polite follow-up email to a client after sending a mobile app proposal.',
    systemInstruction:
      'You write crisp, effective emails with a clear Subject line, greeting, body, and sign-off.',
    options: [
      {
        key: 'tone',
        label: 'Tone',
        choices: ['Professional', 'Warm & Polite', 'Direct', 'Sales Outreach'],
        defaultValue: 'Professional',
      },
    ],
  },
  {
    id: 'ai-study-notes',
    title: 'AI Study Notes',
    description: 'Generate study notes',
    category: 'Education',
    accentColor: '#EAB308',
    iconName: 'BookOpen',
    placeholder: 'Enter a topic, chapter name, or paste lecture notes to structure...',
    samplePrompt: 'How Photosynthesis works (light-dependent reactions and the Calvin cycle)',
    systemInstruction:
      'You are a master educator. Create structured study notes with Core Concepts, Key Definitions, Memory Hooks, and Quick Review Questions.',
    options: [
      {
        key: 'level',
        label: 'Study Level',
        choices: ['High School', 'University', 'Quick Revision'],
        defaultValue: 'University',
      },
    ],
  },
  {
    id: 'ai-code-explainer',
    title: 'AI Code Explainer',
    description: 'Explain code easily',
    category: 'Coding',
    accentColor: '#6366F1',
    iconName: 'Code2',
    placeholder: 'Paste any code snippet (JS, TS, Python, Kotlin, SQL) to explain or debug...',
    samplePrompt:
      'const debounce = (fn, ms) => { let id; return (...args) => { clearTimeout(id); id = setTimeout(() => fn(...args), ms); }; };',
    systemInstruction:
      'You are a senior software engineer. Explain what the code does step-by-step, highlight potential edge cases, and suggest any cleaner improvement.',
    options: [
      {
        key: 'depth',
        label: 'Detail Level',
        choices: ['Beginner Friendly', 'Line-by-Line', 'Architecture & Bugs'],
        defaultValue: 'Line-by-Line',
      },
    ],
  },
  {
    id: 'ai-question-generator',
    title: 'AI Question Generator',
    description: 'Generate questions',
    category: 'Education',
    accentColor: '#F97316',
    iconName: 'HelpCircle',
    placeholder: 'Enter a subject or paste study material to generate practice questions...',
    samplePrompt: 'JavaScript Promises, async/await, and Event Loop',
    systemInstruction:
      'You are an exam designer. Generate thoughtful questions with an Answer Key at the bottom.',
    options: [
      {
        key: 'questionType',
        label: 'Question Type',
        choices: ['Multiple Choice (MCQ)', 'Short Answer', 'Interview Prep'],
        defaultValue: 'Multiple Choice (MCQ)',
      },
    ],
  },
  {
    id: 'ai-resume-helper',
    title: 'AI Resume Helper',
    description: 'Improve your resume',
    category: 'Business',
    accentColor: '#14B8A6',
    iconName: 'UserCheck',
    placeholder: 'Paste your current resume bullet points or target job role...',
    samplePrompt: 'Built a React and Node.js e-commerce web app with payment integration and managed user login.',
    systemInstruction:
      'You are an executive career coach. Transform weak bullets into high-impact, ATS-friendly achievement statements with action verbs and suggested metrics.',
    options: [
      {
        key: 'focus',
        label: 'Goal',
        choices: ['Rewrite Bullet Points', 'ATS Keyword Boost', 'Cover Letter Draft'],
        defaultValue: 'Rewrite Bullet Points',
      },
    ],
  },
  {
    id: 'ai-image-generator',
    title: 'AI Visual Studio',
    description: 'Create SVG art & prompts',
    category: 'Images',
    accentColor: '#D946EF',
    iconName: 'ImageIcon',
    placeholder: 'Describe an illustration, app icon, or banner artwork you want generated...',
    samplePrompt: 'A sleek futuristic purple and cyan AI robot mascot floating above glowing data rings',
    systemInstruction:
      'You are an expert vector illustrator. Return ONLY valid, self-contained, high-detail SVG markup (<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">...</svg>) with rich gradients, geometric shading, and clean composition matching the user prompt. Do not wrap in markdown fences or add prose outside the SVG tag.',
    isSvgVisual: true,
    options: [
      {
        key: 'style',
        label: 'Visual Style',
        choices: ['3D Gradient Vector', 'Minimalist App Icon', 'Isometric Tech', 'Flat Editorial'],
        defaultValue: '3D Gradient Vector',
      },
    ],
  },
  {
    id: 'ai-pdf-docs',
    title: 'Documents (PDF)',
    description: 'Analyze & chat with PDFs',
    category: 'Documents',
    accentColor: '#06B6D4',
    iconName: 'FileSpreadsheet',
    placeholder: 'Upload a PDF document in the Documents tab and ask any question...',
    samplePrompt: 'Summarize the key terms, action items, and dates from this document.',
    systemInstruction:
      'You are a document analyst. Answer questions accurately using only the uploaded PDF content, citing relevant sections.',
  },
  {
    id: 'ai-social-hooks',
    title: 'AI Viral Hooks',
    description: 'Short video & ad hooks',
    category: 'Other',
    accentColor: '#F43F5E',
    iconName: 'Megaphone',
    placeholder: 'Describe your product, YouTube video, or Play Store app...',
    samplePrompt: 'An all-in-one AI Tool Hub Android app with free daily credits and Pro ad-free mode.',
    systemInstruction:
      'You are a performance growth marketer. Write 5 scroll-stopping hooks and 2 Play Store short description variants.',
  },
];
