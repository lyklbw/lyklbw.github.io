import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { zoom as d3zoom, zoomIdentity } from 'd3-zoom';
import { select } from 'd3-selection';
import { feature, mesh } from 'topojson-client';
import world from 'world-atlas/countries-110m.json';

const WIDTH = 960;
const MAX_ZOOM = 12;

// 世界底图（去掉南极洲，和参考地图一样只保留有人去的地方）
const countries = feature(world, world.objects.countries);
const land = { type: 'FeatureCollection', features: countries.features.filter((f) => f.id !== '010') };
const projection = geoNaturalEarth1().fitWidth(WIDTH, land);
const pathGen = geoPath(projection);
const [[, Y0], [, Y1]] = pathGen.bounds(land);
const TOP = Math.floor(Y0) - 6;
const HEIGHT = Math.ceil(Y1 - Y0) + 12;
const LAND_D = pathGen(land);
const BORDERS_D = pathGen(mesh(world, world.objects.countries, (a, b) => a !== b));

// 同一地名的照片合成一个圆点
function groupPhotos(photos) {
  const groups = new Map();
  for (const p of photos) {
    const key = p.place?.en || `${p.lat},${p.lng}`;
    const g = groups.get(key) || { key, place: p.place, photos: [] };
    g.photos.push(p);
    groups.set(key, g);
  }
  return [...groups.values()].map((g) => {
    const lat = g.photos.reduce((s, p) => s + p.lat, 0) / g.photos.length;
    const lng = g.photos.reduce((s, p) => s + p.lng, 0) / g.photos.length;
    const [x, y] = projection([lng, lat]);
    return { ...g, x, y };
  });
}

// 圆点在屏幕上的半径（px），照片越多越大
const pinRadius = (n) => 4 + 2.2 * Math.sqrt(n);

// 屏幕上会重叠的地点合并成一个圆点（随缩放重新计算：放大后自动拆开）。
// scale = 屏幕像素 / viewBox 单位
function clusterGroups(groups, scale) {
  const sorted = [...groups].sort((a, b) => b.photos.length - a.photos.length);
  const clusters = [];
  for (const g of sorted) {
    const n = g.photos.length;
    const hit = clusters.find((c) => Math.hypot(c.x - g.x, c.y - g.y) * scale < pinRadius(c.count) + pinRadius(n) + 2);
    if (hit) {
      const total = hit.count + n;
      hit.x = (hit.x * hit.count + g.x * n) / total;
      hit.y = (hit.y * hit.count + g.y * n) / total;
      hit.count = total;
      hit.groups.push(g);
    } else {
      clusters.push({ x: g.x, y: g.y, count: n, groups: [g] });
    }
  }
  return clusters.map((c) => ({
    ...c,
    key: c.groups.map((g) => g.key).join('|'),
    photos: c.groups.flatMap((g) => g.photos),
  }));
}

function placeText(place, isZh) {
  if (!place) return '';
  return isZh ? (place.zh || place.en) : (place.en || place.zh);
}

// 地名的简短形式：英文取第一段（"Irvine, California, …" → "Irvine"），中文取最后一段（"美国 加利福尼亚州 尔湾" → "尔湾"）
function shortName(place, isZh) {
  if (!place) return '';
  return isZh ? (place.zh || place.en).split(' ').pop() : (place.en || place.zh).split(', ')[0];
}

// ---- 去过的地方（没有照片的空心小圆点） ----
const DOT_R = 3.5; // 屏幕像素
const NEARBY_MAX = 6; // 照片预览里“附近还去过”最多列几个名字
const kmBetween = (a, b) => {
  const r = Math.PI / 180;
  const s = Math.sin(((b.lat - a.lat) * r) / 2) ** 2
    + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(s));
};

// 和某个照片地点相距 10 km 以内的视为同一个地方，不另画圆点
function visitedPoints(visited, photos) {
  return (visited || [])
    .filter((v) => !photos.some((p) => kmBetween(p, v) < 10))
    .map((v) => {
      const [x, y] = projection([v.lng, v.lat]);
      return { key: `${v.name?.en}|${v.lat},${v.lng}`, place: v.name, x, y };
    });
}

