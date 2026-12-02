import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { publicPosts, sortByDateDesc, formatDate } from '../lib/blogs';

// 首页博客区块：每行 日期 | 标题，按日期倒序。分类标签只在文章页开头显示。
export default function BlogSection({ isZh }) {
  const posts = useMemo(() => sortByDateDesc(publicPosts), []);

  return (
    <>
      <h2 className="section-title" id="blog" data-section="blog">{isZh ? '博客' : 'Blog'}</h2>
      <div className="blog-list">
        {posts.map((p) => {
          const title = isZh ? (p.title.zh || p.title.en) : (p.title.en || p.title.zh);
          return (
            <div key={`${p.category}/${p.slug}`} className="blog-row">
              <span className="blog-date">{formatDate(p.date, isZh)}</span>
              <span className="blog-head">
                <Link to={`/blog/${p.category}/${p.slug}`} className="blog-link">{title || p.slug}</Link>
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
}
