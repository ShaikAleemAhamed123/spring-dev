#!/usr/bin/env python3
import json
import os
import subprocess
import xml.etree.ElementTree as ET
from collections import defaultdict, deque
from pathlib import Path

base_sha = os.environ["BASE_SHA"]
head_sha = os.environ["HEAD_SHA"]


def has_commit(sha: str) -> bool:
    return (
        subprocess.run(
            ["git", "cat-file", "-e", f"{sha}^{{commit}}"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        ).returncode
        == 0
    )


if not (has_commit(base_sha) and has_commit(head_sha)):
    subprocess.run(["git", "fetch", "--no-tags", "origin", base_sha, head_sha], check=True)

has_merge_base = (
    subprocess.run(
        ["git", "merge-base", base_sha, head_sha],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    ).returncode
    == 0
)

diff_range = [f"{base_sha}...{head_sha}"] if has_merge_base else [base_sha, head_sha]
diff_cmd = ["git", "diff", "--name-only", *diff_range]
changed = [
    line.strip()
    for line in subprocess.check_output(diff_cmd, text=True).splitlines()
    if line.strip()
]

maven_modules = []
if Path("pom.xml").is_file():
    root_pom = ET.parse("pom.xml").getroot()
    maven_modules = [
        (el.text or "").strip()
        for el in root_pom.findall("./{*}modules/{*}module")
        if (el.text or "").strip()
    ]

standalone_poms = sorted(str(p.parent) for p in Path(".").glob("*/pom.xml"))
all_maven = []
for d in maven_modules + standalone_poms:
    if d not in all_maven and Path(d, "pom.xml").is_file():
        all_maven.append(d)

all_node = sorted(
    {
        str(p.parent)
        for p in Path(".").glob("**/package.json")
        if "node_modules" not in p.parts and str(p.parent) != "."
    }
)

coord_to_dir = {}
module_deps = {}
for d in all_maven:
    doc = ET.parse(Path(d, "pom.xml")).getroot()
    grp_el = doc.find("./{*}groupId")
    if grp_el is None:
        grp_el = doc.find("./{*}parent/{*}groupId")
    art_el = doc.find("./{*}artifactId")
    grp = (grp_el.text or "").strip() if grp_el is not None else ""
    art = (art_el.text or "").strip() if art_el is not None else ""
    if art:
        coord_to_dir[(grp, art)] = d
    deps = []
    for dep in doc.findall("./{*}dependencies/{*}dependency"):
        dg = dep.find("./{*}groupId")
        da = dep.find("./{*}artifactId")
        deps.append(
            (
                (dg.text or "").strip() if dg is not None else "",
                (da.text or "").strip() if da is not None else "",
            )
        )
    module_deps[d] = deps

dependents = defaultdict(list)
for d, deps in module_deps.items():
    for coord in deps:
        dep_dir = coord_to_dir.get(coord)
        if dep_dir and dep_dir != d:
            dependents[dep_dir].append(d)

run_all_maven = any(
    f in {
        "pom.xml",
        ".github/workflows/maven-ci.yml",
        ".github/workflows/pr-checks.yml",
        ".github/scripts/detect_changes.py",
    }
    for f in changed
)
run_all_node = any(
    f in {
        ".github/workflows/node-ci.yml",
        ".github/workflows/pr-checks.yml",
        ".github/scripts/detect_changes.py",
    }
    for f in changed
)

if run_all_maven:
    selected_maven = list(all_maven)
else:
    queue = deque(
        d
        for d in all_maven
        if any(f == d or f.startswith(f"{d}/") for f in changed)
    )
    picked = set()
    while queue:
        cur = queue.popleft()
        if cur in picked:
            continue
        picked.add(cur)
        for dep in dependents[cur]:
            if dep not in picked:
                queue.append(dep)
    selected_maven = [d for d in all_maven if d in picked]

if run_all_node:
    selected_node = list(all_node)
else:
    selected_node = [
        d for d in all_node if any(f == d or f.startswith(f"{d}/") for f in changed)
    ]

outputs = {
    "maven_services": json.dumps(selected_maven),
    "has_maven": str(bool(selected_maven)).lower(),
    "node_services": json.dumps(selected_node),
    "has_node": str(bool(selected_node)).lower(),
}
with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as fh:
    for k, v in outputs.items():
        fh.write(f"{k}={v}\n")

print(json.dumps({"changed_files": changed, **outputs}, indent=2))
