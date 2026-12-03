import React, { Suspense, lazy, useEffect, useMemo, useState, useRef, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import ReactMarkdown from 'react-markdown';
import rehypeRaw from 'rehype-raw';
import remarkGfm from 'remark-gfm'; // 表格、删除线等 GitHub 风格语法（react-markdown 默认不支持表格）
import { parseFrontmatter } from '../lib/frontmatter';
import { CATEGORIES } from '../lib/blogs';
import { protectMath } from '../lib/protectMath';

// 文章里的交互图（<smos-demo name="…">）单独打包，只有用到的文章才加载
const SmosDemo = lazy(() => import('../components/blog/SmosDemo'));

// MathJax：整个页面只加载一次。返回的 promise 在 MathJax 完全初始化之后才 resolve——
// 脚本的 onload 时它内部还在初始化，那时调用 typesetPromise 会静默失败（公式全是原始的 $…$）。
// 不要改写 MathJax.startup.promise：3.2 的 typesetPromise 自己排在它后面，改写会互相等待、卡死后续排版。
let mathJaxReady = null;
function loadMathJax() {
  if (mathJaxReady) return mathJaxReady;
  mathJaxReady = new Promise((resolve, reject) => {
    window.MathJax = {
      // \boldsymbol 不在默认扩展和自动加载列表里，不显式加载就会显示成红色的原始命令
      loader: { load: ['[tex]/boldsymbol'] },
      tex: {
        packages: { '[+]': ['boldsymbol'] },
        inlineMath: [['$', '$']],
        displayMath: [['$$', '$$']],
      },
      svg: { fontCache: 'global' },
      startup: {
        typeset: false,
        ready() {
          window.MathJax.startup.defaultReady();
          window.MathJax.startup.promise.then(resolve, reject);
        },
      },
    };
    const script = document.createElement('script');
    script.id = 'MathJax-script';
    script.async = true;
    script.src = 'https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js';
    script.onerror = () => { mathJaxReady = null; reject(new Error('MathJax failed to load')); };
    document.head.appendChild(script);
  });
  return mathJaxReady;
}
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { tomorrow } from 'react-syntax-highlighter/dist/esm/styles/prism';

export default function BlogPost() {
  const { category, slug } = useParams();
  const { i18n } = useTranslation();
  const categoryLabel = CATEGORIES[category] && (i18n.language === 'zh' ? CATEGORIES[category].zh : CATEGORIES[category].en);
  const [content, setContent] = useState('');
  // frontmatter 里写了 raw_math: true 的文章（如从 Jupyter 转来的笔记）：公式原样交给 MathJax，不经过 Markdown 转义。
  // 旧文章里为了躲开 Markdown 转义写了 \_、\\、\$ 等，保持原来的渲染方式。
  const [rawMath, setRawMath] = useState(false);
  // 每次加载新内容递增，用作正文容器的 key：让 React 整块替换正文，
  // 而不是逐节点比对——MathJax 会改写正文 DOM，逐节点比对会抛 removeChild 错误导致白屏。
  const [contentVersion, setContentVersion] = useState(0);
  const [selectedImage, setSelectedImage] = useState(null);
  const [touchStart, setTouchStart] = useState(null);

  const blogContentRef = useRef(null);
  const [tocItems, setTocItems] = useState([]);
  // raw_math 文章：公式先换成占位符再给 Markdown 解析，渲染时放回原文（见 lib/protectMath.js）
  const { text: markdownText, math } = useMemo(
    () => (rawMath ? protectMath(content) : { text: content, math: [] }),
    [content, rawMath],
  );

  useEffect(() => {
    const preferredLang = i18n.language === 'zh' ? 'zh' : 'en';
    const fallbackLang = preferredLang === 'en' ? 'zh' : 'en';
    // 优先当前语言，没有就用另一种语言
    const candidates = [preferredLang, fallbackLang].map((lang) => `/src/blogs/${category}/${slug}.${lang}.md`);

    const loadContent = async () => {
      for (const path of candidates) {
        try {
          const response = await fetch(path);
          if (!response.ok) {
            continue;
          }
          const text = await response.text();
          // 开发模式下，不存在的 /src/blogs/*.md 会命中 Vite 的 SPA 兜底返回 index.html（状态仍是 200）。
          // 必须跳过这类 HTML，才能继续尝试下一个候选路径（另一种语言）。
          const contentType = response.headers.get('content-type') || '';
          if (contentType.includes('text/html') || /^\s*<!doctype html/i.test(text)) {
            continue;
          }
          const { data, body } = parseFrontmatter(text);
          // 隐藏的草稿：线上直接打开链接也不显示（本地 dev 照常显示）
          if (data.hidden === 'true' && !import.meta.env.DEV) {
            setContent(preferredLang === 'zh'
              ? '# 文章暂未公开\n\n这篇文章还在撰写中。'
              : '# Not Available\n\nThis post is still being written.');
            setRawMath(false);
            setContentVersion((v) => v + 1);
            return;
          }
          setContent(body);
          setRawMath(data.raw_math === 'true');
          setContentVersion((v) => v + 1);
          return;
        } catch (error) {
          console.error('Error loading markdown file:', error);
        }
      }
      setContent('# 文件加载失败\n\n抱歉，无法加载此博客文章。');
      setRawMath(false);
      setContentVersion((v) => v + 1);
    };

    loadContent();
  }, [category, slug, i18n.language]);

  // 使用MathJax渲染LaTeX公式：只加载一次脚本，并在内容变化时对容器重新排版
  useEffect(() => {
    const el = blogContentRef.current;
    if (!el) return;
    loadMathJax()
      .then(() => {
        if (!el.isConnected) return undefined;
        const mj = window.MathJax;
        mj.typesetClear([el]); // 旧正文已被整块替换，清掉 MathJax 对旧公式的记录
        // MathJax 3.2 的 typesetPromise 自己会排队（接在 startup.promise 后面），连续调用也会依次执行
        return mj.typesetPromise([el]); // 仅排版当前博客容器，避免全页重排
      })
      .catch((err) => console.warn('MathJax typeset failed:', err));
  }, [contentVersion]); // 正文每次重建都要重新排版公式（即使文字相同，如单语言文章切换语言）

  // 复制函数 - 使用useCallback优化
  const handleCopy = useCallback((text, e) => {
    navigator.clipboard.writeText(text);
    e.target.innerText = '已复制!';
    setTimeout(() => {
      e.target.innerText = '复制';
    }, 1200);
  }, []);

  // 简单的 slug 生成函数（支持中英文与数字），保持稳定、可读
  const slugify = useCallback((inputText) => {
    if (!inputText) return '';
    const normalized = String(inputText)
      .toLowerCase()
      // 去掉 HTML 标签
      .replace(/<[^>]*>/g, '')
      // 链接与图片的文字保留
      .replace(/!\[[^\]]*\]\([^\)]*\)/g, '')
      .replace(/\[[^\]]*\]\([^\)]*\)/g, (m) => m.replace(/^\[|\]\([^\)]*\)$/g, ''))
      // 去掉行内代码与强调符号
      .replace(/`+/g, '')
      .replace(/[\*_|~]/g, '')
      // 保留中英文、数字、空白与短横，避免使用 Unicode 属性在部分环境不兼容
      .replace(/[^a-z0-9\u4e00-\u9fa5\s-]/gi, '')
      .trim()
      .replace(/\s+/g, '-');
    return normalized;
  }, []);

  // 渲染后从 DOM 生成 TOC，并赋予标题稳定 id
  useEffect(() => {
    const buildTocFromDom = () => {
      const container = blogContentRef.current;
      if (!container) return;
      const headings = container.querySelectorAll('h1, h2, h3, h4, h5, h6');
      const counts = {};
      const items = [];
      headings.forEach((el) => {
        const text = (el.textContent || '').trim();
        const base = slugify(text);
        if (!base) return;
        const c = counts[base] || 0;
        const id = c === 0 ? base : `${base}-${c}`;
        counts[base] = c + 1;
        el.id = id;
        const depth = Number(el.tagName.replace('H', ''));
        items.push({ depth, text, slug: id });
      });
      setTocItems(items);
    };
    const id = requestAnimationFrame(buildTocFromDom);
    return () => cancelAnimationFrame(id);
  }, [contentVersion, slugify]); // 正文重建后标题是新节点，需重新生成目录与锚点 id

  // 处理 hash 跳转（页面加载或点击 TOC）
  useEffect(() => {
    const scrollToHash = () => {
      const hash = decodeURIComponent(window.location.hash || '').replace(/^#/, '');
      if (!hash) return;
      const el = document.getElementById(hash);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };
    // 初始渲染后尝试一次
    const id = requestAnimationFrame(scrollToHash);
    // 监听 hash 变化
    const onHashChange = () => scrollToHash();
    window.addEventListener('hashchange', onHashChange);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [tocItems]);
  
  // 触摸事件处理函数
  const handleTouchStart = (e) => {
    setTouchStart({
      x: e.touches[0].clientX,
      y: e.touches[0].clientY
    });
  };

  const handleTouchMove = (e) => {
    if (!touchStart) return;
    
    const touchEnd = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY
    };
    
    const deltaX = touchEnd.x - touchStart.x;
    const deltaY = touchEnd.y - touchStart.y;
    
    // 如果垂直滑动距离大于水平滑动距离，且超过50px，则关闭图片
    if (Math.abs(deltaY) > Math.abs(deltaX) && Math.abs(deltaY) > 50) {
      setSelectedImage(null);
      setTouchStart(null);
    }
  };

  const handleTouchEnd = () => {
    setTouchStart(null);
  };

  // 键盘事件处理
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && selectedImage) {
        setSelectedImage(null);
      }
    };

    if (selectedImage) {
      document.addEventListener('keydown', handleKeyDown);
      // 禁用页面滚动
      document.body.style.overflow = 'hidden';
    }

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'unset';
    };
  }, [selectedImage]);

  // 正文的渲染结果固定下来：BlogPost 因为目录、看大图等原因重新渲染时，不要动正文 DOM。
  // components 里的函数如果每次渲染都是新的，React 会把这些节点卸载重建——MathJax 排好的公式
  // 会被还原成原始的 $…$，交互图的状态（滑块位置）也会被重置。
  const markdownComponents = useMemo(() => ({
            // 公式占位符 → 原始的 $…$ / $$…$$ 文本，随后由 MathJax 排版
            span({ node, children, ...props }) {
              const index = node?.properties?.dataMath;
              if (index !== undefined && math[Number(index)] !== undefined) {
                return <span className="math-src">{math[Number(index)]}</span>;
              }
              return <span {...props}>{children}</span>;
            },
            'smos-demo': function SmosDemoTag({ node }) {
              const name = node?.properties?.name;
              const caption = node?.properties?.caption;
              return (
                <Suspense fallback={<div className="smos-demo-loading" />}>
                  <SmosDemo name={name} caption={caption} />
                </Suspense>
              );
            },
            img({ node, src, alt, ...props }) {
              return (
                <div style={{ 
                  textAlign: 'center', 
                  margin: '16px 0',
                  position: 'relative'
                }}>
                  <img
                    src={src}
                    alt={alt}
                    style={{
                      maxWidth: '100%',
                      height: 'auto',
                      borderRadius: '8px',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                      transition: 'all 0.3s ease',
                      cursor: 'pointer'
                    }}
                    onClick={() => setSelectedImage({ src, alt })}
                    onLoad={(e) => {
                      // 图片加载完成后添加加载完成样式
                      e.target.style.opacity = '1';
                    }}
                    onError={(e) => {
                      // 图片加载失败时显示错误信息
                      e.target.style.display = 'none';
                      const errorDiv = e.target.nextSibling;
                      if (errorDiv) {
                        errorDiv.style.display = 'block';
                      }
                    }}
                    {...props}
                  />
                  {alt && (
                    <div style={{
                      marginTop: '8px',
                      fontSize: '0.9em',
                      color: '#666',
                      fontStyle: 'italic'
                    }}>
                      {alt}
                    </div>
                  )}
                  <div style={{
                    display: 'none',
                    color: '#999',
                    fontSize: '0.9em',
                    fontStyle: 'italic'
                  }}>
                    图片加载失败
                  </div>
                </div>
              );
            },
            blockquote({ node, children, ...props }) {
              return (
                <div className="custom-blockquote" style={{
                  backgroundColor: '#fefefe',
                  borderLeft: '4px solid #5F4B3B',
                  borderTop: '1px solid #e8e8e8',
                  borderRight: '1px solid #e8e8e8',
                  borderBottom: '1px solid #e8e8e8',
                  padding: '8px 20px',
                  margin: '2px 0',
                  borderRadius: '8px',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                  fontSize: '0.95em',
                  lineHeight: '1.7',
                  position: 'relative',
                  fontStyle: 'italic',
                  color: '#4a4a4a',
                  background: 'linear-gradient(135deg, #fefefe 0%, #f8f9fa 100%)'
                }}>
                  <div style={{
                    position: 'absolute',
                    top: '-8px',
                    left: '12px',
                    fontSize: '24px',
                    color: '#5F4B3B',
                    opacity: '0.6',
                    fontFamily: 'Georgia, serif'
                  }}>
                    "
                  </div>
                  {children}
                </div>
              );
            },
            // react-markdown 9 不再传 inline 参数：代码块是 <pre><code>，行内代码只有 <code>。
            // 所以代码块在 pre 里渲染（带高亮和复制按钮），code 只负责行内代码。
            code({ node, className, children, ...props }) {
              return <code className={className} {...props}>{children}</code>;
            },
            pre({ node, children, ...props }) {
              const codeNode = node?.children?.find((c) => c.tagName === 'code');
              if (!codeNode) return <pre {...props}>{children}</pre>;
              const className = [].concat(codeNode.properties?.className || []).join(' ');
              const hastText = (n) => (n.type === 'text' ? n.value : (n.children || []).map(hastText).join(''));
              const match = /language-(\w+)/.exec(className || '');
              let language = match ? match[1] : '';
              
              // 语言映射 - 统一处理常见的shell语言
              if (language === 'zsh' || language === 'shell' || language === 'bash') {
                language = 'bash';
              }
              
              // 处理代码内容，统一格式
              let codeContent = hastText(codeNode);
              
              // 移除开头和结尾的空白字符
              codeContent = codeContent.replace(/^\s+|\s+$/g, '');
              
              // 如果代码块没有指定语言，尝试自动检测
              if (!language) {
                // 根据内容特征自动检测语言
                if (codeContent.includes('pip') || codeContent.includes('python') || codeContent.includes('pyenv')) {
                  language = 'bash';
                } else if (codeContent.includes('import') || codeContent.includes('def ') || codeContent.includes('class ')) {
                  language = 'python';
                } else if (codeContent.includes('npm') || codeContent.includes('yarn')) {
                  language = 'bash';
                } else if (codeContent.includes('git')) {
                  language = 'bash';
                } else {
                  language = 'text'; // 默认使用text
                }
              }
              
              // 块级代码
              return (
                <div style={{ position: 'relative' }}>
                  <button
                    className="copy-btn"
                    onClick={e => handleCopy(codeContent, e)}
                    type="button"
                  >
                    复制
                  </button>
                  <SyntaxHighlighter
                    style={tomorrow}
                    language={language}
                    PreTag="div"
                    customStyle={{
                      margin: 0,
                      borderRadius: '8px',
                      fontSize: '0.9em',
                      padding: '16px',
                      lineHeight: '1.5'
                    }}
                    showLineNumbers={false}
                    wrapLines={true}
                  >
                    {codeContent}
                  </SyntaxHighlighter>
                </div>
              );
            }
  }), [math, handleCopy]);
  const renderedMarkdown = useMemo(() => (
    <ReactMarkdown
      children={markdownText}
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeRaw]}
      components={markdownComponents}
    />
  ), [markdownText, markdownComponents]);

  return (
    <div className="blog-post" ref={blogContentRef}>
      {/* 顶部导航已去掉：文章页留一个回主页博客区块的链接 */}
      <Link to={{ pathname: '/', hash: '#blog' }} className="post-back">
        {i18n.language === 'zh' ? '← 返回主页' : '← Home'}
      </Link>
      {/* 文章开头的分类标签（首页列表不显示分类） */}
      {categoryLabel && (
        <div className="post-tags">
          <span className="blog-tag">{categoryLabel}</span>
        </div>
      )}
      {tocItems.length > 0 && (
        <nav
          aria-label="文章目录"
          style={{
            backgroundColor: '#fff',
            border: '1px solid #eee',
            borderRadius: 8,
            padding: '12px 16px',
            marginBottom: 16,
          }}
        >
          <div style={{ fontWeight: 'bold', marginBottom: 8 }}>目录</div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {tocItems.map((item, idx) => (
              <li key={`${item.slug}-${idx}`} style={{ margin: '4px 0', paddingLeft: (item.depth - 1) * 12 }}>
                <a
                  href={`#${item.slug}`}
                  style={{ textDecoration: 'none', color: '#5F4B3B' }}
                  onClick={(e) => {
                    e.preventDefault();
                    const target = document.getElementById(item.slug);
                    if (target) {
                      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      history.replaceState(null, '', `#${encodeURIComponent(item.slug)}`);
                    }
                  }}
                >
                  {item.text}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <div key={contentVersion}>
      {renderedMarkdown}
      </div>

      {/* 图片查看模态框 */}
      {selectedImage && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.9)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 1000,
            padding: '20px'
          }}
          onClick={() => setSelectedImage(null)}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div style={{ position: 'relative', maxWidth: '90vw', maxHeight: '90vh' }}>
            <img
              src={selectedImage.src}
              alt={selectedImage.alt}
              style={{
                maxWidth: '100%',
                maxHeight: '100%',
                objectFit: 'contain',
                borderRadius: '8px'
              }}
              onClick={(e) => e.stopPropagation()}
            />
            {selectedImage.alt && (
              <div style={{
                position: 'absolute',
                bottom: '-40px',
                left: '50%',
                transform: 'translateX(-50%)',
                color: 'white',
                fontSize: '14px',
                textAlign: 'center',
                maxWidth: '80vw'
              }}>
                {selectedImage.alt}
              </div>
            )}
            <button
              style={{
                position: 'absolute',
                top: '-50px',
                right: '0',
                background: 'rgba(255, 255, 255, 0.2)',
                border: 'none',
                color: 'white',
                fontSize: '24px',
                cursor: 'pointer',
                borderRadius: '50%',
                width: '40px',
                height: '40px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
              onClick={() => setSelectedImage(null)}
            >
              ×
            </button>
          </div>
        </div>
      )}
    </div>
  );
}