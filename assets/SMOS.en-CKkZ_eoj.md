---
title_zh: SMOS系统模型与基础知识笔记
title_en: SMOS System Model and Fundamentals
date: 2026-11-26
raw_math: true
---

# SMOS System Model and Fundamentals
These notes aim to document the system model and fundamentals of SMOS as completely as possible.

> UCSB ECE, Yuankai Luo
>
> May 2025
>
> Santa Barbara, CA, USA
>
> A Signal Processing Perspective
>
> Personal views; errors are possible
>
> These notes are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), © 2026 Yuankai Luo. SMOS data © ESA.

## 0. Environment

These notes are adapted from [`SMOS_en.ipynb`](https://github.com/lyklbw/SMOS_Pipeline/blob/main/SMOS_en.ipynb) in the open-source repository [SMOS_Pipeline](https://github.com/lyklbw/SMOS_Pipeline). On this page, Figures 3 and 4 have been rewritten as interactive figures that run directly in the browser, with no setup required. To run the original notebook locally, the following environment has been verified to work:

| Package | Version | Purpose |
|---|---|---|
| Python | 3.11.13 | conda environment `RFI` |
| numpy | 2.0.1 | numerical computing |
| matplotlib | 3.10.6 | plotting |
| scipy | 1.16.2 | `scipy.spatial.Voronoi` (Figure 4) |
| ipywidgets | 8.1.9 | interactive sliders (Figures 3 and 4) |
| ipykernel | 6.29.5 | Jupyter kernel |

Setting up the environment from scratch:

```bash
conda create -n RFI python=3.11
conda activate RFI
pip install numpy==2.0.1 matplotlib==3.10.6 scipy==1.16.2 ipywidgets==8.1.9 ipykernel==6.29.5
python -m ipykernel install --user --name RFI --display-name "Python (RFI)"
```

After opening this notebook in VS Code, select the **Python (RFI)** kernel in the upper-right corner, then Run All.

## 1. System Model
### 1.1 Signal Reception
The MIRAS instrument of the SMOS mission consists of three deployable arms connected to a central hub. For SMOS, the hub is 1.3 m in diameter, and with the three arms deployed the whole instrument is about 8 m across. The arms are evenly spaced, 120° apart. Each arm consists of three segments, and each segment carries six L-band radiometers. The 18 radiometers on each arm are complemented by another 4 radiometers in the central hub, giving 66 radiometers in total: 12 in the hub and 54 on the arms. Because of their design, these radiometers are called Lightweight Cost-Effective Front-ends (LICEF) (each LICEF antenna element is a dual-polarized patch antenna). In addition, three Noise Injection Radiometers (NIR) are placed in the central hub. The NIRs are included to complete the calibration concept: an NIR measures the absolute antenna temperature by noise injection (i.e., the zero-baseline visibility, which corresponds to the average brightness temperature of the scene) and serves as the reference for the amplitude calibration of the whole system. Each NIR consists of one dual-polarized antenna and two LICEF receivers, one for **H polarization** and one for **V polarization** (noise injection is how each channel performs its measurement; it does not occupy a separate channel). MIRAS therefore contains 69 antennas in total (66 LICEFs and 3 NIRs) and 72 receivers (66 LICEFs plus 6 for the NIRs). This also explains why the L1A array data has dimension 2556 x 2 (the 72 receivers are correlated pairwise, giving 72×71/2 = 2556 complex correlations, with one column each for the real and imaginary parts), and why the NIR data is 12 x 1. In single-polarization processing, each NIR keeps only the receiver of the corresponding polarization, so 3 of the 72 receivers are removed and a 69×69 visibility matrix is obtained (see `convert_visib_full` in `src/pre_data_process.py`).

<img src="/images/blog/smos/fig1.png" alt="Figure 1: Schematic of the SMOS MIRAS instrument" width="420" />

An interferometer does not measure the electric field strength. It measures the correlation between the signals of each pair of antennas. This introduces the concept of a baseline: a baseline is the displacement vector between two antennas. Specifically, the 2-D baseline $(u, v)$ is defined as: $$u_{ij} = \frac{x_i - x_j}{\lambda}, \quad v_{ij} = \frac{y_i - y_j}{\lambda}$$

The denominator here acts as a normalization.

The equivalent interferometric aperture (baseline map) of the Y-shaped array is:

<img src="/images/blog/smos/fig2.png" alt="Figure 2: Baseline map of the SMOS MIRAS instrument (distribution of sampling points on the (u,v) plane)" width="420" />

A question: when the signals received by two antennas are correlated with time averaging, what is the physical meaning of the result?
Here we build a mathematical model and prove its physical meaning (how the correlation leads to frequency-domain features):
Suppose there is an **extended** incoherent radiation source on the ground, described by the brightness temperature distribution $T_B(\theta)$. Analyze the signals received by an antenna pair from a plane-wave point of view:

Antenna $i$ is at the origin and antenna $j$ is at $\vec{b}$ (the baseline vector, $|\vec{b}| = d$). The signal received by antenna $j$ travels an extra path compared with antenna $i$: $$\Delta r = \vec{b} \cdot \hat{n}(\theta) = d \sin \theta$$ (for mathematical convenience, $j$ is also on the $x$ axis)

The corresponding geometric delay is: $$\tau_g = \frac{d \sin \theta}{c} = \frac{d \sin \theta}{\lambda f_0}$$

Since the ground is an incoherent extended source, we decompose it into infinitely many independent point sources and model the radiation from each direction $\theta$ as a stationary random process $s(\theta, t)$. Because of incoherence:

$$\langle s(\theta, t) \cdot s^*(\theta', t) \rangle = T_B(\theta) \cdot \delta(\theta - \theta')$$

Note that the brightness temperature $T_B(\theta)$ here is in fact the power spectral density of each direction $\theta$.

The signal received by each antenna is the superposition of radiation from all directions:

$$V_i(t) = \int s(\theta, t) \, d\theta$$
$$V_j(t) = \int s(\theta, t - \tau_g) \, d\theta = \int s\left(\theta, t - \frac{d \sin \theta}{c}\right) d\theta$$

Define the cross-correlation of the signals received by the two antennas:

$$\tilde{V}_{ij} = \langle V_i(t) \cdot V_j^*(t) \rangle$$

Substituting:

$$\tilde{V}_{ij} = \left\langle \int s(\theta, t) \, d\theta \cdot \int s^*(\theta', t - \tau_g(\theta')) \, d\theta' \right\rangle$$

