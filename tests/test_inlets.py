import json
import math
import pathlib
import random
import shutil
import struct
import subprocess

import pytest
from scipy.optimize import minimize

from mostlysubsonic import cone, duct, gas, inlet, metrics
from mostlysubsonic.atmosphere import atmosphere

ROOT = pathlib.Path(__file__).parents[1]


def cases(n, seed, mode, low=1.8, high=8):
    """Random inlets whose shocks all stay attached."""
    rnd, out = random.Random(seed), []
    while len(out) < n:
        M = round(rnd.uniform(low, high), 3)
        ramps = [round(rnd.uniform(2, 14), 2) for _ in range(rnd.randint(1, 4))]
        try:
            out.append((M, ramps, inlet.analyse(M, ramps, mode)))
        except gas.Detached:
            pass
    return out


# NACA Report 1135, Table II: M1, M2, p2/p1, T2/T1, pt2/pt1
NORMAL = [(1.5, .7011, 2.458, 1.320, .9298), (2, .5774, 4.500, 1.687, .7209),
          (3, .4752, 10.33, 2.679, .3283), (5, .4152, 29.00, 5.800, .06172)]


@pytest.mark.req("IN-01")
@pytest.mark.req("IN-02")
def test_normal_shock_table(evidence):
    err = max(abs(got / ref - 1) for row in NORMAL
              for got, ref in zip(gas.normal_shock(row[0]), row[1:]))
    assert err < 1e-3
    evidence(f"Normal shock tables, Mach 1.5 to 5: largest difference {err:.2%}")


@pytest.mark.req("IN-02")
def test_oblique_shock_limits(evidence):
    # Maximum turning angles for attached shocks, gamma = 1.4
    ref = {2: 22.97, 3: 34.07, 5: 41.12}
    err = max(abs(gas.theta(M, gas.beta_max(M)) / t - 1) for M, t in ref.items())
    b, M2, p, T, pt = gas.oblique_shock(3, 20)
    err = max(err, *(abs(a / r - 1) for a, r in ((b, 37.76), (M2, 1.994), (p, 3.771), (pt, .7960))))
    assert err < 1e-3
    evidence(f"Oblique shock charts: largest difference {err:.2%}")


@pytest.mark.req("IN-01")
def test_total_quantities_are_consistent(evidence):
    worst = 0
    for mode in ("ramjet", "scramjet"):
        for M, _, r in cases(150, 1, mode, 1.5):
            for s in r["stations"]:
                worst = max(worst, abs(s["T"] * gas.tt_t(s["M"]) / gas.tt_t(M) - 1),
                            abs(s["p"] * gas.pt_p(s["M"]) / gas.pt_p(M) / s["pt"] - 1))
    assert worst < 1e-9
    evidence("Total temperature conserved at every station of 300 random inlets")


@pytest.mark.req("IN-03")
def test_atmosphere(evidence):
    ref = {0: (288.15, 101325), 11000: (216.65, 22632), 20000: (216.65, 5474.9),
           32000: (228.65, 868.02), 47000: (270.65, 110.91)}
    err = max(abs(g / r - 1) for h, v in ref.items() for g, r in zip(atmosphere(h), v))
    assert err < 1e-3
    evidence(f"Five layer boundaries: largest difference {err:.3%}")


@pytest.mark.req("IN-04")
def test_every_shock_meets_the_lip(evidence):
    worst = 0
    for mode in ("ramjet", "scramjet"):
        for _, _, r in cases(150, 2, mode):
            g, st = r["geometry"], r["stations"]
            for i, (x, y) in enumerate(g["corners"]):
                wave = math.radians(st[i]["angle"] + st[i + 1]["beta"])
                miss = (g["lip"][0] - x) * math.sin(wave) - (g["lip"][1] - y) * math.cos(wave)
                worst = max(worst, abs(miss))
    assert worst < 1e-9
    evidence("300 random inlets: every ramp shock passes through the lip")


@pytest.mark.req("IN-05")
def test_throat_conserves_mass(evidence):
    worst = 0
    for mode in ("ramjet", "scramjet"):
        for M, _, r in cases(150, 3, mode):
            flux = r["M2"] * r["p"] / math.sqrt(r["T"]) / M
            worst = max(worst, abs(flux * r["geometry"]["throat"] - 1))
    assert worst < 1e-4
    evidence(f"300 random inlets: largest mass imbalance {worst:.0e}")


