"""Exercise the Bench hook and fallback without a live site or an installed Bench."""

import re
import shutil
import sys
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch

from theme_assets import PREFIX, PUBLIC, assets, late_styles, theme_hooks


def relative(url):
    path, version = url.removeprefix(PREFIX).split("?v=")
    assert version == sha256((assets.PUBLIC / path).read_bytes()).hexdigest()[:12]
    return path


def check_build(root, linked):
    public = root / "public"
    sites = root / "sites"
    served = sites / "assets" / "saas_theme"
    served.parent.mkdir(parents=True)
    shutil.copytree(PUBLIC, public, ignore=shutil.ignore_patterns("dist"))
    if linked:
        served.symlink_to(public, target_is_directory=True)
    else:
        shutil.copytree(public, served)

    frappe = SimpleNamespace(local=SimpleNamespace(sites_path=sites))
    with patch.object(assets, "PUBLIC", public), patch.dict(sys.modules, {"frappe": frappe}):
        sources = [file for paths in assets.STYLE_GROUPS.values() for file in paths]
        assert [relative(url) for url in assets.desk_styles()] == sources
        assert not (public / "dist").exists(), "Reading hooks must not write to the checkout"

        assets.build_stylesheets()
        built = assets.desk_styles()
        files = [relative(url) for url in built]
        assert len(files) == len(assets.STYLE_GROUPS) < len(sources)
        assert [name for name in files if name in sources] == ["overlays/priority.css", "forms/tabs.css"]
        assert b"\n".join((served / name).read_bytes() for name in files) == b"\n".join(
            (public / name).read_bytes() for name in sources
        )
        original = {name: (public / name).stat().st_mtime_ns for name in files}
        assets.build_stylesheets()
        assert original == {name: (public / name).stat().st_mtime_ns for name in files}

        # A local edit must never be masked by the previous generated stylesheet.
        home = assets.group_path("home")
        index = files.index(home)
        with (public / "home/cards.css").open("ab") as stream:
            stream.write(b"\n.st-home-test { display: grid; }\n")
        fallback = [relative(url) for url in assets.desk_styles()]
        assert fallback == files[:index] + list(assets.STYLE_GROUPS["home"]) + files[index + 1:]
        assets.build_stylesheets()
        changed = assets.desk_styles()
        assert [i for i, url in enumerate(changed) if url != built[i]] == [index]
        assert (served / home).read_bytes() == (public / relative(changed[index])).read_bytes()

        (public / home).write_bytes(b"truncated")
        assert [relative(url) for url in assets.desk_styles()] == fallback
        (public / home).unlink()
        assert [relative(url) for url in assets.desk_styles()] == fallback
        assets.build_stylesheets()
        assert assets.desk_styles() == changed
        if not linked:
            (served / home).unlink()
            assets.build_stylesheets()
            assert (served / home).read_bytes() == (public / home).read_bytes()


assert theme_hooks()["after_build"] == "saas_theme.assets.build_stylesheets"
late_groups = [[path for path, _ in late_styles.imports(PUBLIC, index)] for index in late_styles.INDEXES]
for group in [*assets.STYLE_GROUPS.values(), *late_groups]:
    if len(group) == 1:
        continue
    for file in group:
        # Moving a directory-relative URL would point it at dist/theme instead.
        css = re.sub(r"/\*.*?\*/", "", (PUBLIC / file).read_text(), flags=re.S)
        assert not re.search(r"@(import|charset|namespace)\b", css, re.I), file
        for url in re.findall(r"""\burl\(\s*['"]?([^'")\s]+)""", css, re.I):
            assert url.startswith(("/", "#", "data:", "https:", "http:")), (file, url)

with TemporaryDirectory() as tmp:
    check_build(Path(tmp) / "linked", True)
    check_build(Path(tmp) / "copied", False)

print("Ordered CSS, cache isolation, fallback and linked/copied Bench builds passed.")
