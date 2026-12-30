---
title_zh: SMOS系统模型与基础知识笔记
title_en: SMOS System Model and Fundamentals
date: 2026-11-26
raw_math: true
---

# SMOS系统模型与基础知识笔记
这篇笔记旨在尽可能完整的记录SMOS的系统模型与基础知识

> UCSB ECE 罗源凯
> 
> 2025 May
>
> Santa Barbara, CA, USA
>
> A Signal Processing Perspective 
>
> 个人观点，可能存在错误
>
> 本笔记采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.zh-hans) 许可，© 2026 Yuankai Luo。SMOS 数据 © ESA。

## 0. 运行环境

本文改写自开源仓库 [SMOS_Pipeline](https://github.com/lyklbw/SMOS_Pipeline) 中的 [`SMOS.ipynb`](https://github.com/lyklbw/SMOS_Pipeline/blob/main/SMOS.ipynb)。网页版中的图三、图四已改写为可以直接在浏览器里拖动的交互图，不需要安装任何环境；如果想在本地运行原始 notebook，以下是已验证可以完整运行的环境：

| 包 | 版本 | 用途 |
|---|---|---|
| Python | 3.11.13 | conda 环境 `RFI` |
| numpy | 2.0.1 | 数值计算 |
| matplotlib | 3.10.6 | 绘图 |
| scipy | 1.16.2 | `scipy.spatial.Voronoi`（图四） |
| ipywidgets | 8.1.9 | 交互滑块（图三、图四） |
| ipykernel | 6.29.5 | Jupyter 内核 |

从零搭建环境：

```bash
conda create -n RFI python=3.11
conda activate RFI
pip install numpy==2.0.1 matplotlib==3.10.6 scipy==1.16.2 ipywidgets==8.1.9 ipykernel==6.29.5
python -m ipykernel install --user --name RFI --display-name "Python (RFI)"
```

在 VS Code 中打开本 notebook 后，右上角内核选择 **Python (RFI)**，然后 Run All。

## 1. 系统模型
### 1.1 信号接收
SMOS任务的MIRAS仪器由三个连接到中央枢纽的可展开臂组成。对于 SMOS，中心轮毂直径为 1.3 m，三个臂展开后整个仪器的直径约为 8 m。臂均匀分布，角度间隔为 120°。每个臂由三个部分组成，每个部分包含六个 L 波段辐射计。每个臂中的 18 个辐射计与中央集线器中的另外 4 个辐射计相补充，总共 66 个辐射计，其中 12 个在集线器中，54 个在臂中。由于其设计，这些辐射计被称为轻量级、经济高效的前端 (LICEF)（每个 LICEF 天线单元是一个双极化贴片天线）。此外，中央枢纽还放置了三个噪声注入辐射计 (NIR)。包含 NIR 是为了完成校准概念：NIR 以噪声注入的方式测量天线温度的绝对值（即零基线可见度，对应场景的平均亮温），作为整个系统幅度定标的参考。每个 NIR 由一个双极化天线和两个 LICEF 接收机组成，两个接收机分别对应 **H 极化和 V 极化**（噪声注入是每个通道自身的测量方式，而不是单独占用一个通道）。因此，MIRAS 总共包含 69 个天线（用于 66 个 LICEF 和 3 个 NIR）以及 72 个接收器（66 个 LICEF 加上 6 个用于 NIR）。这也解释了为什么 l1a阵列数据的维度是 2556 x 2（72 个接收器两两相关，72×71/2 = 2556 个复相关值，实部和虚部各一列），NIR数据是 12 x 1。在单极化处理时，每个 NIR 只保留对应极化的那一路接收机，72 个接收机去掉 3 个，就得到 69×69 的可见度矩阵（见 `src/pre_data_process.py` 中的 `convert_visib_full`）。

<img src="/images/blog/smos/fig1.png" alt="图一：SMOS MIRAS仪器示意图" width="420" />

干涉仪测量的不是电场强度，而是两两对天线信号的相关性，这里引入基线的概念：基线是指两个天线之间的距离向量。具体而言，对于二维基线 $(u, v)$ 定义为：$$u_{ij} = \frac{x_i - x_j}{\lambda}, \quad v_{ij} = \frac{y_i - y_j}{\lambda}$$

这里的分母起到的是归一化的作用。

Y型阵列的等效干涉孔径（基线图）应该为：

<img src="/images/blog/smos/fig2.png" alt="图二：SMOS MIRAS仪器的基线图（u,v平面采样点分布）" width="420" />

这里提出一个问题：为什么两个天线接收到的信号做时间平均的相关，得到的信号的物理意义是什么？
这里进行一个数学模型建立与物理意义证明：（相关如何推导得到频域特征）
设地面上有一个**扩展**的非相干辐射源，用亮温分布$T_B(\theta)$表示，从平面波的角度分析天线对的接收信号：

天线 $i$ 位于原点，天线 $j$ 位于 $\vec{b}$（基线向量，$|\vec{b}| = d$），则天线 $j$ 收到的信号相比 $i$ 多走了路程：$$\Delta r = \vec{b} \cdot \hat{n}(\theta) = d \sin \theta$$ （为了数学上的便利，$j$ 也在 $x$ 轴上）

对应几何时延：$$\tau_g = \frac{d \sin \theta}{c} = \frac{d \sin \theta}{\lambda f_0}$$

由于地面是非相干扩展源，把它分解成无穷多个独立的点辐射源，我们可以把每个方向 $\theta$ 的辐射建模为一个平稳随机过程 $s(\theta, t)$，由于非相干性，得到：

$$\langle s(\theta, t) \cdot s^*(\theta', t) \rangle = T_B(\theta) \cdot \delta(\theta - \theta')$$

注意，这里的$T_B(\theta)$表示的亮温实际上就是每个方向$\theta$的功率谱密度。

两个天线接收的信号分别是所有方向辐射的叠加：

$$V_i(t) = \int s(\theta, t) \, d\theta$$
$$V_j(t) = \int s(\theta, t - \tau_g) \, d\theta = \int s\left(\theta, t - \frac{d \sin \theta}{c}\right) d\theta$$

定义，两个天线接收信息的互相关函数：

$$\tilde{V}_{ij} = \langle V_i(t) \cdot V_j^*(t) \rangle$$

代入：

$$\tilde{V}_{ij} = \left\langle \int s(\theta, t) \, d\theta \cdot \int s^*(\theta', t - \tau_g(\theta')) \, d\theta' \right\rangle$$

