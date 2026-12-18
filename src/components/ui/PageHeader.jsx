export function PageHeader({ title, children }) {
  return (
    <header className="mb-9">
      <h1 className="display text-4xl sm:text-5xl">{title}</h1>
      {children && <p className="mt-4 max-w-2xl text-lg text-mute">{children}</p>}
    </header>
  )
}
