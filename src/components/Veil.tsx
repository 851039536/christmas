export function Veil({ on }: { on: boolean }) {
  return <div className={on ? 'veil on' : 'veil'} id="veil" aria-hidden="true" />;
}
