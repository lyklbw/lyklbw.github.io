// SMOS 笔记里的两个交互图（原 Jupyter 里用 ipywidgets 滑块 + 预渲染 PNG 帧）。
// 网页版直接在浏览器里按滑块的值实时计算，用 SVG 画，任何屏幕上都清晰。
//   <smos-demo name="spacing">  图三：天线间距 d 对混叠的影响
//   <smos-demo name="basis">    图四：坐标轴基向量变换（正方形格点 → 60° 菱形格点）
import React, { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

const S3 = Math.sqrt(3);
const VIEW = 2.5; // 坐标范围 [-2.5, 2.5]
const TICKS = [-2, -1, 0, 1, 2];
const COLORS = {
  grid: '#E5E7EB',
  blue: '#1D4ED8',
  blueFill: '#3B82F6',
  red: '#B91C1C',
  redFill: '#EF4444',
  green: '#047857',
  u1: '#2563EB',
  u2: '#15803D',
};

// 数学坐标（y 朝上）→ SVG 坐标（y 朝下）
const P = ([x, y]) => `${x.toFixed(4)},${(-y).toFixed(4)}`;
const poly = (pts) => pts.map(P).join(' ');
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, s) => [a[0] * s, a[1] * s];
const rot = (deg, r) => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)];

// ---------------------------------------------------------------- 图元

// 一个坐标面板：标题、刻度、坐标轴；children 用数学坐标画（已裁剪到 [-2.5, 2.5]）
function Panel({ title, children, footer }) {
  const clip = useId();
  const ML = 0.42; const MB = 0.34; const MT = 0.06; const MR = 0.08;
  return (
    <figure className="smos-panel">
      <figcaption className="smos-panel-title">
        <div>{title[0]}</div>
        <div className="smos-panel-sub">{title[1]}</div>
      </figcaption>
      <svg
        className="smos-svg"
        viewBox={`${-VIEW - ML} ${-VIEW - MT} ${2 * VIEW + ML + MR} ${2 * VIEW + MT + MB}`}
        role="img"
        aria-label={`${title[0]} ${title[1]}`}
      >
        <defs>
          <clipPath id={clip}><rect x={-VIEW} y={-VIEW} width={2 * VIEW} height={2 * VIEW} /></clipPath>
        </defs>
        <rect x={-VIEW} y={-VIEW} width={2 * VIEW} height={2 * VIEW} fill="#fff" />
        <g clipPath={`url(#${clip})`}>
          <line x1={-VIEW} y1={0} x2={VIEW} y2={0} className="smos-axis" />
          <line x1={0} y1={-VIEW} x2={0} y2={VIEW} className="smos-axis" />
          {children}
        </g>
        <rect x={-VIEW} y={-VIEW} width={2 * VIEW} height={2 * VIEW} className="smos-frame" />
        {TICKS.map((t) => (
          <g key={t} className="smos-tick">
            <line x1={t} y1={VIEW} x2={t} y2={VIEW + 0.06} />
            <text x={t} y={VIEW + 0.24} textAnchor="middle">{t === 0 ? '0' : t > 0 ? t : `−${-t}`}</text>
            <line x1={-VIEW} y1={-t} x2={-VIEW - 0.06} y2={-t} />
            <text x={-VIEW - 0.1} y={-t + 0.06} textAnchor="end">{t === 0 ? '0' : t > 0 ? t : `−${-t}`}</text>
          </g>
        ))}
      </svg>
      {footer}
    </figure>
  );
}

// 由基向量 a、b 张成的格点网格（画成两族平行线，比逐个画格子快）
function LatticeGrid({ a, b }) {
  const lines = [];
  const reach = 8; // 足够覆盖视窗
  const n = Math.ceil(reach / Math.max(0.2, Math.min(Math.hypot(...a), Math.hypot(...b)) * 0.5));
  for (let k = -n; k <= n; k += 1) {
    const pa = mul(b, k); // 沿 a 方向、经过 k·b 的线
    lines.push([add(pa, mul(a, -n)), add(pa, mul(a, n))]);
    const pb = mul(a, k); // 沿 b 方向、经过 k·a 的线
    lines.push([add(pb, mul(b, -n)), add(pb, mul(b, n))]);
  }
  return (
    <g className="smos-grid">
      {lines.map(([p, q], i) => <line key={i} x1={p[0]} y1={-p[1]} x2={q[0]} y2={-q[1]} />)}
    </g>
  );
}

