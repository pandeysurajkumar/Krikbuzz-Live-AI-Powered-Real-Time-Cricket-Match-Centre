import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

/**
 * Deterministic fallback rules for chat moderation.
 * Catches clear slurs, threats, profanity, harassment, and spam even when AI is offline.
 */
const BLOCK_PATTERNS = [
  { category: 'hate_speech', regex: /\b(n[i1]gg(?:a|er|ers)|f[a@]gg?[o0]t|k[i1]ke|ch[i1]nk|sp[i1]c|r[e3]tard(?:ed)?)\b/i },
  { category: 'threat', regex: /\b(i(?:'ll|\s+will)\s+(?:kill|murder|hurt|stab|shoot|bomb)\s+you|kill\s+yourself|kys|go\s+die)\b/i },
  { category: 'harassment', regex: /\b(fuck\s+(?:you|off|your)|motherfucker|mf\b|bitch(?:es)?|asshole|cunt|dickhead|bastard|slut|whore|idiot|stupid\s+fuck|dumbass)\b/i },
  { category: 'profanity', regex: /\b(f+u+c+k+|sh[i1]t+|p[o0]rn|dick|pussy|cock|twat)\b/i },
  { category: 'spam_scam', regex: /(free\s+(?:crypto|bitcoin|money|iphone)|click\s+here\s+to\s+win|dm\s+me\s+for\s+fixed\s+match|betting\s+tip\s+guaranteed)/i },
];

export function runRuleBasedModeration(text) {
  const normalized = String(text || '').trim();
  if (!normalized) {
    return { allowed: false, reason: 'Message cannot be empty.', categories: ['empty'], source: 'rules' };
  }

  // Detect extreme repeated-character spam like "aaaaaaaaaaaaaaa"
  if (/(.)\1{14,}/.test(normalized)) {
    return { allowed: false, reason: 'Message flagged as repetitive spam.', categories: ['spam'], source: 'rules' };
  }

  const matched = [];
  for (const rule of BLOCK_PATTERNS) {
    if (rule.regex.test(normalized)) {
      matched.push(rule.category);
    }
  }

  if (matched.length > 0) {
    return {
      allowed: false,
      reason: 'Message violates community guidelines (abusive or inappropriate content).',
      categories: [...new Set(matched)],
      source: 'rules',
    };
  }

  return { allowed: true, reason: null, categories: [], source: 'rules' };
}

function getActiveProvider() {
  if (env.aiProvider === 'none') return null;
  if (env.aiProvider === 'gemini') return env.geminiApiKey ? 'gemini' : null;
  if (env.aiProvider === 'groq') return env.groqApiKey ? 'groq' : null;
  // auto
  if (env.geminiApiKey) return 'gemini';
  if (env.groqApiKey) return 'groq';
  return null;
}

async function callGemini(systemPrompt, userPrompt, { temperature = 0.3, maxTokens = 220 } = {}) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.geminiModel)}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), env.aiTimeoutMs);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { temperature, maxOutputTokens: maxTokens },
      }),
    });

    if (!res.ok) {
      throw new Error(`Gemini API HTTP ${res.status}`);
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) throw new Error('Gemini returned empty text');
    return text;
  } finally {
    clearTimeout(timeout);
  }
}

async function callGroq(systemPrompt, userPrompt, { temperature = 0.3, maxTokens = 220 } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), env.aiTimeoutMs);

  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.groqApiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: env.groqModel,
        temperature,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`Groq API HTTP ${res.status}`);
    }
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('Groq returned empty text');
    return text;
  } finally {
    clearTimeout(timeout);
  }
}

async function invokeLLM(systemPrompt, userPrompt, options) {
  const provider = getActiveProvider();
  if (!provider) return null;

  if (provider === 'gemini') {
    return await callGemini(systemPrompt, userPrompt, options);
  }
  return await callGroq(systemPrompt, userPrompt, options);
}

/**
 * Deterministic fallback commentary strictly grounded in delivery fields.
 */
