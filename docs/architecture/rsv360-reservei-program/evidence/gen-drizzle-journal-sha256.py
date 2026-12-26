import hashlib
import json
import os
import sys

root = os.path.join(os.path.dirname(__file__), "..", "..", "..", "..", "backend", "drizzle")
root = os.path.normpath(root)
journal_path = os.path.join(root, "meta", "_journal.json")

with open(journal_path, encoding="utf-8") as f:
    entries = json.load(f)["entries"]

print("# section:repo_head_journal_sha256")
for e in entries:
    tag = e["tag"]
    path = os.path.join(root, f"{tag}.sql")
    if not os.path.isfile(path):
        print(f"{e['idx']}\t{tag}\tMISSING_FILE\t")
        continue
    digest = hashlib.sha256(open(path, "rb").read()).hexdigest()
    print(f"{e['idx']}\t{tag}\tOK\t{digest}")