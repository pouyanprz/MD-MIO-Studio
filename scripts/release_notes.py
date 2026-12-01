"""Extract exactly one version's release notes from the maintained changelog."""
import pathlib
import re
import sys

def extract(version, text):
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        raise ValueError("Invalid normal release version")
    headings = list(re.finditer(r"^##[ \t]+([^\r\n]+)", text, re.M))
    pattern = re.compile(r"^v?" + re.escape(version) + r"(?:[ \t]|$)")
    matches = [i for i, h in enumerate(headings) if pattern.match(h.group(1))]
    if len(matches) != 1:
        raise ValueError(f"Expected exactly one changelog section for {version}")
    i = matches[0]
    end = headings[i + 1].start() if i + 1 < len(headings) else len(text)
    body = text[headings[i].end():end].strip()
    if not body:
        raise ValueError(f"Empty changelog section for {version}")
    return body

if __name__ == "__main__":
    version, path = sys.argv[1:]
    print(extract(version, pathlib.Path(path).read_text(encoding="utf-8-sig")))
