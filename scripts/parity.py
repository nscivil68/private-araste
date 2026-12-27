#!/usr/bin/env python3
"""Parity harness: same request to the Node API and the Rust gateway; JSON bodies must be identical.
usage: python3 scripts/parity.py NODE_BASE RUST_BASE   (e.g. http://localhost:3000 http://localhost:8080)"""
import json, sys, urllib.request, urllib.error

node, rust = sys.argv[1].rstrip('/'), sys.argv[2].rstrip('/')
CASES = ['/api/v1/cities', '/api/v1/categories', '/api/v1/categories?kind=service', '/api/v1/categories?kind=product']
DYNAMIC = {'requestId', 'timestamp'}

def get(base, path):
    try:
        r = urllib.request.urlopen(urllib.request.Request(base + path, headers={'X-Audience-View': 'female'}), timeout=15)
        return r.status, json.loads(r.read()), r.headers.get('x-served-by', 'node')
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'{}'), 'node'

def strip(o):
    if isinstance(o, dict): return {k: strip(v) for k, v in o.items() if k not in DYNAMIC}
    if isinstance(o, list): return [strip(x) for x in o]
    return o

bad = 0
for p in CASES:
    a, b = get(node, p), get(rust, p)
    same = a[0] == b[0] and strip(a[1]) == strip(b[1])
    bad += not same
    print(('PASS' if same else 'FAIL'), p, f'node={a[0]} rust={b[0]} served-by={b[2]}', f'({len(a[1].get("items", []))} items)')
sys.exit(1 if bad else 0)
