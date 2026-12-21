"""Independent Poisson probabilities, pre-match or with a live score."""

from math import exp, factorial


def probabilities(x, y, home_goals=0, away_goals=0):
    def mass(r):
        return [exp(-r) * r**k / factorial(k) for k in range(22)]

    p, q = [0] * home_goals + mass(x), [0] * away_goals + mass(y)
    home = sum(v * sum(q[:i]) for i, v in enumerate(p))
    draw = sum(a * b for a, b in zip(p, q))
    raw = [100 * home, 100 * draw, 100 * (1 - home - draw)]
    output = [int(r) for r in raw]
    for i in sorted(range(3), key=lambda k: output[k] - raw[k])[: 100 - sum(output)]:
        output[i] += 1
    total = x + y
    return dict(
        p=output,
        btts=round(100 * (1 - p[0]) * (1 - q[0])),
        over=round(
            100
            * (
                1
                - exp(-total)
                * sum(
                    total**k / factorial(k)
                    for k in range(max(0, 3 - home_goals - away_goals))
                )
            )
        ),
        goals=[round(x, 2), round(y, 2)],
    )
