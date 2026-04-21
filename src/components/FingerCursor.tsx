type Props = {
  x: number | null;
  y: number | null;
  pinching: boolean;
};

export default function FingerCursor({ x, y, pinching }: Props) {
  if (x == null || y == null) return null;
  return (
    <div
      className={`finger-cursor${pinching ? ' is-pinching' : ''}`}
      style={{ transform: `translate(${x}px, ${y}px)` }}
    >
      <div className="finger-cursor-core" />
      <div className="finger-cursor-ring" />
    </div>
  );
}
