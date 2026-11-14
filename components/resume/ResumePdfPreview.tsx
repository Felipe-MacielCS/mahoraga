// The resume preview is the PDF itself (FR-024a, research.md §R15): the same
// file the user downloads, rendered by the browser's PDF viewer. The URL
// fragment hides the viewer's thumbnail panel and fits the page to the frame's
// width (Chrome ignores "fit page" but honors "fit width"), so there is never
// sideways scrolling; the frame is letter-shaped, at most the window's height.

export function ResumePdfPreview({ id }: { id: string }) {
  return (
    <iframe
      title="Resume PDF"
      src={`/api/resumes/${id}/pdf?view=inline#navpanes=0&view=FitH`}
      className="aspect-letter w-full rounded-md bg-surface-1 lg:max-h-dvh"
    />
  );
}
