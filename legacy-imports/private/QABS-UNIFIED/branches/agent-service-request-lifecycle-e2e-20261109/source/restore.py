#!/usr/bin/env python3
"""Restore the pinned, unmodified QABS Worker snapshot to a new directory."""
import base64, hashlib, io, stat, sys, zipfile
from pathlib import Path, PurePosixPath

EXPECTED = '32cff0259acdd30ede5c8ce4f4d916e9c3e3fe924c3d20cc4f2c1885510bd79d'
HERE = Path(__file__).resolve().parent
if len(sys.argv) != 2:
    raise SystemExit('Usage: python3 source/restore.py NEW_OUTPUT_DIRECTORY')
target = Path(sys.argv[1]).resolve()
if target.exists():
    raise SystemExit('Output already exists; refusing to overwrite')
if not target.parent.is_dir():
    raise SystemExit('Output parent directory must already exist')
try:
    encoded = ''.join((HERE / 'recovered-archive' / f'part-{i:02}.b64').read_text('ascii') for i in range(1,31))
    raw = base64.b64decode(encoded, validate=True)
    if hashlib.sha256(raw).hexdigest() != EXPECTED:
        raise ValueError('Archive digest mismatch')
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        names = set()
        if len(z.infolist()) > 200 or sum(i.file_size for i in z.infolist()) > 10_000_000:
            raise ValueError('Archive exceeds safe extraction limits')
        for info in z.infolist():
            p = PurePosixPath(info.filename)
            if p.is_absolute() or not p.parts or p.parts[0] != 'qabs-dashboard-template' or '..' in p.parts or info.filename in names:
                raise ValueError('Unexpected or duplicate archive path')
            names.add(info.filename)
            if stat.S_ISLNK(info.external_attr >> 16):
                raise ValueError('Archive contains a symlink')
        if z.testzip() is not None:
            raise ValueError('Archive CRC integrity failure')
        target.mkdir(mode=0o700)
        for info in z.infolist():
            p = PurePosixPath(info.filename)
            if len(p.parts) == 1:
                continue
            dest = target.joinpath(*p.parts[1:])
            if info.is_dir():
                dest.mkdir(parents=True, exist_ok=True)
            else:
                dest.parent.mkdir(parents=True, exist_ok=True)
                with z.open(info) as src, dest.open('xb') as dst:
                    while chunk := src.read(65536):
                        dst.write(chunk)
    print('Verified SHA-256 and restored Worker snapshot:', EXPECTED)
except Exception as e:
    raise SystemExit('Restore failed: ' + str(e)) from e
