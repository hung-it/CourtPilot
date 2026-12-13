"""Fail closed if a mandatory Maven suite did not run successfully."""
import argparse
import json
from pathlib import Path
import re
from xml.etree import ElementTree


def check(reports, required):
    suites = {}
    failures = []
    for path in sorted(reports.glob("TEST-*.xml")):
        try:
            suite = ElementTree.parse(path).getroot()
            name = suite.attrib["name"].rsplit(".", 1)[-1]
            counts = {key: int(suite.attrib[key]) for key in ("tests", "failures", "errors", "skipped")}
            cases = suite.findall("testcase")
            unsuccessful_tags = {"failure", "error", "skipped", "flakyFailure", "flakyError", "rerunFailure", "rerunError"}
            unsuccessful = [case.attrib["name"] for case in cases if any(child.tag in unsuccessful_tags for child in case)]
            if name in suites or not cases or counts["tests"] != len(cases):
                failures.append(f"{name}: duplicate report or invalid test count")
            if any(counts[key] for key in ("failures", "errors", "skipped")) or unsuccessful:
                failures.append(f"{name}: unsuccessful, skipped, or retried tests: {', '.join(unsuccessful)}")
                error = next((node for case in cases for node in case if node.tag in {"error", "failure"}), None)
                if error is not None:
                    causes = re.findall(r"(?m)^Caused by: ([\w.$]+)", error.text or "")
                    error_type = causes[-1] if causes else error.get("type", "unknown")
                    failures.append(f"{name}: exception type: {error_type}")
            suites[name] = counts
        except (ElementTree.ParseError, KeyError, ValueError, OSError) as error:
            failures.append(f"{path.name}: invalid report ({type(error).__name__})")

    if not suites:
        failures.append("No Surefire reports")
    for name in sorted(required - suites.keys()):
        failures.append(f"Missing mandatory suite: {name}")
    return {"suites": suites, "problems": failures}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reports", type=Path)
    parser.add_argument("summary", type=Path)
    parser.add_argument("suites", nargs="+")
    args = parser.parse_args()
    summary = check(args.reports, set(args.suites))
    args.summary.parent.mkdir(parents=True, exist_ok=True)
    args.summary.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    for problem in summary["problems"]:
        print(problem)
    print(f"Verified {len(summary['suites'])} Surefire suites")
    return bool(summary["problems"])


if __name__ == "__main__":
    raise SystemExit(main())
