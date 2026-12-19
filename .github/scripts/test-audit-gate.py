#!/usr/bin/env python3
"""Fail-closed contract tests for audit-gate.py. No network."""
import json
import os
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.abspath(__file__))
GATE = os.path.join(ROOT, 'audit-gate.py')
ALLOWLIST = os.path.join(ROOT, '..', 'audit-allowlist.json')


def run_gate(payload):
    handle, path = tempfile.mkstemp(suffix='.json')
    os.close(handle)
    try:
        with open(path, 'w', encoding='utf-8') as fh:
            if isinstance(payload, str):
                fh.write(payload)
            else:
                json.dump(payload, fh)
        proc = subprocess.run(
            [sys.executable, GATE, path, ALLOWLIST],
            capture_output=True,
            text=True,
        )
        return proc.returncode, proc.stdout + proc.stderr
    finally:
        os.remove(path)


def main():
    failures = []

    code, _ = run_gate('{')
    if code != 2:
        failures.append(f'invalid JSON should exit 2, got {code}')

    code, out = run_gate({'error': {'code': 'ENOAUDIT'}})
    if code != 2:
        failures.append(f'error payload should exit 2, got {code}: {out}')

    code, out = run_gate({'auditReportVersion': 2})
    if code != 2:
        failures.append(f'missing vulnerabilities/metadata should exit 2, got {code}: {out}')

    code, out = run_gate({
        'auditReportVersion': 2,
        'vulnerabilities': {},
        'metadata': {'vulnerabilities': {'high': 0, 'critical': 0}},
    })
    if code != 0:
        failures.append(f'empty trusted audit should exit 0, got {code}: {out}')

    code, out = run_gate({
        'auditReportVersion': 2,
        'vulnerabilities': {
            'left-pad': {'severity': 'high'},
        },
        'metadata': {'vulnerabilities': {'high': 1, 'critical': 0}},
    })
    if code != 1:
        failures.append(f'unallowlisted high should exit 1, got {code}: {out}')

    if failures:
        print('\n'.join(failures))
        return 1
    print('audit-gate fail-closed tests passed')
    return 0


if __name__ == '__main__':
    sys.exit(main())
