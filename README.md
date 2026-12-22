# Mostly Subsonic

**Try it: https://shreyasshriyan.github.io/MostlySubsonic/**

By Shreyas Shriyan.

**Don't choke.** However fast an aircraft flies, its engine wants its air mostly subsonic. Getting it there is the inlet's job. This browser tool sizes the inlet and gives you the CAD.

- **3D sizing.** Enter what the engine needs and the space available. It sizes an S-duct, straight, spike or ramp inlet, checks it, shows it in 3D and gives STEP and STL files for CAD, CFD and 3D printing.
- **Shock design.** Shape a supersonic ramp inlet by hand and watch its shocks, recovery and captured air, at and below the design speed.

There is nothing to install. Download the repository and open `index.html`, or use the Python package:

```python
from mostlysubsonic.inlet import analyse, optimum_ramps

ramps = optimum_ramps(3.0, 3)                # 11.1, 13.1, 15.4 deg
analyse(3.0, ramps, "ramjet")["recovery"]    # 0.836
```

## How the Shock design page works

1. **Shocks.** Each ramp turns the flow through a weak oblique shock. A ramjet inlet ends in a normal shock at the cowl lip. A scramjet inlet ends in one cowl shock that turns the flow back to axial.
2. **Geometry.** Ramp corners are placed so that every ramp shock meets the lip at the design Mach number.
3. **Optimum.** Oswatitsch (1944) showed that the best ramps give shocks of equal strength. That leaves one unknown, found by a grid and a golden-section search.
4. **Off design.** Below the design Mach number the shocks move ahead of the lip. The capture streamline is traced back through them to find how much air is spilled.

## How the 3D sizing page works

1. **Subsonic ducts.** The throat is sized from compressible mass flow. Friction is followed along the duct with the local Mach number. Bends add a loss that grows with the turning angle squared, because turning makes the flow swirl. Its one fitted number comes from two published test ducts.
2. **Spike.** The Taylor-Maccoll equation gives the flow over the cone. A normal shock at the lip follows, averaged over the air that enters.
3. **CAD.** `js/solid.js` writes smooth B-spline solids as STEP, with no library.

## Verification

Each of the 16 requirements has a test, and the test run writes the record in [docs/verification.md](docs/verification.md). The strongest checks use two independent routes to one number:

- Throat height from geometry against throat height from mass conservation.
- Optimum ramps from equal-strength theory against a free search over every angle.
- Spilled air from streamline tracing against spilled air from mass flow at the cowl.
- Each test duct predicted using bend data from the other duct only.
- Friction in a straight pipe against the exact Fanno flow equation.
- STEP files opened in OpenCASCADE and checked as valid solids.

```
pip install pytest scipy cadquery-ocp
pytest && python tools/build_record.py
```

## Limits

Early sizing only. Air is a perfect gas with γ = 1.4. Supersonic inlets have no friction or boundary layer, so their real recovery is lower. S-duct recovery is an estimate from two test ducts at about throat Mach 0.6. Distortion at the engine face is not predicted. Check a chosen design with CFD.

## Related

[ParaInlet](https://github.com/shreyasshriyan/ParaInlet) is a separate group project with Tanvi Terade and Shezan Ghamat. It compares inlet results you already have. Mostly Subsonic designs the inlet.

## References

- NACA Report 1135, *Equations, Tables, and Charts for Compressible Flow*, 1953.
- K. Oswatitsch, on pressure recovery in missiles with reaction propulsion at high supersonic speeds, 1944 (NACA TM 1140, 1947).
- A. Kantrowitz and C. Donaldson, *Preliminary Investigation of Supersonic Diffusers*, NACA ACR L5D20, 1945.
- MIL-E-5008B, engine inlet total pressure recovery.
- S. Wellborn, B. Reichert and T. Okiishi, [*An Experimental Investigation of the Flow in a Diffusing S-Duct*](https://ntrs.nasa.gov/citations/19930002889), NASA TM 105809, 1992.
- B. Reichert and B. Wendt, [*S-duct flow control using arrays of low-profile vortex generators*](https://ntrs.nasa.gov/citations/19930010779), NASA, 1993. Measured recovery of the NASA duct.
- [*CFD Validation and Flow Control of RAE-M2129 S-Duct Diffuser*](https://www.researchgate.net/publication/353432853), Aerospace, 2021. Measured recovery of the M2129 duct.
- G. I. Taylor and J. W. Maccoll, *The Air Pressure on a Cone Moving at High Speeds*, Proc. Royal Society A 139, 1933.
- S. E. Haaland, *Simple and Explicit Formulas for the Friction Factor in Turbulent Pipe Flow*, J. Fluids Engineering 105, 1983.

Developed with AI assistance (Claude). MIT licence.
