# Verification matrix

Written by `tools/build_record.py` from the last full test run.

| ID | Requirement | Method | Test | Result | Evidence |
|---|---|---|---|---|---|
| IN-01 | The tool shall compute Mach number, pressure, temperature and total pressure behind every shock for freestream Mach 1.5 to 8. | Test | `test_normal_shock_table`<br>`test_total_quantities_are_consistent` | Pass | Normal shock tables, Mach 1.5 to 5: largest difference 0.03%<br>Total temperature conserved at every station of 300 random inlets |
| IN-02 | Shock properties shall agree with NACA Report 1135 to within 0.1%. | Test | `test_normal_shock_table`<br>`test_oblique_shock_limits` | Pass | Normal shock tables, Mach 1.5 to 5: largest difference 0.03%<br>Oblique shock charts: largest difference 0.02% |
| IN-03 | Ambient conditions shall agree with the US Standard Atmosphere 1976 to within 0.1% from 0 to 47 km. | Test | `test_atmosphere` | Pass | Five layer boundaries: largest difference 0.003% |
| IN-04 | The tool shall place the ramp corners so that every ramp shock meets the cowl lip at the design Mach number. | Analysis | `test_every_shock_meets_the_lip` | Pass | 300 random inlets: every ramp shock passes through the lip |
| IN-05 | The drawn throat area shall satisfy mass conservation to within 0.01%. | Analysis | `test_throat_conserves_mass` | Pass | 300 random inlets: largest mass imbalance 6e-15 |
| IN-06 | The tool shall find ramp angles whose recovery is within 0.01% of a direct numerical optimum. | Analysis | `test_optimum_against_direct_search` | Pass | Free search over every ramp angle, 5 inlets: largest gap 2e-15 |
| IN-07 | Kinetic energy efficiency shall equal the energy left after isentropic expansion back to ambient pressure. | Test | `test_ke_efficiency_from_first_principles`<br>`test_perfect_inlet_has_no_loss` | Pass | 200 random inlets match a direct expansion to ambient pressure |
| IN-08 | The tool shall predict recovery and captured air of a fixed inlet below its design Mach number. | Analysis | `test_off_design_capture_conserves_mass` | Pass | 587 off-design points: streamline and mass-flow captures differ by 3e-15 |
| IN-09 | The tool shall refuse to give a number when a shock would detach, and say which limit was exceeded. | Test | `test_detached_shocks_are_refused` | Pass | Over-turned inlets raise an error that names the limit |
| IN-10 | The web version shall match the Python version to within one part in a million. | Test | `test_web_ducts_and_spikes_match`<br>`test_web_version_matches` | Pass | 200 inlets and 12 optimisations: largest difference 6e-15<br>40 S-ducts and 4 spikes: largest difference 9e-16 |
| IN-11 | The S-duct model shall predict the measured recovery of the NASA S-duct and the RAE M2129 to within 0.5 percentage points, each using bend data from the other duct only. | Test | `test_s_duct_against_measurements` | Pass | NASA S-duct: measured 96.71%, predicted 96.32%<br>RAE M2129: measured 97.44%, predicted 97.71% |
| IN-12 | Friction in a constant-area duct shall match the Fanno flow equation to within 0.1%. | Analysis | `test_friction_against_fanno` | Pass | Four inlet Mach numbers over 8 diameters: largest difference 8e-08 |
| IN-13 | The spike solver shall match published Taylor-Maccoll values to within 0.1% and conserve mass at the entry to within 0.1%. | Test | `test_cone_flow_against_published_values`<br>`test_spike_entry_conserves_mass` | Pass | Surface Mach number and pressure on two published cones: largest difference 0.003%<br>Mass through the entry at seven Mach numbers: largest imbalance 0.0021% |
| IN-14 | The sizing page shall refuse an inlet that would choke or cannot be built, and give the reason. | Test | `test_impossible_ducts_are_refused` | Pass | Too much air, a duct that chokes from friction and a cone too blunt are all refused with a reason |
| IN-15 | A sized inlet shall pass the airflow asked for to within 0.1%, for every inlet type. | Analysis | `test_sized_inlets_pass_the_airflow` | Pass | 60 random requests across four inlet types: largest error 6e-16 |
| IN-16 | CAD files shall open in an independent CAD kernel as closed, valid solids whose volume matches the model to within 0.5%. | Test | `test_cad_files_are_valid_solids` | Pass | 23 STEP files opened in OpenCASCADE: all valid, volumes within 0.30%<br>23 STL files: all closed |
