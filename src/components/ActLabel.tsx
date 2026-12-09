import type { Act } from '../types';

export function ActLabel({ act }: { act: Act }) {
  return (
    <div className="act-label" id="actLabel" aria-hidden="true">
      {act.label}
    </div>
  );
}