由期望的线性性，交换期望与积分：
$$\tilde{V}_{ij} = \iint \langle s(\theta, t) \cdot s^*(\theta', t - \tau_g(\theta')) \rangle \, d\theta \, d\theta'$$

非相干性 + 平稳性下的互相关：
$$\langle s(\theta, t) \cdot s^*(\theta', t - \tau) \rangle = T_B(\theta) \cdot \delta(\theta - \theta') \cdot R(\tau)$$

这里的信号传递是一维的，扩展到二维球面：
$$\langle s(\mathbf{\hat{n}}, t) \cdot s^*(\mathbf{\hat{n}}', t - \tau) \rangle = T_B(\mathbf{\hat{n}}) \cdot \delta(\mathbf{\hat{n}} - \mathbf{\hat{n}}') \cdot R(\tau)$$

$\mathbf{\hat{n}}$： 这是一个矢量，通常用球面坐标表示为 $(\theta, \phi)$

1. 维纳-辛钦定理的应用与自相关函数推导

   维纳-辛钦定理：对于宽平稳随机过程（WSS），
   其自相关函数 $R(\tau)$ 与功率谱密度（PSD） $S(f)$ 构成傅里叶变换对：
   $$S(f) = \int_{-\infty}^{\infty} R(\tau) e^{-i 2 \pi f \tau} \, d\tau \rightleftharpoons R(\tau) = \int_{-\infty}^{\infty} S(f) e^{i 2 \pi f \tau} \, df$$
   在 SMOS 系统的 L 波段接收机中，信号通过一个中心频率为 $f_0 = 1.4135 \text{ GHz}$，带宽为 $B = 19 \text{ MHz}$ 的带通滤波器。
   假设带内功率谱近似平坦（白噪声假设），则滤波后的功率谱可表示为：
   $$S_{\text{filtered}}(f) = S_0 \cdot \text{rect}\left( \frac{|f| - f_0}{B} \right)$$
   考虑到解析信号（Complex Analytic Signal）表示，我们仅考虑正频率部分，滤波后的复自相关函数为：
   $$R(\tau) = \int_{f_0 - B/2}^{f_0 + B/2} S_0 \cdot e^{i 2 \pi f \tau} \, df$$
   令 $f = f_0 + \nu$，则 $d\nu = df$，积分区间变为 $[-B/2, B/2]$：
   $$R(\tau) = S_0 \int_{-B/2}^{B/2} e^{i 2 \pi (f_0 + \nu) \tau} \, d\nu = S_0 e^{i 2 \pi f_0 \tau} \int_{-B/2}^{B/2} e^{i 2 \pi \nu \tau} \, d\nu$$
   利用 $\text{sinc}$ 函数定义 $\text{sinc}(x) = \frac{\sin(\pi x)}{\pi x}$，
   积分结果为：
   $$R(\tau) = S_0 B \cdot \text{sinc}(B \tau) \cdot e^{i 2 \pi f_0 \tau}$$
   该结果包含两个关键因子：包络项（慢变）： $r(\tau) = \text{sinc}(B \tau)$，即归一化的边缘清洗函数（Fringe Washing Function）。相位项（快变）： $e^{i 2 \pi f_0 \tau}$，由中心频率决定的干涉条纹相位。
