from pathlib import Path
import base64, hashlib, zipfile

EXPECTED_SHA256 = "32cff0259acdd30ede5c8ce4f4d916e9c3e3fe924c3d20cc4f2c1885510bd79d"
root = Path(__file__).resolve().parent
parts = [root / "archive" / f"part-{i:02}.b64" for i in range(1, 31)]
missing = [p.name for p in parts if not p.exists()]
if missing:
    raise SystemExit("Missing archive parts: " + ", ".join(missing))
raw = base64.b64decode("".join(p.read_text(encoding="ascii") for p in parts), validate=True)
if hashlib.sha256(raw).hexdigest() != EXPECTED_SHA256:
    raise SystemExit("Archive hash mismatch; extraction stopped.")
target = root / "qabs-dashboard-template"
if target.exists():
    raise SystemExit("qabs-dashboard-template already exists; move it before restoring.")
archive = root / "qabs-unified-dashboard-template.zip"
archive.write_bytes(raw)
with zipfile.ZipFile(archive) as z:
    for entry in z.infolist():
        dest = (root / entry.filename).resolve()
        if not dest.is_relative_to(root) or not entry.filename.startswith("qabs-dashboard-template/"):
            raise SystemExit("Unexpected archive path; extraction stopped.")
    z.extractall(root)
print("Restored qabs-dashboard-template/ and verified archive SHA-256.")