@pytest.mark.req("IN-06")
def test_optimum_against_direct_search(evidence):
    worst = 0
    for M, n in ((1.8, 1), (2, 2), (2.5, 2), (3, 3), (4, 3)):
        best = inlet.analyse(M, inlet.optimum_ramps(M, n))["recovery"]

        def loss(x):
            try:
                return -inlet.march(M, list(x), "ramjet")[-1]["pt"] if min(x) > 0 else 0
            except gas.Detached:
                return 0
        direct = -min(minimize(loss, [s] * n, method="Nelder-Mead",
                               options=dict(xatol=1e-7, fatol=1e-12, maxiter=9000)).fun
                      for s in (5, 8, 11))
        worst = max(worst, abs(direct / best - 1))
    assert worst < 1e-4
    evidence(f"Free search over every ramp angle, 5 inlets: largest gap {worst:.0e}")


@pytest.mark.req("IN-07")
def test_ke_efficiency_from_first_principles(evidence):
    worst = 0
    for M, _, r in cases(200, 4, "scramjet"):
        # Expand from the exit state back to ambient pressure and compare speeds squared
        Mx2 = 2 / .4 * ((gas.pt_p(r["M2"]) * r["p"]) ** (.4 / 1.4) - 1)
        Tx = gas.tt_t(M) / gas.tt_t(math.sqrt(Mx2))
        worst = max(worst, abs(Mx2 * Tx / M ** 2 - r["ke"]))
    assert worst < 1e-9
    evidence("200 random inlets match a direct expansion to ambient pressure")


@pytest.mark.req("IN-07")
def test_perfect_inlet_has_no_loss():
    assert metrics.ke_efficiency(3, 1.0) == 1


@pytest.mark.req("IN-08")
def test_off_design_capture_conserves_mass(evidence):
    worst = n = 0
    for M, ramps, d in cases(150, 5, "ramjet"):
        assert abs(inlet.off_design(M, d, ramps)["capture"] - 1) < 1e-9
        for f in (.98, .95, .9, .8):
            try:
                o = inlet.off_design(M * f, d, ramps)
                s = inlet.march(M * f, ramps, "ramjet")[-2]
            except gas.Detached:
                continue
            flux = s["M"] * s["p"] / math.sqrt(s["T"]) * d["geometry"]["entry"] / (M * f)
            worst, n = max(worst, abs(flux - o["capture"])), n + 1
            assert o["capture"] < 1
    assert worst < 1e-4
    evidence(f"{n} off-design points: streamline and mass-flow captures differ by {worst:.0e}")


@pytest.mark.req("IN-09")
@pytest.mark.parametrize("M, ramps, mode", [(2, [25], "ramjet"), (1.5, [10, 10], "ramjet"),
                                            (3, [10, 10, 10], "scramjet")])
def test_detached_shocks_are_refused(M, ramps, mode, evidence):
    with pytest.raises(gas.Detached) as e:
        inlet.analyse(M, ramps, mode)
    assert str(e.value)
    if M == 2:
        evidence("Over-turned inlets raise an error that names the limit")


@pytest.mark.req("IN-10")
def test_web_version_matches(evidence, tmp_path):
    jobs = [dict(M=M, ramps=r, mode=mode) for mode in ("ramjet", "scramjet")
            for M, r, _ in cases(100, 6, mode)]
    opt = [dict(M=M, n=n) for M in (1.8, 2.5, 3, 5) for n in (1, 2, 3)]
    out = run_js(tmp_path, jobs=jobs, opt=opt)
    worst = 0
    for j, w in zip(jobs, out["jobs"]):
        r = inlet.analyse(j["M"], j["ramps"], j["mode"])
        pairs = [(r[k], w[k]) for k in ("recovery", "M2", "p", "T", "ke", "comp", "contraction")]
        try:
            pairs.append((inlet.off_design(j["M"] * .95, r, j["ramps"], j["mode"])["capture"], w["capture"]))
        except gas.Detached:
            assert w["capture"] is None
        worst = max(worst, *(abs(a / b - 1) for a, b in pairs))
    for o, w in zip(opt, out["opt"]):
        # The optimum is flat, so compare the recovery reached and allow 0.001 deg on the angles
        best = inlet.optimum_ramps(o["M"], o["n"])
        assert max(abs(a - b) for a, b in zip(best, w)) < 1e-3
        a, b = (inlet.analyse(o["M"], x)["recovery"] for x in (best, w))
        worst = max(worst, abs(a / b - 1))
    assert worst < 1e-6
    evidence(f"{len(jobs)} inlets and {len(opt)} optimisations: largest difference {worst:.0e}")


