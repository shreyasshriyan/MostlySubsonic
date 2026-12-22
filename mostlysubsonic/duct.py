"""Subsonic S-duct between the throat and the engine face, in one dimension.

Written from open sources only. The two shapes are published test ducts:
  "arcs"    two equal circular arcs, NASA TM 105809 (Wellborn, Reichert and Okiishi, 1992)
  "cosine"  half a cosine wave, RAE M2129 (AGARD test case)

Friction is integrated along the duct with the local Mach number. Bends drive swirl whose
speed grows with the turning angle, so its energy, lost by the engine face, grows with the
angle squared. BEND is the one fitted number. It comes from the two test ducts.
"""
from math import atan, cos, degrees, exp, log10, pi, sin, sqrt, tan

from . import gas

R = 287.05287
BEND = 0.5051  # loss over throat dynamic pressure, per radian squared of the steepest angle


class Choked(ValueError):
    """The throat cannot pass the mass flow asked for."""


def flow_function(M, g=1.4):
    """mdot sqrt(R Tt) / (A pt)."""
    return sqrt(g) * M * gas.tt_t(M, g) ** (-(g + 1) / (2 * (g - 1)))


def subsonic_mach(F, g=1.4):
    if F > flow_function(1, g) * (1 + 1e-12):
        raise Choked
    lo, hi = 0.0, 1.0
    for _ in range(60):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if flow_function(mid, g) < F else (lo, mid)
    return (lo + hi) / 2


def viscosity(T):
    """Sutherland's law for air."""
    return 1.716e-5 * (T / 273.15) ** 1.5 * (273.15 + 110.4) / (T + 110.4)


def friction_factor(Re, rough):
    """Darcy friction factor. Haaland (1983) when turbulent, 64/Re when laminar."""
    return 64 / Re if Re < 2300 else (-1.8 * log10((rough / 3.7) ** 1.11 + 6.9 / Re)) ** -2


def shape(length, offset, area_ratio, kind="arcs", n=200):
    """Centreline and radius in throat diameters: list of (x, y, radius, distance, angle)."""
    r1, r2 = 0.5, 0.5 * sqrt(area_ratio)
    out, s = [], 0.0
    half = 2 * atan(offset / length)
    for i in range(n + 1):
        u = i / n
        x = u * length
        if kind == "cosine":
            y = offset / 2 * (1 - cos(pi * u))
            a = atan(pi / 2 * offset / length * sin(pi * u))
            k = 3 * (1 - u) ** 4 - 4 * (1 - u) ** 3 + 1
        elif offset == 0:
            y, a, k = 0.0, 0.0, 3 * u ** 2 - 2 * u ** 3
        else:
            # Equal steps along the arcs. t runs 0 to 1 over both
            rad, first = length / (2 * sin(half)), u <= 0.5
            a = 2 * half * (u if first else 1 - u)
            x = rad * sin(a) if first else length - rad * sin(a)
            y = rad * (1 - cos(a)) if first else offset - rad * (1 - cos(a))
            k = 3 * u ** 2 - 2 * u ** 3
        if out:
            s += sqrt((x - out[-1][0]) ** 2 + (y - out[-1][1]) ** 2)
        out.append((x, y, r1 + (r2 - r1) * k, s, a))
    return out


def analyse(throat_mach, D, length, offset, area_ratio, pt, Tt, kind="arcs", rough=0.0,
            bend=BEND, g=1.4, n=200):
    """March from the throat (diameter D, metres) to the engine face.

    length and offset are in throat diameters, rough in metres, pt in Pa, Tt in K.
    """
    pts = shape(length, offset, area_ratio, kind, n)
    F, area = flow_function(throat_mach, g), pi * D * D / 4
    mdot = F * area * pt / sqrt(R * Tt)
    q1 = g / 2 * throat_mach ** 2 / gas.pt_p(throat_mach, g)  # over pt
    turn = max(p[4] for p in pts)
    lost, total = bend * turn ** 2 * q1, pts[-1][3]

    def slope(P, r, extra):
        M = subsonic_mach(F / (P * 4 * r * r), g)
        d = 2 * r * D
        Re = 4 * mdot / (pi * d * viscosity(Tt / gas.tt_t(M, g)))
        # Exact for friction with no heat added: d(pt)/pt = -(g/2) M^2 f ds/D
        return -g / 2 * M * M * P * friction_factor(Re, rough / d) / (2 * r) - extra

    out = {}
    for name, extra in (("best", 0.0), ("estimate", lost / total)):
        P, line = 1.0, []
        for i, (x, y, r, s, a) in enumerate(pts):
            if i:
                h, r0 = s - pts[i - 1][3], pts[i - 1][2]
                k1 = slope(P, r0, extra)
                k2 = slope(P + h * k1, r, extra)
                P += h * (k1 + k2) / 2
            M = subsonic_mach(F / (P * 4 * r * r), g)
            line.append(dict(s=s, M=M, pt=P, p=P / gas.pt_p(M, g)))
        out[name] = line
    end = out["estimate"][-1]
    return dict(mdot=mdot, choke=mdot * flow_function(1, g) / F, recovery=end["pt"], M2=end["M"],
                p2=end["p"], best=out["best"][-1]["pt"], turn=degrees(turn), lines=out, shape=pts,
                Re=4 * mdot / (pi * D * viscosity(Tt / gas.tt_t(throat_mach, g))))


def mach_for(mdot, D, pt, Tt, g=1.4):
    """Throat Mach number that passes mdot in kg/s."""
    area = pi * D * D / 4
    try:
        return subsonic_mach(mdot * sqrt(R * Tt) / (area * pt), g)
    except Choked:
        most = flow_function(1, g) * area * pt / sqrt(R * Tt)
        raise Choked(f"This throat passes {most:.3g} kg/s at most") from None


def sharp_lip(M0, M1, g=1.4):
    """Recovery just inside a perfectly sharp lip, the worst a lip can do.

    M0 is the flight Mach number and M1 the one inside. Fradenburgh and Wyatt, NACA Report
    1193: a sharp edge has no area for suction to act on, so momentum has to balance without
    it. Slower air than M0 inside spills with no loss.
    """
    t = gas.tt_t(M1, g) / gas.tt_t(M0, g)
    p = 1 / (1 + g * M1 * M1 - g * M0 * M1 * sqrt(t))
    return min(1.0, p * t ** (g / (g - 1))) if M1 > M0 else 1.0


# Published tests. recovery is measured and area averaged at the engine face.
TESTS = {
    "NASA S-duct": dict(args=dict(throat_mach=0.6, D=0.2042, length=5.0, offset=1.3397, area_ratio=(12.57 / 10.21) ** 2,
                                  pt=111300, Tt=296, kind="arcs"), recovery=0.9671),
    # Throat Mach from the published mass flow ratio of 1.9382 on a 144 mm lip at Mach 0.204
    "RAE M2129": dict(args=dict(throat_mach=0.588, D=0.1288, length=457.2 / 128.8, offset=137.16 / 128.8,
                                area_ratio=(152.4 / 128.8) ** 2, pt=105139.5, Tt=293.7, kind="cosine"), recovery=0.9744),
}
