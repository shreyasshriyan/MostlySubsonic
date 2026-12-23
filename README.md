# Mostly Subsonic

**Don't choke.**

However fast an aircraft flies, its engine wants its air mostly subsonic. Getting it there is the inlet's job. This browser tool sizes that inlet for any speed from standstill to Mach 8, checks it, shows it in 3D and gives you the CAD.

**[Open the tool](https://shreyasshriyan.github.io/MostlySubsonic/)**. Nothing to install.

[![An S-duct inlet cut open against a blue sky, with dots showing the air moving through it to the engine's fan](docs/images/turning.gif)](https://shreyasshriyan.github.io/MostlySubsonic/)

## Four kinds of inlet

| | |
|---|---|
| ![S-duct cut open](docs/images/s-duct.jpg) **S-duct**, Mach 0 to 1.6. For engines buried in the aircraft. | ![Straight duct cut open](docs/images/straight.jpg) **Straight**, Mach 0 to 1.6. The simplest, with the least loss. |
| ![Spike inlet cut open](docs/images/spike.jpg) **Spike**, Mach 1.4 to 5. A cone makes the first shock. | ![Ramp inlet cut open](docs/images/ramp.jpg) **Ramp**, Mach 1.5 to 8. One to five ramps, for ramjets or scramjets. |

Blue shows the Mach number, from pale (slow) to dark (fast). Orange hatching marks a cut face. The stiffeners, flange and engine around a duct are only in the picture, not in the CAD files. The clear sheets on the last two are shock waves. 

## What you can do with it

**Say what the engine needs.** Enter flight Mach, altitude, airflow and the space you have. The inlet is sized as you type.

![The 3D sizing page, with the inlet on the left and the requirements on the right](docs/images/sizing.jpg)

**See whether it works.** Each check says what is wrong and what to change.

![A list of checks next to a list of sizes](docs/images/checks.jpg)

**Shape the lip.** Set how thick the lip is and how long its curves are, inside and out. For supersonic inlets, set the edge thickness and wedge angle, and see whether the shock on the outside stays attached.

![The lip section, with its controls next to a dimensioned drawing of the lip](docs/images/lip.jpg)

**Take it into CAD or a mesher.** Pick the unit (mm, cm, m, inches or feet) and what you want:

| Choice | What you get |
|---|---|
| Inlet | The hollow part, as one body or as separate parts |
| Air inside | The passage as one solid, for CFD of the flow through it |
| Inlet and air | Both, with faces that match exactly, so they can share a mesh |
| Air inside and around | One air body out to a boundary you set, for CFD of the lip and the spilled air |
| Filled block | The outside shape, to cut a space in an aircraft model |

Each comes whole or cut in half for a symmetry plane, as STEP or STL. You can add straight pipe at the outlet. Every face has a name such as `inlet`, `outlet` or `duct_inside`, and the named STL keeps them as patches.

![The export window, with five shapes to choose from and the coordinate files below](docs/images/files.jpg)

**Or rebuild it from its curves.** The S-duct centreline and walls come as XYZ points, a CSV table with the radius and area at each station, and smooth STEP curves with the round sections to loft. For a revolve, download the half section as a closed DXF outline or CSV. An S-duct comes straightened out, because one revolve can't make a bend. The lip and side view come as files too.

**Compare the options.** See which inlet type suits your speed, and find the shortest duct or the fewest ramps for a recovery target.

![Two charts: pressure recovery against flight Mach number for each inlet type, and recovery against duct length](docs/images/charts.jpg)

**See it across speed and altitude.** Map dynamic pressure, stagnation temperature and pressure, Reynolds number, the airflow through the lip, or the size it would need. A second chart takes a duct of fixed shape away from its design point: recovery, losses, Mach numbers, mass-flow ratio and additive drag, against speed, altitude, airflow or length. Take every value away as a CSV table.

![A map of airflow against airspeed and altitude, with two charts through the design point](docs/images/envelope.jpg)

![Pressure recovery against airflow, with one line for each duct length](docs/images/sweep.jpg)

**Shape the shocks yourself.** Set each ramp by hand and watch the shocks, recovery and captured air change, at and below the design speed. Then send it to 3D.

![The shock design page, with three ramp shocks meeting at the cowl lip](docs/images/shocks.jpg)

## Can you trust the numbers?

There are 22 requirements. Each has a test, and the test run writes the [verification record](docs/verification.md). The strongest checks compare two independent routes to one number:

| Check | Result |
|---|---|
| NASA S-duct recovery, predicted using only the other duct | 96.3%, measured 96.7% |
| RAE M2129 S-duct recovery, predicted using only the other duct | 97.7%, measured 97.4% |
| Shock tables, against NACA Report 1135 | Within 0.1% |
| Cone flow, against NASA's validation case | Within 0.1% |
| Speed and altitude map, against the gas equations written out separately | Within 0.1% |
| Duct friction, against the exact Fanno flow equation | Within 0.1% |
| Sharp-lip loss at a standstill, against NACA Report 1193 | 78.9%, report 79% |
| Every export choice, 98 STEP files opened in OpenCASCADE | All valid solids |
| Half sections, revolved and compared with the CAD volume | Within 0.3% |
| Exported duct curves, against the published NASA and RAE equations | Within 0.001 mm |
| Lip and side-view coordinates, against the CAD volume | Within 0.1% |

**It is for early sizing only.** Check a chosen design with CFD.

- S-duct recovery is an estimate. Its bend loss has one number, fitted to two test ducts at about throat Mach 0.6. Two ducts can't confirm how the loss grows with angle: a loss that ignores the angle also lands within half a point.
- Spike and ramp recovery is for the shocks only. The turn back to the engine, the diffuser, friction and boundary layers all lower it.
- The best ramps and spikes usually turn the flow so far that the shock on the outside of the cowl detaches. The page warns when this happens.
- Distortion at the engine face is not predicted.
- Air is a perfect gas with γ = 1.4, which drifts above about 800 K.

## How it works

1. **Ducts.** The throat is sized from compressible mass flow. Friction is followed along the duct with the local Mach number. Bends add one fitted loss that covers swirl, separation and mixing. It is assumed to grow with the turning angle squared.
2. **Ramps.** Each ramp turns the flow through a weak oblique shock. The best ramps give shocks of equal strength (Oswatitsch, 1944). Every ramp shock meets the lip at the design Mach number.
3. **Spike.** The Taylor-Maccoll equation gives the flow over the cone. A normal shock at the lip follows, averaged over the air that enters.
4. **CAD.** The browser writes smooth B-spline solids as STEP itself, with no library.

## Run it yourself

Download the repository and open `index.html`. The physics is also a Python package:

```python
from mostlysubsonic.inlet import analyse, optimum_ramps

ramps = optimum_ramps(3.0, 3)                # 11.1, 13.1, 15.4 deg
analyse(3.0, ramps, "ramjet")["recovery"]    # 0.836
```

To run the tests, which also need Node.js:

```
pip install pytest scipy cadquery-ocp ezdxf
pytest && python tools/build_record.py
```

## References

- NACA Report 1135, *Equations, Tables, and Charts for Compressible Flow*, 1953.
- E. Fradenburgh and D. Wyatt, [*Theoretical Performance Characteristics of Sharp-Lip Inlets at Subsonic Speeds*](https://ntrs.nasa.gov/citations/19930090984), NACA Report 1193.
- S. Wellborn, B. Reichert and T. Okiishi, [*An Experimental Investigation of the Flow in a Diffusing S-Duct*](https://ntrs.nasa.gov/citations/19930002889), NASA TM 105809, 1992.
- B. Reichert and B. Wendt, [*S-duct flow control using arrays of low-profile vortex generators*](https://ntrs.nasa.gov/citations/19930010779), NASA, 1993. Measured recovery of the NASA duct.
- [*CFD Validation and Flow Control of RAE-M2129 S-Duct Diffuser*](https://www.researchgate.net/publication/353432853), Aerospace, 2021. Measured recovery of the M2129 duct.
- G. I. Taylor and J. W. Maccoll, *The Air Pressure on a Cone Moving at High Speeds*, Proc. Royal Society A 139, 1933.
- NASA Glenn, [*Supersonic flow over a cone*](https://www.grc.nasa.gov/www/wind/valid/cone10/cone10.html).
- K. Oswatitsch, on pressure recovery in missiles with reaction propulsion at high supersonic speeds, 1944 (NACA TM 1140, 1947).
- A. Kantrowitz and C. Donaldson, *Preliminary Investigation of Supersonic Diffusers*, NACA ACR L5D20, 1945.
- S. E. Haaland, *Simple and Explicit Formulas for the Friction Factor in Turbulent Pipe Flow*, J. Fluids Engineering 105, 1983.
- MIL-E-5008B, engine inlet total pressure recovery.

## About

By Shreyas Shriyan. Developed with AI assistance. MIT licence.

[ParaInlet](https://github.com/shreyasshriyan/ParaInlet) is a separate group project with Tanvi Terade and Shezan Ghamat. It compares inlet results you already have. Mostly Subsonic designs the inlet.
