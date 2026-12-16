export function ReplayButton({ onReplay }: { onReplay: () => void }) {
  return (
    <button className="replay" type="button" onClick={onReplay}>
      重播
    </button>
  );
}
