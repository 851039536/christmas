import { useCallback, useEffect, useRef, useState } from 'react';
import { photoEntries } from '../lib/photos';

export interface PhotoPickerApi {
  sources: string[];
  open: (index: number) => void;
  assign: (files: FileList | File[], start?: number) => void;
  reportStatus: (index: number, ok: boolean) => void;
}

function hasFiles(dt: DataTransfer | null): boolean {
  if (!dt) return false;
  return Array.from(dt.types ?? []).includes('Files');
}

/**
 * 照片：约定列表 / 本地选图 / 拖拽。
 * 隐藏的 file input 按需创建并挂在 body 上（与旧版一致），
 * blob URL 随替换与卸载释放。
 */
export function usePhotoPicker(): PhotoPickerApi {
  const [sources, setSources] = useState<string[]>(() => photoEntries());
  const sourcesRef = useRef(sources);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const blobsRef = useRef(new Map<number, string>());
  const loadedRef = useRef(new Set<number>());
  const pendingRef = useRef<number | null>(null);

  useEffect(() => {
    sourcesRef.current = sources;
  }, [sources]);

  const firstEmpty = useCallback((): number => {
    for (let i = 0; i < sourcesRef.current.length; i++) {
      if (!loadedRef.current.has(i)) return i;
    }
    return 0;
  }, []);

  const assign = useCallback(
    (files: FileList | File[], start?: number) => {
      const images = Array.from(files).filter((f) => f.type.startsWith('image/'));
      const total = sourcesRef.current.length;
      if (!images.length || !total) return;

      const from = start ?? firstEmpty();
      const created = images.map((file, k) => ({
        index: (from + k) % total,
        url: URL.createObjectURL(file)
      }));

      setSources((prev) => {
        const next = prev.slice();
        created.forEach(({ index, url }) => {
          next[index] = url;
        });
        return next;
      });

      created.forEach(({ index, url }) => {
        const old = blobsRef.current.get(index);
        if (old) URL.revokeObjectURL(old);
        blobsRef.current.set(index, url);
        loadedRef.current.delete(index);
      });
    },
    [firstEmpty]
  );

  const reportStatus = useCallback((index: number, ok: boolean) => {
    if (ok) loadedRef.current.add(index);
    else loadedRef.current.delete(index);
  }, []);

  const open = useCallback((index: number) => {
    pendingRef.current = index;
    inputRef.current?.click();
  }, []);

  useEffect(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.style.display = 'none';

    const onChange = () => {
      if (input.files && input.files.length) {
        assign(input.files, pendingRef.current ?? undefined);
      }
      input.value = '';
      pendingRef.current = null;
    };

    input.addEventListener('change', onChange);
    document.body.appendChild(input);
    inputRef.current = input;

    return () => {
      input.removeEventListener('change', onChange);
      input.remove();
      inputRef.current = null;
    };
  }, [assign]);

  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return;
      e.preventDefault();
      document.body.classList.add('dragging');
    };
    const onDragLeave = (e: DragEvent) => {
      if (e.relatedTarget) return;
      document.body.classList.remove('dragging');
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return;
      e.preventDefault();
      document.body.classList.remove('dragging');
      const target = e.target instanceof Element ? e.target.closest('.frame') : null;
      const attr = target?.getAttribute('data-i');
      const index = attr === null || attr === undefined ? undefined : Number(attr);
      const files = e.dataTransfer?.files;
      if (files && files.length) {
        assign(files, index !== undefined && Number.isFinite(index) ? index : undefined);
      }
    };

    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [assign]);

  useEffect(
    () => () => {
      blobsRef.current.forEach((url) => URL.revokeObjectURL(url));
      blobsRef.current.clear();
    },
    []
  );

  return { sources, open, assign, reportStatus };
}
