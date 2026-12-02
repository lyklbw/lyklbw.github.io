// 公式保护：Markdown 解析之前把 $…$ / $$…$$ 换成占位符 <span data-math="i"></span>，
// 渲染时再把原文放回去交给 MathJax 排版（和 Jupyter 的做法相同）。
// 否则 Markdown 会先改写公式：\\ 变成 \、\{ \, 丢掉反斜杠、s^*(t) 里的 * 被当成强调……
// 代码块和行内代码里的 $ 不处理；\$ 表示普通的美元符号。

const CODE_RE = /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`)/g;
const MATH_RE = /\\\$|\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;

export function protectMath(markdown) {
  const math = [];
  const text = String(markdown || '')
    .split(CODE_RE)
    .map((part, i) => {
      if (i % 2 === 1) return part; // 代码：原样保留
      return part.replace(MATH_RE, (m) => {
        if (m === '\\$') return m;
        const index = math.push(m) - 1;
        return `<span data-math="${index}"></span>`;
      });
    })
    .join('');
  return { text, math };
}
