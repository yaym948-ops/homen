// A Najdi skyline: mud-brick buildings with stepped crenellations (الشرفات), triangular openings
// (الطاقات) and a few palms, drawn in gold line work. Purely decorative.

type Building = { x: number; w: number; h: number; tower?: boolean };

const GROUND = 120;
const BUILDINGS: Building[] = [
  { x: 0, w: 38, h: 46 },
  { x: 36, w: 30, h: 70, tower: true },
  { x: 64, w: 52, h: 40 },
  { x: 114, w: 26, h: 58 },
  { x: 150, w: 46, h: 50 },
  { x: 194, w: 28, h: 84, tower: true },
  { x: 220, w: 44, h: 42 },
];

/** The top edge: a row of small triangular parapets. */
function crenels(x: number, w: number, top: number): string {
  const n = Math.max(2, Math.round(w / 7));
  const step = w / n;
  let d = `M${x} ${top}`;
  for (let i = 0; i < n; i++) d += ` L${x + i * step + step / 2} ${top - 5} L${x + (i + 1) * step} ${top}`;
  return d;
}

/** Rows of triangular openings, the Najdi «طاقة». */
function openings(b: Building): string {
  const top = GROUND - b.h;
  let d = "";
  const cols = Math.max(1, Math.floor((b.w - 8) / 10));
  const rows = Math.max(1, Math.floor((b.h - 22) / 16));
  const gap = (b.w - cols * 6) / (cols + 1);
  for (let r = 0; r < rows; r++) {
    const y = top + 12 + r * 16;
    for (let c = 0; c < cols; c++) {
      const x = b.x + gap + c * (6 + gap);
      d += `M${x} ${y + 5} L${x + 3} ${y} L${x + 6} ${y + 5} Z `;
    }
  }
  return d;
}

function palm(x: number, h: number): string {
  const top = GROUND - h;
  const t = `M${x} ${GROUND} Q${x + 2} ${top + h / 2} ${x} ${top}`;
  const fronds = [[-14, 6], [-10, -2], [-3, -7], [4, -7], [11, -2], [14, 6]]
    .map(([dx, dy]) => `M${x} ${top} Q${x + dx / 2} ${top + dy - 6} ${x + dx} ${top + dy + 4}`)
    .join(" ");
  return `${t} ${fronds}`;
}

export function NajdiSkyline({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox={`0 0 264 ${GROUND + 2}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true" data-najdi>
      <defs>
        <linearGradient id="najdi-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E9C873" stopOpacity="0.55" />
          <stop offset="1" stopColor="#E9C873" stopOpacity="0.15" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="url(#najdi-fade)" strokeWidth="1" strokeLinejoin="round" strokeLinecap="round">
        <path d={palm(146, 62)} />
        <path d={palm(122, 78)} opacity=".7" />
        {BUILDINGS.map((b, i) => {
          const top = GROUND - b.h;
          return (
            <g key={i}>
              <path d={`${crenels(b.x, b.w, top)} L${b.x + b.w} ${GROUND} L${b.x} ${GROUND} Z`} fill="#0b2321" fillOpacity=".55" />
              <path d={openings(b)} />
              {b.tower && <path d={`M${b.x + b.w / 2 - 4} ${GROUND} V${GROUND - 12} Q${b.x + b.w / 2} ${GROUND - 17} ${b.x + b.w / 2 + 4} ${GROUND - 12} V${GROUND}`} />}
            </g>
          );
        })}
        <path d={`M0 ${GROUND} H264`} />
      </g>
    </svg>
  );
}