By linearity of expectation, swap the expectation and the integrals:
$$\tilde{V}_{ij} = \iint \langle s(\theta, t) \cdot s^*(\theta', t - \tau_g(\theta')) \rangle \, d\theta \, d\theta'$$

Cross-correlation under incoherence + stationarity:
$$\langle s(\theta, t) \cdot s^*(\theta', t - \tau) \rangle = T_B(\theta) \cdot \delta(\theta - \theta') \cdot R(\tau)$$

The propagation here is one-dimensional; extending it to the 2-D sphere:
$$\langle s(\mathbf{\hat{n}}, t) \cdot s^*(\mathbf{\hat{n}}', t - \tau) \rangle = T_B(\mathbf{\hat{n}}) \cdot \delta(\mathbf{\hat{n}} - \mathbf{\hat{n}}') \cdot R(\tau)$$

$\mathbf{\hat{n}}$: a vector, usually expressed in spherical coordinates as $(\theta, \phi)$

1. Applying the Wiener–Khinchin theorem and deriving the autocorrelation function

   Wiener–Khinchin theorem: for a wide-sense stationary (WSS) random process,
   the autocorrelation function $R(\tau)$ and the power spectral density (PSD) $S(f)$ form a Fourier transform pair:
   $$S(f) = \int_{-\infty}^{\infty} R(\tau) e^{-i 2 \pi f \tau} \, d\tau \rightleftharpoons R(\tau) = \int_{-\infty}^{\infty} S(f) e^{i 2 \pi f \tau} \, df$$
   In the L-band receivers of SMOS, the signal passes through a band-pass filter with center frequency $f_0 = 1.4135 \text{ GHz}$ and bandwidth $B = 19 \text{ MHz}$.
   Assuming the in-band power spectrum is approximately flat (white-noise assumption), the filtered power spectrum is:
   $$S_{\text{filtered}}(f) = S_0 \cdot \text{rect}\left( \frac{|f| - f_0}{B} \right)$$
   Using the complex analytic signal representation, we keep only the positive frequencies, and the filtered complex autocorrelation function is:
   $$R(\tau) = \int_{f_0 - B/2}^{f_0 + B/2} S_0 \cdot e^{i 2 \pi f \tau} \, df$$
   Let $f = f_0 + \nu$, so $d\nu = df$ and the integration interval becomes $[-B/2, B/2]$:
   $$R(\tau) = S_0 \int_{-B/2}^{B/2} e^{i 2 \pi (f_0 + \nu) \tau} \, d\nu = S_0 e^{i 2 \pi f_0 \tau} \int_{-B/2}^{B/2} e^{i 2 \pi \nu \tau} \, d\nu$$
   Using the definition $\text{sinc}(x) = \frac{\sin(\pi x)}{\pi x}$,
   the result is:
   $$R(\tau) = S_0 B \cdot \text{sinc}(B \tau) \cdot e^{i 2 \pi f_0 \tau}$$
   The result contains two key factors. The envelope term (slowly varying), $r(\tau) = \text{sinc}(B \tau)$, is the normalized Fringe Washing Function. The phase term (rapidly varying), $e^{i 2 \pi f_0 \tau}$, is the interference fringe phase determined by the center frequency.