2. 边缘清洗效应（Fringe Washing Effect）分析

    对于 SMOS 系统：相干时间（第一零点）： $\tau_{null} = \frac{1}{B} \approx 52.6 \text{ ns}$。
    最大基线为两个臂端天线之间的距离：$\sqrt{3} \times 21 \times 0.875\lambda \approx 31.83\lambda$，其中 $\lambda = c/f_0 \approx 0.212 \text{ m}$，所以 $d_{\max} \approx 6.75 \text{ m}$。
    最大几何时延（源位于地平线方向，$|\xi| = 1$）： $\tau_{g, \max} = \frac{d_{\max}}{c} \approx 22.5 \text{ ns}$。
    此时 $B\tau_{g,\max} \approx 0.43$，$\text{sinc}(0.43) \approx 0.72$。
    结论：在整个可见半球上不能直接将 $\text{sinc}(B \tau)$ 近似为 1。 这意味着观测到的可见度函数（Visibility）会随基线长度和源的角度发生幅度衰减。
    但是最终只看AF-FOV区域的话（AF-FOV 内 $|\mathbf{r}| = \sqrt{\xi^2+\eta^2} \le 0.38$），几何时延为 $\tau_g = \frac{u\xi + v\eta}{f_0}$。对所有基线和 AF-FOV 内所有像素取最大值，$|u\xi + v\eta|_{\max} \approx 10.58\lambda$，对应：$$\tau_g = \frac{10.58}{1.4135 \times 10^9} \approx \mathbf{7.49 \text{ ns}}$$
    衰减因子 $\text{sinc}(B\tau_g)$：带宽 $B = 19 \text{ MHz}$：$$\text{sinc}(19 \times 10^6 \times 7.49 \times 10^{-9}) = \text{sinc}(0.142) \approx \mathbf{0.967}$$

    所以总的而言AFFOV确实存在边缘衰减，但衰减程度较小（最多约3%）

