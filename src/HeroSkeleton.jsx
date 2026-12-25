/** Placeholder with the recorder's footprint, so nothing jumps when it loads. */
export default function HeroSkeleton() {
  return (
    <div className="hrec-skeleton" aria-label="Loading recorder">
      <span className="sk sk-circle hrec-sk-mic" />
      <span className="sk sk-md" />
      <span className="sk sk-sm" />
      <div className="item latest hrec-latest">
        <span className="sk sk-sm" />
        <span className="sk" />
        <span className="sk sk-md" />
      </div>
    </div>
  );
}