// 小圆点随缩放重新排布：被照片圆点盖住的并入那个圆点（预览里列为“附近还去过”），
// 彼此重叠的合并成一个带外圈的圆点。scale = 屏幕像素 / viewBox 单位
function layoutDots(points, pins, scale) {
  const dots = [];
  const absorbed = new Map(); // 照片圆点 key -> 被它盖住的地点
  for (const p of points) {
    let nearest = null;
    let best = Infinity;
    for (const c of pins) {
      const d = Math.hypot(c.x - p.x, c.y - p.y) * scale;
      if (d < pinRadius(c.count) + DOT_R + 2 && d < best) { best = d; nearest = c; }
    }
    if (nearest) {
      if (!absorbed.has(nearest.key)) absorbed.set(nearest.key, []);
      absorbed.get(nearest.key).push(p);
      continue;
    }
    const hit = dots.find((d) => Math.hypot(d.x - p.x, d.y - p.y) * scale < 2 * DOT_R + 3);
    if (hit) {
      const n = hit.points.length;
      hit.x = (hit.x * n + p.x) / (n + 1);
      hit.y = (hit.y * n + p.y) / (n + 1);
      hit.points.push(p);
    } else {
      dots.push({ x: p.x, y: p.y, points: [p] });
    }
  }
  return { dots: dots.map((d) => ({ ...d, key: d.points.map((p) => p.key).join('|') })), absorbed };
}

// 灯箱按钮图标：用 SVG 画，保证在圆形/方形按钮里几何居中（字符 × ‹ › 的位置随字体变化）
const Icon = ({ d }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);
const ICON_CLOSE = 'M6 6L18 18M18 6L6 18';
const ICON_PREV = 'M15 5L8 12L15 19';
const ICON_NEXT = 'M9 5L16 12L9 19';

function Lightbox({ group, index, isZh, onClose, onIndex }) {
  const photo = group.photos[index];
  const count = group.photos.length;
  // 触屏上是在 pointerup 时打开的，浏览器随后补发的 click 会落在背景上；刚打开的一小段时间内忽略点背景关闭
  const openedAt = useRef(Date.now());
  const onBackdrop = () => { if (Date.now() - openedAt.current > 400) onClose(); };
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && count > 1) onIndex((index + 1) % count);
      if (e.key === 'ArrowLeft' && count > 1) onIndex((index - 1 + count) % count);
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [index, count, onClose, onIndex]);

  // 预先下载前后两张大图，翻页时通常已在缓存里
  useEffect(() => {
    if (count < 2) return;
    for (const j of new Set([(index + 1) % count, (index - 1 + count) % count])) {
      const img = new Image();
      img.decoding = 'async';
      img.src = group.photos[j].src;
    }
  }, [group, index, count]);

  // 大图框按照片比例预先定好尺寸；大图下载完之前，先用预览里已缓存的缩略图垫底（显示为背景），
  // 不会出现空白框。key 让每张照片换一个新的 <img>，避免旧照片残留到新照片加载完
  const ratio = photo.w / photo.h;
  const frame = {
    width: `min(1100px, 94vw, calc(76vh * ${ratio.toFixed(4)}))`,
    aspectRatio: `${photo.w} / ${photo.h}`,
    backgroundImage: `url(${photo.thumb})`,
  };

  return (
    <div className="travel-lightbox" role="dialog" aria-modal="true" onClick={onBackdrop}>
      <figure className="travel-lightbox-figure" onClick={(e) => e.stopPropagation()}>
        <img key={photo.id} src={photo.src} alt={placeText(photo.place, isZh)} width={photo.w} height={photo.h} style={frame} fetchpriority="high" />
        <figcaption>
          <div className="travel-lightbox-place">{placeText(photo.place, isZh)}</div>
          <div className="travel-lightbox-meta">
            {[photo.date, photo.exif].filter(Boolean).join(' | ')}
            {count > 1 && <span className="travel-lightbox-count">{index + 1} / {count}</span>}
          </div>
        </figcaption>
        <button type="button" className="travel-lightbox-close" onClick={onClose} aria-label={isZh ? '关闭' : 'Close'}><Icon d={ICON_CLOSE} /></button>
        {count > 1 && (
          <>
            <button type="button" className="travel-lightbox-nav prev" onClick={() => onIndex((index - 1 + count) % count)} aria-label={isZh ? '上一张' : 'Previous'}><Icon d={ICON_PREV} /></button>
            <button type="button" className="travel-lightbox-nav next" onClick={() => onIndex((index + 1) % count)} aria-label={isZh ? '下一张' : 'Next'}><Icon d={ICON_NEXT} /></button>
          </>
        )}
      </figure>
    </div>
  );
}

