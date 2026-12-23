# Changelog

## 1.4.2 (December 2026)

- S-ducts and straight ducts are carbon fibre with a bare metal lip. Spike and ramp inlets are brushed titanium, since they fly fast enough to get hot. Only the picture changed.
- The model opens whole again. "Cut open" shows the air inside.

## 1.4.1 (December 2026)

- Ducts look like aircraft parts: metal skin with stiffeners, a bolted flange and the front of the engine behind it. These are only in the picture. Sizes, volumes and CAD files have not changed.
- The model opens cut in half, so the air and its Mach number show first.

## 1.4.0 (December 2026)

- Sweeps: take a duct of fixed shape to other speeds, altitudes, airflows and lengths.
- Every chart saves as an image. The whole design downloads as a summary, and the export window lists the conditions to set in CFD.
- A smooth STEP profile to revolve, and a centreline file that Fusion's spline import reads.
- After two critical reviews: spike and ramp recovery is now called what it is, the recovery after the shocks. The bend, widening and engine-face checks are stricter and better explained. A misquoted NASA source is corrected.
- Errors show wherever you have scrolled to. Changing inlet type and back keeps your flight point. A shared link no longer undoes later edits.
- The airflow map counts the air that spikes and ramps spill below their design Mach number, and goes blank where a shock detaches.
- Every requirement and its test is listed on the front page. The phone page is shorter. Error messages are plain.
- One new requirement, 22 in total.

## 1.3.0 (December 2026)

- The model no longer has a thin black line around it.
- Half sections to revolve in CAD, as DXF or CSV, for S-duct, straight and spike inlets.
- Speed and altitude maps: dynamic pressure, stagnation temperature and pressure, Reynolds number, airflow and size, with charts through the design point and a CSV table.
- Recovery is no longer an input. It is an answer, checked against measured ducts or MIL-E-5008B. An optional target sits next to the button that uses it.
- The examples have technical names.
- Two new requirements, 21 in total.
- The S-duct spline has its own button under Sizes, and clearer names in the export window.
- The layout holds together on narrower windows.

## 1.2.0 (December 2026)

- Exports in millimetres, centimetres, metres, inches or feet.
- Five shapes to export: the inlet, the air inside, both together, the air inside and around, and a filled block. One body or separate bodies, whole or half, with extra pipe at the outlet if you need it.
- Every face is named, in STEP and in a new STL with named patches.
- The duct curve: centreline and walls as XYZ, a CSV table of stations, and STEP curves with the round sections.
- The CAD surface now follows the exact duct to within 0.01 mm. A long lip no longer leaves a step in the cowl.
- The model opens whole, in white lit by the sky around it, with the air in blue.
- Above Mach 1 the tool refuses a lip that is smaller than the air stream it needs. No air can be drawn in from the sides at that speed.
- One new requirement, 19 in total.

## 1.1.0 (December 2026)

- A new look. The sky behind the inlet follows your altitude and Mach number.
- Lip geometry: lip thickness and curve lengths for ducts, edge thickness and wedge angle for spikes and ramps, with a dimensioned drawing and checks.
- Lip and side-view coordinates as DXF, CSV and XYZ files.
- Two new requirements, 18 in total: the sharp-lip loss against NACA Report 1193, and the coordinates against the CAD solid.
- New ducts now start with a lip area ratio of 1.3, inside the range Boeing and NASA used.

## 1.0.0 (December 2026)

First version.

- 3D sizing of S-duct, straight, spike and ramp inlets from engine requirements, with a 3D view and STEP and STL files.
- Shock design for supersonic ramp inlets, at and below the design speed.
- 16 requirements, each with a test. The record is in [docs/verification.md](docs/verification.md).
