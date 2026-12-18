/** A joint and its angle: what the app measures. */
export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" aria-hidden="true" className="size-8 shrink-0" fill="none" strokeLinecap="round" strokeWidth="4">
        <path d="M25 5 9 16l14 11" stroke="#fff" strokeLinejoin="round" />
        <path d="M19.5 9.5a12 12 0 0 1-1 13" className="stroke-lime" strokeWidth="3" />
        <circle cx="9" cy="16" r="4" className="fill-lime" />
      </svg>
      <span className="display whitespace-nowrap text-lg lg:text-base">MotionForge AI</span>
    </span>
  )
}