def run_js(tmp_path, **jobs):
    if not shutil.which("node"):
        pytest.skip("Node.js is not installed")
    f = tmp_path / "jobs.json"
    f.write_text(json.dumps(jobs), encoding="utf-8")
    out = subprocess.check_output(["node", str(ROOT / "tools/run_js.js"), str(f)])
    return json.loads(out.decode("utf-8"))


def random_ducts(n, seed):
    rnd, out = random.Random(seed), []
    while len(out) < n:
        d = dict(throat_mach=rnd.uniform(.3, .75), D=rnd.uniform(.05, 1.5), length=rnd.uniform(2, 8), area_ratio=rnd.uniform(1, 1.9),
                 pt=rnd.uniform(2e4, 2e5), Tt=rnd.uniform(220, 400), kind=rnd.choice(["arcs", "cosine"]), rough=rnd.choice([0, 1e-5]))
        d["offset"] = d["length"] * rnd.uniform(0, .3)
        try:
            out.append((d, duct.analyse(**d, n=60)))
        except duct.Choked:
            pass
    return out


@pytest.mark.req("IN-11")
def test_s_duct_against_measurements(evidence):
    def fit(t):
        a, b = 0, 3
        for _ in range(40):
            m = (a + b) / 2
            a, b = (m, b) if duct.analyse(**t["args"], bend=m)["recovery"] > t["recovery"] else (a, m)
        return a
    (n1, t1), (n2, t2) = duct.TESTS.items()
    for name, t, other in ((n1, t1, t2), (n2, t2, t1)):
        got = duct.analyse(**t["args"], bend=fit(other))["recovery"]
        assert abs(got - t["recovery"]) < .005
        evidence(f"{name}: measured {t['recovery']:.2%}, predicted {got:.2%}")
    assert abs((fit(t1) + fit(t2)) / 2 - duct.BEND) < 1e-3


@pytest.mark.req("IN-12")
def test_friction_against_fanno(evidence):
    def fanno(M, g=1.4):
        return (1 - M * M) / (g * M * M) + (g + 1) / (2 * g) * math.log((g + 1) * M * M / (2 + (g - 1) * M * M))

    def pt_star(M):
        return ((1 + .2 * M * M) / 1.2) ** 3 / M
    worst = 0
    for M in (.3, .45, .6, .7):
        f = .02
        real, duct.friction_factor = duct.friction_factor, lambda Re, rough: f
        try:
            r = duct.analyse(M, .2, 8, 0, 1.0, 1e5, 300)
        finally:
            duct.friction_factor = real
        a, b = M, 1.0
        for _ in range(60):
            m = (a + b) / 2
            a, b = (m, b) if fanno(M) - fanno(m) < f * 8 else (a, m)
        worst = max(worst, abs(r["M2"] / a - 1), abs(r["recovery"] / (pt_star(a) / pt_star(M)) - 1))
    assert worst < 1e-3
    evidence(f"Four inlet Mach numbers over 8 diameters: largest difference {worst:.0e}")


@pytest.mark.req("IN-13")
def test_cone_flow_against_published_values(evidence):
    # Mach, cone, surface Mach, surface pressure ratio. The first is NASA Glenn's validation case
    worst = 0
    for M, c, Ms, p in ((2.35, 10, 2.1468, 1.3739), (2, 20, 1.5677, 1.9115)):
        b = cone.shock_angle(M, c)
        ms = cone.field(M, b)[-1][1]
        ps = gas.normal_shock(M * math.sin(math.radians(b)))[3] * gas.pt_p(M) / gas.pt_p(ms)
        worst = max(worst, abs(ms / Ms - 1), abs(ps / p - 1))
    assert worst < 1e-3
    evidence(f"Surface Mach number and pressure on two published cones: largest difference {worst:.3%}")


@pytest.mark.req("IN-13")
def test_spike_entry_conserves_mass(evidence):
    worst = max(abs(cone.best(M)["capture"] - 1) for M in (1.4, 1.7, 2, 2.5, 3, 4, 5))
    assert worst < 1e-3
    evidence(f"Mass through the entry at seven Mach numbers: largest imbalance {worst:.4%}")


