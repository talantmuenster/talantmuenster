// Server-only: AI provider settings and translation through Claude or ChatGPT.
// The API keys live in Firestore (collection admin_secrets), which only the
// server (firebase-admin) can read. They are never sent to the browser.

import Anthropic from '@anthropic-ai/sdk';
import { db } from '@/lib/firebase';

export type AiProvider = 'anthropic' | 'openai';

export type AiSettings = {
  provider: AiProvider;
  anthropicKey: string;
  anthropicModel: string;
  openaiKey: string;
  openaiModel: string;
};

export const DEFAULT_AI_SETTINGS: AiSettings = {
  provider: 'anthropic',
  anthropicKey: '',
  anthropicModel: 'claude-haiku-5-5', // cheapest current Claude model
  openaiKey: '',
  openaiModel: 'gpt-6-luna', // cheapest current OpenAI model
};

const settingsDoc = () => db.collection('admin_secrets').doc('ai');

// OpenAI shut these down on 2026-12-11; map a saved old choice to OpenAI's named replacement
const OPENAI_REPLACED: Record<string, string> = {
  'gpt-5-nano': 'gpt-6-luna',
  'gpt-5-mini': 'gpt-6.1-terra',
  'gpt-5': 'gpt-6.2-sol',
};

export async function getAiSettings(): Promise<AiSettings> {
  const snap = await settingsDoc().get();
  const s = { ...DEFAULT_AI_SETTINGS, ...((snap.data() as Partial<AiSettings>) || {}) };
  const base = s.openaiModel.replace(/-\d{4}-\d{2}-\d{2}$/, '');
  if (OPENAI_REPLACED[base]) s.openaiModel = OPENAI_REPLACED[base];
  return s;
}

export async function saveAiSettings(patch: Partial<AiSettings>) {
  await settingsDoc().set({ ...patch, updatedAt: new Date().toISOString() }, { merge: true });
}

/** "sk-ant-…abcd" style preview, so the admin can see which key is stored. */
export function maskKey(key: string) {
  if (!key) return '';
  if (key.length <= 10) return '••••';
  return `${key.slice(0, 6)}…${key.slice(-4)}`;
}

export type TranslateTarget = 'en' | 'de';

const LANG_NAME: Record<TranslateTarget, string> = { en: 'English', de: 'German' };

/** Input: { key: russianText }. Output: { key: { en, de } } for the requested targets. */
export type TranslationResult = Record<string, Partial<Record<TranslateTarget, string>>>;

const SYSTEM_PROMPT = `You translate website content for Talant e.V., a non-profit in Münster, Germany, that runs creative and educational programs (music, dance, art, languages, IT, maths, sport) for children and families.

You receive a JSON object whose values are Russian texts. Translate every value into each requested target language.

- Keep the meaning, tone and length close to the original. Write natural, warm website copy for parents, not a word-for-word translation.
- Keys that end in ".name" are people's names: transliterate them into Latin script the way the person would write it in Germany (e.g. "Анна Петрова" -> "Anna Petrova"), do not translate them.
- Keep numbers, prices, times, addresses, e-mail addresses, URLs and line breaks unchanged.
- Return every key exactly once. Do not add commentary.`;

function buildSchema(keys: string[], targets: TranslateTarget[]) {
  const langProps = Object.fromEntries(targets.map((t) => [t, { type: 'string' }]));
  return {
    type: 'object',
    properties: {
      translations: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            key: { type: 'string', enum: keys },
            ...langProps,
          },
          required: ['key', ...targets],
          additionalProperties: false,
        },
      },
    },
    required: ['translations'],
    additionalProperties: false,
  };
}

function toResult(parsed: unknown, keys: string[]): TranslationResult {
  const result: TranslationResult = {};
  const list = (parsed as { translations?: unknown })?.translations;
  if (!Array.isArray(list)) throw new Error('Модель вернула ответ в неожиданном формате');
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const { key, en, de } = item as { key?: string; en?: string; de?: string };
    if (!key || !keys.includes(key)) continue;
    result[key] = {};
    if (typeof en === 'string') result[key].en = en;
    if (typeof de === 'string') result[key].de = de;
  }
  return result;
}

async function translateWithClaude(
  texts: Record<string, string>,
  targets: TranslateTarget[],
  settings: AiSettings
): Promise<TranslationResult> {
  const keys = Object.keys(texts);
  const client = new Anthropic({ apiKey: settings.anthropicKey });
  const userText = `Target languages: ${targets.map((t) => `${t} (${LANG_NAME[t]})`).join(', ')}.\n\n${JSON.stringify(texts, null, 2)}`;

  const model = settings.anthropicModel || DEFAULT_AI_SETTINGS.anthropicModel;
  // Server-side refusal fallback exists for the larger models only (not Haiku)
  const withFallback = /^claude-(opus|fable|sonnet-5-5)/.test(model);

  const response = await client.beta.messages.create({
    model,
    max_tokens: 16000,
    ...(withFallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
    output_config: {
      effort: 'low',
      format: { type: 'json_schema', schema: buildSchema(keys, targets) },
    },
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: userText }],
  });

  if (response.stop_reason === 'refusal') throw new Error('Claude отказался переводить этот текст');
  if (response.stop_reason === 'max_tokens') throw new Error('Текст слишком длинный для одного перевода');

  const text = response.content
    .map((block) => (block.type === 'text' ? block.text : ''))
    .join('');
  return toResult(JSON.parse(text), keys);
}

async function translateWithOpenAI(
  texts: Record<string, string>,
  targets: TranslateTarget[],
  settings: AiSettings
): Promise<TranslationResult> {
  const keys = Object.keys(texts);
  const userText = `Target languages: ${targets.map((t) => `${t} (${LANG_NAME[t]})`).join(', ')}.\n\n${JSON.stringify(texts, null, 2)}`;

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.openaiKey}`,
    },
    body: JSON.stringify({
      model: settings.openaiModel || DEFAULT_AI_SETTINGS.openaiModel,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userText },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'translations', strict: true, schema: buildSchema(keys, targets) },
      },
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `OpenAI вернул ошибку ${res.status}`);
  }
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw new Error('OpenAI вернул пустой ответ');
  return toResult(JSON.parse(content), keys);
}

export async function translateTexts(
  texts: Record<string, string>,
  targets: TranslateTarget[],
  providerOverride?: AiProvider
): Promise<TranslationResult> {
  const settings = await getAiSettings();
  const provider = providerOverride || settings.provider;

  if (provider === 'anthropic') {
    if (!settings.anthropicKey) throw new Error('Не задан API-ключ Claude. Добавьте его в «Настройки → API-ключи».');
    return translateWithClaude(texts, targets, settings);
  }
  if (!settings.openaiKey) throw new Error('Не задан API-ключ ChatGPT. Добавьте его в «Настройки → API-ключи».');
  return translateWithOpenAI(texts, targets, settings);
}