2. Analysis of the fringe washing effect

    For SMOS: coherence time (first null): $\tau_{null} = \frac{1}{B} \approx 52.6 \text{ ns}$.
    The maximum baseline is the distance between the antennas at the tips of two arms: $\sqrt{3} \times 21 \times 0.875\lambda \approx 31.83\lambda$, where $\lambda = c/f_0 \approx 0.212 \text{ m}$, so $d_{\max} \approx 6.75 \text{ m}$.
    Maximum geometric delay (source at the horizon, $|\xi| = 1$): $\tau_{g, \max} = \frac{d_{\max}}{c} \approx 22.5 \text{ ns}$.
    Then $B\tau_{g,\max} \approx 0.43$ and $\text{sinc}(0.43) \approx 0.72$.
    Conclusion: over the whole visible hemisphere, $\text{sinc}(B \tau)$ cannot simply be approximated by 1. This means the observed visibility is attenuated depending on the baseline length and the direction of the source.
    If we only look at the AF-FOV, however (inside the AF-FOV, $|\mathbf{r}| = \sqrt{\xi^2+\eta^2} \le 0.38$), the geometric delay is $\tau_g = \frac{u\xi + v\eta}{f_0}$. Taking the maximum over all baselines and all pixels in the AF-FOV gives $|u\xi + v\eta|_{\max} \approx 10.58\lambda$, which corresponds to: $$\tau_g = \frac{10.58}{1.4135 \times 10^9} \approx \mathbf{7.49 \text{ ns}}$$
    The attenuation factor $\text{sinc}(B\tau_g)$, with bandwidth $B = 19 \text{ MHz}$: $$\text{sinc}(19 \times 10^6 \times 7.49 \times 10^{-9}) = \text{sinc}(0.142) \approx \mathbf{0.967}$$

    Overall, the AF-FOV does suffer from edge attenuation, but it is small (at most about 3%).