@pytest.mark.req("IN-14")
def test_impossible_ducts_are_refused(evidence):
    D, pt, Tt = .2, 1e5, 290
    most = duct.flow_function(1) * math.pi * D * D / 4 * pt / math.sqrt(duct.R * Tt)
    assert duct.mach_for(most * .999, D, pt, Tt) < 1
    with pytest.raises(duct.Choked, match="at most"):
        duct.mach_for(most * 1.001, D, pt, Tt)
    with pytest.raises(duct.Choked):  # friction alone chokes this one
        duct.analyse(.85, .05, 60, 0, 1.0, pt, Tt)
    with pytest.raises(gas.Detached, match="blunt"):
        cone.shock_angle(1.5, 40)
    evidence("Too much air, a duct that chokes from friction and a cone too blunt are all refused with a reason")


@pytest.mark.req("IN-15")
def test_sized_inlets_pass_the_airflow(evidence, tmp_path):
    rnd, asks = random.Random(8), []
    for _ in range(60):
        t = rnd.choice(["s", "straight", "cone", "ramp"])
        sub = t in ("s", "straight")
        asks.append(dict(type=t, M=rnd.uniform(0, 1.5) if sub else rnd.uniform(1.6, 4.5), h=rnd.uniform(0, 20), mdot=rnd.uniform(.5, 80)))
    out = run_js(tmp_path, asks=asks)["asks"]
    worst = 0
    for q, r in zip(asks, out):
        T, p = atmosphere(q["h"] * 1000)[:2]
        if "D" in r:  # throat diameter back to airflow, through Python
            M = q["M"]
            pt = p * gas.pt_p(M) * (gas.normal_shock(M)[3] if M > 1 else 1)
            got = duct.analyse(.6, r["D"] / 1000, 4, 0, 1.2, pt, T * gas.tt_t(M), n=5)["mdot"]
        else:
            got = p / (287.05287 * T) * q["M"] * math.sqrt(1.4 * 287.05287 * T) * r["area"]
        worst = max(worst, abs(got / q["mdot"] - 1))
    assert worst < 1e-3
    evidence(f"60 random requests across four inlet types: largest error {worst:.0e}")


@pytest.mark.req("IN-10")
def test_web_ducts_and_spikes_match(evidence, tmp_path):
    ducts = random_ducts(40, 9)
    names = dict(throat_mach="throatMach", area_ratio="ar")
    out = run_js(tmp_path, ducts=[dict({names.get(k, k): v for k, v in d.items()}, n=60) for d, _ in ducts], spikes=[1.4, 2, 3, 4.5])
    worst = max(abs(r[k] / w[k] - 1) for (_, r), w in zip(ducts, out["ducts"]) for k in w)
    for M, w in zip((1.4, 2, 3, 4.5), out["spikes"]):
        r = cone.best(M)
        worst = max(worst, *(abs(r[k] / w[k] - 1) for k in ("recovery", "capture")))
    assert worst < 1e-6
    evidence(f"40 S-ducts and 4 spikes: largest difference {worst:.0e}")


@pytest.mark.req("IN-16")
def test_cad_files_are_valid_solids(evidence, tmp_path):
    pytest.importorskip("OCP", reason="needs cadquery-ocp")
    from OCP.BRepCheck import BRepCheck_Analyzer
    from OCP.BRepGProp import BRepGProp
    from OCP.GProp import GProp_GProps
    from OCP.STEPControl import STEPControl_Reader
    from OCP.TopAbs import TopAbs_SOLID
    from OCP.TopExp import TopExp_Explorer
    out = run_js(tmp_path, solids=str(tmp_path))["solids"]
    worst = 0
    for name, volume in out.items():
        reader = STEPControl_Reader()
        reader.ReadFile(str(tmp_path / f"{name}.step"))
        reader.TransferRoots()
        shape, props = reader.OneShape(), GProp_GProps()
        assert BRepCheck_Analyzer(shape).IsValid() and TopExp_Explorer(shape, TopAbs_SOLID).More(), name
        BRepGProp.VolumeProperties_s(shape, props)
        worst = max(worst, abs(props.Mass() / volume - 1))
        # Every edge of the STL must be shared by exactly two triangles, in opposite directions
        raw = (tmp_path / f"{name}.stl").read_bytes()
        n, edges = struct.unpack_from("<I", raw, 80)[0], {}
        for i in range(n):
            v = [struct.unpack_from("<3f", raw, 84 + 50 * i + 12 * k) for k in (1, 2, 3)]
            for a, b in ((0, 1), (1, 2), (2, 0)):
                edges[v[a], v[b]] = edges.get((v[a], v[b]), 0) + 1
        assert all(edges.get((b, a)) == c for (a, b), c in edges.items()), name
    assert worst < 5e-3
    evidence(f"{len(out)} STEP files opened in OpenCASCADE: all valid, volumes within {worst:.2%}")
    evidence(f"{len(out)} STL files: all closed")


