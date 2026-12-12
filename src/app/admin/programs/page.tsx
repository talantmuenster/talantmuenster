'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Copy,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronDown,
  Save,
  Loader2,
  ExternalLink,
  BookOpen,
  Images,
  GraduationCap,
  Users,
  CalendarDays,
  UploadCloud,
  Check,
  X,
  Info,
  ArrowDownUp,
  Languages,
  type LucideIcon,
} from 'lucide-react';
import {
  Program,
  LocalizedContent,
  TeamMember,
  CourseTab,
  Teacher,
  ScheduleItem,
} from '@/admin/types';
import ImageUpload from '@/admin/components/ImageUpload';
import { HOME_PROGRAM_IMAGES, homeImageForSlug } from '@/lib/programImages';

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

type Lang = 'ru' | 'en' | 'de';
const LANGS: Lang[] = ['ru', 'en', 'de'];
const LANG_LABEL: Record<Lang, string> = { ru: 'RU', en: 'EN', de: 'DE' };

const emptyL = (): LocalizedContent => ({ ru: '', en: '', de: '' });

const DAYS: { value: ScheduleItem['day']; label: string }[] = [
  { value: 'mon', label: 'Понедельник' },
  { value: 'tue', label: 'Вторник' },
  { value: 'wed', label: 'Среда' },
  { value: 'thu', label: 'Четверг' },
  { value: 'fri', label: 'Пятница' },
  { value: 'sat', label: 'Суббота' },
  { value: 'sun', label: 'Воскресенье' },
];
const DAY_INDEX = Object.fromEntries(DAYS.map((d, i) => [d.value, i])) as Record<ScheduleItem['day'], number>;

const TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k',
  л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts',
  ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss',
};

function slugify(text: string) {
  return text
    .toLowerCase()
    .split('')
    .map((c) => (c in TRANSLIT ? TRANSLIT[c] : c))
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

const toL = (v: unknown): LocalizedContent => {
  if (typeof v === 'string') return { ru: v, en: '', de: '' };
  const o = (v || {}) as Partial<LocalizedContent>;
  return { ru: o.ru || '', en: o.en || '', de: o.de || '' };
};

/** Make sure every nested field has the shape the editor expects. */
function normalize(p: Program): Program {
  return {
    ...p,
    slug: p.slug || '',
    title: toL(p.title),
    subtitle: toL(p.subtitle),
    cover: p.cover || '',
    heroSlides: p.heroSlides || [],
    courseTabs: (p.courseTabs || []).map((c) => ({
      ...c,
      title: toL(c.title),
      description: toL(c.description),
      address: c.address || '',
      duration: c.duration || '',
      price: c.price || '',
      ctaLabel: c.ctaLabel ? toL(c.ctaLabel) : undefined,
    })),
    teachers: (p.teachers || []).map((t) => ({
      ...t,
      name: toL(t.name),
      role: toL(t.role),
      bio: toL(t.bio),
      avatar: t.avatar || '',
      tags: (t.tags || []).map(toL),
    })),
    schedule: {
      ...(p.schedule || {}),
      items: (p.schedule?.items || []).map((s) => ({
        ...s,
        title: toL(s.title),
        teacher: s.teacher ? toL(s.teacher) : undefined,
      })),
    },
    published: !!p.published,
  };
}

function sortPrograms(list: Program[]) {
  return [...list].sort((a, b) => {
    const oa = a.order ?? Number.MAX_SAFE_INTEGER;
    const ob = b.order ?? Number.MAX_SAFE_INTEGER;
    if (oa !== ob) return oa - ob;
    return (a.createdAt || '').localeCompare(b.createdAt || '');
  });
}

/** Which languages have title and subtitle filled. */
function langStatus(p: Program): Record<Lang, boolean> {
  return {
    ru: !!(p.title?.ru && p.subtitle?.ru),
    en: !!(p.title?.en && p.subtitle?.en),
    de: !!(p.title?.de && p.subtitle?.de),
  };
}

function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

function move<T>(arr: T[], from: number, to: number): T[] {
  if (to < 0 || to >= arr.length) return arr;
  const copy = [...arr];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

const stripTransient = (p: Program) => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, ...rest } = p;
  return rest;
};

/* ------------------------------------------------------------------ */
/* AI translation                                                      */
/* ------------------------------------------------------------------ */

type Translations = Record<string, { en?: string; de?: string }>;

async function requestTranslations(texts: Record<string, string>): Promise<Translations> {
  const res = await fetch('/api/admin/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ texts, targets: ['en', 'de'] }),
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) throw new Error('Сессия истекла. Войдите снова.');
  if (!res.ok) throw new Error(data.error || 'Ошибка перевода');
  return data.translations || {};
}

/** Every localized text of a program, keyed by its path. Keys ending in ".name" are people's names. */
function collectLocalized(p: Program): Record<string, LocalizedContent> {
  const out: Record<string, LocalizedContent> = { title: p.title, subtitle: p.subtitle };
  (p.courseTabs || []).forEach((c, i) => {
    out[`courses.${i}.title`] = c.title;
    out[`courses.${i}.description`] = c.description;
    if (c.ctaLabel) out[`courses.${i}.ctaLabel`] = c.ctaLabel;
  });
  (p.teachers || []).forEach((t, i) => {
    out[`teachers.${i}.name`] = t.name;
    out[`teachers.${i}.role`] = t.role;
    out[`teachers.${i}.bio`] = t.bio;
    (t.tags || []).forEach((tag, j) => (out[`teachers.${i}.tags.${j}`] = tag));
  });
  (p.schedule?.items || []).forEach((s, i) => {
    out[`schedule.${i}.title`] = s.title;
    if (s.teacher) out[`schedule.${i}.teacher.name`] = s.teacher;
  });
  return out;
}

/** Returns a copy of the program with translations written into the empty EN/DE slots. */
function applyTranslations(p: Program, tr: Translations): Program {
  const next: Program = JSON.parse(JSON.stringify(p));
  const fill = (target: LocalizedContent | undefined, key: string) => {
    const t = tr[key];
    if (!target || !t) return;
    if (!target.en && t.en) target.en = t.en;
    if (!target.de && t.de) target.de = t.de;
  };
  fill(next.title, 'title');
  fill(next.subtitle, 'subtitle');
  (next.courseTabs || []).forEach((c, i) => {
    fill(c.title, `courses.${i}.title`);
    fill(c.description, `courses.${i}.description`);
    fill(c.ctaLabel, `courses.${i}.ctaLabel`);
  });
  (next.teachers || []).forEach((t, i) => {
    fill(t.name, `teachers.${i}.name`);
    fill(t.role, `teachers.${i}.role`);
    fill(t.bio, `teachers.${i}.bio`);
    (t.tags || []).forEach((tag, j) => fill(tag, `teachers.${i}.tags.${j}`));
  });
  (next.schedule?.items || []).forEach((s, i) => {
    fill(s.title, `schedule.${i}.title`);
    fill(s.teacher, `schedule.${i}.teacher.name`);
  });
  return next;
}

/** Lets each LocalizedField translate itself without passing callbacks through every section. */
const TranslateContext = createContext<((ru: string, isName?: boolean) => Promise<{ en?: string; de?: string }>) | null>(null);

