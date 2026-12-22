# Changelog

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
