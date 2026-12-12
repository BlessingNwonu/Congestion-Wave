# Brake One Car

An interactive ring-road experiment for comparing wave selection in a relaxed follow-the-leader model with finite-particle linear stability theory. A small velocity perturbation is applied to any selected set of particles. The app measures which modes grow, when speed variation becomes detectable and how many distinct slow regions are present.

## Run the experiment

Open **index.html** in a browser. The app runs offline with no installation. The ring opens at time zero with 108 physical cars on 2 km of road (54 cars/km). Edit the length, count, mean density, braked IDs or brake strength. Valid edits immediately update the initial ring, spacing, speeds and linear prediction. The trajectory and modal measurements refresh after a short typing pause. Changing display units preserves the current experiment and playback time. Enter a time on the slider or choose **Go to onset** to inspect the same instant in both views. The trajectory and density panels initially show the full run. Choose the 120 s detail window to follow the selected time. The CSV uses SI distances and seconds. Use **Export CSV** for the full sampled modal history and fitted rates.

With **Fixed-density refinement** selected, choose 54 vehicles/km and run N = 30, 70 and 150 at the same mean density, road length and brake fraction. Then select 18 vehicles/km as a stable control. Each particle represents mass κ = ρ̄L/N. Changing N at fixed density changes the resolution of the same total mass. The single-particle perturbation also narrows in physical space as N increases. A comparison of onset times across N therefore includes a change in initial perturbation width.

The default **Physical cars** setting uses κ = 1 and ρ̄ = N/L. Editing N or L updates the density. When editing density, **Keep ring length** adjusts N to the nearest admissible whole count (at least two). The form shows the realized density. **Keep car count** instead sets L = N/ρ̄. Reducing the count drops brake IDs outside the new range when the edit is committed. In refinement mode the density is prescribed and the model computes κ = ρ̄L/N.

For a direct comparison, leave the length at 2 km, brake car 0 by 2% and change density from 54 to 30 veh/km. The count falls from 108 to 60. The new trajectory panel and measured slopes are computed from the new run, and playback returns to the time you selected. The spectrum defaults to physical wavenumber. A dashed curve shows the preceding equilibrium prediction on the same axes after an equilibrium edit.

### Select the initial disturbance

IDs run from 0 to N−1. Enter, for example, `0` or `0, 75` when N = 150, or tap those cars on the ring. An empty selection gives unperturbed traffic. At t = 0 all selected cars receive the same fractional reduction ε. The other speeds and all initial positions retain their uniform values. At t > 0 every car obeys the same unforced ODE. Each run is deterministic. Enter a reduction of zero to check uniform flow.

For a set S of braked IDs, the initial nonzero speed-mode coefficient is proportional to the sum of exp(−2πimj/N) over j in S. Two equally braked cars half a ring apart cancel every odd mode. At N = 150, L = 2 km and 54 veh/km, braking car 0 alone gives dominant mode 3 at onset (134 s). Braking cars 0 and 75 excites only even modes in exact arithmetic. Mode 4 is the fastest growing even mode and dominates at onset (122 s). The theoretical spectrum of the uniform state is the same for both runs.

## Model and experiment

The dynamical system follows Eq. (5) in B. Nwonu's December 2026 dissertation proposal. On a periodic road with $x_N=x_0+L$ and $u_N=u_0$, particles indexed from 0 to N−1 obey

