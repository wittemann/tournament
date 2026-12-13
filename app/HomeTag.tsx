/**
 * Small house right behind the home team's name (the lower or second one). An
 * icon, so it can't be read as part of a placeholder like "Verlierer HF 2".
 */
export default function HomeTag() {
  return (
    <>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="ml-0.5 inline-block size-[15px] align-[-0.125em] text-muted"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 11l8-7 8 7" />
        <path d="M6 9.5V20h12V9.5" />
      </svg>
      <span className="sr-only">(Heim)</span>
    </>
  );
}
