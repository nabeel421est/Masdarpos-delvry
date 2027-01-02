/** أيقونات شريط نقطة البيع في الهاتف. */
export const ShiftGaugeIcon = () => (
  <svg viewBox="0 0 150 150" aria-hidden="true">
    <circle cx="75" cy="75" r="75" fill="#c2d5d8" />
    <path d="M13 101a62 68 0 0 1 124 0z" fill="#263238" stroke="#263238" strokeWidth="4" strokeLinejoin="round" />
    <path d="M23 92a52 55 0 0 1 104 0z" fill="#eceff1" />
    <g fill="none" strokeWidth="9">
      <path d="M39 85a37 37 0 0 1 11-20" stroke="#d7604a" /><path d="M50 65a37 37 0 0 1 24-11" stroke="#ec8a4b" />
      <path d="M74 54a37 37 0 0 1 25 10" stroke="#fbcf5b" /><path d="M99 64a37 37 0 0 1 12 21" stroke="#7cb342" />
    </g>
    <path d="M67 92a8 8 0 0 1 16 0z" fill="#d7604a" /><path d="M77 88 48 56l24 35z" fill="#e26d51" />
  </svg>
);

export const SalesReceiptIcon = () => (
  <svg viewBox="0 0 150 150" aria-hidden="true">
    <circle cx="75" cy="75" r="75" fill="#ff8469" />
    <path d="M27 34h96v25H27z" fill="#fdcc5c" /><path d="M32 40h86v13H32z" fill="#324a5e" />
    <path d="M42 46h67v66l-5.6 4-5.6-4-5.6 4-5.6-4-5.6 4-5.6-4-5.6 4-5.6-4-5.6 4-5.6-4-5.6 4-5.4-4z" fill="#edf3f4" />
    <path d="M53 65h44M53 78h44M53 91h27" stroke="#4cdbc4" strokeWidth="4" />
  </svg>
);

export const HeldInvoicesIcon = () => (
  <svg viewBox="0 0 122 150" aria-hidden="true">
    <rect x="2" y="2" width="109" height="146" rx="3" fill="#aed796" stroke="#2b2f3a" strokeWidth="4.5" />
    <rect x="49" y="21" width="71" height="38" rx="2" fill="#fff" stroke="#2b2f3a" strokeWidth="4.5" />
    <path d="M60 31v18h10M104 36a8 9 0 1 0 1 8v-3h-6" fill="none" stroke="#2b2f3a" strokeWidth="5" /><ellipse cx="81" cy="40" rx="6.5" ry="8.5" fill="none" stroke="#2b2f3a" strokeWidth="5" />
    <rect x="32" y="80" width="48" height="52" rx="3" fill="#fff" stroke="#2b2f3a" strokeWidth="4.5" />
    <path d="M34 82h44v13H34z" fill="#f48183" /><path d="M34 95h44M40 75v11M48 75v11M56 75v11M64 75v11M72 75v11M44 108h25M44 117h25" stroke="#2b2f3a" strokeWidth="4" strokeLinecap="round" />
  </svg>
);

export const ScanBarcodeIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 110 76" aria-hidden="true" className={className} fill="none" stroke="#1d1d1b">
    <path d="M18 2H2v17M92 2h16v17M18 74H2V57M92 74h16V57" strokeWidth="3.5" />
    <path d="M13 9v31M13 48v19M33 9v31M33 48v19M47 9v31M47 48v19M61 9v31M61 48v19M75 9v31M75 48v19M97 9v31M97 48v19" strokeWidth="2" />
    <path d="M20 9v31M20 48v19M27 9v31M27 48v19M54 9v31M54 48v19M68 9v31M68 48v19M83 9v31M83 48v19M90 9v31M90 48v19" strokeWidth="4.5" /><path d="M40 9v31M40 48v19" strokeWidth="3" />
    <path d="M6 44h98" strokeWidth="2.5" />
  </svg>
);
