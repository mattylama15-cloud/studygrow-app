import React from 'react';
import Svg, {
  Path, Circle, Ellipse, Rect, G, Defs, LinearGradient, RadialGradient, Stop,
} from 'react-native-svg';

// Sakura, která roste s `growth` (0..1). Vše je funkcí growth — od klíčku
// v terakotovém květináči (stejný jako u zeleného stromu) po kvetoucí korunu.
// Při `withered` je strom zešedlý (nepovedený focus).

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

type El = React.ReactNode;

// jeden pětilistý květ
function blossom(k: string, x: number, y: number, r: number, pale: string, edge: string, ctr: string, stam: boolean): El {
  const petals: El[] = [];
  for (let i = 0; i < 5; i++) {
    const a = i * 1.2566 + x * 0.7 + y * 0.3;
    const px = x + Math.cos(a) * r * 0.42;
    const py = y + Math.sin(a) * r * 0.42;
    petals.push(
      <Ellipse key={`p${i}`} cx={px} cy={py} rx={r * 0.5} ry={r * 0.32} fill={pale}
        stroke={edge} strokeWidth={r * 0.045} transform={`rotate(${a * 57.3} ${px} ${py})`} />
    );
  }
  const st: El[] = [];
  if (stam) for (let s = 0; s < 4; s++) {
    const sa = s * 1.57 + x;
    st.push(<Circle key={`s${s}`} cx={x + Math.cos(sa) * r * 0.18} cy={y + Math.sin(sa) * r * 0.18} r={r * 0.055} fill="#FFF4D6" />);
  }
  return <G key={k}>{petals}<Circle cx={x} cy={y} r={r * 0.22} fill={ctr} />{st}</G>;
}

// list napojený na okraj stonku
function leaf(k: string, ax: number, ay: number, len: number, wid: number, deg: number, fill: string, stroke: string): El {
  const r = (deg * Math.PI) / 180;
  const ex = ax + Math.cos(r) * len;
  const ey = ay + Math.sin(r) * len;
  const nx = -Math.sin(r) * wid;
  const ny = Math.cos(r) * wid;
  const mx = (ax + ex) / 2;
  const my = (ay + ey) / 2;
  return (
    <G key={k}>
      <Path d={`M ${ax} ${ay} Q ${mx + nx} ${my + ny} ${ex} ${ey} Q ${mx - nx} ${my - ny} ${ax} ${ay} Z`} fill={fill} />
      <Path d={`M ${ax} ${ay} L ${ex} ${ey}`} stroke={stroke} strokeWidth={0.35} opacity={0.5} />
    </G>
  );
}

