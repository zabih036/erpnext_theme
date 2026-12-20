"""Check late bundle membership, cache isolation, deployment copies and fallback."""

import shutil
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from theme_assets import PUBLIC, assets, late_styles


def check_build(public, served):
    loader = late_styles.LOADER
    search = late_styles.SEARCH
    paths = late_styles.OUTPUTS
    stability, filters = late_styles.INDEXES
    source = assets.asset_url(loader)
    assert assets.desk_script(loader) == source
    assert not (public / "dist").exists()
    assets.write_stylesheets(served)

    def snapshot():
        for path in paths.values():
            assert (public / path).read_bytes() == (served / path).read_bytes()
        urls = {name: assets.asset_url(path) for name, path in paths.items()}
        assert assets.desk_script(loader) == urls[loader]
        first = (served / paths[loader]).read_text()
        second = (served / paths[search]).read_text()
        assert first.count(urls[stability]) == first.count(urls[search]) == 1
        assert second.count(urls[filters]) == 2
        for index in late_styles.INDEXES:
            assert "@import" not in (served / paths[index]).read_text()
        return urls

    before = snapshot()
    for file, affected in [
        ("forms/activity.css", {stability, loader}),
        ("reports/column_filters.css", {filters, search, loader}),
    ]:
        with (public / file).open("a") as f:
            f.write("\n.test-late { opacity: .75; }\n")
        assert assets.desk_script(loader) == source
        assets.write_stylesheets(served)
        after = snapshot()
        assert {key for key in before if before[key] != after[key]} == affected
        before = after

    for path in paths.values():
        (public / path).write_bytes(b"partial")
        assert assets.desk_script(loader) == source
        (public / path).unlink()
        assert assets.desk_script(loader) == source
        assets.write_stylesheets(served)
        assert snapshot() == before


seen = {path for paths in assets.STYLE_GROUPS.values() for path in paths}
for index in late_styles.INDEXES:
    for path, _ in late_styles.imports(PUBLIC, index):
        assert path not in seen and path not in late_styles.INDEXES, path
        seen.add(path)

with TemporaryDirectory() as tmp:
    public = Path(tmp) / "public"
    shutil.copytree(PUBLIC, public, ignore=shutil.ignore_patterns("dist"))
    with patch.object(assets, "PUBLIC", public):
        check_build(public, Path(tmp) / "served")

print("Late stylesheet ownership, build URLs, cache isolation and fallback passed.")
