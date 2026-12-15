// Adapted from the author's Digital Marketing Toolkit. Served through authenticated routes only.
export const guides = {
  newsletter: {
    name: 'Newsletter',
    brief: 'Choose one idea for one reader. What struggle does it address, what improves, and how is your method different?',
    steps: ['Teach the idea in depth', 'Share a lived moment or specific example', 'Explain the real problem', 'Give a practical next step', 'Mention an offer only if relevant'],
    review: 'Extract a thread and a short post. What served the reader this week? What will you refine next week?',
  },
  landing: {
    name: 'Landing page',
    brief: 'List three to five ideas. Pick the one you can substantiate. Include the audience, method, price, limits and evidence you have permission to share.',
    steps: ['Headline with a credible promise', 'Subheading with audience and method', 'Problem stated with compassion', 'Vision of a better outcome', 'How the method works', 'Realistic benefits', 'Verifiable proof', 'Who fits and who should pass', 'Offer and complete price', 'Fair risk reduction and limitations', 'Frequently asked questions', 'Invitation without pressure'],
    review: 'Check every price, quotation, guarantee and condition against the source. Remove invented scarcity.',
  },
  thread: {
    name: 'Thread',
    brief: 'Name the topic, realistic promise, questions in order and ethical risk. Study the pacing of a reference without borrowing its voice. Brainstorm ten original hooks and choose one.',
    steps: ['Hook', 'Context', 'Common mistake', 'Underlying principle', 'Story or example', 'Framework', 'Application', 'Caution', 'Summary', 'Relevant invitation'],
    review: 'Use one connected idea per post. Does the opening deliver on its promise? Remove clickbait and unsupported authority.',
  },
}
export const editorialRule = 'Write in my voice. Respect reader freedom. No pressure, exaggeration or fabricated proof. Ask for missing evidence.'