export function SakuraGraphic({ growth, withered = false, size = 150 }: { growth: number; withered?: boolean; size?: number }) {
  const g = clamp(growth);

  const bark = withered ? 'url(#bkW)' : 'url(#bk)';
  const barkS = withered ? '#6E6152' : '#33220F';
  const sproutF = withered ? '#9B9B8E' : '#57A459';
  const sproutD = withered ? '#83837A' : '#3E8A46';
  const canopy = withered ? 'url(#cgW)' : 'url(#cg)';
  const pale = withered ? '#C9C5C0' : '#FDF0F6';
  const edge = withered ? '#AEA9A3' : '#EFB0CE';
  const ctr = withered ? '#8E8680' : '#E489B0';
  const midB = withered ? '#B0ABA5' : '#F0B4D0';
  const leafG = withered ? '#9B9B8E' : '#83C270';
  const leafGD = withered ? '#83837A' : '#5FA054';

  const soilY = 78;
  const els: El[] = [];

  const defs = (
    <Defs>
      <RadialGradient id="cg" cx="38%" cy="30%" r="78%">
        <Stop offset="0%" stopColor="#FEF2F8" />
        <Stop offset="30%" stopColor="#FBD9E8" />
        <Stop offset="62%" stopColor="#F4BDD6" />
        <Stop offset="86%" stopColor="#E9A0C2" />
        <Stop offset="100%" stopColor="#D07FA6" />
      </RadialGradient>
      <RadialGradient id="cgW" cx="38%" cy="30%" r="78%">
        <Stop offset="0%" stopColor="#D3CFCA" />
        <Stop offset="60%" stopColor="#B4AFAA" />
        <Stop offset="100%" stopColor="#8F8880" />
      </RadialGradient>
      <LinearGradient id="bk" x1="0" y1="0" x2="1" y2="0">
        <Stop offset="0%" stopColor="#3E2917" />
        <Stop offset="30%" stopColor="#583C28" />
        <Stop offset="62%" stopColor="#6B4A34" />
        <Stop offset="100%" stopColor="#8F6547" />
      </LinearGradient>
      <LinearGradient id="bkW" x1="0" y1="0" x2="1" y2="0">
        <Stop offset="0%" stopColor="#7A6A57" />
        <Stop offset="100%" stopColor="#A0937F" />
      </LinearGradient>
      <RadialGradient id="potg" cx="35%" cy="25%" r="90%">
        <Stop offset="0%" stopColor="#F0996E" />
        <Stop offset="55%" stopColor="#E8825A" />
        <Stop offset="100%" stopColor="#C96A45" />
      </RadialGradient>
    </Defs>
  );

  // ---- květináč (stejný jako u zeleného stromu) ----
  els.push(<Ellipse key="sh" cx={50} cy={97} rx={20} ry={2.6} fill="#000" opacity={0.09} />);
  els.push(<Path key="pot" d="M34 80 L66 80 L62 96 L38 96 Z" fill={withered ? '#9CA3AF' : 'url(#potg)'} />);
  els.push(<Path key="pots" d="M50 80 L66 80 L62 96 Q56 96.6 50 96.6 Z" fill="#000" opacity={withered ? 0.06 : 0.1} />);
  els.push(<Rect key="rim" x={32} y={76} width={36} height={6} rx={2} fill={withered ? '#6B7280' : '#D9734B'} />);
  els.push(<Rect key="rimh" x={32} y={76} width={36} height={2} rx={1} fill="#fff" opacity={withered ? 0.08 : 0.14} />);
  els.push(<Ellipse key="soil" cx={50} cy={79} rx={16} ry={3.5} fill={withered ? '#57534E' : '#5B3B2E'} />);
  els.push(<Ellipse key="soild" cx={50} cy={78.4} rx={13} ry={2.2} fill="#000" opacity={0.18} />);

  if (g < 0.16) {
    // ---- klíček ----
    const sg = g / 0.16;
    const h = lerp(4, 11, sg);
    els.push(<Path key="spr" d={`M50 ${soilY} q 2.6 ${-h * 0.5} 0.3 ${-h}`} stroke={sproutF} strokeWidth={lerp(1.6, 2.4, sg)} fill="none" strokeLinecap="round" />);
    if (sg > 0.3) {
      const ly = soilY - h;
      els.push(<Path key="sl1" d={`M50 ${ly + 1.5} q -4.2 -1.2 -5.8 1.6 q 3.2 1.6 5.8 -1.6`} fill={sproutF} />);
      els.push(<Path key="sl2" d={`M50.4 ${ly + 0.4} q 4.2 -1.4 5.8 1.3 q -3.2 1.7 -5.8 -1.3`} fill={sproutD} />);
    }
    return (
      <Svg width={size} height={size} viewBox="0 0 100 108">{defs}{els}</Svg>
    );
  }

  // ---- kmen / stonek (souvislý, roste z hlíny) ----
  const trunkH = lerp(9, 40, smooth(0.05, 1, g));
  const topY = soilY - trunkH;
  const baseW = lerp(2.0, 9, smooth(0.05, 1, g));
  const lean = Math.sin(g * 2.1) * lerp(0.6, 2.4, smooth(0.4, 1, g));
  const tipX = 50 + lean;
  const tipW = Math.max(0.9, baseW * lerp(0.55, 0.3, g));
  const midX = 50 + lean * 0.35;
  const midY = soilY - trunkH * 0.5;

  const trunkD =
    `M ${50 - baseW / 2} ${soilY}` +
    ` C ${midX - baseW * 0.42} ${midY} ${tipX - tipW * 1.6} ${topY + trunkH * 0.2} ${tipX - tipW / 2} ${topY}` +
    ` Q ${tipX} ${topY - tipW * 0.5} ${tipX + tipW / 2} ${topY}` +
    ` C ${tipX + tipW * 1.6} ${topY + trunkH * 0.2} ${midX + baseW * 0.42} ${midY} ${50 + baseW / 2} ${soilY} Z`;

  els.push(<Path key="tr" d={trunkD} fill={bark} stroke={barkS} strokeWidth={0.3} />);
  els.push(<Path key="trh" d={`M ${tipX + tipW * 0.05} ${topY + 1} C ${tipX + tipW * 0.55} ${topY + trunkH * 0.3} ${midX + baseW * 0.2} ${midY} ${50 + baseW * 0.22} ${soilY - 1}`}
    stroke={withered ? '#B0A594' : '#A5744F'} strokeWidth={baseW * 0.16} fill="none" opacity={0.5} strokeLinecap="round" />);
  if (g > 0.45) {
    [0.28, 0.55, 0.75].forEach((t, i) => {
      const yy = lerp(soilY - 1, topY + 3, t);
      const xx = lerp(50 - baseW * 0.25, tipX - tipW * 0.4, t);
      els.push(<Path key={`bt${i}`} d={`M ${xx} ${yy} q -0.9 -1.8 -0.2 -3.2`} stroke={barkS} strokeWidth={0.35} fill="none" opacity={0.4} strokeLinecap="round" />);
    });
  }

  const stemPt = (f: number): [number, number] => [lerp(50, tipX, f) + Math.sin(f * Math.PI) * lean * 0.3, lerp(soilY, topY, f)];
  const stemHalfW = (f: number) => lerp(baseW / 2, tipW / 2, f);

  // ---- listy semenáčku (0.16–0.42) ----
  if (g >= 0.16 && g < 0.42) {
    const lg = smooth(0.16, 0.42, g);
    const ll = lerp(3.5, 6, lg);
    const lw = lerp(1.4, 2.4, lg);
    const attach: [number, number, number][] = [[0.5, -1, -30], [0.62, 1, 28], [0.78, -1, -18], [0.88, 1, 20]];
    const showN = g < 0.24 ? 2 : 4;
    for (let i = 0; i < showN; i++) {
      const A = attach[i];
      const p = stemPt(A[0]);
      const ex = p[0] + A[1] * stemHalfW(A[0]);
      els.push(leaf(`sd${i}`, ex, p[1], ll, lw, (A[1] < 0 ? 180 : 0) + A[2], leafG, leafGD));
    }
    const tp = stemPt(1);
    els.push(<Ellipse key="bud" cx={tp[0]} cy={tp[1] - 0.5} rx={1.1} ry={1.6} fill={leafG} />);
  }

  // ---- větve ----
  const limbs: El[] = [];
  let li = 0;
  const limb = (fx: number, fy: number, ang: number, len: number, w: number, depth: number) => {
    const ex = fx + Math.cos(ang) * len;
    const ey = fy - Math.sin(ang) * len;
    const mx = fx + Math.cos(ang) * len * 0.55 - Math.sin(ang) * len * 0.12;
    const my = fy - Math.sin(ang) * len * 0.55 - Math.cos(ang) * len * 0.12;
    limbs.push(<Path key={`lb${li++}`} d={`M ${fx} ${fy} Q ${mx} ${my} ${ex} ${ey}`} stroke={bark} strokeWidth={w} fill="none" strokeLinecap="round" />);
    if (depth > 0 && len > 3.2) {
      limb(ex, ey, ang + 0.52, len * 0.6, w * 0.6, depth - 1);
      limb(ex, ey, ang - 0.46, len * 0.58, w * 0.58, depth - 1);
      if (depth > 1) limb(ex, ey, ang + 0.05, len * 0.5, w * 0.5, depth - 1);
    }
  };
  const bg = smooth(0.34, 1, g);
  if (bg > 0.02) {
    const forkY = topY + trunkH * 0.14;
    const L = bg * 13;
    const dep = g > 0.68 ? 2 : 1;
    limb(tipX - tipW * 0.2, forkY + 1, 2.2, L, tipW * 1.0, dep);
    limb(tipX + tipW * 0.2, forkY, 0.9, L * 1.05, tipW * 1.05, dep);
    if (g > 0.58) limb(tipX, forkY - 1.2, 1.57, L * 0.85, tipW * 0.9, dep);
  }
  els.push(<G key="limbs">{limbs}</G>);

  // ---- koruna (roste plynule od nuly, žádný skok) ----
  const cg = smooth(0.3, 1, g);
  const cxC = tipX;
  const cyC = topY - cg * 2.5;
  if (cg > 0.02) {
    const CR = cg * 27; // od 0, plynule se nafukuje
    const canopyEls: El[] = [];
    canopyEls.push(<Ellipse key="halo" cx={cxC} cy={cyC - CR * 0.05} rx={CR * 1.05} ry={CR * 0.9} fill={midB} opacity={withered ? 0.25 : 0.22} />);
    canopyEls.push(<Ellipse key="shad" cx={cxC - CR * 0.22} cy={cyC + CR * 0.16} rx={CR * 0.95} ry={CR * 0.8} fill={ctr} opacity={withered ? 0.5 : 0.35} />);
    if (!withered) {
      for (let lf = 0; lf < 10; lf++) {
        const la = lf * 2.399963;
        const lr = Math.sqrt((lf + 0.5) / 10) * CR * 0.9;
        const lx = cxC + Math.cos(la) * lr;
        const ly2 = cyC - CR * 0.1 + Math.sin(la) * lr * 0.8;
        canopyEls.push(<Ellipse key={`cl${lf}`} cx={lx} cy={ly2} rx={2.4} ry={1.2} fill={lf % 2 ? leafG : leafGD} opacity={0.6} transform={`rotate(${la * 57.3} ${lx} ${ly2})`} />);
      }
    }
    ([[0, 0, 1], [-0.52, -0.3, 0.74], [0.56, -0.16, 0.7], [0.12, -0.5, 0.64], [-0.5, 0.2, 0.62], [0.35, 0.28, 0.58], [0.0, 0.35, 0.55]] as number[][]).forEach((l, i) => {
      canopyEls.push(<Ellipse key={`lobe${i}`} cx={cxC + CR * l[0]} cy={cyC + CR * l[1]} rx={CR * 0.7 * l[2]} ry={CR * 0.6 * l[2]} fill={canopy} />);
    });
    canopyEls.push(<Ellipse key="hl" cx={cxC - CR * 0.3} cy={cyC - CR * 0.36} rx={CR * 0.42} ry={CR * 0.33} fill={pale} opacity={0.6} />);
    if (!withered && g >= 0.5) {
      const n = Math.floor(smooth(0.5, 1, g) * 26);
      for (let i = 0; i < n; i++) {
        const a = i * 2.399963;
        const rr = Math.sqrt((i + 0.6) / n) * CR * 0.86;
        canopyEls.push(blossom(`bl${i}`, cxC + Math.cos(a) * rr, cyC - CR * 0.1 + Math.sin(a) * rr * 0.8, lerp(1.0, 1.7, cg), pale, edge, ctr, i % 3 === 0));
      }
    }
    if (!withered && g >= 0.82) {
      ([[cxC - 17, cyC + CR + 6, 20], [cxC + 14, cyC + CR + 12, -30], [cxC - 5, cyC + CR + 19, 50], [cxC + 6, cyC + CR + 24, -15]] as number[][]).forEach((p, i) => {
        canopyEls.push(<Path key={`fp${i}`} d={`M${p[0]} ${p[1]} q -1.5 -1 0 -2.4 q 1.5 1.3 0 2.4`} fill={midB} transform={`rotate(${p[2]} ${p[0]} ${p[1]})`} />);
      });
    }
    els.push(<G key="canopy">{canopyEls}</G>);
  }

  return (
    <Svg width={size} height={size} viewBox="0 0 100 108">{defs}{els}</Svg>
  );
}