export function buildFallbackCommentary(ball) {
  const { bowler, batsman, eventType, runsOffBat, extraRuns, totalRuns, wicketType, overLabel } = ball;
  switch (eventType) {
    case 'six':
      return `${overLabel}: ${bowler} to ${batsman}, SIX! Launched cleanly over the rope for 6 runs off the bat.`;
    case 'four':
      return `${overLabel}: ${bowler} to ${batsman}, FOUR! Crisp timing sends it racing to the boundary for 4.`;
    case 'wicket':
      return `${overLabel}: ${bowler} to ${batsman}, OUT (${wicketType || 'dismissed'})! Big breakthrough for ${ball.bowlingTeam}.`;
    case 'wide':
      return `${overLabel}: ${bowler} to ${batsman}, wide ball (${extraRuns} extra${extraRuns > 1 ? 's' : ''}).`;
    case 'noball':
      return runsOffBat > 0
        ? `${overLabel}: ${bowler} to ${batsman}, no-ball! ${runsOffBat} off the bat plus 1 extra (${totalRuns} total).`
        : `${overLabel}: ${bowler} to ${batsman}, no-ball called (${extraRuns} extra).`;
    case 'dot':
      return `${overLabel}: ${bowler} to ${batsman}, no run. Tight delivery keeps the batter quiet.`;
    default:
      return `${overLabel}: ${bowler} to ${batsman}, ${runsOffBat} run${runsOffBat === 1 ? '' : 's'} taken.`;
  }
}

/**
 * Generate one concise grounded commentary line for a persisted delivery.
 * Never throws; always returns { text, source: 'ai' | 'fallback' }.
 */
export async function generateBallCommentary(ball) {
  const fallback = buildFallbackCommentary(ball);
  const provider = getActiveProvider();
  if (!provider) {
    return { text: fallback, source: 'fallback' };
  }

  const systemPrompt = [
    'You are a concise live cricket commentator.',
    'Write exactly ONE vivid, energetic commentary sentence (max 25 words).',
    'STRICT RULE: Use ONLY the facts in the JSON delivery object.',
    'Do NOT invent player career stats, speeds, shot zones, crowd numbers, or past match events.',
  ].join(' ');

  const facts = {
    overLabel: ball.overLabel,
    bowler: ball.bowler,
    batsman: ball.batsman,
    battingTeam: ball.battingTeam,
    bowlingTeam: ball.bowlingTeam,
    eventType: ball.eventType,
    runsOffBat: ball.runsOffBat,
    extraRuns: ball.extraRuns,
    totalRuns: ball.totalRuns,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    scoreAfterBall: `${ball.scoreboard.runs}/${ball.scoreboard.wickets} (${ball.scoreboard.overs})`,
  };

  try {
    const text = await invokeLLM(systemPrompt, JSON.stringify(facts), { temperature: 0.4, maxTokens: 70 });
    if (!text) return { text: fallback, source: 'fallback' };
    return { text: text.replace(/\s+/g, ' ').slice(0, 260), source: 'ai' };
  } catch (err) {
    logger.warn('AI commentary generation failed, using fallback', { seq: ball.seq, error: err.message });
    return { text: fallback, source: 'fallback' };
  }
}

/**
 * Moderate fan chat message.
 * 1. Always runs fast deterministic rules first.
 * 2. If rules pass and an AI provider is configured, runs LLM moderation with safe fallback.
 */
