import type { RefObject } from 'react';

interface Props {
  text: string;
  wishTitle: string;
  wishRef: RefObject<HTMLDivElement | null>;
}

export function Wish({ text, wishTitle, wishRef }: Props) {
  return (
    <div className="wish" ref={wishRef}>
      <p>{text}</p>
      <strong>{wishTitle}</strong>
    </div>
  );
}
