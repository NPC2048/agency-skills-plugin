# Third-party notices

The bundled `data/library.json` contains two independently licensed upstream skill collections.
Each skill records its `source` (`agency` or `gamedev`); its original `SKILL.md` text is kept
verbatim. The plugin's own recommendation rules, build script and UI are original work.

## agency-agents

The built-in role library in `data/library.json` is derived from the DSH conversion output and source metadata of:

- Project: [msitarzewski/agency-agents](https://github.com/msitarzewski/agency-agents)
- Source commit used for this build: `dca2ec4`
- Local clone inspected while building: `../agency-agents`

The upstream project is distributed under the MIT License, reproduced below. The plugin does not modify the upstream repository; it bundles converted `SKILL.md` texts so that browsing and installation work offline.

```text
MIT License

Copyright (c) 2025 AgentLand Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## awesome-gamedev-agent-skills

The 83 GameDev skills (the `router` skill plus 82 skills under `skills/`) and their bundled
companion files are taken from:

- Project: [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills)
- Source commit used for this build: `2edd54a` (upstream release 3.1.0)
- Local clone inspected while building: `../awesome-gamedev-agent-skills`

The upstream project is licensed under the Apache License, Version 2.0.

```text
Copyright 2026 Abhishek Barali and the awesome-gamedev-agent-skills contributors

This product is licensed under the Apache License, Version 2.0 (see LICENSE).
```

The full Apache License 2.0 text and upstream NOTICE are redistributed with this plugin as
[licenses/awesome-gamedev-agent-skills-LICENSE.txt](licenses/awesome-gamedev-agent-skills-LICENSE.txt)
and [licenses/awesome-gamedev-agent-skills-NOTICE.txt](licenses/awesome-gamedev-agent-skills-NOTICE.txt).

The plugin preserves every bundled GameDev `SKILL.md` byte-for-byte. Text companion files under
the same skill directory (for example `references/*.md`, scripts and small assets) are copied
verbatim so the installed skill stays self-contained. The upstream repository is not modified
by the build; refresh it with a separate clone/pull and then rerun the build script under the
terms of both upstream licenses.