export default function TravelMap({ photos, visited, here, isZh }) {
  const wrapRef = useRef(null);
  const svgRef = useRef(null);
  const zoomRef = useRef(null);
  const [transform, setTransform] = useState(zoomIdentity);
  const [hover, setHover] = useState(null); // { group, left, top, flip }
  const [dotHover, setDotHover] = useState(null); // { dot, left, top }
  const [open, setOpen] = useState(null); // { group, index }
  // 触屏点击：浏览器会把 SVG 上的 tap 修正到外层元素，click 不可靠，改用 pointerup 判定（位移 <10px 才算点击）
  const touchDown = useRef(null);
  const lastTouchTap = useRef(0);

  const groups = useMemo(() => groupPhotos(photos), [photos]);
  const herePoint = useMemo(() => (here ? projection([here.lng, here.lat]) : null), [here]);
  const k = transform.k;

  // 1 个屏幕像素 = 多少个 viewBox 单位。圆点/标签按屏幕像素定尺寸，手机上缩小的地图里也点得中
  const [px, setPx] = useState(1);
  useEffect(() => {
    const svg = svgRef.current;
    const update = () => { const w = svg.getBoundingClientRect().width; if (w) setPx(WIDTH / w); };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(svg);
    return () => ro.disconnect();
  }, []);
  const unit = px / k; // 屏幕像素 -> 当前缩放下的 viewBox 单位
  const clusters = useMemo(() => clusterGroups(groups, k / px), [groups, k, px]);
  const dotPoints = useMemo(() => visitedPoints(visited, photos), [visited, photos]);
  const dotLayout = useMemo(() => layoutDots(dotPoints, clusters, k / px), [dotPoints, clusters, k, px]);

  // 缩放/平移：滚轮需按住 Ctrl/⌘（避免劫持页面滚动）；触屏单指只在放大后才拖动地图
  useEffect(() => {
    const svg = select(svgRef.current);
    const z = d3zoom()
      .scaleExtent([1, MAX_ZOOM])
      .extent([[0, TOP], [WIDTH, TOP + HEIGHT]])
      .translateExtent([[0, TOP], [WIDTH, TOP + HEIGHT]])
      .filter((event) => {
        if (event.type === 'wheel') return event.ctrlKey || event.metaKey;
        if (event.type === 'touchstart') return event.touches.length > 1 || zoomRef.current?.k > 1;
        return !event.button;
      })
      .on('zoom', (event) => {
        zoomRef.current.k = event.transform.k;
        setTransform(event.transform);
        setHover(null);
        setDotHover(null);
      });
    zoomRef.current = { behavior: z, k: 1 };
    svg.call(z);
    return () => svg.on('.zoom', null);
  }, []);

  const zoomBy = (factor) => {
    const svg = select(svgRef.current);
    zoomRef.current.behavior.scaleBy(svg, factor);
  };
  const resetZoom = () => {
    const svg = select(svgRef.current);
    zoomRef.current.behavior.transform(svg, zoomIdentity);
  };

  // 元素中心相对地图容器的位置
  const centerIn = (el) => {
    const wrap = wrapRef.current.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return { left: r.left + r.width / 2 - wrap.left, top: r.top + r.height / 2 - wrap.top, wrap };
  };

  const showPreview = (group, event) => {
    if (event.pointerType && event.pointerType !== 'mouse') return; // 触屏直接点开大图
    const { left, top, wrap } = centerIn(event.currentTarget);
    setDotHover(null);
    setHover({ group, left, top, flip: left > wrap.width / 2, up: top > wrap.height * 0.55 });
  };
  const showDotLabel = (dot, el) => {
    const { left, top } = centerIn(el);
    setHover(null);
    setDotHover({ dot, left, top });
  };

  const openGroup = useCallback((group, index = 0) => {
    setHover(null);
    setOpen({ group, index });
  }, []);

  // 放大到 items 里的点在屏幕上至少相隔 gapPx 为止（不超过最大缩放），并以 (x, y) 为中心
  const zoomToSplit = (items, x, y, gapPx) => {
    let dmin = Infinity;
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        dmin = Math.min(dmin, Math.hypot(items[i].x - items[j].x, items[i].y - items[j].y));
      }
    }
    const need = (gapPx * px) / Math.max(dmin, 1e-6);
    const target = Math.min(MAX_ZOOM, Math.max(need, k * 1.5));
    const svg = select(svgRef.current);
    const z = zoomRef.current.behavior;
    setHover(null);
    setDotHover(null);
    z.scaleTo(svg, target);
    z.translateTo(svg, x, y);
  };
  // 合并的圆点：放大到这几个地点能分开为止；单个地点（或已放到最大）：打开大图
  const onPinClick = (c) => {
    if (c.groups.length < 2 || k >= MAX_ZOOM) { openGroup(c); return; }
    const biggest = Math.max(...c.groups.map((g) => g.photos.length));
    zoomToSplit(c.groups, c.x, c.y, 2 * pinRadius(biggest) + 12);
  };
  // 小圆点：合并的就放大分开；单个（或已放到最大）就显示 / 收起地名
  const onDotClick = (d, el) => {
    if (d.points.length > 1 && k < MAX_ZOOM) { zoomToSplit(d.points, d.x, d.y, 2 * DOT_R + 10); return; }
    if (dotHover?.dot.key === d.key) setDotHover(null); else showDotLabel(d, el);
  };
  // 触屏点击：浏览器会把 SVG 上的 tap 修正到外层元素，click 不可靠，改用 pointerup 判定（位移 <10px 才算点击）
  const tapHandlers = (onTap) => ({
    onPointerDown: (e) => { if (e.pointerType !== 'mouse') touchDown.current = { x: e.clientX, y: e.clientY }; },
    onPointerUp: (e) => {
      const d = touchDown.current;
      touchDown.current = null;
      if (e.pointerType === 'mouse' || !d) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) return; // 是拖动地图，不是点击
      lastTouchTap.current = Date.now();
      onTap(e.currentTarget);
    },
    onClick: (e) => { if (Date.now() - lastTouchTap.current > 700) onTap(e.currentTarget); },
    onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(e.currentTarget); } },
  });
  const closeLightbox = useCallback(() => setOpen(null), []);
  const setIndex = useCallback((index) => setOpen((o) => (o ? { ...o, index } : o)), []);
  const nearby = hover ? dotLayout.absorbed.get(hover.group.key) : null;

  return (
    <div className="travel-map-wrap" ref={wrapRef} onMouseLeave={() => { setHover(null); setDotHover(null); }}>
      <svg
        ref={svgRef}
        className="travel-map"
        viewBox={`0 ${TOP} ${WIDTH} ${HEIGHT}`}
        style={{ touchAction: k > 1 ? 'none' : 'pan-y' }}
        role="img"
        aria-label={isZh ? '旅行照片地图' : 'Travel photo map'}
      >
        <g transform={transform.toString()}>
          <path d={LAND_D} className="travel-land" />
          <path d={BORDERS_D} className="travel-borders" />
          {herePoint && (
            <g className="travel-here-dot" transform={`translate(${herePoint[0]},${herePoint[1]}) scale(${unit})`}>
              <circle r="3.5" />
            </g>
          )}
          {/* 去过但没有照片的地方：空心小圆点，画在照片圆点下面 */}
          {dotLayout.dots.map((d) => {
            const merged = d.points.length > 1;
            const names = d.points.map((p) => placeText(p.place, isZh)).join(' · ');
            return (
              <g
                key={d.key}
                className={`travel-dot-g${merged ? ' merged' : ''}`}
                tabIndex={0}
                role="button"
                aria-label={names}
                onPointerEnter={(e) => { if (e.pointerType === 'mouse') showDotLabel(d, e.currentTarget); }}
                onPointerLeave={(e) => { if (e.pointerType === 'mouse') setDotHover(null); }}
                onFocus={(e) => showDotLabel(d, e.currentTarget)}
                onBlur={() => setDotHover(null)}
                {...tapHandlers((el) => onDotClick(d, el))}
              >
                <circle className="travel-pin-hit" cx={d.x} cy={d.y} r={10 * unit} />
                {merged && <circle className="travel-dot-ring" cx={d.x} cy={d.y} r={(DOT_R + 2.5) * unit} />}
                <circle className="travel-dot" cx={d.x} cy={d.y} r={DOT_R * unit} />
              </g>
            );
          })}
          {clusters.map((c) => {
            const r = pinRadius(c.count) * unit; // 屏幕上约 6~12px
            const hit = Math.max(r, 14 * unit); // 点击热区至少 28px 直径
            const merged = c.groups.length > 1;
            return (
              <g
                key={c.key}
                className={`travel-pin-g${merged ? ' merged' : ''}`}
                tabIndex={0}
                role="button"
                aria-label={`${c.groups.map((g) => placeText(g.place, isZh)).join(' · ')} (${c.count})`}
                onPointerEnter={(e) => showPreview(c, e)}
                onFocus={(e) => showPreview(c, e)}
                {...tapHandlers(() => onPinClick(c))}
              >
                <circle className="travel-pin-hit" cx={c.x} cy={c.y} r={hit} />
                {merged && <circle className="travel-pin-ring" cx={c.x} cy={c.y} r={r + 3 * unit} />}
                <circle className="travel-pin" cx={c.x} cy={c.y} r={r} />
              </g>
            );
          })}
          {/* “I am here”：箭头 + 文字画在最上层，坐标单位为屏幕像素；不拦截鼠标，下面的照片圆点照常可悬停 */}
          {herePoint && (
            <g className="travel-here" transform={`translate(${herePoint[0]},${herePoint[1]}) scale(${unit})`} pointerEvents="none">
              <path className="travel-here-arrow" d="M 20 -18 Q 13 -16 9.6 -9.6" />
              <polygon className="travel-here-head" points="6,-6 11.7,-7.4 7.4,-11.7" />
              <text x="19" y="-22">{isZh ? here.label?.zh : here.label?.en}</text>
            </g>
          )}
        </g>
      </svg>

      <div className="travel-zoom">
        <button type="button" onClick={() => zoomBy(1.8)} aria-label={isZh ? '放大' : 'Zoom in'}>+</button>
        <button type="button" onClick={() => zoomBy(1 / 1.8)} aria-label={isZh ? '缩小' : 'Zoom out'}>−</button>
        {k > 1 && <button type="button" onClick={resetZoom} aria-label={isZh ? '复位' : 'Reset'}>⟲</button>}
      </div>

      {hover && (
        <div
          className={`travel-preview${hover.flip ? ' flip' : ''}${hover.up ? ' up' : ''}`}
          style={{ left: hover.left, top: hover.top }}
          onMouseLeave={() => setHover(null)}
        >
          {nearby && nearby.length > 0 && (
            <div className="travel-preview-nearby">
              {isZh ? '附近还去过：' : 'Also nearby: '}
              {nearby.slice(0, NEARBY_MAX).map((p) => shortName(p.place, isZh)).join(isZh ? '、' : ', ')}
              {nearby.length > NEARBY_MAX && (isZh
                ? ` 等 ${nearby.length} 处（放大可见）`
                : ` and ${nearby.length - NEARBY_MAX} more (zoom in to see)`)}
            </div>
          )}
          <div className="travel-preview-grid">
            {hover.group.photos.map((p, i) => {
              const meta = [p.date, p.exif].filter(Boolean).join(' | ');
              return (
                <button type="button" key={p.id} onClick={() => openGroup(hover.group, i)} className="travel-card" title={meta}>
                  <img src={p.thumb} alt="" loading="lazy" />
                  <span className="travel-card-place">{placeText(p.place, isZh)}</span>
                  {meta && <span className="travel-card-meta">{meta}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {dotHover && (
        <div className="travel-dot-label" style={{ left: dotHover.left, top: dotHover.top }} role="tooltip">
          {dotHover.dot.points.length === 1
            ? placeText(dotHover.dot.points[0].place, isZh)
            : dotHover.dot.points.map((p) => shortName(p.place, isZh)).join(isZh ? '、' : ' · ')}
        </div>
      )}

      {open && (
        <Lightbox group={open.group} index={open.index} isZh={isZh} onClose={closeLightbox} onIndex={setIndex} />
      )}
    </div>
  );
}