// 带箭头的向量（箭头按数学坐标画，和 matplotlib 的 head_width=0.08 / head_length=0.1 一致）
function Arrow({ to, color }) {
  const len = Math.hypot(...to);
  if (len < 1e-6) return null;
  const u = [to[0] / len, to[1] / len];
  const nrm = [-u[1], u[0]];
  const base = add(to, mul(u, -0.1));
  const head = [add(to, mul(u, 0.0)), add(base, mul(nrm, 0.045)), add(base, mul(nrm, -0.045))];
  return (
    <g>
      <line x1={0} y1={0} x2={base[0]} y2={-base[1]} stroke={color} className="smos-vec" />
      <polygon points={poly(head)} fill={color} />
    </g>
  );
}

function Label({ at, children, anchor = 'middle' }) {
  return <text x={at[0]} y={-at[1]} textAnchor={anchor} className="smos-label">{children}</text>;
}

// 左图：UV 域（格点、核心菱形、两个基向量）
function UvPanel({ u1, u2, title, footer }) {
  return (
    <Panel title={title} footer={footer}>
      <LatticeGrid a={u1} b={u2} />
      <polygon points={poly([[0, 0], u1, add(u1, u2), u2])} className="smos-core" />
      <Arrow to={u1} color={COLORS.u1} />
      <Arrow to={u2} color={COLORS.u2} />
      <Label at={[u1[0] / 2, u1[1] / 2 - 0.22]}>u₁</Label>
      <Label at={[u2[0] / 2 - 0.12, u2[1] / 2]} anchor="end">u₂</Label>
    </Panel>
  );
}

// 空域：中心（可见区域，单位圆）与混叠复制体
function Plus({ at, size = 0.05 }) {
  return (
    <g className="smos-plus">
      <line x1={at[0] - size} y1={-at[1]} x2={at[0] + size} y2={-at[1]} />
      <line x1={at[0]} y1={-at[1] - size} x2={at[0]} y2={-at[1] + size} />
    </g>
  );
}

// 二维格点（基向量 b1、b2）里原点的 Voronoi 单元：从大正方形开始，逐个用“离原点比离格点 p 更近”的半平面裁剪
function voronoiCell(b1, b2) {
  let cell = [[-20, -20], [20, -20], [20, 20], [-20, 20]];
  for (let i = -3; i <= 3; i += 1) {
    for (let j = -3; j <= 3; j += 1) {
      if (!i && !j) continue;
      const p = add(mul(b1, i), mul(b2, j));
      const c = (p[0] * p[0] + p[1] * p[1]) / 2;
      const next = [];
      for (let k = 0; k < cell.length; k += 1) {
        const a = cell[k];
        const b = cell[(k + 1) % cell.length];
        const da = a[0] * p[0] + a[1] * p[1] - c;
        const db = b[0] * p[0] + b[1] * p[1] - c;
        if (da <= 0) next.push(a);
        if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
          const s = da / (da - db);
          next.push([a[0] + s * (b[0] - a[0]), a[1] + s * (b[1] - a[1])]);
        }
      }
      cell = next;
    }
  }
  return cell;
}

// ---------------------------------------------------------------- 控件

