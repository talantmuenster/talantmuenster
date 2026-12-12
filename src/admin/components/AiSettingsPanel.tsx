'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, KeyRound, Languages, Loader2, Sparkles, Trash2, X, ExternalLink, AlertCircle } from 'lucide-react';

type Provider = 'anthropic' | 'openai';

type SettingsView = {
  provider: Provider;
  anthropicModel: string;
  openaiModel: string;
  anthropicKeyPreview: string;
  openaiKeyPreview: string;
};

const inputCls =
  'w-full rounded-sm border border-[#16235D]/12 bg-white px-4 py-3 text-[14px] leading-5 text-[#0A102C] placeholder:text-[#16235D]/30 transition focus:border-[#C9A45C] focus:outline-none focus:ring-4 focus:ring-[#C9A45C]/15';

const PROVIDERS: Record<Provider, { name: string; vendor: string; keyHint: string; keyUrl: string; keyUrlLabel: string }> = {
  anthropic: {
    name: 'Claude',
    vendor: 'Anthropic',
    keyHint: 'sk-ant-api03-…',
    keyUrl: 'https://platform.claude.com/settings/keys',
    keyUrlLabel: 'platform.claude.com',
  },
  openai: {
    name: 'ChatGPT',
    vendor: 'OpenAI',
    keyHint: 'sk-proj-…',
    keyUrl: 'https://platform.openai.com/api-keys',
    keyUrlLabel: 'platform.openai.com',
  },
};

type ModelOption = { id: string; name: string; tag: string; price?: string };