3. The complete expression of the visibility function

    In interferometry, the visibility $\tilde{V}_{ij}$ observed by baseline $(i, j)$ is the spatial integral of the cross-correlation function.
    Define the director cosines $(\xi, \eta)$, where $\xi = \sin \theta \cos \phi, \eta = \sin \theta \sin \phi$. Note: on the unit circle, once $\xi$ and $\eta$ are known, $\theta$ is known.

    The geometric delay can be written as: $$\tau_g = \frac{u\xi + v\eta}{f_0}$$ where $(u, v)$ are the baseline coordinates in wavelengths.
    Substituting $R(\tau)$ into the baseline response integral gives (an integral over the sphere):
    $$\tilde{V}(u, v) = \iint_{\xi^2+\eta^2 \leq 1} \frac{T_B(\xi, \eta)}{\sqrt{1-\xi^2-\eta^2}} \cdot \underbrace{\text{sinc}(B \tau_g)}_{\text{Fringe Washing}} \cdot e^{-i 2 \pi (u\xi + v\eta)} \, d\xi d\eta$$
    If we define the effective brightness temperature:
    $$T_B^{\text{eff}}(\xi, \eta; u, v) = T_B(\xi, \eta) \cdot \text{sinc}\left( B \frac{u\xi + v\eta}{f_0} \right)$$
    then the visibility function can be written in a Fourier-like form: $$\tilde{V}(u, v) = \mathcal{F} \left\{ \frac{T_B^{\text{eff}}(\xi, \eta; u, v)}{\sqrt{1-\xi^2-\eta^2}} \right\}$$

    **Supplement: the complete visibility equation (Corbella equation)**

    The derivation above assumes ideal omnidirectional antennas and an ideal rectangular filter. The visibility equation actually used for SMOS is:
    $$V_{ij}(u, v) = \frac{1}{\sqrt{\Omega_i \Omega_j}} \iint_{\xi^2+\eta^2 \leq 1} \frac{T_B(\xi, \eta) - T_{rec}}{\sqrt{1-\xi^2-\eta^2}} \, F_{n,i}(\xi, \eta) F_{n,j}^*(\xi, \eta) \, \tilde{r}_{ij}\left(-\frac{u\xi + v\eta}{f_0}\right) e^{-i 2 \pi (u\xi + v\eta)} \, d\xi d\eta$$
    where $F_{n,i}$ is the normalized voltage pattern of antenna $i$, $\Omega_i$ is its equivalent solid angle, $\tilde{r}_{ij}$ is the actual fringe washing function (it reduces to sinc for an ideal rectangular filter), and $T_{rec}$ is the physical temperature of the receivers (the Corbella term). Setting $F_{n,i}F_{n,j}^* = 1$ and $T_{rec} = 0$ recovers the simplified form above.
    The $-T_{rec}$ term and the differences between the antenna patterns produce a scene-independent "flat target response". The SMOS processing chain handles it with an artificial scene / flat target transformation, which corresponds to the description of L1B in Section 2 as "the difference between the scene sensed by the instrument and an artificial scene".

Therefore, the $T_B$ obtained by directly Fourier-transforming L1A data is necessarily an inexact model (and not only because of edge attenuation). In SMOS, the conversion from visibility to brightness temperature (L1A to L1B) compensates for this with the system response matrix (G matrix), which reduces the error.

Moreover, the coordinate system above is centered on the antenna array, not on the ground scene, so a coordinate transformation is still needed (L1B -> L1C). It roughly involves attitude rotation, intersecting the rays with the Earth ellipsoid, and mapping to latitude/longitude before the final brightness temperature distribution is obtained (Cartesian to geographic coordinates).

**The Fourier transform here**:

Have you thought about where the AF-FOV comes from, why the Fourier transform looks like a superposition of several identical circles, and how to understand the signal system here?

Because the three arms are equally spaced (120° symmetry), the (u,v) sampling points formed by all baselines naturally have six-fold rotational symmetry and lie on a hexagonal lattice (see Figure 2).

Looking closely, the baseline array consists of six small rhombi.

Before starting the derivation, we need to build the right intuition. The derivation may be somewhat tedious or even redundant, but revisiting undergraduate material is quite fun:

First, distinguish between the discrete and the continuous Fourier transform. In SMOS we clearly obtain a discrete visibility function (sampling points on the (u,v) plane). Picture the discrete baseline network as a finite piece of cloth with many pins stuck in it. The sampling points lie on a hexagonal lattice spanned by the basis vectors $\mathbf{u}_1 = (d, 0)^T$ and $\mathbf{u}_2 = (d/2, d\sqrt{3}/2)^T$. With $\mathbf{k} = (u, v)^T$, the sampling function $H_{\text{samp}}(u,v)$ of a real interferometer should be written as:
$$H_{\text{samp}}(\mathbf{k}) = S(\mathbf{k}) \cdot W(\mathbf{k}) = \left[ \sum_{m=-\infty}^{\infty} \sum_{n=-\infty}^{\infty} \delta(\mathbf{k} - m\mathbf{u}_1 - n\mathbf{u}_2) \right] \cdot W(\mathbf{k})$$
where $W$ is the window function of the whole star-shaped baseline coverage.

Now take the inverse Fourier transform of the real sampling function. By the convolution theorem, multiplication in the frequency domain equals convolution in the spatial domain: $$\mathcal{F}^{-1}\{H_{\text{samp}}\} = \mathcal{F}^{-1}\{S\} * \mathcal{F}^{-1}\{W\}$$

$\mathcal{F}^{-1}\{S\}$ (periodic): the inverse Fourier transform of a lattice comb is still a lattice comb, whose lattice is spanned by the reciprocal basis vectors (see the basis-vector transformation below).