3. 可见度函数（Visibility Function）的完整表达式

    在干涉测量中，基线对 $(i, j)$ 观测到的可见度 $\tilde{V}_{ij}$ 是互相关函数的空间积分。
    定义方向余弦 $(\xi, \eta)$，其中 $\xi = \sin \theta \cos \phi, \eta = \sin \theta \sin \phi$，注意：单位圆上已知$\xi$和$\eta$,则$\theta$已知
    
    几何时延可表示为：$$\tau_g = \frac{u\xi + v\eta}{f_0}$$其中 $(u, v)$ 是以波长为单位的基线坐标。
    将 $R(\tau)$ 代入基线响应积分，得到：(球面积分)
    $$\tilde{V}(u, v) = \iint_{\xi^2+\eta^2 \leq 1} \frac{T_B(\xi, \eta)}{\sqrt{1-\xi^2-\eta^2}} \cdot \underbrace{\text{sinc}(B \tau_g)}_{\text{Fringe Washing}} \cdot e^{-i 2 \pi (u\xi + v\eta)} \, d\xi d\eta$$
    如果定义有效亮度温度（Effective Brightness Temperature）：
    $$T_B^{\text{eff}}(\xi, \eta; u, v) = T_B(\xi, \eta) \cdot \text{sinc}\left( B \frac{u\xi + v\eta}{f_0} \right)$$
    则可见度函数可以写为类傅里叶变换的形式：$$\tilde{V}(u, v) = \mathcal{F} \left\{ \frac{T_B^{\text{eff}}(\xi, \eta; u, v)}{\sqrt{1-\xi^2-\eta^2}} \right\}$$

    **补充：完整的可见度方程（Corbella 方程）**

    上面的推导假设了理想的全向天线和理想的矩形滤波器。实际 SMOS 使用的可见度方程为：
    $$V_{ij}(u, v) = \frac{1}{\sqrt{\Omega_i \Omega_j}} \iint_{\xi^2+\eta^2 \leq 1} \frac{T_B(\xi, \eta) - T_{rec}}{\sqrt{1-\xi^2-\eta^2}} \, F_{n,i}(\xi, \eta) F_{n,j}^*(\xi, \eta) \, \tilde{r}_{ij}\left(-\frac{u\xi + v\eta}{f_0}\right) e^{-i 2 \pi (u\xi + v\eta)} \, d\xi d\eta$$
    其中 $F_{n,i}$ 是天线 $i$ 的归一化电压方向图，$\Omega_i$ 是其等效立体角，$\tilde{r}_{ij}$ 是实际的条纹清洗函数（理想矩形滤波器时退化为 sinc），$T_{rec}$ 是接收机的物理温度（Corbella 项）。令 $F_{n,i}F_{n,j}^* = 1$、$T_{rec} = 0$ 就回到上面的简化形式。
    $-T_{rec}$ 项和各天线方向图的差异会产生一个与观测场景无关的"平坦目标响应"，SMOS 处理链用人工场景（artificial scene）/平坦目标变换来处理它，这与第 2 节中 L1B "传感器感应场景与人工场景的差值" 的描述相对应。

所以l1a直接进行傅立叶得到的T_B一定是存在误差的不准确模型（不只是边缘衰减），SMOS系统中Visibility到亮温（l1a到l1b）的转换会用系统响应矩阵补偿，从而减小误差。

而且上述计算的坐标系中心是天线阵列的中心，而不是地面场景的中心，所以还需要进行坐标变换（l1b->l1c），大致需要经过姿态旋转，射线与椭球交点，经纬度映射等步骤，才能得到最终的亮温分布。（笛卡尔到地理坐标）

**此处的傅立叶变换**：

是否思考AF-FOV是如何来的，为什么傅立叶变换是多个相同圆的叠加以及如何理解这里的信号系统？

由于三臂等间距排列（120°对称），所有基线对形成的(u,v)采样点天然具有六重旋转对称性，排列成六边形格点（如图二）

观察，发现基线阵列由六个菱形小块组成。

在开始推导之前，需要建立正确的直觉，这里的推导可能会比较繁琐甚至累赘，不过回顾一下本科的内容还是挺有意思的：

首先分清楚，离散傅立叶和连续傅立叶的区别，在SMOS系统显然我们得到的是离散可见度函数（u,v平面上的采样点），可以想象成离散的基线网络是一块有限大的白布，而白布上有许许多多的针头。采样点位于由基向量 $\mathbf{u}_1 = (d, 0)^T$、$\mathbf{u}_2 = (d/2, d\sqrt{3}/2)^T$ 张成的六边形格点上，记 $\mathbf{k} = (u, v)^T$，真实干涉仪的采样函数 $H_{\text{samp}}(u,v)$ 应该写成：
$$H_{\text{samp}}(\mathbf{k}) = S(\mathbf{k}) \cdot W(\mathbf{k}) = \left[ \sum_{m=-\infty}^{\infty} \sum_{n=-\infty}^{\infty} \delta(\mathbf{k} - m\mathbf{u}_1 - n\mathbf{u}_2) \right] \cdot W(\mathbf{k})$$
其中 $W$ 是整个星形基线覆盖区域的窗函数。

现在我们对真实的采样函数做逆傅里叶变换。根据卷积定理，频域的相乘等于空域的卷积：$$\mathcal{F}^{-1}\{H_{\text{samp}}\} = \mathcal{F}^{-1}\{S\} * \mathcal{F}^{-1}\{W\}$$

