"""Give every relative import in the transpiled engine a .js extension (browsers need it). Usage: python3 fix_imports.py <dir>"""
import glob, os, re, sys
root = sys.argv[1]
for f in glob.glob(os.path.join(root, '**/*.js'), recursive=True):
    s = open(f).read()
    d = os.path.dirname(f)
    def fix(m):
        p = m.group(2)
        if not p.startswith('.'): return m.group(0)
        full = os.path.normpath(os.path.join(d, p))
        if os.path.isdir(full): p = p.rstrip('/') + '/index.js'
        elif not p.endswith('.js'): p += '.js'
        return m.group(1) + p + m.group(3)
    open(f, 'w').write(re.sub(r"""(from\s+['"])([^'"]+)(['"])""", fix, s))