$\mathcal{F}^{-1}\{W\}$ (non-periodic): the so-called point spread function (PSF). It is the inverse Fourier transform of the **whole star-shaped sampling window** $W$ and has a main lobe and sidelobes. (The inverse transform of a single rhombus is a sheared 2-D sinc; only after the six rhombi are combined does the main lobe become approximately isotropic, see Figure 5.)

Therefore, the reconstructed brightness temperature image = the true brightness temperature convolved with the PSF, then replicated periodically on the reciprocal lattice. The regions where neighboring replicas overlap are the aliased regions.

**The aliasing here**
Now that we understand the periodicity, how is the extent of the AF-FOV determined? The antenna spacing is 0.875 $\lambda$. Recall the Nyquist sampling theorem from sophomore year: sampling at twice the rate avoids frequency aliasing (the factor of two is for a 1-D system, and a rectangular lattice corresponds to $d \le \lambda/2$; SMOS is different because it essentially applies a change of basis vectors, which we discuss in detail later). For a hexagonal lattice, the distance between alias replica centers is $\frac{2}{\sqrt{3}d}$. Requiring the whole unit circle (the visible hemisphere) not to overlap with its replicas, $\frac{2}{\sqrt{3}d} \ge 2$, gives $d \le \frac{1}{\sqrt{3}}\lambda \approx 0.577\lambda$. With the interactive figure below you can also see that aliasing disappears when the antenna spacing is about $0.577\lambda$, and below $0.577\lambda$ the system enters oversampling.

<smos-demo name="spacing" caption="Figure 3: Effect of the antenna spacing on aliasing">
</smos-demo>

A side note: why is the antenna spacing 0.875$\lambda$ rather than the $0.577\lambda$ required for alias-free imaging?

Note that the hexagonal lattice only relaxes the alias-free threshold from $0.5\lambda$ (rectangular lattice) to $0.577\lambda$; it cannot explain $0.875\lambda$. The real reason is an engineering trade-off:

First, the trade-off between spatial resolution and field of view. The number of receivers (which sets the mass, power and correlator size) is fixed. With a fixed number of antennas, a larger spacing gives longer arms, longer maximum baselines and therefore better spatial resolution. The price is accepting aliasing and using only the AF-FOV (and the extended AF-FOV) as the useful field of view, which still provides a swath on the order of 1000 km.

Second, the physical size of the antenna elements and mutual coupling. Each LICEF is a dual-polarized patch antenna with a radome and has a finite size; placing antennas too close also increases the mutual coupling between elements, which affects the antenna patterns and calibration. Hence the spacing cannot be made as small as $0.577\lambda$, let alone $0.5\lambda$.

**Change of basis vectors**

Visualization first, then the theory, inspired by my freshman year linear algebra course.

<smos-demo name="basis" caption="Figure 4: Illustration of the change of basis vectors">
</smos-demo>

Look at Figure 2: the baselines consist of six small rhombi. Going from a square to a rhombus is essentially a transformation of the coordinate axes. Below are the mathematical derivation and the intuition:

First, in the 1-D Fourier transform, if we apply a stretch factor $a$ to the signal in the frequency domain $u$:
$$\mathcal{F}^{-1} \{ V(a \cdot u) \} = \frac{1}{|a|} T\left(\frac{\xi}{a}\right)$$

In the 2-D Fourier transform we apply a linear transformation matrix $A$ to the coordinate system of the frequency domain (UV domain). Write the 2-D Fourier transform in vector form:
Let the coordinate vector of the frequency domain (UV domain) be $\mathbf{k} = \begin{pmatrix} u \\ v \end{pmatrix}$ and the coordinate vector of the spatial domain ($\xi$–$\eta$ domain) be $\mathbf{r} = \begin{pmatrix} \xi \\ \eta \end{pmatrix}$.

The inverse transform from the visibility function $V(\mathbf{k})$ to the spatial brightness temperature map $T(\mathbf{r})$ is: $$T(\mathbf{r}) = \iint V(\mathbf{k}) \cdot e^{i 2\pi (\mathbf{k} \cdot \mathbf{r})} \, d\mathbf{k}$$

