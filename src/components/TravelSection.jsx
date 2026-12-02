import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import travel from '../data/travel.json';
import visited from '../data/visited.json';

// 地图（d3 + 世界底图）单独打包，滚动到附近才加载，不拖慢首页
const TravelMap = lazy(() => import('./TravelMap'));

export default function TravelSection({ isZh }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  const photos = travel.photos || [];

  useEffect(() => {
    if (!photos.length || visible) return;
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) { setVisible(true); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setVisible(true); io.disconnect(); }
    }, { rootMargin: '300px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [photos.length, visible]);

  // 还没有照片时整个区块不显示
  if (!photos.length) return null;

  return (
    <>
      <h2 className="section-title" id="travel" data-section="travel">{isZh ? '一些有趣的' : 'Something Interesting'}</h2>
      <div className="travel-section" ref={ref}>
        <p className="travel-intro">
          {isZh
            ? '我的梦想是环游世界，这张地图记录了一些我最喜欢的旅行瞬间。'
            : 'My dream is to travel around the whole world. This map collects some of my favorite travel memories.'}
          {travel.privacy?.date && (isZh
            ? '照片日期受差分隐私保护。'
            : ' Photo dates are protected by differential privacy.')}
        </p>
        {visible ? (
          <Suspense fallback={<div className="travel-map-placeholder" />}>
            <TravelMap photos={photos} visited={visited.places} here={travel.here} isZh={isZh} />
          </Suspense>
        ) : (
          <div className="travel-map-placeholder" />
        )}
        <p className="travel-hint">
          {isZh
            ? '实心圆点有照片：悬停预览，点击查看大图；空心小圆点是去过的其他地方。挨得太近的地点会合并（带外圈），点击即可放大分开。用 + / − 或按住 Ctrl 滚动缩放。'
            : 'Solid pins have photos — hover to preview, click to view. Hollow dots are other places I’ve been. Nearby places merge into one ringed mark — click it to zoom in. Zoom with + / − or Ctrl + scroll.'}
        </p>
        <p className="travel-thanks">
          {isZh ? (
            <>感谢我的挚友 <a href="https://hanzhou.dev/" target="_blank" rel="noopener noreferrer">Han Zhou</a> 带来的灵感。</>
          ) : (
            <>Thanks to my dear friend <a href="https://hanzhou.dev/" target="_blank" rel="noopener noreferrer">Han Zhou</a> for the inspiration.</>
          )}
        </p>
      </div>
    </>
  );
}
