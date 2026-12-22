# Mostly Subsonic

Aircraft inlet tool, a static site on GitHub Pages with two pages that share `style.css`:

- 3D sizing: `index.html`, `js/sizing.js` (page), `js/sizer.js` (requirements to sizes), `js/duct.js` and `js/cone.js` (physics), `js/solid.js` (STEP and STL), `js/viewer.js` (WebGL).
- Shock design: `shocks.html`, `js/shocks.js`.

ParaInlet is a separate group project in another repository. Do not mix the two.

- `mostlysubsonic/` holds the physics. `js/physics.js`, `js/duct.js` and `js/cone.js` mirror it function by function. Change both together.
- `docs/requirements.json` comes first. A new feature starts with a requirement, then a test marked `@pytest.mark.req("IN-xx")`.
- After any change run `pytest`, then `python tools/build_record.py`. Both must finish before a commit.
- The tool must refuse to answer rather than extrapolate past an attached shock.
- Humour lives in the name, the tagline, a few error messages and `404.html`. Numbers, checks, sources and docs stay serious. A joke in an error must still say what is wrong and what to change.
- Use public references only. No employer or internship data, geometry or code.
- The author is learning through this project. For the three additions in `docs/learn.md`, guide and review. Do not write them unless asked.