which can be written as:
$$T(\mathbf{r}) = \iint V(\mathbf{k}) \cdot e^{i 2\pi (\mathbf{k}^T \mathbf{r})} \, d\mathbf{k}$$
Now apply a linear transformation matrix $A$ to the coordinate system of the frequency domain:
$$V_{new}(\mathbf{k}) = V(A\mathbf{k})$$
Substituting into the inverse transform:
$$T_{new}(\mathbf{r}) = \iint V(A\mathbf{k}) \cdot e^{i 2\pi (\mathbf{k}^T \mathbf{r})} \, d\mathbf{k}$$
Let the new integration variable be $\mathbf{q} = A\mathbf{k}$, where $A$ is invertible, so $\mathbf{k} = A^{-1}\mathbf{q}$.
The 2-D area elements satisfy $d\mathbf{q} = |\det(A)| d\mathbf{k}$.
So $d\mathbf{k} = \frac{1}{|\det(A)|} d\mathbf{q}$.
Substituting into the Fourier integral:
$$T_{new}(\mathbf{r}) = \iint V(\mathbf{q}) \cdot e^{i 2\pi \left( (A^{-1}\mathbf{q})^T \mathbf{r} \right)} \frac{1}{|\det(A)|} \, d\mathbf{q}$$
We know
$$(A^{-1}\mathbf{q})^T = \mathbf{q}^T (A^{-1})^T$$
so
$$(A^{-1}\mathbf{q})^T \mathbf{r} = \mathbf{q}^T (A^{-1})^T \mathbf{r} = \mathbf{q}^T \left( (A^{-1})^T \mathbf{r} \right)$$
Substituting again:
$$T_{new}(\mathbf{r}) = \frac{1}{|\det(A)|} \iint V(\mathbf{q}) \cdot e^{i 2\pi \left( \mathbf{q}^T \left[ (A^{-1})^T \mathbf{r} \right] \right)} \, d\mathbf{q}$$

