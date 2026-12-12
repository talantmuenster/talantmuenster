import { NextResponse } from 'next/server';
import { verifyAdminSession } from '@/lib/adminAuth';
import { getAiSettings, saveAiSettings, maskKey, type AiSettings } from '@/lib/aiTranslate';

export const runtime = 'nodejs';

async function guard(request: Request) {
  try {
    await verifyAdminSession(request);
    return null;
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
}

// Returns settings with keys masked: the full key never leaves the server.
export async function GET(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  try {
    const s = await getAiSettings();
    return NextResponse.json({
      provider: s.provider,
      anthropicModel: s.anthropicModel,
      openaiModel: s.openaiModel,
      anthropicKeyPreview: maskKey(s.anthropicKey),
      openaiKeyPreview: maskKey(s.openaiKey),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// Body: { provider?, anthropicModel?, openaiModel?, anthropicKey?, openaiKey? }
// A key is only changed when sent; send an empty string to remove it.
export async function PUT(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const patch: Partial<AiSettings> = {};
    if (body.provider === 'anthropic' || body.provider === 'openai') patch.provider = body.provider;
    if (typeof body.anthropicModel === 'string' && body.anthropicModel.trim()) patch.anthropicModel = body.anthropicModel.trim();
    if (typeof body.openaiModel === 'string' && body.openaiModel.trim()) patch.openaiModel = body.openaiModel.trim();
    if (typeof body.anthropicKey === 'string') patch.anthropicKey = body.anthropicKey.trim();
    if (typeof body.openaiKey === 'string') patch.openaiKey = body.openaiKey.trim();
    await saveAiSettings(patch);
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
