import { LoaderCircle, VideoOff } from 'lucide-react'

/** Corners of the target frame: the positioning indicator you can read from across the room. */
function TargetFrame({ ready, aspect }) {
  const corner = 'absolute size-10 sm:size-14 transition-colors duration-300'
  const color = ready ? 'border-lime' : 'border-white/60'
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center [container-type:size]">
      {/* Same box as the picture itself, without the bars around it. */}
      <div className="relative" style={{ width: `min(100cqw, ${aspect * 100}cqh)`, aspectRatio: aspect }}>
      <span className={`${corner} ${color} left-3 top-3 border-l-4 border-t-4`} />
      <span className={`${corner} ${color} right-3 top-3 border-r-4 border-t-4`} />
      <span className={`${corner} ${color} bottom-3 left-3 border-b-4 border-l-4`} />
      <span className={`${corner} ${color} bottom-3 right-3 border-b-4 border-r-4`} />
      </div>
    </div>
  )
}

function StageNotice({ icon: Icon, spin, title, help, onRetry }) {
  return (
    <div className="absolute inset-0 grid place-items-center bg-black p-6 text-center" role={onRetry ? 'alert' : 'status'}>
      <div className="max-w-sm">
        <Icon aria-hidden="true" className={`mx-auto mb-4 size-8 text-lime ${spin ? 'animate-spin motion-reduce:animate-none' : ''}`} />
        <p className="text-lg font-semibold">{title}</p>
        {help && <p className="mt-2 text-mute">{help}</p>}
        {onRetry && <button type="button" className="btn btn-primary mt-5" onClick={onRetry}>Try again</button>}
      </div>
    </div>
  )
}

/** Camera picture with the skeleton canvas on top, plus loading and error states. */
export function CameraStage({ videoRef, canvasRef, camera, pose, mirror, showFrame, ready, children }) {
  return (
    <div className="relative size-full overflow-hidden bg-black">
      <video
        ref={videoRef}
        muted
        playsInline
        aria-label="Live camera preview"
        className={`absolute inset-0 size-full object-contain ${mirror ? '-scale-x-100' : ''}`}
      />
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 size-full object-contain" />
      {showFrame && camera.status === 'live' && <TargetFrame ready={ready} aspect={camera.aspect} />}
      {children}
      {camera.status === 'requesting' && (
        <StageNotice icon={LoaderCircle} spin title="Starting your camera" help="If your browser asks, allow camera access. Video is processed on this device and never uploaded." />
      )}
      {camera.status === 'error' && (
        <StageNotice icon={VideoOff} title={camera.error.title} help={camera.error.help} onRetry={camera.retry} />
      )}
      {camera.status === 'live' && pose.status === 'error' && (
        <StageNotice icon={VideoOff} title="Body tracking did not start" help="The tracking model could not load or run. Try again, or choose the lighter model in Settings." onRetry={pose.retry} />
      )}
      {camera.status === 'live' && pose.status === 'loading' && (
        <p role="status" className="absolute left-1/2 top-4 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/80 px-4 py-2 text-sm">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin text-lime motion-reduce:animate-none" />
          Loading body tracking
        </p>
      )}
    </div>
  )
}
