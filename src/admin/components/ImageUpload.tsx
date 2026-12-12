'use client';

import { useEffect, useId, useState } from 'react';
import { ImagePlus, Loader2, Trash2, RefreshCw } from 'lucide-react';

interface ImageUploadProps {
  folder?: string;
  maxSizeMB?: number;
  currentImageUrl?: string;
  onUpload?: (url: string) => void;
  /** Label above the field. Pass '' to hide it. */
  label?: string;
  /** Smaller square preview, for avatars and thumbnails. */
  compact?: boolean;
  /** Delete the file from storage when the user removes it (default: true). */
  deleteOnRemove?: boolean;
}

export default function ImageUpload({
  folder = 'uploads',
  maxSizeMB = 5,
  currentImageUrl,
  onUpload,
  label = 'Изображение',
  compact = false,
  deleteOnRemove = true,
}: ImageUploadProps) {
  // Unique id per instance, so several uploaders on one page don't share one input
  const inputId = useId();
  const [preview, setPreview] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setPreview(currentImageUrl || '');
  }, [currentImageUrl]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > maxSizeMB * 1024 * 1024) {
      setError(`Максимальный размер ${maxSizeMB} МБ`);
      return;
    }
    if (!file.type.startsWith('image/')) {
      setError('Можно загружать только изображения');
      return;
    }

    try {
      setLoading(true);
      setError('');

      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', folder);

      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 401) throw new Error('Сессия истекла. Войдите снова.');
      if (!res.ok) throw new Error(data.error || 'Ошибка загрузки');

      setPreview(data.url);
      onUpload?.(data.url);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = async () => {
    if (!preview) return;
    try {
      if (deleteOnRemove) {
        await fetch('/api/delete-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: preview }),
          credentials: 'include',
        });
      }
      setPreview('');
      onUpload?.('');
    } catch (err) {
      console.error(err);
      setError('Ошибка удаления');
    }
  };

  const box = compact ? 'h-28 w-28' : 'h-48 w-full';

  return (
    <div className="space-y-2">
      {label && (
        <div className="text-[12px] font-medium uppercase leading-4 tracking-[0.12em] text-[#16235D]/50">{label}</div>
      )}

      <input
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        disabled={loading}
        className="hidden"
        id={inputId}
      />

      {preview ? (
        <div className={`group relative ${box} overflow-hidden rounded-md bg-[#16235D]/5 ring-1 ring-[#16235D]/10`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-0 flex items-center justify-center gap-2 bg-[#0A102C]/0 opacity-0 transition group-hover:bg-[#0A102C]/45 group-hover:opacity-100">
            <label
              htmlFor={inputId}
              className="flex cursor-pointer items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-[12px] font-medium leading-4 text-[#16235D] shadow"
              title="Заменить"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {!compact && 'Заменить'}
            </label>
            <button
              type="button"
              onClick={handleRemove}
              className="flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-[12px] font-medium leading-4 text-rose-700 shadow"
              title="Убрать"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {!compact && 'Убрать'}
            </button>
          </div>
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/70">
              <Loader2 className="h-6 w-6 animate-spin text-[#16235D]" />
            </div>
          )}
        </div>
      ) : (
        <label
          htmlFor={inputId}
          className={`${box} flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-[#16235D]/20 bg-white text-center transition hover:border-[#C9A45C] hover:bg-[#FBF7EF]`}
        >
          {loading ? (
            <Loader2 className="h-6 w-6 animate-spin text-[#16235D]/60" />
          ) : (
            <ImagePlus className="h-6 w-6 text-[#16235D]/40" strokeWidth={1.5} />
          )}
          {!compact && (
            <>
              <span className="text-[13px] font-medium leading-5 text-[#16235D]/80">
                {loading ? 'Загрузка…' : 'Загрузить изображение'}
              </span>
              <span className="text-[11px] leading-4 text-[#16235D]/45">JPG, PNG, WebP · до {maxSizeMB} МБ</span>
            </>
          )}
        </label>
      )}

      {error && <div className="rounded-sm bg-rose-50 px-3 py-2 text-[12px] leading-4 text-rose-700">{error}</div>}
    </div>
  );
}
