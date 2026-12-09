import type { RefObject } from 'react';

interface Props {
  footRef: RefObject<HTMLElement | null>;
}

export function Footer({ footRef }: Props) {
  return (
    <footer className="foot" ref={footRef}>
      <div className="foot__stack">
        <p className="hint" id="hint">
          点击 / 方向键继续
        </p>
        <p className="tip" id="tip">
          点击圆框或拖入图片，替换为你自己的照片
        </p>
      </div>
    </footer>
  );
}