Now define a new spatial coordinate vector $\mathbf{r}' = (A^{-1})^T \mathbf{r}$; then:
$$T_{new}(\mathbf{r}) = \frac{1}{|\det(A)|} \iint V(\mathbf{q}) \cdot e^{i 2\pi (\mathbf{q}^T \mathbf{r}')} \, d\mathbf{q}$$

The final conclusion is: $$T_{new}(\mathbf{r}) = \frac{1}{|\det(A)|} \cdot T\left( (A^{-1})^T \mathbf{r} \right)$$


Back to Figure 4: the target basis vectors are $\mathbf{u}'_1 = (d, 0)^T$ and $\mathbf{u}'_2 = (d\cos 60^\circ, d\sin 60^\circ)^T = (d/2, d\sqrt{3}/2)^T$.
We need a matrix $A$ such that $A \cdot U_{\text{sq}} = U_{\text{rhombus}}$:
$$A \begin{pmatrix} d & 0 \\ 0 & d \end{pmatrix} = \begin{pmatrix} d & d/2 \\ 0 & d\sqrt{3}/2 \end{pmatrix}$$
Solving for the frequency-domain transformation matrix $A$:
$$A = \begin{pmatrix} 1 & 1/2 \\ 0 & \sqrt{3}/2 \end{pmatrix}$$
Then its inverse $A^{-1}$ (the determinant is $\sqrt{3}/2$):
$$A^{-1} = \frac{2}{\sqrt{3}} \begin{pmatrix} \sqrt{3}/2 & -1/2 \\ 0 & 1 \end{pmatrix} = \begin{pmatrix} 1 & -1/\sqrt{3} \\ 0 & 2/\sqrt{3} \end{pmatrix}$$
And its transpose $(A^{-1})^T$:
$$B = \begin{pmatrix} 1 & 0 \\ -1/\sqrt{3} & 2/\sqrt{3} \end{pmatrix}$$

Apply $B$ to the initial square spatial basis $X_{\text{sq}}$:
$$X_{\text{final}} = B \cdot X_{\text{sq}} = \begin{pmatrix} 1 & 0 \\ -1/\sqrt{3} & 2/\sqrt{3} \end{pmatrix} \begin{pmatrix} 1/d & 0 \\ 0 & 1/d \end{pmatrix} = \begin{pmatrix} 1/d & 0 \\ -\frac{1}{\sqrt{3}d} & \frac{2}{\sqrt{3}d} \end{pmatrix}$$

Its columns are the new reciprocal basis vectors of the spatial domain: $\boldsymbol{\xi}_1 = \left( \frac{1}{d}, -\frac{1}{\sqrt{3}d} \right)$ — length $\frac{2}{\sqrt{3}d}$, angle $-30^\circ$. $\boldsymbol{\xi}_2 = \left( 0, \frac{2}{\sqrt{3}d} \right)$ — length $\frac{2}{\sqrt{3}d}$, angle $90^\circ$.

In the original square lattice, the center point has only 4 nearest neighbors.
After the shear and stretch by the adjoint matrix $B$, the second-nearest neighbors that originally lay on the diagonals are pulled closer, while the original nearest neighbors are pushed away. When the transformation reaches the perfect $60^\circ$ rhombus, exactly 6 points around the center are at the same distance ($\frac{2}{\sqrt{3}d}$), forming a perfect hexagonal lattice.

So beautiful...

**Additional intuition**
The difference between a single rhombus and multiple rhombi

Look at Figure 4: the inverse FFT of a single rhombus already corresponds to the spatial-domain images we see in papers, but it is directionally limited. The system's baselines consist of six rhombi, which increases the aperture area and improves two metrics:
isotropy of resolution and radiometric sensitivity (i.e., signal-to-noise ratio).

The sharpness of the image is determined by the synthesized beam (the point spread function, PSF), which is the inverse 2-D Fourier transform of the UV-domain sampling window $W(u,v)$:

$$\text{PSF}(\xi, \eta) = \iint W(u,v) \cdot e^{i 2\pi (u\xi + v\eta)} \, du dv$$

![Figure 5: PSF of a subset of baseline pairs compared with the PSF of the full baseline network](/images/blog/smos/fig5.png)

## 2. Data Processing (L1A -> L1B -> L1C)

Data processing is the basis for building our datasets in the future, so it must be clearly understood.

From the official ESA description:

Level 1A (L1A) product:
Available on request to members of the SMOS Cal/Val community.
The product contains all calibrated visibilities between receivers (i.e., the interferometric measurements produced by the sensor, including redundant visibilities), for each integration time of 1.2 s (a snapshot),
combined into pole-to-pole product files (50 minutes of sensing time),
with a maximum size of about 215 MB per half orbit (29 half orbits per day).

Level 1B (L1B) product:
Contains the result of applying the image reconstruction algorithm to L1A data. The L1B reconstructed image is therefore only the difference between the scene sensed by the instrument and an artificial scene. The brightness temperature images are provided as Fourier components in the antenna polarization reference frame at the top of the atmosphere. Each image is synthesized from one 1.2 s integration (a snapshot). Contributions from foreign sources (the Galaxy, direct Sun, Moon) are also removed. The snapshot integration is the same as for L1A, and the maximum size is about 115 MB per half orbit.
Note: ESA provides an Artificial Scene Library (ASL) so that any user who wants to start from the L1B product and derive the sensed scene can add the artificial scene back.

Level 1C (L1C) product:
Contains multi-angular brightness temperatures in the antenna frame (X-pol, Y-pol, T3 and T4) at the top of the atmosphere, geolocated on an equal-area grid system (ISEA 4H9 — Icosahedral Snyder Equal Area projection).

Why not use the common latitude/longitude grid? Because the cells of a conventional latitude/longitude grid are large at the equator and shrink to zero area at the poles. The Icosahedral Snyder Equal Area (ISEA) projection used by SMOS guarantees that every pixel on the globe has the same physical area (a spacing of about 15 km). Almost all of these pixels are hexagons, plus 12 pentagons located at the vertices of the icosahedron.

Main characteristics:
pixels are combined into pole-to-pole product files (50 minutes of sensing time),
with a maximum size of about 350 MB per half orbit (29 half orbits per day),
and a spatial resolution between 30 and 50 km.
Additional information:
each L1C product also has a corresponding browse product containing brightness temperatures at an incidence angle of 42.5°.
There are two kinds of L1C products: a land product for soil moisture retrieval and an ocean product for sea surface salinity retrieval.

## Appendix
### References
[1] Y. H. Kerr et al., “The SMOS mission: New tool for monitoring key elements ofthe global water cycle,” Proc. IEEE, vol. 98, no. 5, pp. 666–687, May 2010.
[2] K. D. McMullan et al., "SMOS: The Payload," in IEEE Transactions on Geoscience and Remote Sensing, vol. 46, no. 3, pp. 594-605, March 2008.
