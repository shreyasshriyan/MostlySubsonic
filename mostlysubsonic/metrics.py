"""Inlet performance metrics from end states. These accept CFD or test data directly."""


def ke_efficiency(M0, recovery, g=1.4, Tt_ratio=1.0):
    """Adiabatic kinetic energy efficiency.

    V_x^2 / V_0^2, where V_x is the speed reached by expanding the captured flow
    isentropically back to freestream static pressure. Tt_ratio is exit over freestream
    total temperature, 1 for an inlet that exchanges no heat.
    """
    return 1 - 2 / ((g - 1) * M0 * M0) * (Tt_ratio * recovery ** (-(g - 1) / g) - 1)


def compression_efficiency(M0, recovery, T_ratio, g=1.4, Tt_ratio=1.0):
    """Adiabatic compression efficiency, (T2 - Tx) / (T2 - T0)."""
    return 1 - (g - 1) / 2 * M0 * M0 * (1 - ke_efficiency(M0, recovery, g, Tt_ratio)) / (T_ratio - 1)


def mil_e_5008b(M0):
    """Total pressure recovery of MIL-E-5008B, the usual military reference."""
    if M0 <= 1:
        return 1.0
    if M0 <= 5:
        return 1 - 0.075 * (M0 - 1) ** 1.35
    return 800 / (M0 ** 4 + 935)
