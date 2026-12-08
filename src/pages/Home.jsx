import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import BlogSection from '../components/BlogSection';
import TravelSection from '../components/TravelSection';

// 导师主页（均为学校官方页面）
const ADVISOR_PAGES = {
  yidanHu: 'https://yidanhu.csec.rit.edu/',
  dongZhu: 'https://eic.hust.edu.cn/aprofessor/zhudong/',
  xudongWang: 'https://facultyprofiles.hkust-gz.edu.cn/faculty-personal-page/?id=475',
};

const Ext = ({ href, children }) => (
  <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
);

// 个人简介
function Bio({ isZh }) {
  if (isZh) {
    return (
      <div className="bio" lang="zh">
        <p>
          我目前是美国罗切斯特理工学院（RIT）Golisano 计算与信息科学学院的一年级博士生，导师为
          {' '}<Ext href={ADVISOR_PAGES.yidanHu}>Yidan Hu</Ext>{' '}
          助理教授。我的研究方向为数据隐私，重点关注隐私保护机器学习。
        </p>
        <p>
          2026 年，我毕业于华中科技大学电子信息与通信学院，获通信工程专业工学学士学位。本科期间，我有幸在
          <Ext href={ADVISOR_PAGES.dongZhu}>朱冬</Ext>
          副教授指导下开展综合孔径微波辐射计信号处理方面的研究，并在香港科技大学（广州）
          <Ext href={ADVISOR_PAGES.xudongWang}>王旭东</Ext>
          教授指导下从事面向神经接收机的联邦学习科研实习。
        </p>
      </div>
    );
  }
  return (
    <div className="bio" lang="en">
      <p>
        I am a first-year Ph.D. student in the Golisano College of Computing and Information Sciences (GCCIS)
        at Rochester Institute of Technology (RIT), advised by Prof. <Ext href={ADVISOR_PAGES.yidanHu}>Yidan Hu</Ext>.
        My research focuses on data privacy, with a particular emphasis on privacy-preserving machine learning.
      </p>
      <p>
        I received my B.Eng. in Telecommunication Engineering from the School of Electronic Information and
        Communications (EIC) at Huazhong University of Science and Technology (HUST) in 2026. During my
        undergraduate studies, I was fortunate to work with Prof. <Ext href={ADVISOR_PAGES.dongZhu}>Dong Zhu</Ext> on
        signal processing for synthetic aperture interferometric radiometers. I was also a research intern at the
        Hong Kong University of Science and Technology (Guangzhou), working on federated learning for neural receivers under the
        supervision of Prof. <Ext href={ADVISOR_PAGES.xudongWang}>Xudong Wang</Ext>.
      </p>
    </div>
  );
}

const educations = [
  {
    img: '/images/site/hust_emblem.jpg',
    school: '华中科技大学',
    degree: '工学学士',
    major: '通信工程',
    period: '2022 - 2026',
    location: '武汉 中国',
    en: {
      school: 'Huazhong University of Science and Technology',
      degree: 'B.Eng.',
      major: 'Telecommunication Engineering',
      period: '2022 - 2026',
      location: 'Wuhan China',
    }
  },
  {
    img: '/images/site/ucsb_emblem.png',
    school: '加州大学圣塔芭芭拉分校',
    degree: '访问学生',
    major: '电子与计算机工程',
    period: '2025 - 2026',
    location: '圣塔芭芭拉 美国',
    en: {
      school: 'University of California, Santa Barbara',
      degree: 'Exchange Student',
      major: 'Electronic and Computer Engineering',
      period: '2025 - 2026',
      location: 'Santa Barbara USA',
    }
  },
  {
    img: '/images/site/rit_avatar.png',
    school: '罗切斯特理工学院',
    degree: 'PhD Student',
    major: 'Computing and Information Sciences',
    period: '2026 - ?',
    location: '罗切斯特 美国',
    en: {
      school: 'Rochester Institute of Technology',
      degree: 'PhD Student',
      major: 'Computing and Information Sciences',
      period: '2026 - ?',
      location: 'Rochester USA',
    }
  }
];

// 科研与访学：title 机构 | period 时间；sub 身份/导师 | meta 研究方向；pub 可选论文
const researches = [
  {
    img: '/images/site/hkust_gz.png',
    alt: 'HKUST(GZ)',
    zh: {
      title: '香港科技大学（广州）',
      sub: '王旭东教授指导',
      period: '2025.7 - 2025.9',
      meta: '联邦学习',
    },
    en: {
      title: 'The Hong Kong University of Science and Technology (Guangzhou)',
      sub: 'Supervised by Prof. Xudong Wang',
      period: 'Jul. 2025 - Sep. 2025',
      meta: 'Federated Learning',
    },
  },
  {
    img: '/images/site/eic.png',
    alt: 'HUST EIC',
    zh: {
      title: '华中科技大学电信学院',
      sub: '王巍教授指导',
      period: '2024.4 - 2025.3',
      meta: '无线室内定位',
    },
    en: {
      title: 'School of Electronic Information and Communications, HUST',
      sub: 'Supervised by Prof. Wei Wang',
      period: 'Apr. 2024 - Mar. 2025',
      meta: 'Wireless Indoor Positioning',
    },
  },
  {
    img: '/images/site/eic.png',
    alt: 'HUST EIC',
    zh: {
      title: '国家多光谱信息处理重点实验室',
      sub: '朱冬副教授指导',
      period: '2025.1 - 2026.8',
      meta: '信号处理',
    },
    en: {
      title: 'National Key Laboratory of Science and Technology on Multi-Spectral Information Processing, EIC HUST',
      sub: 'Supervised by Prof. Dong Zhu',
      period: 'Jan. 2025 - Aug. 2026',
      meta: 'Signal Processing',
    },
    pub: {
      url: 'https://ieeexplore.ieee.org/abstract/document/11494838',
      title: 'A Conditional Denoising Diffusion Probabilistic Model for RFI Mitigation in Synthetic Aperture Interferometric Radiometer',
    },
  },
];