const MODELS: Record<Provider, ModelOption[]> = {
  anthropic: [
    { id: 'claude-haiku-5-5', name: 'Haiku 5.5', tag: 'Дешёвая', price: '$0.10 / $0.50' },
    { id: 'claude-sonnet-5-5', name: 'Sonnet 5.5', tag: 'Баланс', price: '$2 / $10' },
    { id: 'claude-opus-5-5', name: 'Opus 5.5', tag: 'Лучшее качество', price: '$4 / $20' },
  ],
  openai: [
    { id: 'gpt-6-luna', name: 'GPT-6 Luna', tag: 'Дешёвая' },
    { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra', tag: 'Баланс' },
    { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol', tag: 'Лучшее качество' },
  ],
};

/** Guess the provider from the key's prefix, so a key pasted into the wrong place is caught. */
function providerOfKey(key: string): Provider | null {
  const k = key.trim();
  if (k.startsWith('sk-ant-')) return 'anthropic';
  if (k.startsWith('sk-')) return 'openai';
  return null;
}

function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-[#16235D]/[0.07] bg-white p-6 shadow-[0_1px_2px_rgba(10,16,44,0.04)] md:p-8">
      <div className="mb-5 flex items-start gap-4">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#16235D] font-serif text-[15px] text-[#E9C891]">
          {n}
        </span>
        <div>
          <h3 className="font-serif text-[20px] leading-8 text-[#0A102C]">{title}</h3>
          {hint && <p className="text-[13px] leading-5 text-[#16235D]/50">{hint}</p>}
        </div>
      </div>
      <div className="md:pl-12">{children}</div>
    </section>
  );
}

export default function AiSettingsPanel() {
  const [view, setView] = useState<SettingsView | null>(null);
  const [loadError, setLoadError] = useState('');
  const [provider, setProvider] = useState<Provider>('anthropic');
  const [models, setModels] = useState<Record<Provider, string>>({ anthropic: '', openai: '' });
  const [customOpen, setCustomOpen] = useState<Record<Provider, boolean>>({ anthropic: false, openai: false });
  const [keyInput, setKeyInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const [sample, setSample] = useState('Добро пожаловать в нашу музыкальную студию!');
  const [testResult, setTestResult] = useState<{ en?: string; de?: string } | null>(null);
  const [testError, setTestError] = useState('');

  const load = async () => {
    const res = await fetch('/api/admin/ai-settings', { credentials: 'include' });
    if (!res.ok) {
      setLoadError(res.status === 401 ? 'Сессия истекла. Войдите снова.' : 'Не удалось загрузить настройки');
      return null;
    }
    const data: SettingsView = await res.json();
    setView(data);
    return data;
  };

  useEffect(() => {
    load().then((data) => {
      if (!data) return;
      // Open the service that actually has a key, if the saved choice has none
      let p = data.provider;
      const has = (x: Provider) => !!(x === 'anthropic' ? data.anthropicKeyPreview : data.openaiKeyPreview);
      if (!has(p) && has(p === 'anthropic' ? 'openai' : 'anthropic')) p = p === 'anthropic' ? 'openai' : 'anthropic';
      setProvider(p);
      setModels({ anthropic: data.anthropicModel, openai: data.openaiModel });
      setCustomOpen({
        anthropic: !MODELS.anthropic.some((m) => m.id === data.anthropicModel),
        openai: !MODELS.openai.some((m) => m.id === data.openaiModel),
      });
    });
  }, []);

  const savedPreview = (p: Provider) => (p === 'anthropic' ? view?.anthropicKeyPreview : view?.openaiKeyPreview) || '';
  const info = PROVIDERS[provider];
  const keyOwner = providerOfKey(keyInput);
  const keyMismatch = keyOwner && keyOwner !== provider;

  const dirty = useMemo(() => {
    if (!view) return false;
    return (
      provider !== view.provider ||
      models.anthropic !== view.anthropicModel ||
      models.openai !== view.openaiModel ||
      !!keyInput.trim()
    );
  }, [view, provider, models, keyInput]);

  const activeReady = view ? !!savedPreview(view.provider) : false;
  const activeModelId = view ? (view.provider === 'anthropic' ? view.anthropicModel : view.openaiModel) : '';
  const activeModelName = view ? MODELS[view.provider].find((m) => m.id === activeModelId)?.name || activeModelId : '';

  const save = async (extra?: Record<string, string>) => {
    setSaving(true);
    setSaveMsg(null);
    try {
      const body: Record<string, string> = {
        provider,
        anthropicModel: models.anthropic,
        openaiModel: models.openai,
        ...extra,
      };
      if (keyInput.trim()) body[provider === 'anthropic' ? 'anthropicKey' : 'openaiKey'] = keyInput.trim();
      const res = await fetch('/api/admin/ai-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        credentials: 'include',
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Ошибка сохранения');
      setKeyInput('');
      await load();
      setSaveMsg({ kind: 'ok', text: 'Сохранено' });
      return true;
    } catch (err) {
      setSaveMsg({ kind: 'error', text: err instanceof Error ? err.message : 'Ошибка сохранения' });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    setTestResult(null);
    setTestError('');
    if (dirty && !(await save())) return;
    setTesting(true);
    try {
      const res = await fetch('/api/admin/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texts: { sample }, provider }),
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Ошибка перевода');
      setTestResult(data.translations?.sample || {});
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Ошибка перевода');
    } finally {
      setTesting(false);
    }
  };

  if (loadError) {
    return <div className="rounded-lg bg-rose-50 px-5 py-4 text-[14px] leading-5 text-rose-700">{loadError}</div>;
  }
  if (!view) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-[#16235D]/[0.07] bg-white py-20 text-[#16235D]/50">
        <Loader2 className="mr-3 h-5 w-5 animate-spin" />
        Загрузка…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Status */}
      <div className="relative overflow-hidden rounded-lg bg-gradient-to-br from-[#0A102C] via-[#121C4E] to-[#16235D] p-6 text-white md:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#E9C891]/10 blur-2xl" />
        <div className="relative flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/10 ring-1 ring-[#E9C891]/30">
            <Sparkles className="h-5 w-5 text-[#E9C891]" />
          </div>
          <div>
            <div className="flex items-center gap-2 text-[12px] uppercase leading-4 tracking-[0.2em] text-white/50">
              <span className={`h-2 w-2 rounded-full ${activeReady ? 'bg-emerald-400' : 'bg-amber-400'}`} />
              {activeReady ? 'Перевод включён' : 'Перевод не настроен'}
            </div>
            <div className="mt-2 font-serif text-[26px] leading-8">
              {activeReady ? `${PROVIDERS[view.provider].name} · ${activeModelName}` : 'Подключите Claude или ChatGPT'}
            </div>
            <p className="mt-2 max-w-xl text-[13px] leading-5 text-white/60">
              {activeReady
                ? 'Кнопка «Перевести с русского» в редакторе программ работает через этот сервис.'
                : 'Выберите сервис, вставьте его API-ключ и сохраните. Ключ хранится только на сервере.'}
            </p>
          </div>
        </div>
      </div>

      {/* Step 1 */}
      <Step n={1} title="Сервис" hint="Через какой сервис переводить. Ключи можно хранить для обоих.">
        <div className="grid gap-3 sm:grid-cols-2">
          {(Object.keys(PROVIDERS) as Provider[]).map((p) => {
            const active = provider === p;
            const has = !!savedPreview(p);
            return (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setProvider(p);
                  setKeyInput('');
                  setSaveMsg(null);
                  setTestError('');
                  setTestResult(null);
                }}
                className={`flex items-center gap-4 rounded-md border p-4 text-left transition ${
                  active ? 'border-[#16235D] bg-[#16235D]/[0.03] ring-4 ring-[#16235D]/[0.06]' : 'border-[#16235D]/12 hover:border-[#16235D]/30'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                    active ? 'border-[#16235D] bg-[#16235D]' : 'border-[#16235D]/25'
                  }`}
                >
                  {active && <span className="h-2 w-2 rounded-full bg-[#E9C891]" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-serif text-[19px] leading-6 text-[#0A102C]">{PROVIDERS[p].name}</span>
                  <span className="block text-[12px] leading-4 text-[#16235D]/45">{PROVIDERS[p].vendor}</span>
                </span>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium leading-4 ${
                    has ? 'bg-emerald-50 text-emerald-700' : 'bg-[#16235D]/[0.05] text-[#16235D]/45'
                  }`}
                >
                  {has ? 'Ключ есть' : 'Нет ключа'}
                </span>
              </button>
            );
          })}
        </div>
      </Step>

      {/* Step 2 */}
      <Step n={2} title={`Ключ ${info.name}`}>
        {savedPreview(provider) && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-md bg-emerald-50/70 px-4 py-3">
            <span className="flex items-center gap-2 text-[14px] leading-5 text-emerald-800">
              <KeyRound className="h-4 w-4" />
              Сохранён ключ <span className="font-mono">{savedPreview(provider)}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                if (confirm(`Удалить сохранённый ключ ${info.name}?`)) {
                  save(provider === 'anthropic' ? { anthropicKey: '' } : { openaiKey: '' });
                }
              }}
              className="flex items-center gap-1.5 text-[13px] leading-5 text-rose-600 hover:text-rose-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Удалить
            </button>
          </div>
        )}
        <input
          type="password"
          autoComplete="off"
          value={keyInput}
          onChange={(e) => setKeyInput(e.target.value)}
          placeholder={savedPreview(provider) ? 'Вставьте новый ключ, чтобы заменить' : info.keyHint}
          className={`${inputCls} font-mono`}
        />
        {keyMismatch && keyOwner && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-md bg-amber-50 px-4 py-3 text-[13px] leading-5 text-amber-900">
            <AlertCircle className="h-4 w-4 shrink-0" />
            Похоже, это ключ {PROVIDERS[keyOwner].name}, а не {info.name}.
            <button type="button" onClick={() => setProvider(keyOwner)} className="font-medium underline underline-offset-2">
              Переключить на {PROVIDERS[keyOwner].name}
            </button>
          </div>
        )}
        <p className="mt-2 text-[12px] leading-4 text-[#16235D]/45">
          Где взять ключ:{' '}
          <a href={info.keyUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#A8823A] hover:underline">
            {info.keyUrlLabel}
            <ExternalLink className="h-3 w-3" />
          </a>
        </p>
      </Step>

      {/* Step 3 */}
      <Step
        n={3}
        title="Модель"
        hint={
          provider === 'anthropic'
            ? 'Цена за 1 млн токенов: ввод / вывод. Для перевода хватает самой дешёвой.'
            : 'Для перевода хватает самой дешёвой.'
        }
      >
        <div className="grid gap-3 md:grid-cols-3">
          {MODELS[provider].map((m) => {
            const active = !customOpen[provider] && models[provider] === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setModels((x) => ({ ...x, [provider]: m.id }));
                  setCustomOpen((c) => ({ ...c, [provider]: false }));
                }}
                className={`relative rounded-md border p-4 text-left transition ${
                  active
                    ? 'border-[#16235D] bg-[#16235D] text-white shadow-[0_8px_24px_-10px_rgba(22,35,93,0.6)]'
                    : 'border-[#16235D]/12 hover:border-[#16235D]/30'
                }`}
              >
                {active && <Check className="absolute right-3 top-3 h-4 w-4 text-[#E9C891]" />}
                <span
                  className={`block text-[11px] font-medium uppercase leading-4 tracking-[0.12em] ${
                    active ? 'text-[#E9C891]' : 'text-[#A8823A]'
                  }`}
                >
                  {m.tag}
                </span>
                <span className={`mt-1.5 block font-serif text-[18px] leading-6 ${active ? 'text-white' : 'text-[#0A102C]'}`}>
                  {m.name}
                </span>
                {m.price && (
                  <span className={`mt-1 block text-[12px] leading-4 ${active ? 'text-white/60' : 'text-[#16235D]/45'}`}>
                    {m.price}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="mt-3">
          {customOpen[provider] ? (
            <div className="flex items-center gap-2">
              <input
                value={models[provider]}
                onChange={(e) => setModels((x) => ({ ...x, [provider]: e.target.value }))}
                placeholder="Название модели"
                className={`${inputCls} font-mono`}
              />
              <button
                type="button"
                onClick={() => {
                  setCustomOpen((c) => ({ ...c, [provider]: false }));
                  setModels((x) => ({ ...x, [provider]: MODELS[provider][0].id }));
                }}
                className="rounded-full p-2 text-[#16235D]/45 hover:bg-[#16235D]/5"
                title="Отмена"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setCustomOpen((c) => ({ ...c, [provider]: true }))}
              className="text-[13px] leading-5 text-[#16235D]/55 underline-offset-2 hover:text-[#16235D] hover:underline"
            >
              Указать другую модель вручную
            </button>
          )}
        </div>
      </Step>

      {/* Save + test */}
      <section className="rounded-lg border border-[#16235D]/[0.07] bg-white p-6 shadow-[0_1px_2px_rgba(10,16,44,0.04)] md:p-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="text-[13px] leading-5">
            {saveMsg ? (
              <span className={`flex items-center gap-2 ${saveMsg.kind === 'ok' ? 'text-emerald-700' : 'text-rose-600'}`}>
                {saveMsg.kind === 'ok' ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
                {saveMsg.text}
              </span>
            ) : (
              <span className="text-[#16235D]/45">{dirty ? 'Есть несохранённые изменения' : 'Все изменения сохранены'}</span>
            )}
          </div>
          <button
            onClick={() => save()}
            disabled={saving || !dirty}
            className="flex items-center justify-center gap-2 rounded-full bg-[#16235D] px-7 py-3 text-[14px] font-medium leading-5 text-white shadow-[0_8px_24px_-8px_rgba(22,35,93,0.6)] transition hover:bg-[#0A102C] disabled:opacity-40 disabled:shadow-none"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4 text-[#E9C891]" />}
            Сохранить
          </button>
        </div>

        <div className="mt-6 border-t border-[#16235D]/[0.06] pt-6">
          <div className="mb-3 text-[12px] font-medium uppercase leading-4 tracking-[0.12em] text-[#16235D]/55">
            Проверить {info.name}
          </div>
          <div className="flex flex-col gap-3 md:flex-row">
            <input value={sample} onChange={(e) => setSample(e.target.value)} className={inputCls} />
            <button
              onClick={test}
              disabled={testing || saving || !sample.trim() || (!savedPreview(provider) && !keyInput.trim())}
              className="flex shrink-0 items-center justify-center gap-2 rounded-full border border-[#C9A45C]/50 bg-[#FBF7EF] px-6 py-3 text-[14px] font-medium leading-5 text-[#16235D] transition hover:border-[#C9A45C] disabled:opacity-40"
            >
              {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Languages className="h-4 w-4 text-[#A8823A]" />}
              Перевести
            </button>
          </div>
          {!savedPreview(provider) && !keyInput.trim() && (
            <p className="mt-2 text-[12px] leading-4 text-[#16235D]/45">Сначала вставьте ключ {info.name} в шаге 2.</p>
          )}
          {testError && (
            <div className="mt-4 flex items-start gap-2 rounded-md bg-rose-50 px-4 py-3 text-[14px] leading-5 text-rose-700">
              <X className="mt-0.5 h-4 w-4 shrink-0" />
              {testError}
            </div>
          )}
          {testResult && (
            <div className="mt-4 space-y-2 rounded-md bg-[#FBF9F4] p-4 text-[14px] leading-6">
              <div className="flex items-center gap-2 text-[12px] leading-4 text-emerald-700">
                <Check className="h-3.5 w-3.5" />
                Работает
              </div>
              <div>
                <span className="mr-2 text-[11px] font-semibold tracking-wider text-[#A8823A]">EN</span>
                {testResult.en}
              </div>
              <div>
                <span className="mr-2 text-[11px] font-semibold tracking-wider text-[#A8823A]">DE</span>
                {testResult.de}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