export async function moderateChatMessage(text) {
  const ruleResult = runRuleBasedModeration(text);
  if (!ruleResult.allowed) {
    return ruleResult;
  }

  const provider = getActiveProvider();
  if (!provider) {
    return ruleResult;
  }

  const systemPrompt = [
    'You are a strict live sports fan-chat moderator.',
    'Analyze the user message for hate speech, harassment, threats, slurs, sexual abuse, or severe profanity.',
    'Normal cricket banter and excitement (e.g. "what a shot!", "come on team!") MUST be allowed.',
    'Reply with ONLY valid JSON: {"allowed": true|false, "reason": "short reason if blocked", "categories": ["category"]}',
  ].join(' ');

  try {
    const raw = await invokeLLM(systemPrompt, `Message: ${JSON.stringify(text)}`, { temperature: 0, maxTokens: 100 });
    if (!raw) return { ...ruleResult, source: 'rules_fallback' };
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return { ...ruleResult, source: 'rules_fallback' };
    const parsed = JSON.parse(jsonMatch[0]);
    return {
      allowed: Boolean(parsed.allowed),
      reason: parsed.allowed ? null : (parsed.reason || 'Message flagged by AI moderation.'),
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      source: 'ai',
    };
  } catch (err) {
    logger.warn('AI moderation failed, falling back to rules', { error: err.message });
    return { ...ruleResult, source: 'rules_fallback' };
  }
}

/**
 * Deterministic grounded answer generator using verified DB facts only.
 */
export function buildGroundedFallbackAnswer(question, facts) {
  const q = String(question || '').toLowerCase();
  const s = facts.scoreboard;

  if (!facts.totalDeliveriesInMatch) {
    return 'The match data does not yet contain any recorded deliveries to answer that question.';
  }

  // Player-specific question check
  const allPlayers = [
    ...(facts.batters || []).map((b) => ({ type: 'batter', ...b })),
    ...(facts.bowlers || []).map((b) => ({ type: 'bowler', ...b })),
  ];
  const matchedPlayerName = allPlayers.find((p) => {
    const parts = p.name.toLowerCase().split(' ');
    return q.includes(p.name.toLowerCase()) || parts.some((part) => part.length > 3 && q.includes(part));
  })?.name;

  if (matchedPlayerName && (q.includes('score') || q.includes('run') || q.includes('wicket') || q.includes('stat') || q.includes('how many') || q.includes('did'))) {
    const bat = (facts.batters || []).find((b) => b.name === matchedPlayerName);
    const bowl = (facts.bowlers || []).find((b) => b.name === matchedPlayerName);
    const parts = [];
    if (bat) {
      parts.push(`${bat.name} has scored ${bat.runs} run${bat.runs === 1 ? '' : 's'} off ${bat.balls} ball${bat.balls === 1 ? '' : 's'} (${bat.fours} fours, ${bat.sixes} sixes, SR ${bat.strikeRate}${bat.isOut ? `, out: ${bat.dismissal}` : ', not out'}).`);
    }
    if (bowl) {
      parts.push(`${bowl.name} has bowling figures of ${bowl.wickets}/${bowl.runsConceded} in ${bowl.overs} overs (economy ${bowl.economy}).`);
    }
    return parts.join(' ');
  }

  if (q.includes('top scorer') || q.includes('highest scorer') || q.includes('leading run') || q.includes('most runs') || q.includes('orange cap')) {
    const top = facts.topScorer;
    if (!top) return 'The match data does not contain batting statistics yet.';
    return `The top scorer in the current innings is ${top.name} with ${top.runs} runs off ${top.balls} balls (${top.fours} fours, ${top.sixes} sixes, SR ${top.strikeRate}).`;
  }

  if (q.includes('top wicket') || q.includes('most wicket') || q.includes('best bowler') || q.includes('leading wicket')) {
    const topB = facts.topBowler;
    if (!topB) return 'The match data does not contain bowling statistics yet.';
    return `The leading bowler in the current innings is ${topB.name} with ${topB.wickets} wicket${topB.wickets === 1 ? '' : 's'} for ${topB.runsConceded} runs in ${topB.overs} overs (econ ${topB.economy}).`;
  }

  if (q.includes('wicket')) {
    return `${s.wickets} wicket${s.wickets === 1 ? '' : 's'} ${s.wickets === 1 ? 'has' : 'have'} fallen in innings ${s.innings}. The score is ${s.runs}/${s.wickets} after ${s.overs} overs.`;
  }

  if (q.includes('run rate') || q.includes('crr') || q.includes('rrr') || q.includes('required')) {
    const base = `The current run rate is ${s.runRate} (${s.runs}/${s.wickets} in ${s.overs} overs).`;
    return s.requiredRunRate !== null && s.target !== null
      ? `${base} Target is ${s.target}, so the required run rate is ${s.requiredRunRate}.`
      : base;
  }

  if (q.includes('last over') || q.includes('previous over') || q.includes('recent over')) {
    const lo = facts.lastOver;
    if (!lo || !lo.balls.length) return 'The match data does not contain a completed or active over yet.';
    const outcomes = lo.balls.map((b) => b.outcomeLabel).join(', ');
    return `In over ${lo.over + 1} (bowled by ${lo.bowler}), ${lo.totalRuns} run${lo.totalRuns === 1 ? '' : 's'} and ${lo.wickets} wicket${lo.wickets === 1 ? '' : 's'} came from: ${outcomes}.`;
  }

  if (q.includes('target') || q.includes('need to win') || q.includes('chase')) {
    if (s.target === null) {
      return `It is currently innings 1 (${facts.battingTeam}: ${s.runs}/${s.wickets} in ${s.overs} overs), so no target has been set yet.`;
    }
    const runsNeeded = Math.max(0, s.target - s.runs);
    return `${facts.battingTeam} need ${runsNeeded} more run${runsNeeded === 1 ? '' : 's'} to reach the target of ${s.target}. Current score: ${s.runs}/${s.wickets} (${s.overs} overs).`;
  }

  if (q.includes('score') || q.includes('status') || q.includes('match')) {
    return `${facts.battingTeam} are ${s.runs}/${s.wickets} after ${s.overs} overs in innings ${s.innings} (run rate ${s.runRate}).`;
  }

  return `I can only answer from verified match data. Currently ${facts.battingTeam} are ${s.runs}/${s.wickets} (${s.overs} overs, RR ${s.runRate})${facts.topScorer ? `, top scorer is ${facts.topScorer.name} (${facts.topScorer.runs} off ${facts.topScorer.balls})` : ''}. The match data does not contain additional information for "${question}".`;
}

