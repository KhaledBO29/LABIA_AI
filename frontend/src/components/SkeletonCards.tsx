export function SkeletonCards({ label, count = 2 }: { label: string; count?: number }) {
  return (
    <div className="skeleton-grid" role="status" aria-label={label}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="card skeleton-card" aria-hidden="true">
          <span /><span /><span /><span />
        </div>
      ))}
    </div>
  )
}
