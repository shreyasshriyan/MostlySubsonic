"""Spike inlet: one cone, then a normal shock at the cowl lip. The cone shock meets the lip.

The flow behind a cone shock is found from the Taylor-Maccoll equation (Taylor and Maccoll,
1933). It is integrated from the shock to the surface, where the flow across the rays is zero.
The spike tip is the origin and the lip radius is 1.
"""

from math import asin, atan2, cos, degrees, pi, radians, sin, sqrt, tan

from . import gas


def field(M0, beta, g=1.4, n=120):
    """Flow between a cone shock at angle beta (degrees) and the surface.

    Returns rays from shock to surface: (ray angle, Mach number, flow angle), in degrees.
    """
    b, d = radians(beta), radians(gas.theta(M0, beta, g))
    M2 = gas.normal_shock(M0 * sin(b), g)[0] / sin(b - d)
    v = (2 / ((g - 1) * M2 * M2) + 1) ** -0.5
    y = (v * cos(b - d), -v * sin(b - d))

    def slope(t, r, w):
        a = (g - 1) / 2 * (1 - r * r - w * w)
        return w, (w * w * r - a * (2 * r + w / tan(t))) / (a - w * w)

    def ray(t, r, w):
        q = r * r + w * w
        return degrees(t), sqrt(2 / (g - 1) * q / (1 - q)), degrees(t + atan2(w, r))

    t, out, h = b, [ray(b, *y)], -b / n
    while t + h > 1e-3:
        k1 = slope(t, *y)
        k2 = slope(t + h / 2, y[0] + h / 2 * k1[0], y[1] + h / 2 * k1[1])
        k3 = slope(t + h / 2, y[0] + h / 2 * k2[0], y[1] + h / 2 * k2[1])
        k4 = slope(t + h, y[0] + h * k3[0], y[1] + h * k3[1])
        z = [y[i] + h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]) for i in (0, 1)]
        if z[1] >= 0:  # passed the surface: shorten the step to land on it
            if h > -1e-9:
                out.append(ray(t, *y))
                return out
            h /= 2
            continue
        t, y = t + h, z
        out.append(ray(t, *y))
    return out


def shock_angle(M0, cone, g=1.4):
    """Weak shock angle for a cone half angle, both in degrees."""
    lo, hi = degrees(asin(1 / M0)) + 1e-3, gas.beta_max(M0, g)
    if field(M0, hi, g)[-1][0] < cone:
        raise gas.Detached(f"A {cone:.1f} degree cone is too blunt for Mach {M0:.2f}")
    for _ in range(45):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if field(M0, mid, g)[-1][0] < cone else (lo, mid)
    return (lo + hi) / 2


def analyse(M0, beta, g=1.4):
    """On-design inlet for a shock angle. The entry runs from the lip square onto the cone."""
    rays = field(M0, beta, g)
    pt_shock = gas.normal_shock(M0 * sin(radians(beta)), g)[3]
    cone = radians(rays[-1][0])
    lip = (1 / tan(radians(beta)), 1.0)
    along = lip[0] * cos(cone) + lip[1] * sin(cone)
    foot = (along * cos(cone), along * sin(cone))
    # Points of the entry on each ray
    pts = []
    for ray, M, flow in rays:
        t = radians(ray)
        d = along / cos(t - cone)
        pts.append((d * cos(t), d * sin(t), M, radians(flow)))
    if min(p[2] for p in pts) <= 1:
        raise gas.Detached("The flow on the cone is subsonic")

    def flux(M):  # rho V over its freestream value
        return pt_shock * M / M0 * (gas.tt_t(M0, g) / gas.tt_t(M, g)) ** ((g + 1) / (2 * (g - 1)))

    m = mpt = mM = 0.0
    for (x0, r0, Ma, fa), (x1, r1, Mb, fb) in zip(pts, pts[1:]):
        dx, dr = x1 - x0, r1 - r0
        part = pi * (r0 + r1) * sum(flux(M) * (-dr * cos(f) + dx * sin(f)) for M, f in ((Ma, fa), (Mb, fb))) / 2
        m += part
        mM += part * (Ma + Mb) / 2
        mpt += part * (gas.normal_shock(Ma, g)[3] + gas.normal_shock(Mb, g)[3]) / 2
    gap = sqrt((lip[0] - foot[0]) ** 2 + (lip[1] - foot[1]) ** 2)
    return dict(cone=degrees(cone), beta=beta, lip=lip, foot=foot, gap=gap, rays=rays, M1=mM / m,
                surface_mach=rays[-1][1], capture=m / pi, recovery=pt_shock * mpt / m, pt_shock=pt_shock,
                M2=gas.normal_shock(mM / m, g)[0])


def best(M0, g=1.4):
    """Shock angle of the single cone with the highest recovery, by golden section."""

    top = [0.0, None]  # near Mach 1.3 the best cone sits at the edge of what is possible

    def rec(b):
        try:
            r = analyse(M0, b, g)["recovery"]
        except gas.Detached:
            return 0.0
        if r > top[0]:
            top[:] = r, b
        return r
    a, b, r = degrees(asin(1 / M0)) + 0.01, gas.beta_max(M0, g), (sqrt(5) - 1) / 2
    for _ in range(40):
        c, d = b - r * (b - a), a + r * (b - a)
        a, b = (a, d) if rec(c) > rec(d) else (c, b)
    if top[1] is None:
        raise gas.Detached(f"No spike works at Mach {M0:.2f}")
    return analyse(M0, top[1], g)
