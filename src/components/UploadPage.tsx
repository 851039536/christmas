import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CONFIG } from '../config';
import { setPageTitle } from '../lib/pageTheme';
import { groupPhotosByDay } from '../lib/photoDates';
import { PHOTO_META, STATIC_PHOTOS } from '../lib/photos';
import type { PhotoSource } from '../types';

interface Props {
  active: boolean;
}

interface PendingFile {
  file: File;
  url: string;
}

const ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,image/gif';
/** 单张上限换算用的字节常量，避免到处写 1024 * 1024 */
const MB = 1024 * 1024;
const FLASH_KEY = 'album:upload-flash';

const SOURCE_LABEL: Record<PhotoSource, string> = {
  exif: '按拍摄时间归档',
  filename: '按文件名日期归档',
  mtime: '按文件时间归档',
  manual: '手动设置日期',
  none: '还没找到拍摄日期'
};

function takeFlash(): string {
  try {
    const text = window.sessionStorage.getItem(FLASH_KEY) ?? '';
    if (text) window.sessionStorage.removeItem(FLASH_KEY);
    return text;
  } catch {
    return '';
  }
}

function putFlash(text: string): void {
  try {
    window.sessionStorage.setItem(FLASH_KEY, text);
  } catch {
    // 存储不可用时只是少一条重载后的提示
  }
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('读取文件失败'));
    reader.readAsDataURL(file);
  });
}

function baseName(src: string): string {
  return src.split('/').pop() ?? src;
}

/** 读服务端的 { error } 字段；读不出来就回落到状态码文案 */
async function readApiError(response: Response, fallback: string): Promise<string> {
  const payload: unknown = await response.json().catch(() => null);
  if (payload && typeof payload === 'object' && 'error' in payload) {
    const message = (payload as { error: unknown }).error;
    if (typeof message === 'string' && message) return message;
  }
  return `${fallback}（${response.status}）`;
}

