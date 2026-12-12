import { NextResponse } from 'next/server';
import { verifyAdminSession } from '@/lib/adminAuth';
import { translateTexts, type AiProvider, type TranslateTarget } from '@/lib/aiTranslate';

export const runtime = 'nodejs';
export const maxDuration = 120;

const MAX_TEXTS = 300;
const MAX_CHARS = 60000;

// Body: { texts: { [key]: russianText }, targets?: ['en','de'], provider?: 'anthropic' | 'openai' }
// Returns: { translations: { [key]: { en, de } } }
export async function POST(request: Request) {
  try {
    await verifyAdminSession(request);
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const texts: Record<string, string> = {};
    for (const [k, v] of Object.entries(body?.texts || {})) {
      if (typeof v === 'string' && v.trim()) texts[k] = v;
    }
    const keys = Object.keys(texts);
    if (keys.length === 0) return NextResponse.json({ translations: {} });
    if (keys.length > MAX_TEXTS) {
      return NextResponse.json({ error: `Слишком много полей за раз (максимум ${MAX_TEXTS})` }, { status: 400 });
    }
    if (Object.values(texts).join('').length > MAX_CHARS) {
      return NextResponse.json({ error: 'Слишком много текста за один раз' }, { status: 400 });
    }

    const targets: TranslateTarget[] = (Array.isArray(body.targets) ? body.targets : ['en', 'de']).filter(
      (t: unknown): t is TranslateTarget => t === 'en' || t === 'de'
    );
    if (targets.length === 0) return NextResponse.json({ error: 'Не указан язык перевода' }, { status: 400 });

    const provider: AiProvider | undefined =
      body.provider === 'anthropic' || body.provider === 'openai' ? body.provider : undefined;

    const translations = await translateTexts(texts, targets, provider);
    return NextResponse.json({ translations });
  } catch (err: any) {
    console.error('Translate error:', err);
    const status = typeof err?.status === 'number' ? err.status : 500;
    const message =
      status === 401 ? 'Неверный API-ключ. Проверьте его в «Настройки → API-ключи».' : err?.message || 'Ошибка перевода';
    return NextResponse.json({ error: message }, { status: status === 401 ? 400 : 500 });
  }
}
