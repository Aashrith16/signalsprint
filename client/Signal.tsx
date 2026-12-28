import { LockKeyhole } from "lucide-react";
export function Signal() {
  return (
    <svg className="signal" viewBox="0 0 530 400" aria-hidden="true">
      <defs>
        <radialGradient id="halo">
          <stop stopColor="#34d399" stopOpacity=".32" />
          <stop offset="1" stopColor="#34d399" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="plate" x2=".7" y2="1">
          <stop stopColor="#29615b" />
          <stop offset="1" stopColor="#0b242d" />
        </linearGradient>
        <linearGradient id="tile" x2=".4" y2="1">
          <stop stopColor="#263f59" />
          <stop offset="1" stopColor="#101b2d" />
        </linearGradient>
        <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="8" cy="8" r="1" fill="#78b8c1" opacity=".24" />
        </pattern>
      </defs>
      <ellipse cx="265" cy="200" rx="265" ry="195" fill="url(#dots)" />
      <circle cx="265" cy="200" r="200" fill="url(#halo)" />
      <g fill="none" stroke="#418c83">
        {[100, 136, 179].map((r, i) => (
          <circle
            key={r}
            cx="265"
            cy="200"
            r={r}
            opacity=".55"
            strokeDasharray={i === 1 ? "4 7" : ""}
          />
        ))}
        {[0, 90, 180, 270].map((n) => (
          <path
            key={n}
            transform={"rotate(" + n + " 265 200)"}
            d="M265 14v14 M258 21h14"
            stroke="#58bfac"
          />
        ))}
      </g>
      {[
        [88, 109, -12],
        [418, 80, 10],
        [454, 272, 12],
        [120, 318, -9],
      ].map(([x, y, r], i) => (
        <g key={x}>
          <path
            d={"M" + x + " " + y + " H" + (x < 265 ? 170 : 360) + " L265 200"}
            fill="none"
            stroke="#34d399"
            strokeWidth="1.6"
            strokeDasharray="6 5"
            className="stream"
          />
          <circle cx={x < 265 ? 170 : 360} cy={y} r="4" fill="#65f7c0" />
          <g transform={"translate(" + x + " " + y + ") rotate(" + r + ")"}>
            <rect
              x="-35"
              y="-27"
              width="70"
              height="70"
              rx="16"
              fill="#050b17"
              stroke="#34506b"
            />
            <rect
              x="-35"
              y="-35"
              width="70"
              height="70"
              rx="16"
              fill="url(#tile)"
              stroke="#56718f"
              strokeWidth="1.5"
            />
            <text
              fill="#eaf5ff"
              textAnchor="middle"
              y="11"
              fontSize="34"
              fontWeight="700"
            >
              {"ABCD"[i]}
            </text>
          </g>
        </g>
      ))}
      <g transform="translate(265 200)">
        {[12, 6, 0].map((y) => (
          <path
            key={y}
            transform={"translate(0 " + y + ")"}
            d="M-10 -84Q0 -90 10 -84L68 -51Q78 -46 78 -34V34Q78 46 68 51L10 84Q0 90 -10 84L-68 51Q-78 46 -78 34V-34Q-78 -46 -68 -51Z"
            stroke={y ? "#278574" : "#73ffcd"}
            strokeWidth="2"
            fill={y ? "#0c3335" : "url(#plate)"}
          />
        ))}
        <LockKeyhole
          size={74}
          x="-37"
          y="-39"
          strokeWidth="2"
          color="#57ffc3"
        />
      </g>
    </svg>
  );
}
