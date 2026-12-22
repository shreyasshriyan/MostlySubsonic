"""US Standard Atmosphere 1976, geopotential altitude, 0 to 47 km."""
from math import exp, sqrt

R = 287.05287
G0 = 9.80665
LAYERS = [(0, 288.15, 101325.0, -6.5e-3), (11000, 216.65, 22632.06, 0.0),
          (20000, 216.65, 5474.889, 1.0e-3), (32000, 228.65, 868.0187, 2.8e-3)]


def atmosphere(h):
    """Return temperature [K], pressure [Pa], density [kg/m3], speed of sound [m/s]."""
    if not 0 <= h <= 47000:
        raise ValueError("Altitude must be between 0 and 47 km")
    h0, T0, p0, L = [x for x in LAYERS if x[0] <= h][-1]
    T = T0 + L * (h - h0)
    p = p0 * (T / T0) ** (-G0 / (R * L)) if L else p0 * exp(-G0 * (h - h0) / (R * T0))
    return T, p, p / (R * T), sqrt(1.4 * R * T)
