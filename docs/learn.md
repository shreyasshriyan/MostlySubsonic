# Own this project

You should be able to answer these at a whiteboard before you send anyone the link. Every one is also GATE material (gas dynamics or propulsion).

| # | Question | Where to look |
|---|---|---|
| 1 | Derive kinetic energy efficiency. Where does the factor of 2 come from? | `metrics.py`, IN-07 |
| 2 | Why does total temperature stay constant across a shock while total pressure drops? | `gas.py`, `normal_shock` |
| 3 | Why do two weak shocks lose less than one strong shock for the same turning? | Remove a ramp and watch recovery |
| 4 | What sets the largest angle an attached shock can turn? What happens past it? | `beta_max` |
| 5 | Why do equal-strength shocks give the best recovery? | `optimum_ramps` |
| 6 | Why is less air captured below the design Mach number, and why does that cause drag? | "Flight Mach" slider |
| 7 | What is an unstarted inlet, and what does the Kantrowitz limit tell you? | Scramjet mode |
| 8 | Why is real recovery lower than this tool says? Name three causes. | README, Limits |
| 9 | Why does the bend loss grow with the angle squared, and why is one fitted number a weak point? | `duct.py`, IN-11 |
| 10 | What is Fanno flow, and how can friction alone choke a duct? | IN-12, IN-14 |
| 11 | Why is a cone shock weaker than a wedge shock of the same angle? | `cone.py`, `field` |
| 12 | Why does recovery first rise and then level off as an S-duct gets longer? | 3D sizing, right-hand chart |

## Your three additions

Do these yourself. They are the parts to talk about in an interview.

1. **Small.** Add a preset for a real aircraft from published numbers, with the source in a comment.
2. **Medium.** Let the user change γ, then explain in the README why it matters above Mach 5.
3. **Real.** Run one design in Fluent or OpenFOAM, inviscid first and then viscous. Put the CFD and the tool side by side and explain the gap. Write it as a new requirement.
