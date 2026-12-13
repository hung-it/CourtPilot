# Repository and demo security review

Reviewed the public initial commit `6de2a58` and the candidate at
`71c9891`. The public remote advertised `main` and zero tags at review time.
The scope was the CourtPilot Git repository and its localhost demo.

| Check | Result |
| --- | --- |
| Git history and tracked candidate | No tracked database archives or actual `.env` files found. Gitleaks v8.30.1 reported the same three fixed JWT fixtures in both scans. |
| Runtime credentials | Removed the fixed database password and JWT signing fallback from application configuration. Compose requires both values from the local environment. |
| Log exposure | Smoke testing found the demo password in the default DEBUG output. Runtime logging now defaults to INFO and SQL logging is off by default. A repeated login verified that the password and JWT were absent from the backend log. |
| Fixtures and screenshots | Reviewed the synthetic SQL seeds and matched invoice debug screenshots to local fixtures. Untracked the `scratch/` directory and retained a private local copy. Court image provenance is recorded in `web-app/public/assets/courts/credits.json`. |
| Database and ports | CourtPilot initializes `courtpilot_postgres_data` from SQL. All four published endpoints bind to loopback. The clean demo used an alternate set of host ports while BCM occupied the defaults. |

The checked-in test keys are used to sign test tokens. The initial runtime
defaults were public development values. Any environment that deployed those
defaults must set its own credentials and invalidate sessions signed with the
old key. The existing BCM project was outside this review's remediation scope.

`npm audit` reported four advisories on the customer lockfile and one on the
admin lockfile. The high finding is a transitive `follow-redirects` advisory for
the Node HTTP path. The project uses Axios in a browser bundle and the advisory
reports that the exact Axios version used here normalized the affected input.
The React Router and Vite findings were moderate. The lockfiles were retained
for the dependency audit work in week 3.
[GitHub advisory](https://github.com/advisories/GHSA-mrwp-f3q8-3g9p)

```powershell
gitleaks git --log-opts=--all --redact=100 .
$scanDir = Join-Path $env:TEMP ("courtpilot-scan-" + (New-Guid).Guid)
New-Item -ItemType Directory -Path $scanDir | Out-Null
$archive = Join-Path $scanDir 'tracked.zip'
$tree = Join-Path $scanDir 'tracked'
git archive --format zip --output $archive HEAD
Expand-Archive -LiteralPath $archive -DestinationPath $tree
gitleaks dir --redact=100 $tree
```

The scan covers the advertised refs available at review time and the tracked
candidate tree. Raw reports, local environment files and test logs stay local.
