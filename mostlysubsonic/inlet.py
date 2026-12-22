"""2D external-compression inlets with shock-on-lip geometry.

mode "ramjet":   n ramp shocks, then a normal shock at the cowl lip.
mode "scramjet": n ramp shocks, then one cowl shock that turns the flow back to axial.

The ramp leading edge is the origin and the capture height is 1.
"""
from math import asin, cos, degrees, radians, sin, tan

from . import gas
from .metrics import compression_efficiency, ke_efficiency


def march(M0, ramps, mode, g=1.4):
    """March through every shock. Returns the list of stations, freestream first."""
    out = [dict(name="Freestream", M=M0, p=1.0, T=1.0, pt=1.0, angle=0.0, beta=None)]

    def add(name, M, p, T, pt, angle, beta):
        s = out[-1]
        out.append(dict(name=name, M=M, p=s["p"] * p, T=s["T"] * T, pt=s["pt"] * pt,
                        angle=angle, beta=beta))

    for i, th in enumerate(ramps):
        b, M, p, T, pt = gas.oblique_shock(out[-1]["M"], th, g)
        add(f"Ramp {i + 1}", M, p, T, pt, out[-1]["angle"] + th, b)
    if out[-1]["M"] <= 1:
        raise gas.Detached("The flow is subsonic before it reaches the cowl")
    if mode == "ramjet":
        M, p, T, pt = gas.normal_shock(out[-1]["M"], g)
        add("Normal shock", M, p, T, pt, out[-1]["angle"], 90.0)
    else:
        b, M, p, T, pt = gas.oblique_shock(out[-1]["M"], out[-1]["angle"], g)
        add("Cowl shock", M, p, T, pt, 0.0, b)
        if M <= 1:
            raise gas.Detached("The flow is subsonic after the cowl shock, so it does not stay supersonic")
    return out


def _meet(P, a, Q, b):
    """Intersection of the line through P at angle a with the line through Q at angle b."""
    ca, sa, cb, sb = (f(radians(x)) for x in (a, b) for f in (cos, sin))
    t = ((Q[0] - P[0]) * sb - (Q[1] - P[1]) * cb) / (ca * sb - sa * cb)
    return P[0] + t * ca, P[1] + t * sa


def geometry(stations, mode):
    """Place every ramp corner so that its shock meets the cowl lip."""
    ramps = stations[1:-1]
    lip = (1 / tan(radians(ramps[0]["beta"])), 1.0)
    corners = [(0.0, 0.0)]
    for before, after in zip(ramps, ramps[1:]):
        corners.append(_meet(corners[-1], before["angle"], lip, before["angle"] + after["beta"]))
    end, last = corners[-1], ramps[-1]["angle"]
    if mode == "ramjet":
        shoulder = _meet(end, last, lip, last + 90)
        throat = ((lip[0] - shoulder[0]) ** 2 + (lip[1] - shoulder[1]) ** 2) ** 0.5
        entry = throat
    else:
        shoulder = _meet(end, last, lip, last - stations[-1]["beta"])
        throat = lip[1] - shoulder[1]
        foot = _meet(end, last, lip, last + 90)
        entry = ((lip[0] - foot[0]) ** 2 + (lip[1] - foot[1]) ** 2) ** 0.5
    return dict(lip=lip, corners=corners, shoulder=shoulder, throat=throat, entry=entry)


def analyse(M0, ramps, mode="ramjet", g=1.4):
    """Full on-design solution."""
    st = march(M0, ramps, mode, g)
    geo = geometry(st, mode)
    end = st[-1]
    r = dict(stations=st, geometry=geo, recovery=end["pt"], M2=end["M"], p=end["p"], T=end["T"],
             ke=ke_efficiency(M0, end["pt"], g),
             comp=compression_efficiency(M0, end["pt"], end["T"], g),
             contraction=1 / geo["throat"])
    if mode == "scramjet":
        r["internal"] = geo["entry"] / geo["throat"]
        r["kantrowitz"] = gas.area_ratio(gas.normal_shock(st[-2]["M"], g)[0], g)
        r["self_starting"] = r["internal"] <= r["kantrowitz"]
    return r


def _equal_strength(M0, n, Mn, g):
    """Turning angles of n successive shocks that share the normal Mach number Mn."""
    M, ths = M0, []
    for _ in range(n):
        if M <= Mn:
            return None
        b = degrees(asin(Mn / M))
        if b > gas.beta_max(M, g):
            return None
        th = gas.theta(M, b, g)
        M = gas.normal_shock(Mn, g)[0] / sin(radians(b - th))
        ths.append(th)
    return ths if M > 1 else None


def optimum_ramps(M0, n, g=1.4):
    """Ramp angles for the highest recovery ahead of a normal shock (Oswatitsch, 1944).

    Oswatitsch showed the best oblique shocks all have the same strength, which leaves
    one unknown. It is searched here on a grid and then by golden section.
    """
    def recovery(Mn):
        ths = _equal_strength(M0, n, Mn, g)
        return march(M0, ths, "ramjet", g)[-1]["pt"] if ths else 0.0

    k = 200
    grid = [1 + (M0 - 1) * i / k for i in range(1, k)]
    i = max(range(len(grid)), key=lambda j: recovery(grid[j]))
    a, b = grid[max(i - 1, 0)], grid[min(i + 1, len(grid) - 1)]
    r = (5 ** 0.5 - 1) / 2
    for _ in range(60):
        c, d = b - r * (b - a), a + r * (b - a)
        if recovery(c) > recovery(d):
            b = d
        else:
            a = c
    return _equal_strength(M0, n, (a + b) / 2, g)


def equal_strength_ramps(M0, n, total, g=1.4):
    """n ramps of equal shock strength that add up to a given total turning angle."""
    lo, hi = 1.0, M0
    for _ in range(80):
        mid = (lo + hi) / 2
        ths = _equal_strength(M0, n, mid, g)
        if ths and sum(ths) < total:
            lo = mid
        else:
            hi = mid
    return _equal_strength(M0, n, lo, g)


def off_design(M, design, ramps, mode="ramjet", g=1.4):
    """Recovery and capture ratio of a fixed inlet below its design Mach number.

    The capture streamline is traced back from the lip, turning at each ramp shock.
    """
    st = march(M, ramps, mode, g)
    geo, y, x = design["geometry"], 1.0, design["geometry"]["lip"][0]
    for i in range(len(ramps), 0, -1):
        wave = st[i - 1]["angle"] + st[i]["beta"]
        ahead = x
        x, y = _meet((x, y), st[i]["angle"], geo["corners"][i - 1], wave)
        if x >= ahead + 1e-9:
            raise gas.Detached("The ramp shocks merge ahead of the cowl")
    return dict(M=M, recovery=st[-1]["pt"], capture=y)