/** 整理相册页：开发模式可添加/移除照片，静态部署后只读 */
export function UploadPage({ active }: Props) {
  const isDev = import.meta.env.DEV;
  const [pending, setPending] = useState<PendingFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [isDragOver, setDragOver] = useState(false);
  /** 新上传照片统一归到的那一天；留空则保持按拍摄日期自动归档 */
  const [uploadDay, setUploadDay] = useState('');
  /** 相册列表里勾选待批量删除的照片 */
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pendingRef = useRef<PendingFile[]>([]);
  /** 离开页面时中断进行中的上传 / 删除请求，避免卸载后再 setState */
  const abortRef = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    []
  );

  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);

  // 重载后的结果提示在挂载后读取一次；StrictMode 下重复执行也只是第二次读不到而已
  useEffect(() => {
    const flash = takeFlash();
    if (flash) setMessage(flash);
  }, []);

  useLayoutEffect(() => {
    if (active) setPageTitle(['整理相册']);
  }, [active]);

  useEffect(
    () => () => {
      pendingRef.current.forEach((item) => URL.revokeObjectURL(item.url));
    },
    []
  );

  const addFiles = (files: Iterable<File>) => {
    if (!isDev) return;
    const images = Array.from(files).filter((file) => file.type.startsWith('image/'));
    const limit = CONFIG.photoMaxMB * MB;
    const tooLarge = images.filter((file) => file.size > limit);
    const usable = images.filter((file) => file.size <= limit);

    if (tooLarge.length) {
      setMessage(`有 ${tooLarge.length} 张超过 ${CONFIG.photoMaxMB} MB，这次先不添加`);
    } else if (!usable.length) {
      setMessage('没有可添加的图片');
      return;
    } else {
      setMessage('');
    }

    setPending((prev) => {
      const seen = new Set(prev.map((item) => `${item.file.name}:${item.file.size}`));
      const next = prev.slice();
      usable.forEach((file) => {
        const key = `${file.name}:${file.size}`;
        if (seen.has(key)) return;
        seen.add(key);
        next.push({ file, url: URL.createObjectURL(file) });
      });
      return next;
    });
  };

  const removePending = (index: number) => {
    setPending((prev) => {
      const item = prev[index];
      if (item) URL.revokeObjectURL(item.url);
      return prev.filter((_, i) => i !== index);
    });
  };

  const uploadAll = async () => {
    if (!isDev || busy || !pending.length) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setMessage('');
    const total = pending.length;
    let done = 0;

    for (let i = 0; i < total; i++) {
      setMessage(`正在添加第 ${i + 1} / ${total} 张…`);
      try {
        const data = await fileToDataUrl(pending[i].file);
        const response = await fetch('/api/photos', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            name: pending[i].file.name,
            data,
            ...(uploadDay ? { takenAt: uploadDay } : {})
          }),
          signal: controller.signal
        });
        if (!response.ok) throw new Error(await readApiError(response, '添加失败'));
      } catch (error) {
        if (controller.signal.aborted) return;
        const reason = error instanceof Error ? error.message : '添加失败';
        if (done > 0) {
          // 前面已经写入相册：重载后展示新照片，并把部分成功的结果带回来
          putFlash(`已添加 ${done} 张；第 ${i + 1} 张没有成功：${reason}`);
          location.reload();
          return;
        }
        setMessage(`第 ${i + 1} 张没有成功：${reason}`);
        setBusy(false);
        return;
      }
      done += 1;
    }

    putFlash(uploadDay ? `已添加 ${total} 张照片，归到 ${uploadDay}` : `已添加 ${total} 张照片`);
    location.reload();
  };

  const removePhoto = async (src: string) => {
    if (!isDev) return;
    const name = baseName(src);
    if (!window.confirm('不再保留这张照片吗？它会从相册里移除，删除后无法恢复。')) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(`/api/photos?name=${encodeURIComponent(name)}`, {
        method: 'DELETE',
        signal: controller.signal
      });
      if (!response.ok) throw new Error(await readApiError(response, '移除失败'));
      putFlash('这张照片已从相册移除');
      location.reload();
    } catch (error) {
      if (controller.signal.aborted) return;
      const reason = error instanceof Error ? error.message : '移除失败';
      setMessage(`没有移除成功：${reason}`);
      setBusy(false);
    }
  };

  const changePhotoDay = async (src: string, value: string) => {
    if (!isDev) return;
    const name = baseName(src);
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/photos', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, takenAt: value || null }),
        signal: controller.signal
      });
      if (!response.ok) throw new Error(await readApiError(response, '设置日期失败'));
      putFlash(value ? `已将 ${name} 归到 ${value}` : `已恢复 ${name} 的自动日期`);
      location.reload();
    } catch (error) {
      if (controller.signal.aborted) return;
      const reason = error instanceof Error ? error.message : '设置日期失败';
      setMessage(`没有设置成功：${reason}`);
      setBusy(false);
    }
  };

  const toggleSelected = (src: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(src)) next.delete(src);
      else next.add(src);
      return next;
    });
  };

  const allSelected = STATIC_PHOTOS.length > 0 && STATIC_PHOTOS.every((src) => selected.has(src));

  const toggleSelectAll = () => {
    setSelected(allSelected ? new Set() : new Set(STATIC_PHOTOS));
  };

  const removeSelected = async () => {
    if (!isDev || busy || selected.size === 0) return;
    const names = [...selected].map(baseName);
    if (
      !window.confirm(
        `不再保留这 ${names.length} 张照片吗？它们会从相册里移除，删除后无法恢复。`
      )
    ) {
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/photos', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ names }),
        signal: controller.signal
      });
      if (!response.ok) throw new Error(await readApiError(response, '移除失败'));
      putFlash(`已移除 ${names.length} 张照片`);
      location.reload();
    } catch (error) {
      if (controller.signal.aborted) return;
      const reason = error instanceof Error ? error.message : '移除失败';
      setMessage(`没有移除成功：${reason}`);
      setBusy(false);
    }
  };

  const groups = useMemo(() => {
    // 分组逻辑与 lib/photoDates 共用，这里只额外挑出「没有拍摄日期」的那批
    const byDay = [...groupPhotosByDay([...PHOTO_META.values()]).entries()];
    const days = byDay.sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0));
    const unknown = STATIC_PHOTOS.filter((src) => !PHOTO_META.get(src)?.takenAt);
    return { days, unknown };
  }, []);

  const renderPhoto = (src: string) => {
    const meta = PHOTO_META.get(src);
    const sourceNote = meta
      ? `归档依据：${SOURCE_LABEL[meta.source]}（${meta.takenAt ?? '未知'}）`
      : undefined;
    return (
      <figure key={src} className={selected.has(src) ? 'upload__item is-selected' : 'upload__item'}>
        {isDev && (
          <label className="upload__select">
            <input
              type="checkbox"
              checked={selected.has(src)}
              disabled={busy}
              onChange={() => toggleSelected(src)}
              aria-label={`选择 ${baseName(src)}`}
            />
          </label>
        )}
        <img src={src} alt="" loading="lazy" />
        <figcaption title={sourceNote}>{baseName(src)}</figcaption>
        {isDev && (
          <div className="upload__item-actions">
            <input
              type="date"
              className="upload__date"
              value={meta?.takenAt ?? ''}
              disabled={busy}
              aria-label={`设置 ${baseName(src)} 归属的日期`}
              onChange={(event) => changePhotoDay(src, event.target.value)}
            />
            {meta?.source === 'manual' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => changePhotoDay(src, '')}
                aria-label={`恢复 ${baseName(src)} 的自动日期`}
              >
                恢复自动
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => removePhoto(src)}
              aria-label={`不再保留 ${baseName(src)}`}
            >
              移除
            </button>
          </div>
        )}
      </figure>
    );
  };

  return (
    <div className="upload">
      <header className="upload__head">
        <a className="upload__back" href="#/">
          ← 回到相册
        </a>
        <h1 tabIndex={-1}>整理相册</h1>
        <p className="upload__meta">
          相册里共有 {STATIC_PHOTOS.length} 张照片，每天会为今天挑 1–3 张
        </p>
      </header>

      {isDev ? (
        <section className="upload__panel">
          <div className="upload__day">
            <label htmlFor="upload-day">新照片归到哪一天</label>
            <input
              id="upload-day"
              type="date"
              value={uploadDay}
              disabled={busy}
              onChange={(event) => setUploadDay(event.target.value)}
            />
            {uploadDay ? (
              <button type="button" disabled={busy} onClick={() => setUploadDay('')}>
                改为自动
              </button>
            ) : (
              <small>留空则按拍摄日期自动归档</small>
            )}
          </div>
          <div
            className={isDragOver ? 'upload__drop is-over' : 'upload__drop'}
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                inputRef.current?.click();
              }
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragOver(false);
              addFiles(event.dataTransfer.files);
            }}
          >
            <strong>把照片拖到这里，或点击选择</strong>
            <span>支持 JPG、PNG、WebP、AVIF、GIF，单张不超过 {CONFIG.photoMaxMB} MB</span>
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT}
              multiple
              hidden
              onChange={(event) => {
                if (event.target.files) addFiles(event.target.files);
                event.target.value = '';
              }}
            />
          </div>

          {pending.length > 0 && (
            <>
              <div className="upload__pending">
                {pending.map((item, index) => (
                  <figure key={`${item.file.name}-${item.file.size}`} className="upload__thumb">
                    <img src={item.url} alt="" />
                    <figcaption>{item.file.name}</figcaption>
                    <button
                      type="button"
                      onClick={() => removePending(index)}
                      aria-label={`先不添加 ${item.file.name}`}
                    >
                      ×
                    </button>
                  </figure>
                ))}
              </div>
              <button className="upload__submit" type="button" disabled={busy} onClick={uploadAll}>
                {busy ? '正在添加…' : `添加 ${pending.length} 张照片`}
              </button>
            </>
          )}
        </section>
      ) : (
        <section className="upload__notice">
          <strong>这本相册目前是只读的。</strong>
          <p>这里可以翻看相册里的所有照片；添加或整理照片需要在制作相册时完成。</p>
          <details className="upload__more">
            <summary>制作说明</summary>
            <p>
              把图片放进 <code>public/photos/</code> 后重新运行 <code>npm run build</code>。
              开发模式（<code>npm run dev</code>）下可以直接在这里添加与移除照片。
            </p>
          </details>
        </section>
      )}

      {message && (
        <p className="upload__message" role="status">
          {message}
        </p>
      )}

      <section className="upload__list">
        <h2>相册里的照片</h2>
        {isDev && STATIC_PHOTOS.length > 0 && (
          <p className="upload__hint">
            修改日期即可把照片归到另一天；手动设置的日期会一直保留，直到点「恢复自动」。
          </p>
        )}
        {isDev && STATIC_PHOTOS.length > 0 && (
          <div className="upload__bulk">
            <label className="upload__select-all">
              <input
                type="checkbox"
                checked={allSelected}
                disabled={busy}
                onChange={toggleSelectAll}
              />
              <span>{allSelected ? '取消全选' : '全选'}</span>
            </label>
            <span className="upload__bulk-count" role="status">
              已选 {selected.size} 张
            </span>
            <button
              type="button"
              className="upload__bulk-delete"
              disabled={busy || selected.size === 0}
              onClick={removeSelected}
            >
              删除所选{selected.size > 0 ? `（${selected.size}）` : ''}
            </button>
          </div>
        )}
        {STATIC_PHOTOS.length === 0 ? (
          <p className="upload__empty">
            {isDev
              ? '相册里还没有照片。添加第一张照片，或把图片放进 public/photos/。'
              : '相册里还没有照片。请按制作说明把照片放进相册，再重新生成。'}
          </p>
        ) : (
          <>
            {groups.days.map(([day, list]) => (
              <div key={day} className="upload__group">
                <h3>
                  {day} · {list.length} 张
                </h3>
                <div className="upload__grid">{list.map(renderPhoto)}</div>
              </div>
            ))}
            {groups.unknown.length > 0 && (
              <div className="upload__group">
                <h3>还没找到拍摄日期的照片 · {groups.unknown.length} 张</h3>
                <p className="upload__hint">
                  这些照片暂时没有归到某一天。把日期写进文件名即可回到那一天，例如{' '}
                  <code>2024-12-24-xmas.png</code>。
                </p>
                <div className="upload__grid">{groups.unknown.map(renderPhoto)}</div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