$\mathcal{F}^{-1}\{S\}$（周期性）：格点梳状函数的逆傅里叶变换依然是一个格点梳状函数，它的格点由倒易基向量张成（见后文的坐标轴基向量变换）。

$\mathcal{F}^{-1}\{W\}$（非周期性）：即 so called 点扩散函数（PSF），它是**整个星形采样窗** $W$ 的逆傅里叶变换，具有主瓣和旁瓣结构。（单个菱形小块的逆变换是一个剪切后的二维 sinc 函数，六个菱形叠加后主瓣才近似各向同性，见图五。）

因此重建出的亮温图 = 真实亮温与 PSF 卷积后，再以倒易格点为周期复制；相邻复制体相互重叠的区域就是混叠区。

**此处的混叠**
现在理解了周期性，AF-FOV的区域范围是如何来的，天线间距是0.875 $\lambda$，还记得大二学的奈奎斯特采样定理，两倍采样才没有频率混叠（两倍是单维系统，矩形格点对应 $d \le \lambda/2$；SMOS系统有所不同，本质上做了一个坐标轴基向量变化，我们后面会细致讨论）。对六边形格点，混叠复制体的中心距为 $\frac{2}{\sqrt{3}d}$，要求整个单位圆（可见半球）不与复制体重叠，即 $\frac{2}{\sqrt{3}d} \ge 2$，得到 $d \le \frac{1}{\sqrt{3}}\lambda \approx 0.577\lambda$。通过下面的交互界面你也会发现，当天线间距约为 $0.577\lambda$ 时，混叠消失，而小于 $0.577\lambda$ 时，进入过采样阶段。

<smos-demo name="spacing" caption="图三：天线间距对混叠的影响">
</smos-demo>

这里补充一个点，为什么天线间距是0.875$\lambda$，而不是无混叠所要求的 $0.577\lambda$？

注意六边形格点只是把无混叠的阈值从矩形格点的 $0.5\lambda$ 放宽到 $0.577\lambda$，并不能解释 $0.875\lambda$。真正的原因是工程上的权衡：

第一，空间分辨率与视场的权衡。接收机数量（对应质量、功耗和相关器规模）是固定的，在天线数一定时，间距越大，臂越长，最大基线越长，空间分辨率越高；代价是接受混叠，只使用 AF-FOV（以及扩展 AF-FOV）作为有效视场，它仍能提供约 1000 km 量级的观测幅宽。

第二，天线单元的物理尺寸与互耦。每个 LICEF 是带天线罩的双极化贴片天线，本身有一定尺寸；天线靠得太近还会加剧单元之间的互耦，影响方向图和定标。因此间距无法做到 $0.577\lambda$ 甚至 $0.5\lambda$。

**坐标轴基向量变换**

直接上可视化，再讲原理，inspired by my freshman year linear algebra course.

<smos-demo name="basis" caption="图四：坐标轴基向量变换示意图">
</smos-demo>

观察图二，基线由六个菱形小块组成，由矩形到菱形，本质就是一个坐标轴旋转，下面给出数学上的推导和直觉：

首先在一维傅立叶中，如果我们在频域 $u$ 上对信号施加一个拉伸因子 $a$：
$$\mathcal{F}^{-1} \{ V(a \cdot u) \} = \frac{1}{|a|} T\left(\frac{\xi}{a}\right)$$

二维傅立叶中我们在频域（UV域）对坐标系施加一个线性变换矩阵 $A$，现在我们用向量的形式写出二维傅立叶变换：
设频域（UV域）的坐标向量为 $\mathbf{k} = \begin{pmatrix} u \\ v \end{pmatrix}$，空域（$\xi-\eta$域）的坐标向量为 $\mathbf{r} = \begin{pmatrix} \xi \\ \eta \end{pmatrix}$。

可见度函数 $V(\mathbf{k})$ 逆变换到空域亮温图 $T(\mathbf{r})$ 的公式为：$$T(\mathbf{r}) = \iint V(\mathbf{k}) \cdot e^{i 2\pi (\mathbf{k} \cdot \mathbf{r})} \, d\mathbf{k}$$

