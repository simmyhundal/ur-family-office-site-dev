"""UFO: Ur Family Office."""
from __future__ import annotations


def _version() -> str:
    """The version, from pyproject.toml (the single source). In a source checkout read it directly, so an old editable
    install can't show a stale number; otherwise use the installed package's metadata."""
    from pathlib import Path

    try:
        import tomllib

        project = Path(__file__).resolve().parents[2] / "pyproject.toml"
        if project.is_file():
            meta = tomllib.loads(project.read_text(encoding="utf-8")).get("project", {})
            if meta.get("name") == "ur-family-office" and meta.get("version"):
                return str(meta["version"])
    except Exception:  # noqa: BLE001 - never let a version lookup break an import
        pass
    try:
        from importlib.metadata import version

        return version("ur-family-office")
    except Exception:  # noqa: BLE001
        return "0.0.0+unknown"


__version__ = _version()
