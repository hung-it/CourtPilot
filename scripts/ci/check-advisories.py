"""Verify source coverage and reject untriaged high/critical advisories."""
import json
import sys
from pathlib import Path


# Spring MVC remains a JSON REST stack. Reopen these findings if it gains
# XSLT views or server-sent event rendering. Exceptions match one exact version.
MVC_FEATURES = {
    "GHSA-j9f9-w8pj-32f8": ("SseEmitter", "ResponseBodyEmitter", "ServerSentEvent", "text/event-stream", "TEXT_EVENT_STREAM"),
    "GHSA-pc63-qcmh-9cmg": ("XsltView", "XsltViewResolver", ".xslt", ".xsl"),
}


def exception(package, group, source):
    if (package["name"], package["version"]) != ("org.springframework:spring-webmvc", "6.2.19"):
        return False
    marker_lists = [MVC_FEATURES.get(advisory) for advisory in group["ids"]]
    return bool(marker_lists) and all(
        markers and all(marker not in source for marker in markers)
        for markers in marker_lists
    )


def main():
    report, summary = (Path(arg) for arg in sys.argv[1:])
    data = json.loads(report.read_text(encoding="utf-8"))
    main_source = "\n".join(
        f"{file.as_posix()}\n{file.read_text(encoding='utf-8', errors='replace')}"
        for file in Path("backend/src/main").rglob("*")
        if file.is_file() and file.suffix in {".java", ".yml", ".yaml", ".properties", ".xml", ".xsl", ".xslt"}
    )
    remaining = {"backend/pom.xml", "web-admin/package-lock.json", "web-app/package-lock.json"}
    findings = []
    blockers = []
    excluded = []
    for result in data["results"]:
        source = result["source"]["path"].replace("\\", "/")
        packages = result["packages"]
        if packages:
            remaining = {path for path in remaining if not source.endswith("/" + path) and source != path}
        for entry in packages:
            package = entry["package"]
            for group in entry.get("groups", []):
                score = group.get("max_severity")
                finding = {
                    "package": package["name"],
                    "version": package["version"],
                    "ids": group["ids"],
                    "score": score,
                }
                findings.append(finding)
                if not score or float(score) >= 7:
                    if exception(package, group, main_source):
                        excluded.append(finding)
                    else:
                        blockers.append(finding)
    summary.write_text(json.dumps({
        "unscanned": sorted(remaining), "findings": findings,
        "non_applicable": excluded, "blocking": blockers,
    }, indent=2) + "\n", encoding="utf-8")
    for finding in blockers:
        print(f"{finding['package']} {finding['version']}: {finding['ids']} ({finding['score'] or 'unrated'})")
    if remaining:
        print(f"Missing dependency inventory: {sorted(remaining)}")
    return bool(blockers or remaining)


if __name__ == "__main__":
    raise SystemExit(main())