// 滑块 + 播放按钮（播放时在 min 与 max 之间来回扫）+ 预设值
function Controls({ label, value, min, max, step, onChange, format, presets, isZh }) {
  const [playing, setPlaying] = useState(false);
  const state = useRef({ dir: 1, last: 0 });
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    if (!playing) return undefined;
    let raf;
    const speed = (max - min) / 3500; // 单程约 3.5 秒
    state.current.last = performance.now();
    const tick = (now) => {
      const dt = Math.min(64, now - state.current.last);
      state.current.last = now;
      let v = valueRef.current + state.current.dir * speed * dt;
      if (v >= max) { v = max; state.current.dir = -1; }
      if (v <= min) { v = min; state.current.dir = 1; }
      onChange(v);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, min, max, onChange]);

  return (
    <div className="smos-controls">
      <div className="smos-slider-row">
        <button
          type="button"
          className="smos-play"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? (isZh ? '暂停' : 'Pause') : (isZh ? '播放' : 'Play')}
        >
          {playing ? '❚❚' : '▶'}
        </button>
        <label className="smos-slider">
          <span>{label}</span>
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => { setPlaying(false); onChange(Number(e.target.value)); }}
          />
        </label>
        <span className="smos-value">{format(value)}</span>
      </div>
      {presets && (
        <div className="smos-presets">
          {presets.map((p) => (
            <button key={p.value} type="button" onClick={() => { setPlaying(false); onChange(p.value); }}>
              {p.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Matrix({ name, m }) {
  const f = (v) => (Math.abs(v) < 0.005 ? '0.00' : v.toFixed(2));
  return (
    <div className="smos-matrix">
      <span className="smos-matrix-name">{name} =</span>
      <span className="smos-matrix-body">
        <span>{f(m[0][0])}</span><span>{f(m[0][1])}</span>
        <span>{f(m[1][0])}</span><span>{f(m[1][1])}</span>
      </span>
    </div>
  );
}

// ---------------------------------------------------------------- 图三

function SpacingDemo({ isZh }) {
  const [d, setD] = useState(0.875);
  const u1 = [d, 0];
  const u2 = [d / 2, (d * S3) / 2];
  const D = 2 / (S3 * d); // 混叠复制体中心距
  const aliasCenters = [30, 90, 150, 210, 270, 330].map((a) => rot(a, D));
  const hex = [0, 60, 120, 180, 240, 300].map((a) => rot(a, D / S3));
  const aliasFree = D >= 2 - 1e-9;

  return (
    <>
      <div className="smos-panels">
        <UvPanel
          u1={u1}
          u2={u2}
          title={[isZh ? 'UV 域' : 'UV Domain', `${isZh ? '天线间距' : 'Antenna spacing'} d = ${d.toFixed(3)}λ`]}
        />
        <Panel title={[isZh ? '空域' : 'Spatial Domain', `${isZh ? '混叠距离' : 'Alias distance'} D_alias = ${D.toFixed(3)}`]}>
          {aliasCenters.map((c, i) => (
            <circle key={i} cx={c[0]} cy={-c[1]} r={1} className="smos-alias" />
          ))}
          {aliasCenters.map((c, i) => <Plus key={i} at={c} />)}
          <circle cx={0} cy={0} r={1} className="smos-main" />
          <Plus at={[0, 0]} />
          <polygon points={poly(hex)} className="smos-cell" />
          {hex.map((v, i) => <line key={i} x1={0} y1={0} x2={v[0]} y2={-v[1]} className="smos-spoke" />)}
        </Panel>
      </div>
      <Controls
        isZh={isZh}
        label={isZh ? '天线间距 d' : 'Spacing d'}
        value={d}
        min={0.4}
        max={1.2}
        step={0.001}
        onChange={setD}
        format={(v) => `${v.toFixed(3)}λ`}
        presets={[
          { value: 1 / S3, label: isZh ? '0.577λ 无混叠临界' : '0.577λ alias-free limit' },
          { value: 0.875, label: isZh ? '0.875λ SMOS 实际间距' : '0.875λ SMOS spacing' },
        ]}
      />
      <div className={`smos-status${aliasFree ? ' ok' : ''}`}>
        {aliasFree
          ? (isZh ? `D_alias = ${D.toFixed(3)} ≥ 2：复制体不与单位圆（可见半球）重叠，无混叠` : `D_alias = ${D.toFixed(3)} ≥ 2: replicas do not overlap the unit circle (visible hemisphere) — no aliasing`)
          : (isZh ? `D_alias = ${D.toFixed(3)} < 2：红色复制体与蓝色单位圆重叠，产生混叠；绿色六边形内为无混叠区域` : `D_alias = ${D.toFixed(3)} < 2: the red replicas overlap the blue unit circle — aliasing; the green hexagon is the alias-free region`)}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- 图四

const NEIGHBORS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];

function BasisDemo({ isZh }) {
  const [t, setT] = useState(0);
  const d = 0.875;
  // A(t) = (1 − t)·I + t·A_target，A_target 把正方形基底变成 60° 菱形基底
  const A = [[1, 0.5 * t], [0, 1 - t + (t * S3) / 2]];
  const det = A[0][0] * A[1][1] - A[0][1] * A[1][0];
  const inv = [[A[1][1] / det, -A[0][1] / det], [-A[1][0] / det, A[0][0] / det]];
  const B = [[inv[0][0], inv[1][0]], [inv[0][1], inv[1][1]]]; // B = (A⁻¹)ᵀ
  const u1 = [A[0][0] * d, A[1][0] * d];
  const u2 = [A[0][1] * d, A[1][1] * d];
  const xi1 = [B[0][0] / d, B[1][0] / d];
  const xi2 = [B[0][1] / d, B[1][1] / d];
  const cell = voronoiCell(xi1, xi2);
  const centers = NEIGHBORS.map(([i, j]) => add(mul(xi1, i), mul(xi2, j))).filter((c) => Math.hypot(...c) < 3.5);

  return (
    <>
      <div className="smos-panels">
        <UvPanel
          u1={u1}
          u2={u2}
          title={[isZh ? 'UV 域（矩阵 A）' : 'UV Domain (Matrix A)', `${isZh ? '变换进度' : 'Progress'} t = ${t.toFixed(2)}`]}
          footer={<Matrix name="A" m={A} />}
        />
        <Panel title={[isZh ? '空域（矩阵 B）' : 'Spatial Domain (Matrix B)', 'B = (A⁻¹)ᵀ']} footer={<Matrix name="B" m={B} />}>
          <polygon points={poly(cell)} className="smos-cell thick" />
          {cell.map((v, i) => <line key={i} x1={0} y1={0} x2={v[0]} y2={-v[1]} className="smos-spoke" />)}
          {centers.map((c, i) => <circle key={i} cx={c[0]} cy={-c[1]} r={1} className="smos-alias soft" />)}
          {centers.map((c, i) => <Plus key={i} at={c} size={0.035} />)}
          <circle cx={0} cy={0} r={1} className="smos-main" />
        </Panel>
      </div>
      <Controls
        isZh={isZh}
        label={isZh ? '变换进度 t' : 'Progress t'}
        value={t}
        min={0}
        max={1}
        step={0.005}
        onChange={setT}
        format={(v) => v.toFixed(2)}
        presets={[
          { value: 0, label: isZh ? 't = 0 正方形格点' : 't = 0 square lattice' },
          { value: 1, label: isZh ? 't = 1 60° 菱形格点' : 't = 1 60° rhombic lattice' },
        ]}
      />
      <div className="smos-status">
        {isZh
          ? `空域格点的最近邻：${t < 0.999 ? (t < 0.001 ? '4 个（正方形）' : '剪切拉伸中，对角线上的次近邻被拉近') : '6 个等距（距离 2/(√3·d)），形成六边形'}`
          : `Nearest neighbours in the spatial lattice: ${t < 0.999 ? (t < 0.001 ? '4 (square)' : 'shearing — the diagonal neighbours move closer') : '6 at equal distance 2/(√3·d), forming a hexagon'}`}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- 入口

const DEMOS = { spacing: SpacingDemo, basis: BasisDemo };

export default function SmosDemo({ name, caption }) {
  const { i18n } = useTranslation();
  const isZh = i18n.language === 'zh';
  const Demo = DEMOS[name];
  if (!Demo) return null;
  return (
    <div className="smos-demo">
      <Demo isZh={isZh} />
      {caption && <div className="smos-caption">{caption}</div>}
    </div>
  );
}