可写为：
$$T(\mathbf{r}) = \iint V(\mathbf{k}) \cdot e^{i 2\pi (\mathbf{k}^T \mathbf{r})} \, d\mathbf{k}$$
现在，我们对频域的坐标系施加一个线性变换矩阵 $A$
$$V_{new}(\mathbf{k}) = V(A\mathbf{k})$$
代入 IFFT 公式：
$$T_{new}(\mathbf{r}) = \iint V(A\mathbf{k}) \cdot e^{i 2\pi (\mathbf{k}^T \mathbf{r})} \, d\mathbf{k}$$
令新的积分变量 $\mathbf{q} = A\mathbf{k}$，其中 $A$ 是一个可逆矩阵，得到 $\mathbf{k} = A^{-1}\mathbf{q}$
二维积分面积微元 $d\mathbf{q}$ 与 $d\mathbf{k}$ 的关系是 $d\mathbf{q} = |\det(A)| d\mathbf{k}$。
所以，$d\mathbf{k} = \frac{1}{|\det(A)|} d\mathbf{q}$。
代入傅立叶积分公式：
$$T_{new}(\mathbf{r}) = \iint V(\mathbf{q}) \cdot e^{i 2\pi \left( (A^{-1}\mathbf{q})^T \mathbf{r} \right)} \frac{1}{|\det(A)|} \, d\mathbf{q}$$
已知
$$(A^{-1}\mathbf{q})^T = \mathbf{q}^T (A^{-1})^T$$
则
$$(A^{-1}\mathbf{q})^T \mathbf{r} = \mathbf{q}^T (A^{-1})^T \mathbf{r} = \mathbf{q}^T \left( (A^{-1})^T \mathbf{r} \right)$$
再次代入积分公式：
$$T_{new}(\mathbf{r}) = \frac{1}{|\det(A)|} \iint V(\mathbf{q}) \cdot e^{i 2\pi \left( \mathbf{q}^T \left[ (A^{-1})^T \mathbf{r} \right] \right)} \, d\mathbf{q}$$

