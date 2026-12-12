/* The traveller who walks the road in the landing scene.

   A cut-paper silhouette, lit from the lantern side, in the same flat register
   as the generated landscape. Drawn on a 64 x 100 box with the feet at
   (32, 98), so RoadScene can stand it on a point of the road by translating
   that point to the box's bottom centre.

   The legs, the arm and the lantern each sit in their own group so CSS can
   swing them (see `.traveller.is-walking` in landing-scene.css). Nothing here
   moves by itself. */

export function Traveller() {
  return (
    <svg
      className="traveller-figure"
      viewBox="0 0 64 100"
      width="64"
      height="100"
      aria-hidden="true"
      focusable="false"
    >
      {/* Back leg, behind the cloak. */}
      <g className="tr-leg tr-leg-back">
        <path d="M27 66 L25 96 Q25 99 28 99 L32 99 L31 96 L30 66 Z" fill="#120d14" />
      </g>

      {/* The pack, with its bedroll. */}
      <g>
        <rect x="12" y="34" width="16" height="26" rx="4" fill="#2a1d24" />
        <rect x="11" y="30" width="18" height="7" rx="3.5" fill="#4a3330" />
        <path d="M14 42 h12" stroke="#5c4036" strokeWidth="1.4" strokeLinecap="round" />
      </g>

      {/* Cloak and body. The rim on the right edge is the lantern light. */}
      <path d="M24 30 Q32 25 40 30 L44 66 Q34 71 22 67 Z" fill="#1c141d" />
      <path
        d="M40 30 L44 66"
        stroke="#f2b45f"
        strokeOpacity="0.55"
        strokeWidth="1.6"
        strokeLinecap="round"
        fill="none"
      />

      {/* Front leg. */}
      <g className="tr-leg tr-leg-front">
        <path d="M33 66 L35 96 Q35 99 38 99 L42 99 Q42 97 39 96 L37 66 Z" fill="#191219" />
      </g>

      {/* Head and hood. */}
      <path d="M26 24 Q26 12 33 11 Q41 11 41 22 Q41 29 33 30 Q26 30 26 24 Z" fill="#1c141d" />
      <path
        d="M39 14 Q42 19 40.5 25"
        stroke="#f2b45f"
        strokeOpacity="0.6"
        strokeWidth="1.4"
        strokeLinecap="round"
        fill="none"
      />
      <path d="M33.5 19 Q38 19 39 23 Q36 26 33.5 25 Z" fill="#c98a5e" opacity="0.85" />

      {/* Arm and staff, with the lantern hanging off its crook. */}
      <g className="tr-arm">
        <path
          d="M38 34 Q45 42 47 47"
          stroke="#1c141d"
          strokeWidth="5"
          strokeLinecap="round"
          fill="none"
        />
        <path d="M49 18 L46 98" stroke="#5a4033" strokeWidth="2.4" strokeLinecap="round" />
        <path
          d="M49 18 Q55 17 55 23"
          stroke="#5a4033"
          strokeWidth="2"
          fill="none"
          strokeLinecap="round"
        />
        <g className="tr-lantern">
          <path d="M55 23 L55 27" stroke="#3a2a22" strokeWidth="1.2" />
          <rect x="51.5" y="27" width="7" height="9" rx="1.6" fill="#ffd98a" />
          <path d="M51.5 27 h7 M51.5 36 h7" stroke="#3a2a22" strokeWidth="1.4" />
        </g>
      </g>
    </svg>
  );
}
