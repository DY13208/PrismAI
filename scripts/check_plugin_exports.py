import json
from pathlib import Path

root = Path(r'D:\project\nocobase-platform\apps\core-app\node_modules\@nocobase')
for name in ('app-plugin-projects', 'app-plugin-releases', 'app-plugin-agent-sessions'):
    pkg = json.loads((root / name / 'package.json').read_text(encoding='utf-8'))
    exports = pkg.get('exports') or {}
    print(name)
    for key in ('./server', './server/tokens', './shared/access', './client'):
        print(' ', key, exports.get(key))