现在当我定义一个空域的新坐标向量 $\mathbf{r}' = (A^{-1})^T \mathbf{r}$，则有：
$$T_{new}(\mathbf{r}) = \frac{1}{|\det(A)|} \iint V(\mathbf{q}) \cdot e^{i 2\pi (\mathbf{q}^T \mathbf{r}')} \, d\mathbf{q}$$

因此，最终结论得出：$$T_{new}(\mathbf{r}) = \frac{1}{|\det(A)|} \cdot T\left( (A^{-1})^T \mathbf{r} \right)$$


那么再看图四，目标基向量是：$\mathbf{u}'_1 = (d, 0)^T$，$\mathbf{u}'_2 = (d\cos 60^\circ, d\sin 60^\circ)^T = (d/2, d\sqrt{3}/2)^T$。
我们需要一个矩阵 $A$，使得 $A \cdot U_{\text{sq}} = U_{\text{rhombus}}$：
$$A \begin{pmatrix} d & 0 \\ 0 & d \end{pmatrix} = \begin{pmatrix} d & d/2 \\ 0 & d\sqrt{3}/2 \end{pmatrix}$$
解出频域的变换矩阵 $A$：
$$A = \begin{pmatrix} 1 & 1/2 \\ 0 & \sqrt{3}/2 \end{pmatrix}$$
接着求逆 $A^{-1}$（行列式为 $\sqrt{3}/2$）：
$$A^{-1} = \frac{2}{\sqrt{3}} \begin{pmatrix} \sqrt{3}/2 & -1/2 \\ 0 & 1 \end{pmatrix} = \begin{pmatrix} 1 & -1/\sqrt{3} \\ 0 & 2/\sqrt{3} \end{pmatrix}$$
求转置 $(A^{-1})^T$：
$$B = \begin{pmatrix} 1 & 0 \\ -1/\sqrt{3} & 2/\sqrt{3} \end{pmatrix}$$

将矩阵 $B$ 作用于初始的空域正方形基底 $X_{\text{sq}}$：
$$X_{\text{final}} = B \cdot X_{\text{sq}} = \begin{pmatrix} 1 & 0 \\ -1/\sqrt{3} & 2/\sqrt{3} \end{pmatrix} \begin{pmatrix} 1/d & 0 \\ 0 & 1/d \end{pmatrix} = \begin{pmatrix} 1/d & 0 \\ -\frac{1}{\sqrt{3}d} & \frac{2}{\sqrt{3}d} \end{pmatrix}$$

提取出列向量，这就是空域新的倒易基向量：$\boldsymbol{\xi}_1 = \left( \frac{1}{d}, -\frac{1}{\sqrt{3}d} \right)$ —— 向量长度为 $\frac{2}{\sqrt{3}d}$，角度为 $-30^\circ$。$\boldsymbol{\xi}_2 = \left( 0, \frac{2}{\sqrt{3}d} \right)$ —— 向量长度为 $\frac{2}{\sqrt{3}d}$，角度为 $90^\circ$

在最初的正方形网格中，中心点只有 4 个最近邻。
经过伴随矩阵 $B$ 的剪切拉伸后，原本处于对角线上的次近邻点被拉近了，而原本的最近邻点被推远了。当变换达到完美的 $60^\circ$ 菱形状态时，，中心点周围刚好有 6 个点达到了完全相等的距离（$\frac{2}{\sqrt{3}d}$），形成了一个完美的六边形格点。

好美丽。。。

**直觉补充**
单个菱形和多个菱形的区别

观察图四，单个菱形的 IFFT 其实就已经对应我们论文中看到的空域图了，但是具有方向局限性，而系统基线由六个菱形组成，增大了孔径面积，提升的有两个指标：
空间分辨率的各向同性（Isotropy of Resolution）和辐射灵敏度（Radiometric Sensitivity，即信噪比）

图像的清晰度取决于综合波束（点扩散函数 PSF），它是 UV 域采样窗函数 $W(u,v)$ 的逆二维傅里叶变换

$$\text{PSF}(\xi, \eta) = \iint W(u,v) \cdot e^{i 2\pi (u\xi + v\eta)} \, du dv$$

![图五：部分基线对的 PSF 与完整基线网络的 PSF 对比](/images/blog/smos/fig5.png)

## 2. 数据处理（l1a->l1b->l1c）

数据处理是我们未来整理数据集的基础，一定要理清

官网介绍：
1A级（L1A）产品：
可应请求，向SMOS Cal/Val社区成员开放。
该产品包含接收器间所有校准后的能见度（即传感器产生的干涉测量，包括冗余能见度），每积分时间为1.2秒（快照）：
合并成极点到极点产品文件（50分钟感测时间），
最大容量约为每半轨道215MB（每天29个半轨道）。

1B级（L1B）产品
包含对L1A数据应用图像重建算法的结果。因此，L1B重建图像仅为传感器感应场景与人工场景的差值。亮度温度图像可在大气顶部的天线偏振参考系中的傅里叶分量中获得。图像是根据积分时间1.2秒（快照）进行的合成。还包括移除了外来源（银河、直射太阳、月球）。快照整合与L1A相同，最大半轨道产积约为115MB。
注：ESA提供人工场景库（ASL），以便任何希望从L1B产品开始并推导出感应场景的用户添加人工场景。

1C级（L1C）产品
包含天线框架内多角亮度温度（X-pol、Y-pol、T3和T4），位于大气顶端，地理定位于等面积网格系统中（ISEA 4H9 - 二十面体斯奈德等面积投影）。

为什么不用常见的经纬度网格？因为传统的经纬度网格在赤道面积大，在极点面积趋近于零。SMOS 使用的二十面体斯奈德等面积投影（ISEA），保证了全球每一个像素的物理面积都是相等的（约 15 公里跨度）。这些像素绝大多数是六边形，另有 12 个位于二十面体顶点处的五边形。

主要特征
像素合并成极到极乘积文件（50分钟的感测时间），
每半轨道最大容量约为350MB（每天29个半轨道），
空间分辨率在30-50公里之间。
补充信息：
对于每个L1C积，还对应一个包含亮度温度的浏览积，其入射角为42.5°，
有两种L1C产品：用于土壤水分回收的陆地和用于海面盐度回收的海洋产品。

## Appendix
### References
[1] Y. H. Kerr et al., “The SMOS mission: New tool for monitoring key elements ofthe global water cycle,” Proc. IEEE, vol. 98, no. 5, pp. 666–687, May 2010.
[2] K. D. McMullan et al., "SMOS: The Payload," in IEEE Transactions on Geoscience and Remote Sensing, vol. 46, no. 3, pp. 594-605, March 2008.
