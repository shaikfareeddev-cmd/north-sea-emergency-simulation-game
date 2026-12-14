#!/usr/bin/env python3
"""Build each deck in slides/<deck>/ into one standalone slides/<deck>/index.html.

Usage:  python3 slides/build.py
Each deck folder holds deck.json (slide order, fonts), deck.css, slides/*.html and img/.
The output needs no server: open index.html in a browser.
Keys: Right/Space/click = next (reveals steps first), Left = back, F = fullscreen, N = speaker notes.
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent

# Uploaded image ids in the original slide files, mapped to files in img/.
IMAGES = {
    "45719cc7f2f6750ca1761e464ef27d27": "img/crew-on-platform.png",
    "a6839e08a15b2fe024a8f7b1af9edc96": "img/island-repair.png",
    "9c87c84ec8e69198a455ba0dc8286e4a": "img/platform-fire.png",
    "a39e673434d492361ad373dfdaa5f86f": "img/ship-searchlight.png",
    "d9a30fa62fbf0560f652f3f3887d062d": "img/ship-searchlight.png",
    "066b3cead614fc4a485093329cbd861d": "img/fishing-boat-flare.png",
    "7d314f48ba213d2e16007134f701893d": "img/fishing-boat-flare.png",
    "b9ad2d67b2aa2b45c8cbf0b095a344cb": "img/debrief-screen.png",
    "3977d4a7225f859d81f77d0261d0ccf1": "img/debrief-screen.png",
    "d88d2602f2fe3bb77f92fb145f889f38": "img/host-level3.png",
}

VIEWER_CSS = """
html,body{margin:0;height:100%;background:#000;overflow:hidden}
#stage{position:absolute;left:0;top:0;width:1920px;height:1080px;transform-origin:0 0}
#stage>section{position:absolute;inset:0;width:1920px;height:1080px;overflow:hidden;display:none}
#stage>section.current{display:flex}
#stage>section aside{display:none}
#notes{position:fixed;left:0;right:0;bottom:0;max-height:30vh;overflow:auto;background:rgba(0,0,0,.85);color:#eee;
  font:16px/1.4 Arial,sans-serif;padding:12px 18px;display:none;z-index:9}
#notes.on{display:block}
#count{position:fixed;right:12px;bottom:8px;color:#888;font:12px Arial,sans-serif;z-index:8}
@media print{
  @page{size:1920px 1080px;margin:0}
  html,body{height:auto;overflow:visible;background:none}
  #stage{position:static;transform:none!important;width:auto;height:auto}
  #stage>section{position:relative;display:flex!important;page-break-after:always;break-after:page}
  #stage *{animation:none!important;transition:none!important}
  .fragment{opacity:1!important;transform:none!important;filter:none!important}
  #notes,#count{display:none!important}
}
"""

VIEWER_JS = """
const slides=[...document.querySelectorAll('#stage>section')];
let i=0, step=0;
const frags=s=>[...s.querySelectorAll('.fragment')];
function fit(){const st=document.getElementById('stage');const k=Math.min(innerWidth/1920,innerHeight/1080);
  st.style.transform=`translate(${(innerWidth-1920*k)/2}px,${(innerHeight-1080*k)/2}px) scale(${k})`;}
function show(n,atEnd){i=Math.max(0,Math.min(slides.length-1,n));
  slides.forEach((s,j)=>{s.classList.toggle('current',j===i);});
  const s=slides[i];const c=s.cloneNode(true);s.replaceWith(c);slides[i]=c;  // replay entrance animations
  step=atEnd?frags(c).length:0;frags(c).forEach((f,j)=>f.classList.toggle('visible',j<step));
  const a=c.querySelector('aside');document.getElementById('notes').textContent=a?a.textContent:'';
  document.getElementById('count').textContent=(i+1)+' / '+slides.length;location.hash=i+1;}
function next(){const f=frags(slides[i]);if(step<f.length){f[step++].classList.add('visible');}else if(i<slides.length-1)show(i+1);}
function prev(){const f=frags(slides[i]);if(step>0){f[--step].classList.remove('visible');}else if(i>0)show(i-1,true);}
addEventListener('keydown',e=>{
  if(['ArrowRight','ArrowDown','PageDown',' ','Enter'].includes(e.key)){e.preventDefault();next();}
  else if(['ArrowLeft','ArrowUp','PageUp','Backspace'].includes(e.key)){e.preventDefault();prev();}
  else if(e.key==='Home')show(0);else if(e.key==='End')show(slides.length-1);
  else if(e.key==='n'||e.key==='N')document.getElementById('notes').classList.toggle('on');
  else if(e.key==='f'||e.key==='F'){document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();}
});
addEventListener('click',e=>{(e.clientX<innerWidth/4)?prev():next();});
addEventListener('hashchange',()=>{const n=(parseInt(location.hash.slice(1))||1)-1;if(n!==i)show(n);});
addEventListener('resize',fit);fit();show((parseInt(location.hash.slice(1))||1)-1);
"""


def build(deck_dir: pathlib.Path) -> None:
    meta = json.loads((deck_dir / "deck.json").read_text())
    css = (deck_dir / "deck.css").read_text()
    sections = []
    for name in meta["order"]:
        html = (deck_dir / "slides" / f"{name}.html").read_text()
        for blob, path in IMAGES.items():
            html = html.replace(f"/_blob/{blob}", path)
        sections.append(html.strip())
    fonts = "\n".join(
        f'<link rel="stylesheet" href="{f["href"]}">' for f in meta.get("faces", {}).values()
    )
    page = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{meta['title']}</title>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
{fonts}
<style>{css}</style>
<style>{VIEWER_CSS}</style>
</head>
<body>
<div id="stage">
{chr(10).join(sections)}
</div>
<div id="notes"></div><div id="count"></div>
<script>{VIEWER_JS}</script>
</body>
</html>
"""
    (deck_dir / "index.html").write_text(page)
    print(f"built {deck_dir.name}/index.html ({len(sections)} slides)")


if __name__ == "__main__":
    for d in sorted(ROOT.iterdir()):
        if (d / "deck.json").exists():
            build(d)
