export function ReplayButton({ onReplay }: { onReplay: () => void }) {
  return (
    <button className="replay" id="replay" type="button" onClick={onReplay}>
      重播
    </button>
  );
}
