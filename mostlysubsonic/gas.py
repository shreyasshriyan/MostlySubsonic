"""Shock and isentropic relations for a calorically perfect gas. Angles in degrees."""
from math import asin, atan, cos, degrees, radians, sin, sqrt, tan


class Detached(ValueError):
    """The flow cannot turn this far through an attached shock."""


def tt_t(M, g=1.4):
    """Total to static temperature ratio."""
    return 1 + (g - 1) / 2 * M * M


def pt_p(M, g=1.4):
    """Total to static pressure ratio."""
    return tt_t(M, g) ** (g / (g - 1))


def area_ratio(M, g=1.4):
    """A/A* of isentropic flow at Mach M."""
    return (2 / (g + 1) * tt_t(M, g)) ** ((g + 1) / (2 * (g - 1))) / M


def normal_shock(M1, g=1.4):
    """Return M2, p2/p1, T2/T1, pt2/pt1 across a normal shock."""
    m = M1 * M1
    M2 = sqrt((1 + (g - 1) / 2 * m) / (g * m - (g - 1) / 2))
    p = 1 + 2 * g / (g + 1) * (m - 1)
    r = (g + 1) * m / ((g - 1) * m + 2)
    pt = r ** (g / (g - 1)) * p ** (-1 / (g - 1))
    return M2, p, p / r, pt


def theta(M, beta, g=1.4):
    """Flow turning angle produced by a shock at wave angle beta."""
    b = radians(beta)
    n = (M * sin(b)) ** 2 - 1
    d = M * M * (g + cos(2 * b)) + 2
    return degrees(atan(2 / tan(b) * n / d))


def beta_max(M, g=1.4):
    """Wave angle at which the turning angle is largest (NACA 1135, eq. 168)."""
    m = M * M
    s2 = ((g + 1) / 4 * m - 1
          + sqrt((g + 1) * ((g + 1) * m * m / 16 + (g - 1) * m / 2 + 1))) / (g * m)
    return degrees(asin(sqrt(s2)))


def beta_weak(M, th, g=1.4):
    """Weak-shock wave angle for turning angle th."""
    if M <= 1:
        raise Detached("The flow is no longer supersonic")
    lo, hi = degrees(asin(1 / M)), beta_max(M, g)
    if th > theta(M, hi, g):
        raise Detached(f"{th:.1f} deg is more than Mach {M:.2f} can turn "
                       f"({theta(M, hi, g):.1f} deg)")
    for _ in range(60):
        mid = (lo + hi) / 2
        if theta(M, mid, g) < th:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def oblique_shock(M1, th, g=1.4):
    """Return beta, M2, p2/p1, T2/T1, pt2/pt1 across an attached weak oblique shock."""
    b = beta_weak(M1, th, g)
    Mn2, p, T, pt = normal_shock(M1 * sin(radians(b)), g)
    return b, Mn2 / sin(radians(b - th)), p, T, pt
