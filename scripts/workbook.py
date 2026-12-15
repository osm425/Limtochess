"""Read the local tabular XLSX sources. Values are cached results, never executable formulas."""
from pathlib import Path
import re
import xml.etree.ElementTree as xml
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
def files(folder):
    return sorted(f for f in (DOCS / folder).glob('*.xlsx') if not f.name.startswith('~$'))

def strings(node):
    return ''.join(t.text or '' for t in node.iter('{*}t'))

def sheets(file):
    with ZipFile(file) as z:
        def parse(path):
            return xml.fromstring(z.read(path))
        ids = {rel.get('Id'):rel.get('Target') for rel in parse('xl/_rels/workbook.xml.rels')}
        shared = [strings(s) for s in parse('xl/sharedStrings.xml')] if 'xl/sharedStrings.xml' in z.namelist() else []
        for sheet in parse('xl/workbook.xml').findall('.//{*}sheet'):
            target = ids[next(v for k,v in sheet.items() if k.endswith('}id'))]
            path = target[1:] if target.startswith('/') else 'xl/'+target
            rows = {}
            with z.open(path) as stream:
                for _, row in xml.iterparse(stream):
                    if not row.tag.endswith('}row'):
                        continue
                    data = {}
                    for cell in row.findall('{*}c'):
                        v = cell.findtext('{*}v')
                        kind = cell.get('t','n')
                        if kind == 'inlineStr':
                            v = strings(cell)
                        elif v is None or v=='':
                            continue
                        elif kind == 's':
                            v = shared[int(v)]
                        elif kind == 'n':
                            n = float(v)
                            v = int(n) if n.is_integer() else n
                        elif kind == 'b':
                            v = v == '1'
                        elif kind == 'e':
                            raise ValueError((file,sheet.get('name'),cell.get('r'),v))
                        if v != '':
                            data[re.sub(r'\d+', '', cell.get('r'))] = v
                    if data:
                        rows[int(row.get('r'))] = data
                    row.clear()
            yield sheet.get('name'), rows