/**
 * Grounded "Ask the Match" Q&A.
 * Passes strictly DB-computed facts to the LLM and falls back deterministically if unavailable.
 */
export async function answerMatchQuestion(question, facts) {
  const fallback = buildGroundedFallbackAnswer(question, facts);
  const provider = getActiveProvider();
  if (!provider) {
    return { answer: fallback, source: 'grounded_fallback' };
  }

  const systemPrompt = [
    'You are Krikbuzz Live\'s strictly grounded cricket match assistant.',
    'Answer the user\'s question using ONLY the JSON MATCH_FACTS provided.',
    'CRITICAL RULES:',
    '1. Never invent, guess, or extrapolate any statistics, player names, or events not in MATCH_FACTS.',
    '2. If MATCH_FACTS does not contain the requested information, state clearly: "The current match data does not contain that information."',
    '3. Keep the answer concise, accurate, and natural (1-3 sentences).',
  ].join('\n');

  try {
    const answer = await invokeLLM(
      systemPrompt,
      `MATCH_FACTS:\n${JSON.stringify(facts)}\n\nQUESTION: ${question}`,
      { temperature: 0.1, maxTokens: 200 }
    );
    if (!answer) return { answer: fallback, source: 'grounded_fallback' };
    return { answer, source: 'ai' };
  } catch (err) {
    logger.warn('AI Ask the Match failed, using grounded fallback', { error: err.message });
    return { answer: fallback, source: 'grounded_fallback' };
  }
}

export function getAIProviderStatus() {
  const active = getActiveProvider();
  return {
    configured: Boolean(active),
    provider: active || 'fallback',
    model: active === 'gemini' ? env.geminiModel : active === 'groq' ? env.groqModel : 'deterministic',
  };
}
