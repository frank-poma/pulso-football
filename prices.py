"""Normalize published pre-match lines without substituting model estimates."""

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


def quotes(offers, checked):
    for offer in offers or []:
        if not isinstance(offer, dict):
            continue
        provider = offer.get("provider") or {}
        source = provider.get("displayName") or provider.get("name")
        if not source:
            continue
        prices = {}
        for index, side in enumerate(("home", "draw", "away")):
            item = (offer.get("moneyline") or {}).get(side) or {}
            price = decimal_price((item.get("close") or {}).get("odds"))
            if price:
                prices[str(index)] = price
        for index, side in [(4, "over"), (5, "under")]:
            item = (offer.get("total") or {}).get(side) or {}
            current = item.get("close") or {}
            line = (
                str(current.get("line") or offer.get("overUnder"))
                .lower()
                .lstrip("ou")
                .strip()
            )
            line = line.rstrip("0")
            if line not in {str(k / 2) for k in range(1, 12, 2)}:
                continue
            price = decimal_price(current.get("odds"))
            if price:
                prices[str(index) if line == "2.5" else f"total:{side}:{line}"] = price
        for side in ("home", "away"):
            item = (offer.get("pointSpread") or {}).get(side) or {}
            current = item.get("close") or {}
            line = (
                str(current.get("line", "")).replace("−", "-").lstrip("+").rstrip("0")
            )
            price = decimal_price(current.get("odds"))
            if price and line in {"-2.5", "-1.5", "-0.5", "0.5", "1.5", "2.5"}:
                prices[f"hcp:{side}:{line}"] = price
        if prices:
            return dict(source=source, prices=prices, checked=checked)
