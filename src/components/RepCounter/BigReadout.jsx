/** Number over the camera, big enough to read from several meters. The side panel has the same value for screen readers. */
export function BigReadout({ value, note }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute right-3 top-2 text-right sm:right-6 sm:top-4">
      <p className="numeral text-[min(44vw,30dvh)] text-white [-webkit-text-stroke:0.04em_#000] [paint-order:stroke_fill]">{value}</p>
      {note && <p className="ml-auto w-fit rounded-lg bg-black/75 px-3 py-1 text-[clamp(1.1rem,4.5vmin,2rem)] font-bold">{note}</p>}
    </div>
  )
}
