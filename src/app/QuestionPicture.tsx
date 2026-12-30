/**
 * A picture that belongs to a question. `whole` = the picture is the complete question as printed by NTA (JEE Main):
 * it keeps a readable size on phones (scrolls sideways) and opens full size when tapped.
 */
export function QuestionPicture({ src, whole, alt = "", className = "" }: { src: string; whole?: boolean; alt?: string; className?: string }) {
  if (!whole) {
    // Diagrams are cropped question figures of varying size; a plain img keeps their natural aspect ratio.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} className={`max-h-80 w-auto max-w-full self-start rounded border border-zinc-200 bg-white ${className}`} />;
  }
  return (
    <a href={src} target="_blank" rel="noopener" className={`block max-w-full self-start overflow-x-auto rounded border border-zinc-200 bg-white ${className}`}>
      {/* cut at 2x print size; shown at 1/1.6 so the text is ~14px on every screen, long lines scroll sideways on phones */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="h-auto max-w-none" style={{ zoom: 0.625 }} />
    </a>
  );
}
