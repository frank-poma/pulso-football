"""Normalize published pre-match and in-play lines without substituting model estimates."""

from decimal import Decimal, InvalidOperation, ROUND_HALF_UP


def decimal_price(american):
    try:
        price = Decimal(str(american).replace("−", "-"))
        if not price.is_finite() or abs(price) < 100 or abs(price) > 1000000:
            return None
        value = 1 + (price / 100 if price > 0 else -100 / price)
        rounded = value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        return float(rounded) if rounded > 1 else None
    except (InvalidOperation, ValueError):
        return None


def quotes(offers, checked, *, live=False):
    phase = "live" if live else "close"
    totals = {str(k / 2) for k in range(1, 42 if live else 12, 2)}
    limit = 41 if live else 5
    spreads = {str(k / 2) for k in range(-limit, limit + 1, 2)}

    # A live line must have its own price and handicap/total. The closing
    # line can be completely different after a goal.
    def line_price(offer, section, side):
        market = offer.get(section)
        item = market.get(side) if isinstance(market, dict) else None
        value = item.get(phase) if isinstance(item, dict) else None
        return value if isinstance(value, dict) else {}

    for offer in offers or []:
        if not isinstance(offer, dict):
            continue
        provider = offer.get("provider") or {}
        if not isinstance(provider, dict):
            continue
        source = provider.get("displayName") or provider.get("name")
        if not source:
            continue
        prices = {}
        for index, side in enumerate(("home", "draw", "away")):
            price = decimal_price(line_price(offer, "moneyline", side).get("odds"))
            if price:
                prices[str(index)] = price
        for index, side in [(4, "over"), (5, "under")]:
            current = line_price(offer, "total", side)
            line = (
                str(current.get("line") or (None if live else offer.get("overUnder")))
                .lower()
                .lstrip("ou")
                .strip()
            )
            line = line.rstrip("0")
            if line not in totals:
                continue
            price = decimal_price(current.get("odds"))
            if price:
                prices[str(index) if line == "2.5" else f"total:{side}:{line}"] = price
        for side in ("home", "away"):
            current = line_price(offer, "pointSpread", side)
            line = (
                str(current.get("line", "")).replace("−", "-").lstrip("+").rstrip("0")
            )
            price = decimal_price(current.get("odds"))
            if price and line in spreads:
                prices[f"hcp:{side}:{line}"] = price
        if prices:
            return dict(source=source, prices=prices, checked=checked)


def model_price(probability_pct, margin_pct=0):
    """Decimal price for a model percentage, with optional proportional overround."""
    p = Decimal(str(probability_pct))
    margin = Decimal(str(margin_pct))
    if not p.is_finite() or not margin.is_finite() or not 0 < p < 100 or margin < 0:
        return None
    adjusted = (p / 100) * (1 + margin / 100)
    if adjusted >= 1:
        return None
    price = (1 / adjusted).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)
    return float(price) if price > 1 else None
