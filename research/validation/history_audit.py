"""Replay every commit that touched data/**/*.csv and list each draw that was
ever removed, changed or relabelled. Standard library only; streams git's own
line diff, so whole files are never re-parsed.

    python research/validation/history_audit.py

Writes research/validation/correction_history.csv: one row per commit and file
where existing draws were altered. Pure additions are not listed.
"""
import csv, re, subprocess, sys
from collections import Counter, defaultdict

DATE = re.compile(r"^(?:(\d{2})-(\d{2})-(\d{4})|(\d{4})-(\d{2})-(\d{2}))$")


def parse(line):
    """'DD-MM-YYYY,Stream,1,2,3' -> (iso date, stream, '1 2 3'), or None if not a draw."""
    cols = [c.strip() for c in line.split(",")]
    m = DATE.match(cols[0])
    if not m:
        return None
    iso = f"{m[3]}-{m[2]}-{m[1]}" if m[3] else f"{m[4]}-{m[5]}-{m[6]}"
    named = len(cols) > 1 and cols[1] != "" and not cols[1].isdigit()
    nums = " ".join(str(int(c)) if c.isdigit() else c for c in cols[2 if named else 1:] if c)
    return iso, cols[1] if named else "", nums


rows, size, versions, commits = [], Counter(), 0, set()
live = defaultdict(Counter)            # path -> draws currently on file
seen = defaultdict(lambda: defaultdict(dict))  # path -> date -> {(stream, comparable numbers): last commit date}


def comparable(path, nums):
    """Ball games: ignore white-ball order and the multiplier. Digit games: keep order."""
    if "powerball" in path or "megamillions" in path:
        n = nums.split()[:6]
        return " ".join(sorted(n[:5], key=int) + n[5:])
    return nums


def flush(commit, path, minus, plus):
    global versions
    if not path:
        return
    versions += 1
    commits.add(commit[0])
    before = size[path]
    size[path] += sum(plus.values()) - sum(minus.values())
    live[path] += plus
    live[path] -= minus
    for d, s, v in plus:
        seen[path][d][(s, comparable(path, v))] = commit[1][:10]
    gone, came = minus - plus, plus - minus
    if not gone:
        return
    pool = defaultdict(list)
    for (d, s, v), n in came.items():
        pool[d] += [(s, v)] * n
    tally, ex = Counter(), defaultdict(list)
    for (d, s, v), n in gone.items():
        for _ in range(n):
            p = pool[d]
            hit = next((c for c in p if c[1] == v), None)
            if hit:
                p.remove(hit); kind, text = "relabelled", f"{d} {s}->{hit[0]} {v}"
            else:
                hit = next((c for c in p if c[0] == s), None)
                if hit:
                    p.remove(hit); kind, text = "changed", f"{d} {s} {v} => {hit[1]}"
                else:
                    kind, text = "removed", f"{d} {s} {v}"
            tally[kind] += 1
            if len(ex[kind]) < 3:
                ex[kind].append(text)
    rows.append([commit[1][:10], commit[0], path, before, size[path], tally["removed"], tally["changed"],
                 tally["relabelled"], commit[2][:90], "; ".join(f"{k}: {', '.join(v)}" for k, v in ex.items())])


def main():
    sys.stdout.reconfigure(encoding="utf8")
    p = subprocess.Popen(["git", "log", "--first-parent", "--reverse", "--no-renames", "-p", "-U0", "--no-color",
                          "--format=@@@%h|%cI|%s", "HEAD", "--", ":(glob)data/**/*.csv"],
                         stdout=subprocess.PIPE, encoding="utf8", errors="replace")
    commit = path = None
    minus, plus = Counter(), Counter()
    for line in p.stdout:
        if line.startswith("@@@"):
            flush(commit, path, minus, plus); path = None
            commit = line[3:].rstrip("\n").split("|", 2)
        elif line.startswith("diff --git "):
            flush(commit, path, minus, plus)
            path = line.rstrip("\n").split(" b/", 1)[1]
            minus, plus = Counter(), Counter()
        elif line[:1] in "+-" and line[:3] not in ("+++", "---"):
            r = parse(line[1:].rstrip("\r\n"))
            if r:
                (plus if line[0] == "+" else minus)[r] += 1
    flush(commit, path, minus, plus)
    with open("research/validation/correction_history.csv", "w", newline="", encoding="utf8") as f:
        w = csv.writer(f)
        w.writerow("date commit file rows_before rows_after removed changed relabelled subject examples".split())
        w.writerows(rows)
    print(f"{len(commits)} commits, {versions} file versions; {len(rows)} altered existing draws; final rows {sum(size.values())}")
    # Anything ever published whose numbers are not on file today for that date.
    lost = []
    for path, days in seen.items():
        now = defaultdict(set)
        for d, s, v in live[path]:
            now[d].add(comparable(path, v))
        for d, vals in days.items():
            for (s, v), at in vals.items():
                if v not in now[d]:
                    lost.append([path, d, s, v, " / ".join(sorted(now[d])) or "NO DRAW ON FILE", at])
    with open("research/validation/superseded_values.csv", "w", newline="", encoding="utf8") as f:
        w = csv.writer(f)
        w.writerow("file draw_date stream superseded_value values_on_file_now last_written".split())
        w.writerows(sorted(lost))
    print(f"{len(lost)} values once on file and not there now, by file:", dict(Counter(x[0] for x in lost)))
    print("dates with no draw on file now:", [x[:4] for x in lost if x[4].startswith("NO")][:20])
    for x in sorted(lost):
        if "powerball" not in x[0]:
            print("  ", *x)


main()