const activities = [
  {
    img: '/images/site/rugby.png',
    alt: 'Rugby',
    zh: {
      title: '学生英式橄榄球运动员',
      sub: '2023、2024湖北省橄榄球锦标赛冠军',
      period: '2023.7 - 2025.2',
    },
    en: {
      title: 'Student Rugby Athlete',
      sub: 'Champion of the 2023 and 2024 Hubei Provincial Rugby Tournaments',
      period: '2023.7 - 2025.2',
    },
  },
];

// 紧凑卡片：第一行 标题 | 时间；第二行 副标题 | 灰色补充信息；可选第三行
function Entry({ img, alt, title, period, sub, meta, children }) {
  return (
    <div className="entry-item">
      <img src={img} alt={alt} className="entry-logo" />
      <div className="entry-body">
        <div className="entry-row">
          <span className="entry-title">{title}</span>
          {period && <span className="entry-meta">{period}</span>}
        </div>
        {(sub || meta) && (
          <div className="entry-row">
            <span className="entry-sub">{sub}</span>
            {meta && <span className="entry-meta">{meta}</span>}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

export default function Home() {
  const { t, i18n } = useTranslation();
  const isZh = i18n.language === 'zh';
  const location = useLocation();

  // 支持 /#blog 这类锚点：每次导航（含重复点击顶部 Blog）都滚动到对应区块
  useEffect(() => {
    if (!location.hash) return;
    const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [location.key, location.hash]);

  return (
    <div className="card" style={{ textAlign: 'center' }}>
      <div className="profile-row">
        <img src="/images/site/profile_pic.jpg" alt="avatar" className="avatar-img" style={{ width: 150, height: 150, borderRadius: 6, objectFit: 'cover', boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }} />
        <div className="profile-text">
          <h1 style={{ margin: '12px 0 8px 0' }} data-section="name">{isZh ? t('name_zh') : t('name_en')}</h1>
          <p style={{ fontSize: '1.1em', margin: '8px 0 16px 0' }}>
            {t('intro').split(/\\n|\n/).map((line, idx, arr) => (
              <React.Fragment key={idx}>
                {line}
                {idx !== arr.length - 1 && <br />}
              </React.Fragment>
            ))}
          </p>
          <div style={{ margin: '16px 0' }}>
            <a
              href="mailto:lyklbw@gmail.com"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                padding: '6px 12px',
                borderRadius: 6,
                backgroundColor: '#FAF3DD',
                transition: 'all 0.2s',
                textDecoration: 'none',
                color: '#5F4B3B',
                fontWeight: 'bold'
              }}
              onMouseEnter={(e) => {
                e.target.style.backgroundColor = '#FFE4B5';
              }}
              onMouseLeave={(e) => {
                e.target.style.backgroundColor = '#FAF3DD';
              }}
            >
              {t('email')}
            </a>
            <span style={{ margin: '0 8px' }}>|</span>
            <a
              href="https://github.com/lyklbw"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                padding: '6px 12px',
                borderRadius: 6,
                backgroundColor: '#FAF3DD',
                transition: 'all 0.2s',
                textDecoration: 'none',
                color: '#5F4B3B',
                fontWeight: 'bold'
              }}
              onMouseEnter={(e) => {
                e.target.style.backgroundColor = '#FFE4B5';
              }}
              onMouseLeave={(e) => {
                e.target.style.backgroundColor = '#FAF3DD';
              }}
            >
              GitHub
            </a>
          </div>
        </div>
      </div>

      {/* 个人简介 */}
      <h2 className="section-title" data-section="about">{isZh ? '个人简介' : 'About Me'}</h2>
      <Bio isZh={isZh} />

      {/* 教育经历板块 */}
      <h2 className="section-title" data-section="education">{isZh ? '教育经历' : 'Education'}</h2>
      <div className="entry-list">
        {educations.map((edu, idx) => {
          const e = isZh ? edu : edu.en;
          return (
            <Entry
              key={idx}
              img={edu.img}
              alt={e.school}
              title={e.school}
              period={e.period}
              sub={`${e.degree} · ${e.major}`}
              meta={e.location}
            />
          );
        })}
      </div>

      {/* Research & Visiting 板块 */}
      <h2 className="section-title" data-section="research">{isZh ? '科研与访学' : 'Research & Visiting'}</h2>
      <div className="entry-list">
        {researches.map((r, idx) => {
          const e = isZh ? r.zh : r.en;
          return (
            <Entry key={idx} img={r.img} alt={r.alt} title={e.title} period={e.period} sub={e.sub} meta={e.meta}>
              {r.pub && (
                <div className="entry-note">
                  {isZh ? '论文：' : 'Publication: '}
                  <a href={r.pub.url} target="_blank" rel="noopener noreferrer">{r.pub.title}</a>
                </div>
              )}
            </Entry>
          );
        })}
      </div>

      {/* 博客板块（取代原来单独的博客列表页） */}
      <BlogSection isZh={isZh} />

      {/* 其他活动板块 */}
      <h2 className="section-title" data-section="activity">{isZh ? '其他活动' : 'Other Activities'}</h2>
      <div className="entry-list">
        {activities.map((a, idx) => {
          const e = isZh ? a.zh : a.en;
          return <Entry key={idx} img={a.img} alt={a.alt} title={e.title} period={e.period} sub={e.sub} />;
        })}
      </div>

      {/* 旅行照片地图（Something Interesting）；没有照片时不显示 */}
      <TravelSection isZh={isZh} />
    </div>
  );
}
