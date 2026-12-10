from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parent.parent
with ZipFile(root / 'dist/source.zip', 'w', ZIP_DEFLATED) as archive:
    for name in ['src', 'public', 'tests', 'scripts']:
        for item in sorted((root / name).rglob('*')):
            if item.is_file():
                archive.write(item, 'neon-room/' + str(item.relative_to(root)))
    for name in ['package.json', 'package-lock.json', 'build.mjs', 'tsconfig.json', 'tsconfig.worker.json', '.oxlintrc.json', 'README.md', 'LICENSE']:
        archive.write(root / name, 'neon-room/' + name)