@pytest.mark.req("IN-17")
def test_sharp_lip_against_naca_1193(evidence, tmp_path):
    assert round(duct.sharp_lip(0, 1), 2) == .79
    assert duct.sharp_lip(.5, .5) == duct.sharp_lip(.8, .5) == 1
    evidence(f"Choked and standing still: {duct.sharp_lip(0, 1):.1%}, report 79%")
    # Momentum balance over the captured stream, written out separately
    pairs, worst = [(a / 10, b / 10) for a in range(10) for b in range(a + 1, 11)], 0
    for M0, M1 in pairs:
        p1 = duct.sharp_lip(M0, M1) * gas.pt_p(M0) / gas.pt_p(M1)
        speed = math.sqrt(gas.tt_t(M0) / gas.tt_t(M1)) * M1       # V1 over the outside speed of sound
        flow = 1.4 * p1 * M1 * math.sqrt(gas.tt_t(M1) / gas.tt_t(M0))
        worst = max(worst, abs(p1 - 1 + flow * (speed - M0)))
    assert worst < 1e-9
    evidence(f"Momentum balances at {len(pairs)} speed pairs: largest error {worst:.0e}")
    out = run_js(tmp_path, sharp=pairs)["sharp"]
    assert max(abs(a - duct.sharp_lip(*p)) for a, p in zip(out, pairs)) < 1e-12


def solid_of(points, width=None):
    """Volume of an outline pushed out by a width, or spun about y = 0 (Pappus)."""
    area = moment = 0
    for (x0, y0), (x1, y1) in zip(points, points[1:] + points[:1]):
        cross = x0 * y1 - x1 * y0
        area, moment = area + cross / 2, moment + cross * (y0 + y1) / 6
    return abs(area) * width if width else 2 * math.pi * abs(moment)


@pytest.mark.req("IN-18")
def test_coordinates_match_the_solid(evidence, tmp_path):
    ezdxf = pytest.importorskip("ezdxf", reason="needs ezdxf")
    out = run_js(tmp_path, coords=str(tmp_path))["coords"]
    side = {t: {o[0]: o[1] for o in r["side"]} for t, r in out.items()}
    spike = [p for p in side["cone"]["Spike"] if p[1] >= 0]
    spike += [[spike[-1][0], 0], [spike[0][0], 0]]           # close the half outline along the axis
    pairs = [(solid_of(side["straight"]["Upper wall"]), out["straight"]["volume"]["wall"]),
             (solid_of(spike), out["cone"]["volume"]["spike"]),
             (solid_of(side["cone"]["Cowl upper"]), out["cone"]["volume"]["cowl"]),
             (solid_of(side["ramp"]["Ramp"], 400), out["ramp"]["volume"]["ramp"]),
             (solid_of(side["ramp"]["Cowl"], 400), out["ramp"]["volume"]["cowl"])]
    worst = max(abs(a / b - 1) for a, b in pairs)
    assert worst < 5e-3
    evidence(f"Solids rebuilt from {len(pairs)} side views: volumes within {worst:.2%}")
    # The inside of a duct lip is a quarter ellipse: depth from the lip area ratio, length twice that
    depth = 200 * (math.sqrt(1.3) - 1)
    for x, y in out["s"]["inside"]:
        assert abs((x / (2 * depth)) ** 2 + ((200 + depth - y) / depth) ** 2 - 1) < 1e-9
    count = 0
    for t, r in out.items():
        lip = [tuple(map(float, l.split(",")[1:3])) for l in r["lip"].split()[1:]]
        assert lip == [tuple(round(v, 4) + 0.0 for v in p) for p in r["inside"] + r["outside"]]
        xyz = {tuple(map(float, l.split("\t")[:2])) for l in r["xyz"].strip().splitlines()}
        assert xyz == set(lip)
        for name, want in (("lip", [r["inside"], r["outside"]]), ("side", [o[1] for o in r["side"]])):
            doc = ezdxf.readfile(tmp_path / f"{t}_{name}.dxf")
            assert not doc.audit().errors
            for line, pts in zip(doc.modelspace(), want, strict=True):
                got = [v.dxf.location for v in line.vertices]
                assert len(got) == len(pts) and all(math.dist((g.x, g.y), p) < 1e-3 for g, p in zip(got, pts))
                count += len(got)
    evidence(f"{count} DXF points read back with ezdxf: all match the CSV and XYZ files")