/** Small «Перевести» button for compact rows (e.g. lesson title in the schedule). */
function InlineTranslateButton({ value, onChange }: { value?: LocalizedContent; onChange: (v: LocalizedContent) => void }) {
  const translate = useContext(TranslateContext);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const v = value || emptyL();
  if (!translate) return null;
  const hasRu = !!v.ru.trim();
  const run = async () => {
    if (!hasRu) return;
    if ((v.en || v.de) && !confirm('Заменить английский и немецкий текст новым переводом?')) return;
    setBusy(true);
    setErr('');
    try {
      const t = await translate(v.ru);
      onChange({ ...v, en: t.en ?? v.en, de: t.de ?? v.de });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Ошибка перевода');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={run}
        disabled={busy || !hasRu}
        className="flex shrink-0 items-center gap-1.5 text-[12px] font-medium leading-4 text-[#A8823A] transition hover:text-[#16235D] disabled:cursor-not-allowed disabled:opacity-40"
        title={hasRu ? 'Перевести русский текст на английский и немецкий' : 'Сначала заполните русский вариант'}
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Languages className="h-3.5 w-3.5" />}
        Перевести
      </button>
      {!hasRu && <span className="text-[12px] leading-4 text-[#16235D]/40">сначала напишите по-русски</span>}
      {err && <span className="text-[12px] leading-4 text-rose-600">{err}</span>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Small UI pieces                                                     */
/* ------------------------------------------------------------------ */

const inputCls =
  'w-full rounded-sm border border-[#16235D]/12 bg-white px-3.5 py-2.5 text-[14px] leading-5 text-[#0A102C] placeholder:text-[#16235D]/30 transition focus:border-[#C9A45C] focus:outline-none focus:ring-4 focus:ring-[#C9A45C]/15';

function Label({ children, hint, required }: { children: React.ReactNode; hint?: string; required?: boolean }) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3">
      <span className="text-[12px] font-medium uppercase leading-4 tracking-[0.12em] text-[#16235D]/55">
        {children}
        {required && <span className="ml-1 text-[#C9A45C]">*</span>}
      </span>
      {hint && <span className="text-[12px] leading-4 text-[#16235D]/40">{hint}</span>}
    </div>
  );
}

function LocalizedField({
  label,
  value,
  onChange,
  multiline,
  required,
  placeholder,
  hint,
  isName,
}: {
  label: string;
  value: LocalizedContent | undefined;
  onChange: (v: LocalizedContent) => void;
  multiline?: boolean;
  required?: boolean;
  placeholder?: Partial<Record<Lang, string>>;
  hint?: string;
  /** People's names are transliterated, not translated. */
  isName?: boolean;
}) {
  const v = value || emptyL();
  const translate = useContext(TranslateContext);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const runTranslate = async () => {
    if (!translate || !v.ru.trim()) return;
    if ((v.en || v.de) && !confirm('Заменить английский и немецкий текст этого поля новым переводом?')) return;
    setBusy(true);
    setErr('');
    try {
      const t = await translate(v.ru, isName);
      onChange({ ...v, en: t.en ?? v.en, de: t.de ?? v.de });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Ошибка перевода');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <Label required={required} hint={hint}>
            {label}
          </Label>
        </div>
        {translate && v.ru.trim() && (
          <button
            type="button"
            onClick={runTranslate}
            disabled={busy}
            className="mb-2 flex shrink-0 items-center gap-1.5 text-[12px] font-medium leading-4 text-[#A8823A] transition hover:text-[#16235D] disabled:opacity-50"
            title="Перевести русский текст на английский и немецкий"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Languages className="h-3.5 w-3.5" />}
            Перевести
          </button>
        )}
      </div>
      {err && <p className="mb-2 text-[12px] leading-4 text-rose-600">{err}</p>}
      <div className="space-y-2">
        {LANGS.map((lang) => (
          <div key={lang} className="flex items-start gap-2">
            <span
              className={`mt-2.5 w-9 shrink-0 rounded-full py-0.5 text-center text-[10px] font-semibold leading-4 tracking-wider ${
                v[lang] ? 'bg-[#16235D] text-[#E9C891]' : 'bg-[#16235D]/[0.06] text-[#16235D]/45'
              }`}
            >
              {LANG_LABEL[lang]}
            </span>
            {multiline ? (
              <textarea
                value={v[lang]}
                onChange={(e) => onChange({ ...v, [lang]: e.target.value })}
                placeholder={placeholder?.[lang]}
                rows={3}
                className={`${inputCls} resize-y`}
              />
            ) : (
              <input
                value={v[lang]}
                onChange={(e) => onChange({ ...v, [lang]: e.target.value })}
                placeholder={placeholder?.[lang]}
                className={inputCls}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      className="inline-flex items-center gap-2.5"
    >
      <span
        className={`relative h-6 w-11 rounded-full transition-colors ${checked ? 'bg-[#16235D]' : 'bg-[#16235D]/15'}`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full shadow transition-all ${
            checked ? 'left-[22px] bg-[#E9C891]' : 'left-0.5 bg-white'
          }`}
        />
      </span>
      {label && <span className="text-[13px] font-medium leading-5 text-[#16235D]/80">{label}</span>}
    </button>
  );
}

function IconBtn({
  onClick,
  title,
  children,
  danger,
  disabled,
}: {
  onClick: () => void;
  title: string;
  children: React.ReactNode;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`flex h-8 w-8 items-center justify-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-25 ${
        danger
          ? 'text-[#16235D]/45 hover:bg-rose-50 hover:text-rose-600'
          : 'text-[#16235D]/45 hover:bg-[#16235D]/[0.06] hover:text-[#16235D]'
      }`}
    >
      {children}
    </button>
  );
}

function SectionCard({
  id,
  icon: Icon,
  title,
  description,
  children,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-6 rounded-lg border border-[#16235D]/[0.07] bg-white shadow-[0_1px_2px_rgba(10,16,44,0.04)]">
      <header className="flex items-start gap-4 border-b border-[#16235D]/[0.06] px-6 py-5 md:px-8">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FBF7EF] ring-1 ring-[#C9A45C]/30">
          <Icon className="h-[18px] w-[18px] text-[#A8823A]" strokeWidth={1.6} />
        </div>
        <div>
          <h2 className="font-serif text-[20px] leading-7 text-[#0A102C]">{title}</h2>
          {description && <p className="mt-0.5 text-[13px] leading-5 text-[#16235D]/50">{description}</p>}
        </div>
      </header>
      <div className="px-6 py-6 md:px-8">{children}</div>
    </section>
  );
}

function AddButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-center gap-2 rounded-md border border-dashed border-[#16235D]/20 py-3.5 text-[13px] font-medium leading-5 text-[#16235D]/70 transition hover:border-[#C9A45C] hover:bg-[#FBF7EF] hover:text-[#16235D]"
    >
      <Plus className="h-4 w-4" />
      {children}
    </button>
  );
}

function LangDots({ status }: { status: Record<Lang, boolean> }) {
  return (
    <div className="flex gap-1">
      {LANGS.map((l) => (
        <span
          key={l}
          title={status[l] ? `${LANG_LABEL[l]}: заполнено` : `${LANG_LABEL[l]}: нет перевода`}
          className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-3 tracking-wider ${
            status[l] ? 'bg-emerald-50 text-emerald-700' : 'bg-[#16235D]/[0.05] text-[#16235D]/30 line-through'
          }`}
        >
          {LANG_LABEL[l]}
        </span>
      ))}
    </div>
  );
}

type Toast = { id: number; kind: 'success' | 'error'; text: string };

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function ProgramsAdminPage() {
  const [items, setItems] = useState<Program[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [editing, setEditing] = useState<Program | null>(null);
  const [snapshot, setSnapshot] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [openCourses, setOpenCourses] = useState<Record<number, boolean>>({});
  const [showErrors, setShowErrors] = useState(false);
  const [translating, setTranslating] = useState(false);
  const toastId = useRef(0);

  const toast = useCallback((kind: Toast['kind'], text: string) => {
    const id = ++toastId.current;
    setToasts((t) => [...t, { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);

  /* ---------- data ---------- */

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/programs', { credentials: 'include' });
      const data = await res.json();
      setItems(sortPrograms(Array.isArray(data) ? data : []));
    } catch {
      toast('error', 'Не удалось загрузить программы');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const fetchTeam = useCallback(async () => {
    try {
      const res = await fetch('/api/team');
      const data = await res.json();
      setTeamMembers(Array.isArray(data) ? data : []);
    } catch {
      console.error('Ошибка при загрузке команды');
    }
  }, []);

  useEffect(() => {
    fetchItems();
    fetchTeam();
  }, [fetchItems, fetchTeam]);

  const updateProgram = async (id: string, patch: Partial<Program>) => {
    const res = await fetch(`/api/admin/programs?id=${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Ошибка при сохранении');
    return (await res.json()) as Program;
  };

  /* ---------- list actions ---------- */

  const togglePublished = async (p: Program) => {
    if (!p.id) return;
    const next = !p.published;
    setItems((list) => list.map((i) => (i.id === p.id ? { ...i, published: next } : i)));
    try {
      await updateProgram(p.id, { published: next });
      toast('success', next ? 'Программа опубликована' : 'Программа скрыта с сайта');
    } catch {
      setItems((list) => list.map((i) => (i.id === p.id ? { ...i, published: !next } : i)));
      toast('error', 'Не удалось изменить статус');
    }
  };

  const reorder = async (from: number, to: number) => {
    const next = move(items, from, to).map((p, i) => ({ ...p, order: i }));
    const changed = next.filter((p, i) => items.find((x) => x.id === p.id)?.order !== i);
    setItems(next);
    try {
      await Promise.all(changed.map((p) => updateProgram(p.id!, { order: p.order })));
    } catch {
      toast('error', 'Не удалось сохранить порядок');
      fetchItems();
    }
  };

  const remove = async (p: Program) => {
    if (!p.id) return;
    if (!confirm(`Удалить программу «${p.title?.ru || p.slug}»? Это действие нельзя отменить.`)) return;
    try {
      const res = await fetch(`/api/admin/programs?id=${p.id}`, { method: 'DELETE', credentials: 'include' });
      if (!res.ok) throw new Error();
      setItems((list) => list.filter((i) => i.id !== p.id));
      toast('success', 'Программа удалена');
    } catch {
      toast('error', 'Ошибка при удалении');
    }
  };

  const nextOrder = () => items.reduce((m, p) => Math.max(m, p.order ?? -1), -1) + 1;

  const duplicate = async (p: Program) => {
    let slug = `${p.slug}-copy`;
    let n = 2;
    while (items.some((i) => i.slug === slug)) slug = `${p.slug}-copy-${n++}`;
    const copy: Program = {
      ...stripTransient(normalize(p)),
      slug,
      title: { ...toL(p.title), ru: `${p.title?.ru || ''} (копия)` },
      published: false,
      order: nextOrder(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    try {
      const res = await fetch('/api/admin/programs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(copy),
        credentials: 'include',
      });
      if (!res.ok) throw new Error();
      const saved = (await res.json()) as Program;
      setItems((list) => sortPrograms([...list, saved]));
      toast('success', 'Создана копия (черновик)');
      openEditor(saved);
    } catch {
      toast('error', 'Не удалось создать копию');
    }
  };

  const migrateFromLocal = async () => {
    if (!confirm('Загрузить программы из локального файла в базу? Программы с тем же slug будут обновлены.')) return;
    setMigrating(true);
    try {
      const res = await fetch('/api/admin/programs-migrate', { method: 'POST', credentials: 'include' });
      if (!res.ok) throw new Error();
      const result = await res.json();
      toast('success', `Загружено программ: ${result.results.length}`);
      await fetchItems();
    } catch {
      toast('error', 'Ошибка при импорте');
    } finally {
      setMigrating(false);
    }
  };

  /* ---------- editor ---------- */

  // У каждой программы свой адрес в админке: /admin/programs?program=<slug>
  const programKey = (p: Program) => p.slug || p.id || '';
  const setUrl = (key: string | null, replace = false) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (key) url.searchParams.set('program', key);
    else url.searchParams.delete('program');
    if (url.href === window.location.href) return;
    if (replace) window.history.replaceState(null, '', url);
    else window.history.pushState(null, '', url);
  };

  const openEditor = (p: Program, fromUrl = false) => {
    if (!fromUrl) setUrl(programKey(p) || null);
    const n = normalize(p);
    setEditing(n);
    setSnapshot(JSON.stringify(n));
    setSlugTouched(!!n.id);
    setOpenCourses({});
    setShowErrors(false);
  };

  const startNew = (fromUrl = false) => {
    if (!fromUrl) setUrl('new');
    const p: Program = {
      slug: '',
      title: emptyL(),
      subtitle: emptyL(),
      cover: '',
      heroSlides: [],
      courseTabs: [],
      teachers: [],
      schedule: { items: [] },
      published: false,
      order: nextOrder(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setEditing(p);
    setSnapshot(JSON.stringify(p));
    setSlugTouched(false);
    setOpenCourses({});
    setShowErrors(false);
  };

  const dirty = editing ? JSON.stringify(editing) !== snapshot : false;

  const closeEditor = () => {
    if (dirty && !confirm('Есть несохранённые изменения. Закрыть без сохранения?')) return;
    setUrl(null);
    setEditing(null);
  };

  // Открыть программу по адресу (?program=...) при загрузке и при кнопках «назад/вперёд» браузера
  const itemsRef = useRef<Program[]>([]);
  itemsRef.current = items;
  const openFromUrl = useCallback(() => {
    const key = new URL(window.location.href).searchParams.get('program');
    if (!key) {
      setEditing(null);
      return;
    }
    if (key === 'new') {
      startNewRef.current(true);
      return;
    }
    const found = itemsRef.current.find((p) => p.slug === key || p.id === key);
    if (found) openEditorRef.current(found, true);
    else {
      setUrl(null, true);
      setEditing(null);
    }
  }, []);
  const openEditorRef = useRef(openEditor);
  openEditorRef.current = openEditor;
  const startNewRef = useRef(startNew);
  startNewRef.current = startNew;
  const openedFromUrl = useRef(false);
  useEffect(() => {
    if (loading || openedFromUrl.current) return;
    openedFromUrl.current = true;
    openFromUrl();
  }, [loading, openFromUrl]);
  useEffect(() => {
    window.addEventListener('popstate', openFromUrl);
    return () => window.removeEventListener('popstate', openFromUrl);
  }, [openFromUrl]);

  // Warn before leaving the page with unsaved changes
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const set = (patch: Partial<Program>) => setEditing((e) => (e ? { ...e, ...patch } : e));

  const slugError = useMemo(() => {
    if (!editing) return '';
    const s = editing.slug.trim();
    if (!s) return 'Укажите адрес страницы';
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s)) return 'Только латинские буквы, цифры и дефис';
    if (items.some((i) => i.slug === s && i.id !== editing.id)) return 'Такой адрес уже занят другой программой';
    return '';
  }, [editing, items]);

  const titleError = editing && !editing.title?.ru?.trim() ? 'Название на русском обязательно' : '';

  const save = async (publish?: boolean) => {
    if (!editing) return;
    if (slugError || titleError) {
      setShowErrors(true);
      document.getElementById('section-main')?.scrollIntoView({ behavior: 'smooth' });
      toast('error', titleError || slugError);
      return;
    }

    setSaving(true);
    try {
      // Create team members for teachers marked as new
      const teachers = await Promise.all(
        (editing.teachers || []).map(async (teacher) => {
          if (!teacher.isNew) return teacher;
          const res = await fetch('/api/admin/team', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: teacher.name,
              role: teacher.role,
              image: teacher.avatar,
              skills: teacher.tags?.map((tag) => tag.ru) || [],
              published: true,
            }),
            credentials: 'include',
          });
          if (!res.ok) throw new Error('Ошибка при создании преподавателя в команде');
          const member = await res.json();
          return { ...teacher, teamMemberId: member.id, isNew: false };
        })
      );
      if (teachers.some((t, i) => t !== (editing.teachers || [])[i])) fetchTeam();

      const payload: Program = {
        ...stripTransient(editing),
        slug: editing.slug.trim().toLowerCase(),
        teachers,
        published: publish ?? editing.published,
      } as Program;

      let saved: Program;
      if (editing.id) {
        saved = await updateProgram(editing.id, payload);
      } else {
        const res = await fetch('/api/admin/programs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          credentials: 'include',
        });
        if (!res.ok) throw new Error('Ошибка при сохранении');
        saved = await res.json();
      }

      const n = normalize(saved);
      setUrl(programKey(n) || null, true);
      setItems((list) => sortPrograms(editing.id ? list.map((i) => (i.id === n.id ? n : i)) : [...list, n]));
      setEditing(n);
      setSnapshot(JSON.stringify(n));
      setSlugTouched(true);
      toast(
        'success',
        publish === true ? 'Сохранено и опубликовано' : publish === false ? 'Сохранено и скрыто с сайта' : 'Изменения сохранены'
      );
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Неизвестная ошибка');
    } finally {
      setSaving(false);
    }
  };

  /* ---------- AI translation ---------- */

  const translateOne = useCallback(async (ru: string, isName?: boolean) => {
    const key = isName ? 'field.name' : 'field';
    const tr = await requestTranslations({ [key]: ru });
    return tr[key] || {};
  }, []);

  const translateMissing = async () => {
    if (!editing) return;
    const all = collectLocalized(editing);
    const texts: Record<string, string> = {};
    for (const [key, l] of Object.entries(all)) {
      if (l?.ru?.trim() && (!l.en?.trim() || !l.de?.trim())) texts[key] = l.ru;
    }
    if (Object.keys(texts).length === 0) {
      toast('success', 'Все поля уже переведены');
      return;
    }
    setTranslating(true);
    try {
      const tr = await requestTranslations(texts);
      // Apply onto the latest state, so edits made while waiting are kept
      setEditing((cur) => (cur ? applyTranslations(cur, tr) : cur));
      toast('success', `Переведено полей: ${Object.keys(tr).length}. Проверьте и сохраните.`);
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Ошибка перевода');
    } finally {
      setTranslating(false);
    }
  };

  // Ctrl/Cmd + S saves
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(() => {
    if (!editing) return;
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveRef.current();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [editing]);

  /* ---------- derived ---------- */

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .map((p, index) => ({ p, index }))
      .filter(({ p }) => (filter === 'all' ? true : filter === 'published' ? p.published : !p.published))
      .filter(({ p }) => {
        if (!q) return true;
        const t = toL(p.title);
        return [t.ru, t.en, t.de, p.slug].some((s) => s?.toLowerCase().includes(q));
      });
  }, [items, query, filter]);

  const canReorder = filter === 'all' && !query.trim();
  const publishedCount = items.filter((p) => p.published).length;

  const toastLayer = (
    <div className="pointer-events-none fixed right-6 top-24 z-[100] flex flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-center gap-3 rounded-md px-4 py-3 text-[14px] leading-5 shadow-xl ring-1 ${
            t.kind === 'success' ? 'bg-[#0A102C] text-white ring-[#E9C891]/20' : 'bg-white text-rose-700 ring-rose-200'
          }`}
        >
          {t.kind === 'success' ? <Check className="h-4 w-4 text-[#E9C891]" /> : <X className="h-4 w-4" />}
          {t.text}
        </div>
      ))}
    </div>
  );

  /* ================================================================ */
  /* LIST VIEW                                                        */
  /* ================================================================ */

  if (!editing) {
    return (
      <div className="min-w-0">
        {toastLayer}

        <div className="mb-8 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="text-[11px] uppercase leading-none tracking-[0.3em] text-[#A8823A]">Направления школы</div>
            <h1 className="mt-3 font-serif text-[40px] leading-[1.1] text-[#0A102C]">Программы</h1>
            <p className="mt-2 text-[14px] leading-5 text-[#16235D]/55">
              {items.length} {plural(items.length, 'программа', 'программы', 'программ')} · {publishedCount} на сайте ·{' '}
              {items.length - publishedCount} в черновиках
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={migrateFromLocal}
              disabled={migrating}
              className="flex items-center gap-2 rounded-full border border-[#16235D]/12 bg-white px-5 py-2.5 text-[13px] font-medium leading-5 text-[#16235D]/80 transition hover:border-[#16235D]/25 disabled:opacity-50"
              title="Загрузить программы из src/data/programs.ts"
            >
              {migrating ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
              Импорт из файла
            </button>
            <button
              onClick={() => startNew()}
              className="flex items-center gap-2 rounded-full bg-[#16235D] px-6 py-2.5 text-[13px] font-medium leading-5 text-white shadow-[0_8px_24px_-8px_rgba(22,35,93,0.6)] transition hover:bg-[#0A102C]"
            >
              <Plus className="h-4 w-4 text-[#E9C891]" />
              Новая программа
            </button>
          </div>
        </div>

        {/* Toolbar */}
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#16235D]/35" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск по названию или адресу"
              className={`${inputCls} rounded-full pl-10`}
            />
          </div>
          <div className="flex rounded-full bg-[#16235D]/[0.05] p-1">
            {(
              [
                ['all', 'Все'],
                ['published', 'На сайте'],
                ['draft', 'Черновики'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className={`rounded-full px-4 py-1.5 text-[13px] font-medium leading-5 transition ${
                  filter === key ? 'bg-white text-[#0A102C] shadow-sm' : 'text-[#16235D]/55 hover:text-[#16235D]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center rounded-lg border border-[#16235D]/[0.07] bg-white py-24 text-[#16235D]/50">
            <Loader2 className="mr-3 h-5 w-5 animate-spin" />
            Загрузка программ…
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center rounded-lg border border-[#16235D]/[0.07] bg-white px-6 py-20 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#FBF7EF] ring-1 ring-[#C9A45C]/30">
              <BookOpen className="h-7 w-7 text-[#A8823A]" strokeWidth={1.4} />
            </div>
            <h3 className="mt-6 font-serif text-[24px] leading-8 text-[#0A102C]">Программ пока нет</h3>
            <p className="mt-2 max-w-md text-[14px] leading-6 text-[#16235D]/55">
              Создайте первую программу или импортируйте готовые направления из файла проекта.
            </p>
            <div className="mt-8 flex gap-3">
              <button
                onClick={migrateFromLocal}
                disabled={migrating}
                className="rounded-full border border-[#16235D]/12 px-5 py-2.5 text-[13px] font-medium leading-5 text-[#16235D]"
              >
                Импорт из файла
              </button>
              <button
                onClick={() => startNew()}
                className="rounded-full bg-[#16235D] px-6 py-2.5 text-[13px] font-medium leading-5 text-white"
              >
                Создать программу
              </button>
            </div>
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-lg border border-[#16235D]/[0.07] bg-white py-16 text-center text-[14px] leading-5 text-[#16235D]/50">
            Ничего не найдено
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border border-[#16235D]/[0.07] bg-white shadow-[0_1px_2px_rgba(10,16,44,0.04)]">
            <div className="hidden grid-cols-[64px_minmax(0,1fr)_150px_140px_150px] items-center gap-5 border-b border-[#16235D]/[0.06] px-6 py-3 text-[11px] font-medium uppercase leading-4 tracking-[0.15em] text-[#16235D]/40 md:grid">
              <span>Порядок</span>
              <span>Программа</span>
              <span>Языки</span>
              <span>На сайте</span>
              <span className="text-right">Действия</span>
            </div>
            {visible.map(({ p, index }) => {
              const cover = p.cover || p.heroSlides?.find(Boolean);
              const t = toL(p.title);
              return (
                <div
                  key={p.id}
                  onClick={() => openEditor(p)}
                  className="group grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-[#16235D]/[0.05] px-4 py-4 transition last:border-b-0 hover:bg-[#FBF9F4] md:grid-cols-[64px_minmax(0,1fr)_150px_140px_150px] md:gap-5 md:px-6"
                >
                  <div className="hidden items-center gap-0.5 md:flex">
                    <IconBtn title="Выше" disabled={!canReorder || index === 0} onClick={() => reorder(index, index - 1)}>
                      <ArrowUp className="h-4 w-4" />
                    </IconBtn>
                    <IconBtn
                      title="Ниже"
                      disabled={!canReorder || index === items.length - 1}
                      onClick={() => reorder(index, index + 1)}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </IconBtn>
                  </div>

                  <div className="flex min-w-0 items-center gap-4">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-sm bg-gradient-to-br from-[#16235D] to-[#0A102C] ring-1 ring-[#16235D]/10">
                      {cover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={cover} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center font-serif text-[20px] text-[#E9C891]">
                          {(t.ru || p.slug || '?').charAt(0).toUpperCase()}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate font-serif text-[18px] leading-6 text-[#0A102C]">{t.ru || 'Без названия'}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] leading-4 text-[#16235D]/45">
                        {p.slug ? (
                          <a
                            href={`/programs/${p.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            title={p.published ? 'Открыть страницу программы на сайте' : 'Черновик: на сайте страница пока не видна'}
                            className="inline-flex items-center gap-1 font-mono text-[#A8823A] underline-offset-2 transition hover:text-[#16235D] hover:underline"
                          >
                            /programs/{p.slug}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className="font-mono">/programs/—</span>
                        )}
                        <span>курсов: {p.courseTabs?.length || 0}</span>
                        <span>педагогов: {p.teachers?.length || 0}</span>
                        <span>занятий: {p.schedule?.items?.length || 0}</span>
                      </div>
                    </div>
                  </div>

                  <div className="hidden md:block">
                    <LangDots status={langStatus(normalize(p))} />
                  </div>

                  <div className="hidden md:block">
                    <Toggle
                      checked={!!p.published}
                      onChange={() => togglePublished(p)}
                      label={p.published ? 'Опубликовано' : 'Черновик'}
                    />
                  </div>

                  <div className="flex items-center justify-end gap-0.5 md:opacity-60 md:transition md:group-hover:opacity-100">
                    <div className="mr-2 md:hidden">
                      <Toggle checked={!!p.published} onChange={() => togglePublished(p)} />
                    </div>
                    <IconBtn title="Редактировать" onClick={() => openEditor(p)}>
                      <Pencil className="h-4 w-4" />
                    </IconBtn>
                    <IconBtn title="Дублировать" onClick={() => duplicate(p)}>
                      <Copy className="h-4 w-4" />
                    </IconBtn>
                    <IconBtn title="Удалить" danger onClick={() => remove(p)}>
                      <Trash2 className="h-4 w-4" />
                    </IconBtn>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {!canReorder && items.length > 1 && (
          <p className="mt-3 flex items-center gap-2 text-[12px] leading-4 text-[#16235D]/45">
            <Info className="h-3.5 w-3.5" />
            Чтобы менять порядок, выберите «Все» и очистите поиск.
          </p>
        )}
      </div>
    );
  }

  /* ================================================================ */
  /* EDITOR VIEW                                                      */
  /* ================================================================ */

  const courses = editing.courseTabs || [];
  const knownAddresses = Array.from(
    new Set(
      [...items.filter((p) => p.id !== editing.id), editing]
        .flatMap((p) => [
          ...(p.courseTabs || []).map((c) => c.address),
          ...(p.schedule?.items || []).map((s) => s.address),
        ])
        .map((a) => (a || '').trim())
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b));
  const teachers = editing.teachers || [];
  const scheduleItems = editing.schedule?.items || [];
  const slides = editing.heroSlides || [];

  const setCourses = (c: CourseTab[]) => set({ courseTabs: c });
  const setTeachers = (t: Teacher[]) => set({ teachers: t });
  const setSchedule = (s: ScheduleItem[]) => set({ schedule: { ...(editing.schedule || {}), items: s } });

  const navSections = [
    { id: 'section-main', label: 'Основное', icon: BookOpen, count: undefined as number | undefined },
    { id: 'section-media', label: 'Фото', icon: Images, count: slides.length + (editing.cover ? 1 : 0) },
    { id: 'section-courses', label: 'Курсы', icon: GraduationCap, count: courses.length },
    { id: 'section-teachers', label: 'Преподаватели', icon: Users, count: teachers.length },
    { id: 'section-schedule', label: 'Расписание', icon: CalendarDays, count: scheduleItems.length },
  ];

  const status = langStatus(editing);

  return (
    <TranslateContext.Provider value={translateOne}>
      {/* Все адреса, которые уже встречаются в программах: курсы и занятия */}
      <datalist id="program-addresses">
        {knownAddresses.map((a) => (
          <option key={a} value={a} />
        ))}
      </datalist>
    <div className="min-w-0">
      {toastLayer}

      {/* Header */}
      <div className="mb-8">
        <button
          onClick={closeEditor}
          className="mb-4 flex items-center gap-1.5 text-[13px] font-medium leading-5 text-[#16235D]/55 transition hover:text-[#16235D]"
        >
          <ChevronLeft className="h-4 w-4" />
          Все программы
        </button>
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <span
                className={`rounded-full px-3 py-1 text-[11px] font-medium uppercase leading-4 tracking-[0.15em] ${
                  editing.published ? 'bg-emerald-50 text-emerald-700' : 'bg-[#16235D]/[0.06] text-[#16235D]/55'
                }`}
              >
                {editing.published ? 'На сайте' : 'Черновик'}
              </span>
              {dirty && (
                <span className="text-[12px] leading-4 text-[#A8823A]">● Есть несохранённые изменения</span>
              )}
            </div>
            <h1 className="mt-3 truncate font-serif text-[36px] leading-[1.15] text-[#0A102C]">
              {editing.title?.ru || (editing.id ? 'Без названия' : 'Новая программа')}
            </h1>
          </div>
          <div className="flex flex-wrap gap-3 self-start md:self-auto">
          <button
            type="button"
            onClick={translateMissing}
            disabled={translating}
            title="Заполнить пустые английские и немецкие поля переводом с русского"
            className="flex items-center gap-2 rounded-full border border-[#C9A45C]/50 bg-[#FBF7EF] px-5 py-2.5 text-[13px] font-medium leading-5 text-[#16235D] transition hover:border-[#C9A45C] disabled:opacity-60"
          >
            {translating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Languages className="h-4 w-4 text-[#A8823A]" />}
            {translating ? 'Перевожу…' : 'Перевести с русского'}
          </button>
          {editing.id && editing.published && editing.slug && (
            <a
              href={`/programs/${editing.slug}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 rounded-full border border-[#16235D]/12 bg-white px-5 py-2.5 text-[13px] font-medium leading-5 text-[#16235D] transition hover:border-[#16235D]/25 md:self-auto"
            >
              Открыть на сайте
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
          </div>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        {/* Section navigation */}
        <aside className="hidden lg:block">
          <div className="sticky top-0 space-y-6">
            <nav className="space-y-1">
              {navSections.map((s) => (
                <button
                  key={s.id}
                  onClick={() => document.getElementById(s.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                  className="flex w-full items-center justify-between rounded-sm px-3 py-2 text-left text-[14px] leading-5 text-[#16235D]/65 transition hover:bg-white hover:text-[#0A102C]"
                >
                  <span className="flex items-center gap-2.5">
                    <s.icon className="h-4 w-4 text-[#A8823A]" strokeWidth={1.6} />
                    {s.label}
                  </span>
                  {s.count !== undefined && (
                    <span className="rounded-full bg-[#16235D]/[0.06] px-2 py-0.5 text-[11px] leading-4 text-[#16235D]/55">
                      {s.count}
                    </span>
                  )}
                </button>
              ))}
            </nav>
            <div className="rounded-md border border-[#16235D]/[0.07] bg-white p-4">
              <div className="mb-3 text-[11px] font-medium uppercase leading-4 tracking-[0.15em] text-[#16235D]/45">
                Переводы
              </div>
              <div className="space-y-2">
                {LANGS.map((l) => (
                  <div key={l} className="flex items-center justify-between text-[13px] leading-5">
                    <span className="text-[#16235D]/70">
                      {l === 'ru' ? 'Русский' : l === 'en' ? 'English' : 'Deutsch'}
                    </span>
                    {status[l] ? (
                      <Check className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <span className="text-[11px] leading-4 text-[#16235D]/35">не заполнено</span>
                    )}
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[11px] leading-4 text-[#16235D]/40">Учитываются название и описание.</p>
            </div>
          </div>
        </aside>

        <div className="min-w-0 space-y-6">
          {/* ---------- Main ---------- */}
          <SectionCard
            id="section-main"
            icon={BookOpen}
            title="Основное"
            description="Название и описание видны в карточке программы и в шапке её страницы."
          >
            <div className="space-y-6">
              <LocalizedField
                label="Название"
                required
                value={editing.title}
                onChange={(title) => {
                  const patch: Partial<Program> = { title };
                  if (!slugTouched) patch.slug = slugify(title.ru || title.en || title.de);
                  set(patch);
                }}
                placeholder={{ ru: 'Например: Музыка', en: 'Music', de: 'Musik' }}
              />
              {showErrors && titleError && <p className="-mt-3 text-[12px] leading-4 text-rose-600">{titleError}</p>}

              <LocalizedField
                label="Короткое описание"
                multiline
                value={editing.subtitle}
                onChange={(subtitle) => set({ subtitle })}
                placeholder={{
                  ru: 'Одно-два предложения о программе',
                  en: 'One or two sentences',
                  de: 'Ein bis zwei Sätze',
                }}
              />

              <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
                <div>
                  <Label hint={slugTouched ? undefined : 'создаётся из названия'}>Адрес страницы</Label>
                  <div
                    className={`flex items-center overflow-hidden rounded-sm border bg-white transition focus-within:border-[#C9A45C] focus-within:ring-4 focus-within:ring-[#C9A45C]/15 ${
                      showErrors && slugError ? 'border-rose-300' : 'border-[#16235D]/12'
                    }`}
                  >
                    <span className="border-r border-[#16235D]/10 bg-[#16235D]/[0.03] px-3.5 py-2.5 font-mono text-[13px] leading-5 text-[#16235D]/45">
                      /programs/
                    </span>
                    <input
                      value={editing.slug}
                      onChange={(e) => {
                        setSlugTouched(true);
                        set({ slug: e.target.value.toLowerCase().replace(/\s+/g, '-') });
                      }}
                      placeholder="music"
                      className="w-full bg-transparent px-3 py-2.5 font-mono text-[14px] leading-5 text-[#0A102C] focus:outline-none"
                    />
                  </div>
                  {(showErrors || editing.slug) && slugError && (
                    <p className="mt-1.5 text-[12px] leading-4 text-rose-600">{slugError}</p>
                  )}
                </div>
                <div className="rounded-sm bg-[#16235D]/[0.03] px-4 py-3">
                  <Toggle
                    checked={editing.published}
                    onChange={(published) => set({ published })}
                    label={editing.published ? 'Показывать на сайте' : 'Скрыто (черновик)'}
                  />
                </div>
              </div>
            </div>
          </SectionCard>

          {/* ---------- Media ---------- */}
          <SectionCard
            id="section-media"
            icon={Images}
            title="Фотографии"
            description="Обложка — для карточки программы. Слайдер — для шапки страницы программы."
          >
            <div className="grid gap-8 md:grid-cols-[260px_minmax(0,1fr)]">
              <div>
                <ImageUpload
                  label="Обложка"
                  folder="programs/covers"
                  currentImageUrl={editing.cover}
                  deleteOnRemove={false}
                  onUpload={(cover) => set({ cover })}
                />
                <div className="mt-4">
                  <Label hint="нажмите, чтобы поставить">Фото с главной</Label>
                  <div className="grid grid-cols-4 gap-2">
                    {HOME_PROGRAM_IMAGES.map((img) => {
                      const active = editing.cover === img.src;
                      const suggested = !editing.cover && homeImageForSlug(editing.slug) === img.src;
                      return (
                        <button
                          key={img.key}
                          type="button"
                          title={img.label}
                          onClick={() => set({ cover: img.src })}
                          className={`group relative aspect-square overflow-hidden rounded-sm border-2 transition ${
                            active
                              ? 'border-[#C9A45C] ring-2 ring-[#E9C891]/50'
                              : suggested
                                ? 'border-dashed border-[#C9A45C]'
                                : 'border-transparent hover:border-[#16235D]/20'
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={img.src} alt={img.label} className="h-full w-full object-cover" />
                          <span className="absolute inset-x-0 bottom-0 bg-[#0A102C]/60 px-1 py-0.5 text-center text-[10px] leading-3 text-white opacity-0 transition group-hover:opacity-100">
                            {img.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div>
                <Label hint={`${slides.length} фото`}>Слайдер</Label>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {slides.map((slide, idx) => (
                    <div key={idx} className="rounded-md border border-[#16235D]/[0.07] p-2">
                      <ImageUpload
                        label=""
                        folder="programs/slides"
                        currentImageUrl={slide}
                        deleteOnRemove={false}
                        onUpload={(url) => {
                          const s = [...slides];
                          s[idx] = url;
                          set({ heroSlides: s });
                        }}
                      />
                      <div className="mt-2 flex items-center justify-between px-1">
                        <span className="text-[12px] leading-4 text-[#16235D]/45">Фото {idx + 1}</span>
                        <div className="flex">
                          <IconBtn title="Левее" disabled={idx === 0} onClick={() => set({ heroSlides: move(slides, idx, idx - 1) })}>
                            <ArrowUp className="h-3.5 w-3.5 -rotate-90" />
                          </IconBtn>
                          <IconBtn
                            title="Правее"
                            disabled={idx === slides.length - 1}
                            onClick={() => set({ heroSlides: move(slides, idx, idx + 1) })}
                          >
                            <ArrowDown className="h-3.5 w-3.5 -rotate-90" />
                          </IconBtn>
                          <IconBtn title="Убрать из слайдера" danger onClick={() => set({ heroSlides: slides.filter((_, i) => i !== idx) })}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </IconBtn>
                        </div>
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => set({ heroSlides: [...slides, ''] })}
                    className="flex min-h-[200px] flex-col items-center justify-center gap-2 rounded-md border border-dashed border-[#16235D]/20 text-[13px] font-medium leading-5 text-[#16235D]/60 transition hover:border-[#C9A45C] hover:bg-[#FBF7EF] hover:text-[#16235D]"
                  >
                    <Plus className="h-5 w-5" />
                    Добавить фото
                  </button>
                </div>
              </div>
            </div>
          </SectionCard>

          {/* ---------- Courses ---------- */}
          <SectionCard
            id="section-courses"
            icon={GraduationCap}
            title="Курсы"
            description="Вкладки на странице программы: например, группы по возрасту или уровню."
          >
            <div className="space-y-3">
              {courses.map((course, idx) => {
                const open = openCourses[idx] ?? false;
                const update = (patch: Partial<CourseTab>) => {
                  const c = [...courses];
                  c[idx] = { ...course, ...patch };
                  setCourses(c);
                };
                return (
                  <div key={idx} id={`course-${idx}`} className="scroll-mt-24 overflow-hidden rounded-md border border-[#16235D]/[0.08]">
                    <div
                      onClick={() => {
                        setOpenCourses(open ? {} : { [idx]: true });
                        // Остальные курсы закрываются — прокручиваем к открытому
                        if (!open)
                          setTimeout(
                            () => document.getElementById(`course-${idx}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
                            50
                          );
                      }}
                      className="flex cursor-pointer items-center gap-3 bg-[#FBF9F4] px-4 py-3"
                    >
                      <ChevronDown className={`h-4 w-4 text-[#16235D]/45 transition ${open ? '' : '-rotate-90'}`} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[15px] font-medium leading-5 text-[#0A102C]">
                          {course.title?.ru || `Курс ${idx + 1}`}
                        </div>
                        <div className="mt-0.5 truncate text-[12px] leading-4 text-[#16235D]/45">
                          {[course.duration, course.price, course.address].filter(Boolean).join(' · ') || 'детали не заполнены'}
                        </div>
                      </div>
                      <IconBtn title="Выше" disabled={idx === 0} onClick={() => setCourses(move(courses, idx, idx - 1))}>
                        <ArrowUp className="h-4 w-4" />
                      </IconBtn>
                      <IconBtn title="Ниже" disabled={idx === courses.length - 1} onClick={() => setCourses(move(courses, idx, idx + 1))}>
                        <ArrowDown className="h-4 w-4" />
                      </IconBtn>
                      <IconBtn
                        title="Дублировать"
                        onClick={() => {
                          const c = [...courses];
                          c.splice(idx + 1, 0, JSON.parse(JSON.stringify(course)));
                          setCourses(c);
                          setOpenCourses({ [idx + 1]: true });
                        }}
                      >
                        <Copy className="h-4 w-4" />
                      </IconBtn>
                      <IconBtn
                        title="Удалить"
                        danger
                        onClick={() => {
                          if (confirm('Удалить курс?')) {
                            setCourses(courses.filter((_, i) => i !== idx));
                            setOpenCourses({});
                          }
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </IconBtn>
                    </div>
                    {open && (
                      <div className="space-y-6 border-t border-[#16235D]/[0.06] bg-white p-5">
                        <LocalizedField label="Название курса" value={course.title} onChange={(title) => update({ title })} />
                        <LocalizedField
                          label="Описание"
                          multiline
                          value={course.description}
                          onChange={(description) => update({ description })}
                        />
                        <div className="grid gap-4 md:grid-cols-3">
                          <div>
                            <Label>Длительность</Label>
                            <input
                              value={course.duration}
                              onChange={(e) => update({ duration: e.target.value })}
                              placeholder="60 минут"
                              className={inputCls}
                            />
                          </div>
                          <div>
                            <Label>Цена</Label>
                            <input
                              value={course.price}
                              onChange={(e) => update({ price: e.target.value })}
                              placeholder="40 € / месяц"
                              className={inputCls}
                            />
                          </div>
                          <div>
                            <Label>Адрес</Label>
                            <input
                              value={course.address}
                              onChange={(e) => update({ address: e.target.value })}
                              placeholder="Выберите из списка или впишите"
                              list="program-addresses"
                              autoComplete="off"
                              className={inputCls}
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              <AddButton
                onClick={() => {
                  const prev = courses[courses.length - 1];
                  setCourses([
                    ...courses,
                    {
                      title: emptyL(),
                      description: emptyL(),
                      // Reuse the previous course's address and duration as a starting point
                      address: prev?.address || '',
                      duration: prev?.duration || '',
                      price: '',
                    },
                  ]);
                  setOpenCourses({ [courses.length]: true });
                }}
              >
                Добавить курс
              </AddButton>
            </div>
          </SectionCard>

          {/* ---------- Teachers ---------- */}
          <SectionCard
            id="section-teachers"
            icon={Users}
            title="Преподаватели"
            description="Выберите педагога из команды или добавьте нового: он появится и в разделе «Команда» после сохранения."
          >
            <div className="space-y-4">
              {teachers.map((teacher, idx) => {
                const update = (patch: Partial<Teacher>) => {
                  const t = [...teachers];
                  t[idx] = { ...teacher, ...patch };
                  setTeachers(t);
                };
                return (
                  <div key={idx} className="rounded-md border border-[#16235D]/[0.08] p-5">
                    <div className="mb-5 flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-[15px] font-medium leading-5 text-[#0A102C]">
                          {teacher.name?.ru || `Преподаватель ${idx + 1}`}
                        </span>
                        {teacher.isNew && (
                          <span className="rounded-full bg-[#FBF7EF] px-2 py-0.5 text-[11px] leading-4 text-[#A8823A] ring-1 ring-[#C9A45C]/30">
                            новый в команде
                          </span>
                        )}
                        {teacher.teamMemberId && !teacher.isNew && (
                          <span className="rounded-full bg-[#16235D]/[0.05] px-2 py-0.5 text-[11px] leading-4 text-[#16235D]/50">
                            из команды
                          </span>
                        )}
                      </div>
                      <div className="flex">
                        <IconBtn title="Выше" disabled={idx === 0} onClick={() => setTeachers(move(teachers, idx, idx - 1))}>
                          <ArrowUp className="h-4 w-4" />
                        </IconBtn>
                        <IconBtn
                          title="Ниже"
                          disabled={idx === teachers.length - 1}
                          onClick={() => setTeachers(move(teachers, idx, idx + 1))}
                        >
                          <ArrowDown className="h-4 w-4" />
                        </IconBtn>
                        <IconBtn
                          title="Убрать из программы"
                          danger
                          onClick={() => {
                            if (!confirm('Убрать преподавателя из программы?')) return;
                            const removedName = (teacher.name?.ru || '').trim();
                            const rest = teachers.filter((_, i) => i !== idx);
                            // Убираем этого преподавателя и из занятий в расписании
                            const items = scheduleItems.map((s) =>
                              removedName && (s.teacher?.ru || '').trim() === removedName ? { ...s, teacher: undefined } : s
                            );
                            set({ teachers: rest, schedule: { ...(editing.schedule || {}), items } });
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </IconBtn>
                      </div>
                    </div>
                    <div className="grid gap-6 md:grid-cols-[120px_minmax(0,1fr)]">
                      <ImageUpload
                        compact
                        label="Фото"
                        folder="programs/teachers"
                        currentImageUrl={teacher.avatar}
                        deleteOnRemove={false}
                        onUpload={(avatar) => update({ avatar })}
                      />
                      <div className="space-y-6">
                        <div className="grid gap-6 xl:grid-cols-2">
                          <LocalizedField label="Имя" isName value={teacher.name} onChange={(name) => update({ name })} />
                          <LocalizedField label="Должность" value={teacher.role} onChange={(role) => update({ role })} />
                        </div>
                        <LocalizedField label="О преподавателе" multiline value={teacher.bio} onChange={(bio) => update({ bio })} />
                        <div>
                          <Label hint="умения, специализация">Теги</Label>
                          <div className="space-y-3">
                            {(teacher.tags || []).map((tag, tIdx) => (
                              <div key={tIdx} className="flex items-center gap-2">
                                <div className="grid flex-1 gap-2 sm:grid-cols-3">
                                  {LANGS.map((l) => (
                                    <input
                                      key={l}
                                      value={tag[l]}
                                      placeholder={LANG_LABEL[l]}
                                      onChange={(e) => {
                                        const tags = [...(teacher.tags || [])];
                                        tags[tIdx] = { ...tag, [l]: e.target.value };
                                        update({ tags });
                                      }}
                                      className={inputCls}
                                    />
                                  ))}
                                </div>
                                <IconBtn
                                  title="Удалить тег"
                                  danger
                                  onClick={() => update({ tags: (teacher.tags || []).filter((_, i) => i !== tIdx) })}
                                >
                                  <X className="h-4 w-4" />
                                </IconBtn>
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={() => update({ tags: [...(teacher.tags || []), emptyL()] })}
                              className="flex items-center gap-1.5 text-[13px] font-medium leading-5 text-[#A8823A] hover:text-[#16235D]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Добавить тег
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              <div className="grid gap-3 md:grid-cols-2">
                <select
                  value=""
                  onChange={(e) => {
                    const member = teamMembers.find((m) => m.id === e.target.value);
                    if (!member) return;
                    setTeachers([
                      ...teachers,
                      {
                        name: toL(member.name),
                        role: toL(member.role),
                        bio: emptyL(),
                        avatar: member.image || '',
                        tags: [],
                        teamMemberId: member.id,
                        isNew: false,
                      },
                    ]);
                  }}
                  className={`${inputCls} cursor-pointer py-3`}
                >
                  <option value="">Выбрать из команды…</option>
                  {teamMembers
                    .filter((m) => !teachers.some((t) => t.teamMemberId === m.id))
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {toL(m.name).ru} — {toL(m.role).ru}
                      </option>
                    ))}
                </select>
                <AddButton
                  onClick={() =>
                    setTeachers([...teachers, { name: emptyL(), role: emptyL(), bio: emptyL(), avatar: '', tags: [], isNew: true }])
                  }
                >
                  Новый преподаватель
                </AddButton>
              </div>
            </div>
          </SectionCard>

          {/* ---------- Schedule ---------- */}
          <SectionCard
            id="section-schedule"
            icon={CalendarDays}
            title="Расписание"
            description="Занятия по дням недели. Преподавателя можно выбрать из добавленных выше."
          >
            <div className="space-y-3">
              {scheduleItems.length > 1 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      setSchedule(
                        [...scheduleItems].sort(
                          (a, b) => DAY_INDEX[a.day] - DAY_INDEX[b.day] || (a.time || '').localeCompare(b.time || '')
                        )
                      )
                    }
                    className="flex items-center gap-1.5 text-[13px] font-medium leading-5 text-[#A8823A] hover:text-[#16235D]"
                  >
                    <ArrowDownUp className="h-3.5 w-3.5" />
                    Упорядочить по дням и времени
                  </button>
                </div>
              )}
              {scheduleItems.map((item, idx) => {
                const update = (patch: Partial<ScheduleItem>) => {
                  const s = [...scheduleItems];
                  s[idx] = { ...item, ...patch };
                  setSchedule(s);
                };
                const teacherIdx = teachers.findIndex((t) => item.teacher?.ru && t.name.ru === item.teacher.ru);
                return (
                  <div key={idx} className="rounded-md border border-[#16235D]/[0.08] p-4">
                    <div className="grid gap-3 md:grid-cols-[170px_250px_minmax(0,1fr)_auto] md:items-start">
                      <select
                        value={item.day}
                        onChange={(e) => update({ day: e.target.value as ScheduleItem['day'] })}
                        className={`${inputCls} cursor-pointer`}
                      >
                        {DAYS.map((d) => (
                          <option key={d.value} value={d.value}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                      <div>
                        {/* Диапазон времени: начало — конец */}
                        <div className="flex items-center gap-1.5">
                          <input
                            type="time"
                            value={item.time}
                            onChange={(e) => update({ time: e.target.value })}
                            className={`${inputCls} min-w-0`}
                            title="Начало"
                          />
                          <span className="shrink-0 text-[#16235D]/40">–</span>
                          <input
                            type="time"
                            value={item.endTime || ''}
                            onChange={(e) => update({ endTime: e.target.value || undefined })}
                            className={`${inputCls} min-w-0 ${
                              item.endTime && item.time && item.endTime <= item.time ? 'border-rose-300' : ''
                            }`}
                            title="Конец"
                          />
                        </div>
                        {item.endTime && item.time && item.endTime <= item.time && (
                          <p className="mt-1 text-[12px] leading-4 text-rose-600">Конец должен быть позже начала</p>
                        )}
                      </div>
                      <div className="space-y-2">
                        <div className="grid gap-2 sm:grid-cols-3">
                          {LANGS.map((l) => (
                            <input
                              key={l}
                              value={item.title?.[l] || ''}
                              placeholder={`Занятие · ${LANG_LABEL[l]}`}
                              onChange={(e) => update({ title: { ...toL(item.title), [l]: e.target.value } })}
                              className={inputCls}
                            />
                          ))}
                        </div>
                        <InlineTranslateButton value={item.title} onChange={(title) => update({ title })} />
                        <div className="grid gap-2 sm:grid-cols-2">
                        <select
                          value={teacherIdx >= 0 ? String(teacherIdx) : item.teacher?.ru ? '__stale' : ''}
                          onChange={(e) => {
                            if (e.target.value === '__stale') return;
                            const t = teachers[Number(e.target.value)];
                            update({ teacher: e.target.value === '' || !t ? undefined : { ...t.name } });
                          }}
                          className={`${inputCls} cursor-pointer ${
                            item.teacher?.ru && teacherIdx < 0 ? 'border-amber-300 text-amber-800' : ''
                          }`}
                        >
                          {item.teacher?.ru && teacherIdx < 0 && (
                            <option value="__stale">{item.teacher.ru} (нет среди преподавателей программы)</option>
                          )}
                          <option value="">Без преподавателя</option>
                          {teachers.map((t, tIdx) => (
                            <option key={tIdx} value={tIdx}>
                              {t.name.ru || `Преподаватель ${tIdx + 1}`}
                            </option>
                          ))}
                        </select>
                        <input
                          value={item.address || ''}
                          onChange={(e) => update({ address: e.target.value || undefined })}
                          placeholder="Адрес: выберите из списка или впишите"
                          list="program-addresses"
                          autoComplete="off"
                          className={inputCls}
                        />
                        </div>
                      </div>
                      <div className="flex md:flex-col">
                        <IconBtn
                          title="Дублировать"
                          onClick={() => {
                            const s = [...scheduleItems];
                            s.splice(idx + 1, 0, JSON.parse(JSON.stringify(item)));
                            setSchedule(s);
                          }}
                        >
                          <Copy className="h-4 w-4" />
                        </IconBtn>
                        <IconBtn title="Удалить" danger onClick={() => setSchedule(scheduleItems.filter((_, i) => i !== idx))}>
                          <Trash2 className="h-4 w-4" />
                        </IconBtn>
                      </div>
                    </div>
                  </div>
                );
              })}
              <AddButton
                onClick={() => {
                  const prev = scheduleItems[scheduleItems.length - 1];
                  setSchedule([
                    ...scheduleItems,
                    prev
                      ? { ...JSON.parse(JSON.stringify(prev)) }
                      : { day: 'mon', time: '10:00', title: emptyL() },
                  ]);
                }}
              >
                Добавить занятие
              </AddButton>
            </div>
          </SectionCard>
        </div>
      </div>

      {/* Sticky action bar */}
      <div className="sticky bottom-0 z-30 -mx-4 mt-8 border-t border-[#16235D]/[0.08] bg-white/90 backdrop-blur md:-mx-8">
        <div className="flex items-center justify-between gap-3 px-4 py-3 md:px-8">
          <div className="hidden text-[12px] leading-4 text-[#16235D]/45 sm:block">
            {dirty ? 'Изменения не сохранены' : 'Все изменения сохранены'} · Ctrl + S — сохранить
          </div>
          <div className="flex flex-1 justify-end gap-3 sm:flex-none">
            <button
              onClick={closeEditor}
              className="rounded-full px-5 py-2.5 text-[13px] font-medium leading-5 text-[#16235D]/65 transition hover:bg-[#16235D]/5 hover:text-[#16235D]"
            >
              Закрыть
            </button>
            <button
              onClick={() => save(!editing.published)}
              disabled={saving}
              className="rounded-full border border-[#16235D]/15 bg-white px-5 py-2.5 text-[13px] font-medium leading-5 text-[#16235D] transition hover:border-[#16235D]/30 disabled:opacity-50"
            >
              {editing.published ? 'Сохранить и скрыть' : 'Сохранить и опубликовать'}
            </button>
            <button
              onClick={() => save()}
              disabled={saving}
              className="flex items-center gap-2 rounded-full bg-[#16235D] px-6 py-2.5 text-[13px] font-medium leading-5 text-white shadow-[0_8px_24px_-8px_rgba(22,35,93,0.6)] transition hover:bg-[#0A102C] disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4 text-[#E9C891]" />}
              Сохранить
            </button>
          </div>
        </div>
      </div>
    </div>
    </TranslateContext.Provider>
  );
}
