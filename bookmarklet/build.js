const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'tripo-multiview.js'), 'utf8')
  .replace(/^\s*\/\*[^]*?\*\/\s*$/gm, '')   // drop block-comment-only lines
  .split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
const href = 'javascript:' + encodeURIComponent(src);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const html = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>Tripo 四视图书签</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font-family:system-ui,"Microsoft YaHei",sans-serif;max-width:720px;margin:40px auto;padding:0 16px;line-height:1.7;color:#222;background:#fff}
a.bm{display:inline-block;padding:10px 18px;background:#3b6cf6;color:#fff;border-radius:10px;text-decoration:none;font-weight:600}
textarea{width:100%;height:120px;font:12px monospace}code{background:#f1f1f4;padding:1px 5px;border-radius:4px}</style></head><body>
<h1>Tripo 四视图书签</h1>
<p><b>第 1 步：</b>按 <code>Ctrl+Shift+B</code> 显示收藏夹栏，然后把下面这个按钮<b>拖到收藏夹栏</b>：</p>
<p><a class="bm" href="${esc(href)}" onclick="alert('别点我，把我拖到收藏夹栏。');return false;">Tripo 四视图</a></p>
<p><b>第 2 步：</b>打开 Tripo，切换到 <b>Multiview</b> 模式，点击收藏夹栏里的“Tripo 四视图”，右上角会出现面板（再点一次关闭）。</p>
<p><b>第 3 步：</b>Ctrl+V 粘贴图片（按 FRONT → LEFT → RIGHT → BACK 依次放入），拖动格子交换方向，点“填入 Tripo”。</p>
<h3>拖不进去？手动添加</h3>
<p>在收藏夹栏右键 → 添加收藏夹，名称随意，网址粘贴下面全部内容：</p>
<textarea readonly onclick="this.select()">${esc(href)}</textarea>
<p style="color:#666">说明：面板里的图片只保存在当前 Tripo 标签页里，刷新页面后需要重新粘贴。</p>
</body></html>`;
fs.writeFileSync(path.join(__dirname, 'install.html'), html);
fs.writeFileSync(path.join(__dirname, 'bookmarklet.txt'), href);
console.log('bookmarklet length', href.length);
