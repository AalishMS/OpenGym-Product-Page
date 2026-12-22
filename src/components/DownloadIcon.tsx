/** An arrow and the shelf it lands on; `.btn-drop` lets it fall under the pointer. */
export function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path className="drop-arrow" d="M12 3v12m-5-5 5 5 5-5" />
      <path className="drop-shelf" d="M4 21h16" style={{ transformOrigin: '12px 21px' }} />
    </svg>
  );
}
