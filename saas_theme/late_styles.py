"""Bundle the two late CSS entry points without moving their script or link tags."""

import re
from itertools import groupby
from textwrap import indent

# Order matters. The search controller loads the second sheet and is itself
# loaded by the first script on Desk. Resolve dependencies from the leaves up.
INDEXES = ("core/stability.css", "core/search_filters.css")
SEARCH = "navigation/search_results.js"
LOADER = "core/late_assets.js"
OUTPUTS = {
	"core/stability.css": "dist/theme/stability.css",
	"core/search_filters.css": "dist/theme/search_filters.css",
	SEARCH: "dist/theme/search_results.js",
	LOADER: "dist/theme/late_assets.js",
}
IMPORT = re.compile(
	r'@import url\("/assets/saas_theme/([a-z_]+/[a-z_]+\.css)\?v=\d+"\)( \(max-width: \d+px\))?;'
)
ASSET = re.compile(r"/assets/saas_theme/([a-z_]+/[a-z_]+\.(?:js|css))\?v=\d+")


def imports(public, index):
	"""Read the ordered import list used by browsers in an unbuilt checkout."""
	for number, line in enumerate((public / index).read_text().splitlines(), 1):
		if not line.strip():
			continue
		match = IMPORT.fullmatch(line.strip())
		if not match:
			raise ValueError(f"{index}:{number} must be a versioned theme CSS import")
		yield match.groups()


def bundle(public, index):
	"""Combine adjacent imports under the same media condition, in source order."""
	blocks = []
	for media, group in groupby(imports(public, index), key=lambda item: item[1]):
		rules = "\n".join((public / path).read_text() for path, _ in group)
		if media:
			rules = "@media" + media + " {\n" + indent(rules, "\t") + "}\n"
		blocks.append(rules)
	return "\n".join(blocks).encode()


def outputs(public, asset_url):
	"""Rewrite only the affected URLs in build copies. Keep source loaders runnable."""
	files = {OUTPUTS[index]: bundle(public, index) for index in INDEXES}

	def resolve(match):
		target = OUTPUTS.get(match[1])
		return asset_url(target, files[target]) if target else match[0]

	for script in (SEARCH, LOADER):
		files[OUTPUTS[script]] = ASSET.sub(resolve, (public / script).read_text()).encode()
	return files
