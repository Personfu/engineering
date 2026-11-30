# Scientific cockpit model provenance

These five investigations are **synthetic educational simulations**. They are not measurements of artifacts in either source repository. Every control is bounded, units are shown, and the browser sends numerical inputs to dedicated workers. No visitor Python or server-side code is evaluated.

| Model | Governing relation | Primary equation reference | Implementation and limit |
| --- | --- | --- | --- |
| Two-body orbit | `r¨ = −μr/‖r‖³`, `T = 2π√(a³/μ)` | [JPL Fundamentals of Orbital Mechanics, ch. 7](https://spsweb.fltops.jpl.nasa.gov/portaldataops/mpg/MPG_Docs/MPG%20Book/Release/Chapter7-OrbitalMechanics.pdf) | Velocity Verlet; normalized μ = 1, fixed central body, no perturbations. Kepler solution is the reference curve. |
| Thermal RC | `C dT/dt = (Ta−T)/R` | [MIT Transient Heat Transfer](https://web.mit.edu/16.unified/www/SPRING/propulsion/notes/node129.html) | Forward Euler; lumped capacitance, constant ambient and coefficients. Exponential closed form is the reference. |
| Drag | `D = ½ρCᴅAv²` | [NASA Glenn Drag Equation](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag-equation/) | Direct evaluation; constant density, area, and drag coefficient. |
| Feedback step | `τ dy/dt + y = KKp(r−y)` | [MIT Introduction to Control, lab 5](https://introcontrol.mit.edu/spring23/labs/lab05) | Forward Euler; first-order plant with unity negative feedback, no saturation or delay. First-order closed form is the reference. |
| Center-loaded beam | `δmax = PL³/(48EI)` | [Purdue Engineering, beam deflection example](https://engineering.purdue.edu/~aprakas/CE474/CE474-Ch1-IntroReview.pdf) | Closed-form Euler–Bernoulli curve; ideal supports and small deflection, no strength or buckling check. |

`simulateModel` rejects missing, extra, nonfinite, and out-of-range inputs; sample counts are bounded to 64–4096. The orbit, thermal, and control solvers expose analytic reference arrays and numerical checks. `sensitivitySweep` evaluates one bounded parameter range in the same worker. `runSimulation`, `runSensitivitySweep`, and `runThermalPython` support `AbortSignal`; cancellation terminates the worker. Arrays are transferred, not copied, to the UI thread.

The Python experiment is the hard-coded thermal RC script in `python-program.ts`. It uses Pyodide only after a user starts it, and its browser worker loads version-matched runtime artifacts from `/pyodide/`. The Python test compares its output with the typed TypeScript solver. The 3D orbit trajectory and beam curve derive from computed arrays; the beam deformation slider explicitly marks visual magnification. The beam solver flags inputs whose predicted deflection exceeds 5% of span, a practical warning that small-deflection theory may no longer apply. Other spatial panels are labeled conceptual diagrams.

The CSV contains computed samples and any analytic reference. The JSON manifest records model, sorted parameters, solver method, sample count, checks, and a SHA-256 hash over the canonical parameter manifest. The hash identifies a reproducible run configuration, not a certification of physical accuracy.
