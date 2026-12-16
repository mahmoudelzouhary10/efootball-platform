"""Builds every direction into ../out/<dir>/{home,match}.html."""
import importlib
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "out"
for key, mod in [("a", "a_matchday"), ("b", "b_broadcast"), ("c", "c_clubhouse")]:
    try:
        m = importlib.import_module(mod)
    except ModuleNotFoundError:
        continue
    d = OUT / key
    d.mkdir(parents=True, exist_ok=True)
    (d / "home.html").write_text(m.home())
    (d / "match.html").write_text(m.match())
    if hasattr(m, "components"):
        (d / "components.html").write_text(m.components())
    print("built", key)

# Component sheets, drawn with each direction's tokens.
import components  # noqa: E402
from tokens import TOKENS  # noqa: E402

for key, (label, mod) in {"a": ("Matchday", "a_matchday"), "b": ("Broadcast", "b_broadcast"), "c": ("Clubhouse", "c_clubhouse")}.items():
    m = importlib.import_module(mod)
    links = "".join(f'<link rel="stylesheet" href="../../node_modules/@fontsource/{f}">' for f in getattr(m, "FONTS", []))
    links += "".join(f'<link rel="stylesheet" href="../../node_modules/@fontsource-variable/{f}">' for f in getattr(m, "FONTS_V", []))
    (OUT / key / "components.html").write_text(components.render(f"Direction {key.upper()}, {label}", links, TOKENS[key]))
    print("components", key)
