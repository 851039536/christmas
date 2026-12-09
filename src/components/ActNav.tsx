import type { Act } from '../types';

interface Props {
  acts: Act[];
  index: number;
  onGo: (index: number) => void;
}

export function ActNav({ acts, index, onGo }: Props) {
  return (
    <nav className="acts" id="acts" aria-label="分幕导航">
      {acts.map((act, i) => (
        <button
          key={act.id}
          type="button"
          data-go={i}
          aria-current={i === index ? 'step' : undefined}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onGo(i);
          }}
        >
          {act.label}
        </button>
      ))}
    </nav>
  );
}