$$
\dot x_j=u_j,\qquad \rho_j=\frac{\kappa}{x_{j+1}-x_j},\qquad
\dot u_j=\frac{\rho_j^2 h'(\rho_j)}{\kappa}(u_{j+1}-u_j)+\frac{U(\rho_j)-u_j}{\tau}.
$$

The workshop constitutive functions are illustrative. Reproducing a particular dissertation figure requires its functions, parameters and initial data. The three functions to change are equilibrium, equilibriumSlope and hesitationSlope at the top of model.js.

$$
U(\rho)=\frac{u_f}{1+\exp((\rho-\rho_c)/s)},\qquad
h(\rho)=c\log(\rho/\rho_{\rm ref}).
$$

Only the derivative of h enters. Any fixed positive reference density gives the same dynamics.

| Parameter | Workshop value |
| --- | --- |
| Road length L | Editable, default 2,000 m |
| Mean density ρ̄ | Editable at fixed mean density, default 0.054 veh/m. Derived as N/L for physical cars. |
| Number of particles N | Integer input, browser default 108, baseline refinement example 70 |
| Free speed, transition center and width | 30 m/s, 0.050 veh/m and 0.012 veh/m |
| Hesitation coefficient c | 13 m/s |
| Relaxation time τ | 30 s |
| Perturbation | At t = 0, reduce the speed of each selected particle by εU(ρ̄). Defaults to particle 0 and ε = 0.02. All headways initially equal L/N. |
| Integrator | Classical RK4, maximum Δt = 0.2 s with smaller steps for short headways, output every 2 s through 720 s |

## Discrete linear prediction

Set $a=\bar\rho^2h'(\bar\rho)/\kappa$, $b=-\bar\rho^2U'(\bar\rho)/\kappa$ and $D_m=\exp(2\pi i m/N)-1$. Linearization about uniform flow gives

$$
\lambda^2 + (1/\tau-aD_m)\lambda - (b/\tau)D_m=0.
$$

For $m=1,\ldots,\lfloor N/2\rfloor$, the growth rate is the larger real part of the two roots. We rank the positive rates and report the fastest. Physical wavenumber $k_m=2\pi m/L$ has units rad/m and wavelength $L/m$ has units m. Conjugate modes encode the same real oscillation. The neutral translation mode is excluded.

## Measurement

- Subtract the instantaneous particle mean speed and compute the discrete Fourier transform over particle labels. For nonzero m, report the one-sided sinusoidal amplitude in m/s, including the even-N Nyquist normalization. Linear growth is measured in the label coordinate. The trajectory view uses physical road position.
- Fit the slope of natural log amplitude versus time by ordinary least squares in the selected window. Also report R². A mode with amplitude ≤ 1e−10 m/s anywhere in the window has no fit. Both eigenbranches can contribute during the initial transient, and nonlinearity can affect the later fit.
- Set onset to the first sampled time with speed standard deviation ≥ 0.01 U(ρ̄). Record the dominant Fourier mode at that time. Count connected runs of particles slower than the instantaneous mean speed minus 0.5 standard deviations, with periodic wraparound. This operational wave count depends on the cutoff, observable and sampling interval. It can differ from the dominant Fourier mode for a localized wave packet.
- Inspect the later frames separately. The measured onset counts stay fixed while the animated traffic evolves. The CSV column slow_regions gives the instantaneous count, even below the onset threshold, where small variations can produce a formal count.
- In the trajectory plot, time increases upward and position increases rightward. Dark traces follow the selected cars. Other particles are sampled for readability on the densest plot. Colors throughout encode speed relative to the initial equilibrium for the chosen density.

### Baseline results

| Mean density (veh/km) | N | Fastest growing mode | Dominant mode at onset | Slow regions at onset | Onset (s) |
| --- | ---: | ---: | ---: | ---: | ---: |
| 54 | 30 | 1 | 1 | 2 | 176 |
| 54 | 70 | 2 | 2 | 2 | 146 |
| 54 | 150 | 3 | 3 | 2 | 134 |
| 18 | 30, 70, 150 | None | — | — | Unreached through 720 |

With N = 70 at 54 veh/km, theory gives 0.0224330 per second for mode 2. The simulation gives 0.0224407 per second over 60–120 s. Halving the time step preserves the sampled onset, dominant mode and slow-region count for all three dense runs. These are numerical results for this specified example.

## Reproduce and verify

Use Node.js 18 or newer and run from the repository root.

```sh
node --test
```

Large runs execute in a cancellable browser worker. The code estimates the required output memory before allocating the sampled history. For larger N it uses Bluestein’s FFT on the actual particle grid, including odd N.

The tests cover the finite-N stability inequality, a manufactured sinusoid and the periodic counting rule, uniform flow, time-step refinement, and every preset. A browser can run the experiment without Node.

## Share the repository

The downloaded project archive includes its Git history on the main branch. With GitHub CLI installed, open a terminal in the extracted brake-one-car folder and run

```sh
gh auth login
gh repo create brake-one-car --private --source=. --remote=origin --push
```

On GitHub, invite your advisor under **Settings → Collaborators** and send the repository URL. The app can also be run directly by opening index.html from an extracted working copy.

[GitHub's guide to importing a local repository](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github)

## Space–time density comparison

The trajectory plot and both density maps use the same road-position and time axes, with time increasing upward. Choose the full run or a 120 s window. Tap a density map to inspect both cell averages at the same position and time. Both maps share one color scale.

The microscopic map integrates the piecewise constant headway density κ/(xⱼ₊₁−xⱼ) onto 384 fixed road cells with periodic wrapping. The macroscopic map independently evolves conservative relaxed ARZ for Q=(ρ,ρw), w=u+h(ρ), flux uQ and source (0,ρ(U(ρ)−u)/τ). It starts at the same uniform density. The initial speed reduction on each selected vehicle’s forward headway is projected onto the grid by fractional overlap. The Eulerian finite-volume method uses minmod reconstruction in density and w, local Rusanov fluxes, SSP-RK2 transport with CFL 0.35, and a split exact relaxation update at fixed density. The finite grid introduces numerical diffusion. Both maps are sampled at the particle output times.
