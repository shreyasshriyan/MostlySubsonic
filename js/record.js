// Written by tools/build_record.py. Do not edit.
const RECORD = [
 {
  "id": "IN-01",
  "text": "The tool shall compute Mach number, pressure, temperature and total pressure behind every shock for freestream Mach 1.5 to 8.",
  "passed": true,
  "evidence": [
   "Normal shock tables, Mach 1.5 to 5: largest difference 0.03%",
   "Total temperature conserved at every station of 300 random inlets"
  ]
 },
 {
  "id": "IN-02",
  "text": "Shock properties shall agree with NACA Report 1135 to within 0.1%.",
  "passed": true,
  "evidence": [
   "Normal shock tables, Mach 1.5 to 5: largest difference 0.03%",
   "Oblique shock charts: largest difference 0.02%"
  ]
 },
 {
  "id": "IN-03",
  "text": "Ambient conditions shall agree with the US Standard Atmosphere 1976 to within 0.1% from 0 to 47 km.",
  "passed": true,
  "evidence": [
   "Five layer boundaries: largest difference 0.003%"
  ]
 },
 {
  "id": "IN-04",
  "text": "The tool shall place the ramp corners so that every ramp shock meets the cowl lip at the design Mach number.",
  "passed": true,
  "evidence": [
   "300 random inlets: every ramp shock passes through the lip"
  ]
 },
 {
  "id": "IN-05",
  "text": "The drawn throat area shall satisfy mass conservation to within 0.01%.",
  "passed": true,
  "evidence": [
   "300 random inlets: largest mass imbalance 6e-15"
  ]
 },
 {
  "id": "IN-06",
  "text": "The tool shall find ramp angles whose recovery is within 0.01% of a direct numerical optimum.",
  "passed": true,
  "evidence": [
   "Free search over every ramp angle, 5 inlets: largest gap 2e-15"
  ]
 },
 {
  "id": "IN-07",
  "text": "Kinetic energy efficiency shall equal the energy left after isentropic expansion back to ambient pressure.",
  "passed": true,
  "evidence": [
   "200 random inlets match a direct expansion to ambient pressure"
  ]
 },
 {
  "id": "IN-08",
  "text": "The tool shall predict recovery and captured air of a fixed inlet below its design Mach number.",
  "passed": true,
  "evidence": [
   "587 off-design points: streamline and mass-flow captures differ by 3e-15"
  ]
 },
 {
  "id": "IN-09",
  "text": "The tool shall refuse to give a number when a shock would detach, and say which limit was exceeded.",
  "passed": true,
  "evidence": [
   "Over-turned inlets raise an error that names the limit"
  ]
 },
 {
  "id": "IN-10",
  "text": "The web version shall match the Python version to within one part in a million.",
  "passed": true,
  "evidence": [
   "200 inlets and 12 optimisations: largest difference 6e-15",
   "40 S-ducts and 4 spikes: largest difference 9e-16"
  ]
 },
 {
  "id": "IN-11",
  "text": "The S-duct model shall predict the measured recovery of the NASA S-duct and the RAE M2129 to within 0.5 percentage points, each using bend data from the other duct only.",
  "passed": true,
  "evidence": [
   "NASA S-duct: measured 96.71%, predicted 96.32%",
   "RAE M2129: measured 97.44%, predicted 97.71%"
  ]
 },
 {
  "id": "IN-12",
  "text": "Friction in a constant-area duct shall match the Fanno flow equation to within 0.1%.",
  "passed": true,
  "evidence": [
   "Four inlet Mach numbers over 8 diameters: largest difference 8e-08"
  ]
 },
 {
  "id": "IN-13",
  "text": "The spike solver shall match published Taylor-Maccoll values to within 0.1% and conserve mass at the entry to within 0.1%.",
  "passed": true,
  "evidence": [
   "Surface Mach number and pressure on two published cones: largest difference 0.003%",
   "Mass through the entry at seven Mach numbers: largest imbalance 0.0021%"
  ]
 },
 {
  "id": "IN-14",
  "text": "The sizing page shall refuse an inlet that would choke or cannot be built, and give the reason.",
  "passed": true,
  "evidence": [
   "Too much air, a duct that chokes from friction, a cone too blunt and a lip smaller than a supersonic stream are all refused with a reason"
  ]
 },
 {
  "id": "IN-15",
  "text": "A sized inlet shall pass the airflow asked for to within 0.1%, for every inlet type.",
  "passed": true,
  "evidence": [
   "60 random requests across four inlet types: largest error 6e-16"
  ]
 },
 {
  "id": "IN-16",
  "text": "Every choice of shape, bodies, whole or half and unit shall give CAD files that open in an independent CAD kernel as closed, valid solids of the right size, with volumes that match the model to within 0.5%.",
  "passed": true,
  "evidence": [
   "98 STEP files (174 bodies, five units) opened in OpenCASCADE: all valid, volumes within 0.23%",
   "98 STL files: all closed, with every face named"
  ]
 },
 {
  "id": "IN-17",
  "text": "The sharp-lip loss shall match NACA Report 1193, including its 79% recovery for a choked inlet standing still.",
  "passed": true,
  "evidence": [
   "Choked and standing still: 78.9%, report 79%",
   "Momentum balances at 55 speed pairs: largest error 5e-16"
  ]
 },
 {
  "id": "IN-18",
  "text": "Lip and side-view coordinates shall describe the same shape as the CAD solid to within 0.5% of its volume, and the DXF, CSV and XYZ files shall hold the same points in every unit.",
  "passed": true,
  "evidence": [
   "Solids rebuilt from 5 side views: volumes within 0.07%",
   "Lip and side-view files agree in millimetres, centimetres, metres, inches and feet",
   "1484 DXF points read back with ezdxf: all match the CSV and XYZ files"
  ]
 },
 {
  "id": "IN-19",
  "text": "The exported duct curve shall match the published equations of the NASA and RAE test ducts to within 0.001 mm in every unit, and the CAD surface shall follow it to within 0.01 mm.",
  "passed": true,
  "evidence": [
   "NASA and RAE ducts, 101 points in five units: largest difference 0.00005 mm",
   "Largest gap to the exact duct: 0.0002 mm for the CAD surface, 0.0001 mm for the STEP curves"
  ]
 },
 {
  "id": "IN-20",
  "text": "The half section of a round inlet, revolved about its axis, shall give the volume of the CAD body to within 0.5%, for every export shape. Bent ducts are straightened along their centreline.",
  "passed": true,
  "evidence": [
   "57 half sections revolved: volumes within 0.08% of the CAD bodies, bent ducts included"
  ]
 },
 {
  "id": "IN-21",
  "text": "The speed and altitude map shall match the standard atmosphere and gas equations to within 0.1%, and give back the sized inlet at the design point.",
  "passed": true,
  "evidence": [
   "68 points on three maps: largest difference 3e-06. 10 points with a detached shock: airflow left blank",
   "Airflow at the design point: within 2e-16 of the airflow asked for"
  ]
 },
 {
  "id": "IN-22",
  "text": "A duct of fixed shape taken to another speed, altitude, airflow or length shall match the Python model to within 0.1%, balance momentum up to the lip, and give no answer where the duct chokes.",
  "passed": true,
  "evidence": [
   "150 conditions: largest difference 2e-13. 66 choked conditions: all left blank"
  ]
 }
];
