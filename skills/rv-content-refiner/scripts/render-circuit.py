#!/usr/bin/env python3
"""render-circuit.py — 模电/数电电路图内置工具（双路径：原图真透明净化 + Schemdraw 矢量校验出图）

设计铁律（防「盲画乱画 / 漏元件 / 白底块」）：
  1. 【优先路径 · 原图真透明净化】源资料（PDF/DOCX/PPTX/图片）已有电路原图时，优先直接提取原图，
     经本工具一键去白底、抗锯齿真透明化（连圆圈/电阻框内部都 100% 透明）并自动紧裁切，
     输出干净透明 PNG Data URI，100% 忠于原卷零拓扑错漏！
  2. 【矢量路径 · Schemdraw 编程出图 + 硬质检】仅在无原图或极简教学模型（≤6 主要元件）时使用；
     自动加载内置 vendor/wheels/schemdraw-*.whl（零安装离线运行，默认 IEC 国标矩形电阻 + bgcolor='none'），
     并强制执行四道质检：
       (a) 真透明净化（零白底 <rect>、零 fill:white/#fff/bg）
       (b) 元件标号全覆盖校验（声明 components[] 时，少任何一个元件直接 FAIL，防漏画 Ce2 等事故）
       (c) 文本标签碰撞检测（自动拦截标签重叠）
       (d) 存在 sourceImage 时自动生成左右 1:1 透明棋盘格并排对比页供视觉核验

用法：
  1) 批量处理 data.json（同时支持 sourceImage 原图透明化 与 code 重绘校验）：
     python render-circuit.py <data.json> [--write] [--color currentColor]
  2) 单张原图一键去白底真透明化（支持纯 Python 零依赖解码 PNG；安装 Pillow 或 Windows 下自动支持 JPG/BMP）：
     python render-circuit.py --from-image <原图.png|jpg> --out <透明图.png> [--crop x1,y1,x2,y2]
  3) 单图执行 schemdraw 片段并校验：
     python render-circuit.py --script <snippet.py> --out <out.svg> [--components T1,Rc,Re] [--color '#000000']
  4) 净化已有 SVG 去白底：
     python render-circuit.py --purify <in.svg> --out <out.svg> [--color '#000000']
  5) 生成内置共射极放大电路示例：
     python render-circuit.py --demo-ce --out <out.svg> [--color '#000000']

退出码：0 全部成功 / 1 参数或环境错误 / 2 存在渲染或质检失败条目
"""
import argparse
import base64
import glob
import io
import json
import math
import os
import re
import struct
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
import zlib
from pathlib import Path

WHITE_FILL_RE = re.compile(
    r'fill\s*:\s*(?:white|bg|#fff(?:fff)?|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\))(?=\s*[;"\'])',
    re.IGNORECASE,
)
WHITE_ATTR_RE = re.compile(
    r'\bfill\s*=\s*"(?:white|bg|#fff(?:fff)?|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\))"',
    re.IGNORECASE,
)
BG_STYLE_RE = re.compile(r'background(?:-color)?\s*:\s*[^;"]+;?', re.IGNORECASE)
DASH_NONE_RE = re.compile(r'stroke-dasharray\s*:\s*-\s*;?', re.IGNORECASE)
BLACK_STROKE_RE = re.compile(r'(stroke|fill)\s*:\s*(?:black|#000(?:000)?)(?=\s*[;"\'])', re.IGNORECASE)
BLACK_ATTR_RE = re.compile(r'\b(stroke|fill)\s*=\s*"(?:black|#000(?:000)?)"', re.IGNORECASE)


# =====================================================================
# 1. 纯 Python 零依赖 PNG 解码 / 编码 + 真透明去白底算法（有 Pillow 优先用 Pillow）
# =====================================================================

def _paeth(a: int, b: int, c: int) -> int:
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    return b if pb <= pc else c


def _decode_png_pure(raw: bytes):
    """纯 Python 标准库解码非隔行 8-bit PNG（支持灰度/RGB/调色板/灰度+A/RGBA），返回 (w, h, rgba_bytearray)。"""
    if raw[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("不是合法 PNG 文件")
    pos = 8
    w = h = bit_depth = color_type = interlace = 0
    palette = None
    trns = None
    idat = bytearray()
    while pos + 8 <= len(raw):
        length = struct.unpack(">I", raw[pos : pos + 4])[0]
        ctype = raw[pos + 4 : pos + 8]
        cdata = raw[pos + 8 : pos + 8 + length]
        pos += 12 + length
        if ctype == b"IHDR":
            w, h, bit_depth, color_type, _comp, _filt, interlace = struct.unpack(">IIBBBBB", cdata)
        elif ctype == b"PLTE":
            palette = [tuple(cdata[i : i + 3]) for i in range(0, len(cdata), 3)]
        elif ctype == b"tRNS":
            trns = cdata
        elif ctype == b"IDAT":
            idat.extend(cdata)
        elif ctype == b"IEND":
            break
    if interlace != 0 or bit_depth != 8:
        raise ValueError(f"纯 Python PNG 解码仅支持非隔行 8-bit PNG（当前 bit={bit_depth}, interlace={interlace}）")

    bpp_map = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}
    if color_type not in bpp_map:
        raise ValueError(f"不支持的 PNG color_type={color_type}")
    bpp = bpp_map[color_type]
    stride = w * bpp
    buf = zlib.decompress(bytes(idat))

    recon = bytearray(h * stride)
    src_i = 0
    for y in range(h):
        ftype = buf[src_i]
        src_i += 1
        row_start = y * stride
        prev_start = (y - 1) * stride
        for x in range(stride):
            val = buf[src_i]
            src_i += 1
            a = recon[row_start + x - bpp] if x >= bpp else 0
            b = recon[prev_start + x] if y > 0 else 0
            c = recon[prev_start + x - bpp] if (y > 0 and x >= bpp) else 0
            if ftype == 0:
                recon[row_start + x] = val
            elif ftype == 1:
                recon[row_start + x] = (val + a) & 0xFF
            elif ftype == 2:
                recon[row_start + x] = (val + b) & 0xFF
            elif ftype == 3:
                recon[row_start + x] = (val + ((a + b) >> 1)) & 0xFF
            elif ftype == 4:
                recon[row_start + x] = (val + _paeth(a, b, c)) & 0xFF
            else:
                raise ValueError(f"未知 PNG filter={ftype}")

    rgba = bytearray(w * h * 4)
    if color_type == 6:
        rgba[:] = recon
    elif color_type == 2:
        for i in range(w * h):
            rgba[i * 4 : i * 4 + 3] = recon[i * 3 : i * 3 + 3]
            rgba[i * 4 + 3] = 255
    elif color_type == 0:
        for i in range(w * h):
            v = recon[i]
            rgba[i * 4 : i * 4 + 4] = bytes((v, v, v, 255))
    elif color_type == 4:
        for i in range(w * h):
            v, a = recon[i * 2], recon[i * 2 + 1]
            rgba[i * 4 : i * 4 + 4] = bytes((v, v, v, a))
    elif color_type == 3:
        if not palette:
            raise ValueError("调色板 PNG 缺少 PLTE")
        for i in range(w * h):
            idx = recon[i]
            r, g, b = palette[idx]
            a = trns[idx] if (trns and idx < len(trns)) else 255
            rgba[i * 4 : i * 4 + 4] = bytes((r, g, b, a))
    return w, h, rgba


def _encode_png_rgba(w: int, h: int, rgba: bytes) -> bytes:
    """纯 Python 标准库编码紧凑 RGBA PNG。"""
    def chunk(ctype: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(ctype + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + ctype + data + struct.pack(">I", crc)

    raw_rows = bytearray()
    row_bytes = w * 4
    for y in range(h):
        raw_rows.append(0)  # Filter None
        raw_rows.extend(rgba[y * row_bytes : (y + 1) * row_bytes])
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(bytes(raw_rows), level=9))
        + chunk(b"IEND", b"")
    )


def _load_rgba_image(img_path: Path):
    """读取任意常见图片为 (w, h, rgba_bytearray)：优先 Pillow → 纯 Python PNG → Windows System.Drawing 兜底。"""
    try:
        from PIL import Image  # type: ignore
        im = Image.open(str(img_path)).convert("RGBA")
        return im.width, im.height, bytearray(im.tobytes())
    except ImportError:
        pass

    raw = img_path.read_bytes()
    if raw[:8] == b"\x89PNG\r\n\x1a\n":
        try:
            return _decode_png_pure(raw)
        except Exception:
            pass

    if os.name == "nt":
        # Windows 零依赖兜底：用系统自带 System.Drawing 将 JPG/BMP/隔行PNG 转为标准 32-bit RGBA PNG
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
            tmp_path = tmp.name
        try:
            ps_cmd = (
                "Add-Type -AssemblyName System.Drawing; "
                f"$img=[System.Drawing.Image]::FromFile('{str(img_path).replace(chr(39), chr(39)*2)}'); "
                "$bmp=New-Object System.Drawing.Bitmap($img.Width,$img.Height,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb); "
                "$g=[System.Drawing.Graphics]::FromImage($bmp); $g.DrawImage($img,0,0,$img.Width,$img.Height); "
                f"$bmp.Save('{tmp_path.replace(chr(39), chr(39)*2)}',[System.Drawing.Imaging.ImageFormat]::Png); "
                "$g.Dispose(); $bmp.Dispose(); $img.Dispose()"
            )
            subprocess.run(["powershell", "-NoProfile", "-Command", ps_cmd], check=True, capture_output=True)
            return _decode_png_pure(Path(tmp_path).read_bytes())
        finally:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)

    raise RuntimeError(f"无法解码图片 {img_path}（请安装 Pillow 或先转为标准 8-bit PNG）")


def extract_clean_transparent_png(
    img_path: Path,
    crop_box=None,
    white_cutoff: int = 238,
    black_floor: int = 85,
    pad: int = 8,
) -> bytes:
    """将白底电路原图转为 100% 透明背景、抗锯齿锐利线稿 PNG（连圆圈和电阻框内部都全透明）。"""
    w, h, rgba = _load_rgba_image(img_path)

    # 可选裁剪 crop_box = (x1, y1, x2, y2)，支持 0~1 相对比例或像素坐标
    if crop_box:
        x1, y1, x2, y2 = crop_box
        if max(x1, y1, x2, y2) <= 1.0:
            x1, x2 = int(round(x1 * w)), int(round(x2 * w))
            y1, y2 = int(round(y1 * h)), int(round(y2 * h))
        else:
            x1, y1, x2, y2 = int(x1), int(y1), int(x2), int(y2)
        x1, y1 = max(0, x1), max(0, y1)
        x2, y2 = min(w, x2), min(h, y2)
        if x2 <= x1 or y2 <= y1:
            raise ValueError(f"无效裁剪框: {crop_box}")
        cw, ch = x2 - x1, y2 - y1
        sub = bytearray(cw * ch * 4)
        for yy in range(ch):
            src_row = ((y1 + yy) * w + x1) * 4
            dst_row = yy * cw * 4
            sub[dst_row : dst_row + cw * 4] = rgba[src_row : src_row + cw * 4]
        w, h, rgba = cw, ch, sub

    span = max(1, white_cutoff - black_floor)
    min_x, min_y, max_x, max_y = w, h, -1, -1

    for y in range(h):
        row = y * w * 4
        for x in range(w):
            i = row + x * 4
            r, g, b, a = rgba[i], rgba[i + 1], rgba[i + 2], rgba[i + 3]
            if a < 10:
                rgba[i : i + 4] = b"\x00\x00\x00\x00"
                continue
            lum = int(0.299 * r + 0.587 * g + 0.114 * b)
            sat = max(r, g, b) - min(r, g, b)
            if lum >= white_cutoff and sat < 24:
                rgba[i : i + 4] = b"\x00\x00\x00\x00"
                continue

            if sat >= 28 and lum < 235:
                # 保留彩色标注线（红/蓝等），按亮度平滑去浅底
                na = a if lum <= 180 else int(a * (245 - lum) / 65)
                na = max(0, min(255, na))
                rgba[i + 3] = na
            else:
                # 黑白/灰度电路线稿：像素置纯黑，亮度平滑映射为 alpha（彻底消除白边与圆内白块）
                if lum <= black_floor:
                    na = a
                else:
                    na = int(round(a * (white_cutoff - lum) / span))
                na = max(0, min(255, na))
                rgba[i] = 0
                rgba[i + 1] = 0
                rgba[i + 2] = 0
                rgba[i + 3] = na

            if rgba[i + 3] > 12:
                if x < min_x:
                    min_x = x
                if x > max_x:
                    max_x = x
                if y < min_y:
                    min_y = y
                if y > max_y:
                    max_y = y

    if max_x < min_x or max_y < min_y:
        raise ValueError("去白底后未检测到有效前景图像（可能整图空白或裁剪区域错误）")

    # 自动紧裁切并加统一留白
    cw = (max_x - min_x + 1) + pad * 2
    ch = (max_y - min_y + 1) + pad * 2
    out = bytearray(cw * ch * 4)
    src_span = (max_x - min_x + 1) * 4
    for yy in range(max_y - min_y + 1):
        s_off = ((min_y + yy) * w + min_x) * 4
        d_off = ((yy + pad) * cw + pad) * 4
        out[d_off : d_off + src_span] = rgba[s_off : s_off + src_span]

    return _encode_png_rgba(cw, ch, bytes(out))


# =====================================================================
# 2. Schemdraw 离线加载、SVG 真透明净化与元件/防重叠硬质检
# =====================================================================

def _find_schemdraw_wheels():
    here = Path(__file__).resolve().parent
    roots = [
        here.parent.parent / "subject-review-generator" / "vendor" / "wheels",
        here.parent.parent.parent / "subject-review-generator" / "vendor" / "wheels",
        here.parent.parent / "review-page-skill" / "vendor" / "wheels",
    ]
    found = []
    for r in roots:
        if r.is_dir():
            for p in sorted(glob.glob(str(r / "schemdraw-*.whl")), reverse=True):
                found.append(p)
    return found


def load_schemdraw():
    try:
        import schemdraw  # type: ignore
        return schemdraw
    except ImportError:
        pass
    for whl in _find_schemdraw_wheels():
        if whl not in sys.path:
            sys.path.insert(0, whl)
        try:
            import schemdraw  # type: ignore
            return schemdraw
        except ImportError:
            continue
    return None


def purify_svg(svg_text: str, color: str = "currentColor") -> str:
    """净化 SVG：剥 XML 头/注释、清除所有背景与白色填充、统一自适应颜色、校验合法 XML。"""
    s = str(svg_text or "").strip()
    s = re.sub(r"<\?xml[^>]*\?>", "", s)
    s = re.sub(r"<!DOCTYPE[^>]*>", "", s, flags=re.IGNORECASE)
    s = re.sub(r"<!--[\s\S]*?-->", "", s)
    s = s.strip()
    if not s.startswith("<svg"):
        raise ValueError("输入不是合法的 <svg> 文档")

    s = BG_STYLE_RE.sub("", s)
    s = DASH_NONE_RE.sub("", s)
    s = re.sub(
        r'<rect\b[^>]*\bwidth\s*=\s*"100%"[^>]*\bheight\s*=\s*"100%"[^>]*?/>',
        "",
        s,
        flags=re.IGNORECASE,
    )
    s = WHITE_FILL_RE.sub("fill:none", s)
    s = WHITE_ATTR_RE.sub('fill="none"', s)

    if color and color.lower() not in ("black", "#000", "#000000", "keep"):
        s = BLACK_STROKE_RE.sub(lambda m: f"{m.group(1)}:{color}", s)
        s = BLACK_ATTR_RE.sub(lambda m: f'{m.group(1)}="{color}"', s)

    s = re.sub(r'\sstyle="\s*"', "", s)

    ET.fromstring(s)
    if WHITE_FILL_RE.search(s) or WHITE_ATTR_RE.search(s):
        raise ValueError("净化后仍残留白色填充，请检查自定义样式块")
    return s


def _norm_tok(s: str) -> str:
    return re.sub(r"[\s_\-\+\(\)（）$]+", "", str(s or "")).lower()


def validate_circuit_svg(svg_text: str, required_components=None):
    """对重绘出的电路 SVG 做机器结构质检：
      1) 元件标号全覆盖（声明 components 时，缺任一标号直接 FAIL，根治漏画 Ce2 等事故）
      2) 文本标签碰撞检测（两个标号中心距过近即报重叠告警/错误）
      3) 画布极端畸形比例告警
    返回 (errors, warnings, extracted_labels)。
    """
    errors = []
    warnings = []
    root = ET.fromstring(svg_text)

    labels = []
    for elem in root.iter():
        tag = elem.tag.split("}")[-1]
        if tag != "text":
            continue
        txt = "".join(elem.itertext()).strip()
        if not txt:
            continue
        try:
            x = float(elem.attrib.get("x", "0"))
            y = float(elem.attrib.get("y", "0"))
        except ValueError:
            x, y = 0.0, 0.0
        labels.append({"text": txt, "norm": _norm_tok(txt), "x": x, "y": y})

    # 1. 元件标号全覆盖检查
    if required_components:
        norm_set = {l["norm"] for l in labels}
        joined = " ".join(l["norm"] for l in labels)
        missing = []
        for comp in required_components:
            # 允许写 "T2(PNP)" 这类带类型说明的条目，提取主标号 "T2"
            core = re.split(r"[（(\s]", str(comp).strip())[0]
            nc = _norm_tok(core)
            if not nc:
                continue
            if nc not in norm_set and nc not in joined:
                missing.append(str(comp))
        if missing:
            errors.append(
                f"E_MISSING_COMPONENT 漏画元件标号 ({len(missing)} 个): {', '.join(missing)} —— "
                "请核对原图补全缺失元件与标注，或直接改用 sourceImage 原图透明提取！"
            )

    # 2. 标签碰撞检测（跳过单字符 + / - 极性符号）
    non_sign = [l for l in labels if l["text"] not in ("+", "-", "−")]
    for i in range(len(non_sign)):
        for j in range(i + 1, len(non_sign)):
            a, b = non_sign[i], non_sign[j]
            dx, dy = abs(a["x"] - b["x"]), abs(a["y"] - b["y"])
            if dx < 14 and dy < 11:
                errors.append(
                    f"E_LABEL_OVERLAP 标注文字重叠: '{a['text']}' 与 '{b['text']}'（间距 dx={dx:.1f}, dy={dy:.1f}），请调整 loc/ofst 或改用原图提取"
                )

    # 3. 画布长宽比检查
    vb = root.attrib.get("viewBox", "")
    parts = [float(p) for p in re.findall(r"-?\d+(?:\.\d+)?", vb)]
    if len(parts) == 4 and parts[2] > 0 and parts[3] > 0:
        ratio = parts[2] / parts[3]
        if ratio > 4.2 or ratio < 0.25:
            warnings.append(f"W_ASPECT_RATIO 画布长宽比偏极端 ({parts[2]:.0f}x{parts[3]:.0f}, ratio={ratio:.2f})，请检查排版是否拥挤")

    return errors, warnings, [l["text"] for l in labels]


def generate_compare_html(cid: str, name: str, source_img: Path, rendered_svg: str, components, nets, out_html: Path):
    """生成左右 1:1 透明棋盘格对比验收页（左=原图，右=重绘 SVG），供视觉核对。"""
    src_b64 = base64.b64encode(source_img.read_bytes()).decode("ascii")
    ext = source_img.suffix.lower().lstrip(".") or "png"
    mime = "jpeg" if ext in ("jpg", "jpeg") else ext
    comp_html = "".join(f"<li><code>{c}</code></li>" for c in (components or []))
    net_html = "".join(f"<li>{n}</li>" for n in (nets or []))
    html = f"""<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8"><title>电路图并排对比验收 · {cid}</title>
<style>
body{{font-family:system-ui,sans-serif;margin:20px;background:#f1f5f9;color:#0f172a}}
.grid{{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}}
.box{{background:#fff;border:1px solid #cbd5e1;border-radius:12px;padding:14px}}
.stage{{padding:16px;border-radius:8px;background:repeating-conic-gradient(#e2e8f0 0% 25%,#fff 0% 50%) 50%/16px 16px;text-align:center}}
.stage img,.stage svg{{max-width:100%;height:auto;color:#0f172a}}
h2{{margin:0 0 10px;font-size:16px}}
ul{{columns:3;font-size:13px;line-height:1.7}}
</style></head><body>
<h1>电路图视觉并排验收：{name}（<code>{cid}</code>）</h1>
<div class="grid">
  <div class="box"><h2>原图（参考基准）</h2><div class="stage"><img src="data:image/{mime};base64,{src_b64}" alt="source"></div></div>
  <div class="box"><h2>重绘结果（透明底 SVG）</h2><div class="stage">{rendered_svg}</div></div>
</div>
<div class="box" style="margin-top:16px"><h2>必检元件清单与关键节点</h2><ul>{comp_html}</ul><ul>{net_html}</ul></div>
</body></html>"""
    out_html.parent.mkdir(parents=True, exist_ok=True)
    out_html.write_text(html, encoding="utf-8")


def render_from_code(code: str, style_mode: str = "iec", lw: float = 1.8, unit: float = 2.6, color: str = "currentColor") -> str:
    sd = load_schemdraw()
    if sd is None:
        raise RuntimeError("未找到 schemdraw（既未安装也未在 vendor/wheels/ 找到 schemdraw-*.whl）")
    import schemdraw.elements as elm  # type: ignore
    import schemdraw.logic as logic  # type: ignore
    import schemdraw.dsp as dsp  # type: ignore

    if str(style_mode).lower() == "ieee":
        elm.style(elm.STYLE_IEEE)
    else:
        elm.style(elm.STYLE_IEC)

    d = sd.Drawing(canvas="svg", show=False)
    d.config(bgcolor="none", lw=lw, unit=unit, fontsize=13)
    ns = {
        "__builtins__": __builtins__,
        "schemdraw": sd,
        "elm": elm,
        "logic": logic,
        "dsp": dsp,
        "d": d,
    }
    exec(compile(code, "<circuit>", "exec"), ns, ns)
    drawing = ns.get("d", d)
    raw_svg = drawing.get_imagedata("svg").decode("utf-8")
    return purify_svg(raw_svg, color=color)


DEMO_CE_CODE = """
Q = elm.BjtNpn(circle=False).at((5.2, 0)).anchor('base').label('T', loc='right', ofst=0.25)
d += Q
d += elm.Line().up(0.45).at(Q.collector)
c_node = d.here
d += elm.Dot()
d += elm.Resistor().up(2.1).label('Rc', loc='top')
top_c = d.here
d += elm.Dot()
d += elm.Line().left(1.4).at(Q.base)
b_node = d.here
d += elm.Dot()
d += elm.Resistor().up().toy(top_c).label('Rb', loc='top')
d += elm.Line().right().tox(top_c)
d += elm.Line().right(1.5).at(top_c)
d += elm.Dot(open=True).label('+VCC', loc='right')
d += elm.Capacitor().left(1.6).at(b_node).label('C1', loc='top')
ui_top = d.here
d += elm.Dot(open=True)
d += elm.Line().left(1.0)
d += elm.Resistor().down(1.7).label('Rs', loc='top')
d += elm.SourceV().down(1.7).reverse().label('us', loc='top')
gnd_left = d.here
d += elm.Line().down(0.35).at(Q.emitter)
e_top = d.here
d += elm.Dot()
d += elm.Resistor().down(2.1).label('Re', loc='top')
e_bot = d.here
d += elm.Dot()
d += elm.Line().down().toy(gnd_left)
gnd_e = d.here
d += elm.Dot()
d += elm.Ground()
d += elm.Line().right(1.2).at(e_top)
d += elm.Capacitor().down().toy(e_bot).label('Ce', loc='bottom')
d += elm.Line().left().tox(e_bot)
d += elm.Capacitor().right(2.1).at(c_node).label('C2', loc='top')
rl_top = d.here
d += elm.Dot()
d += elm.Resistor().down().toy(gnd_left).label('RL', loc='top')
rl_bot = d.here
d += elm.Dot()
d += elm.Line().right(1.3).at(rl_top)
uo_top = d.here
d += elm.Dot(open=True)
d += elm.Line().right().at(gnd_left).tox(ui_top)
ui_bot = d.here
d += elm.Dot(open=True)
d += elm.Line().right().tox(uo_top)
uo_bot = d.here
d += elm.Dot(open=True)
d += elm.Gap().down().at(ui_top).toy(ui_bot).label(['+', 'ui', '−'])
d += elm.Gap().down().at(uo_top).toy(uo_bot).label(['+', 'uo', '−'])
""".strip()


def _resolve_source_image(raw_ref: str, data_path: Path):
    if not raw_ref:
        return None
    p = Path(raw_ref)
    if p.is_absolute() and p.exists():
        return p
    for base in (data_path.parent, data_path.parent.parent, data_path.parent.parent.parent):
        cand = base / raw_ref
        if cand.exists():
            return cand
    return None


def process_data_json(data_path: Path, write: bool, color: str) -> int:
    raw_text = data_path.read_text(encoding="utf-8").lstrip("\ufeff")
    data = json.loads(raw_text)

    total = img_ok = code_ok = svg_ok = failed = 0
    compare_dir = data_path.parent.parent / "temporary" / "circuit-check"

    for cat in data.get("categories") or []:
        for k in cat.get("concepts") or []:
            f = k.get("formulas")
            if not isinstance(f, dict):
                continue
            for item in f.get("circuit") or []:
                if not isinstance(item, dict):
                    continue
                total += 1
                cid = item.get("id") or f"unknown-{total}"
                mode = str(item.get("mode") or "").lower()
                src_img = _resolve_source_image(item.get("sourceImage"), data_path)
                components = item.get("components") or []
                nets = item.get("nets") or []

                try:
                    # 优先路径：有原图且未显式要求 mode="redraw" 时，直接原图真透明提取（100% 零拓扑错漏！）
                    if src_img and (mode == "image" or not item.get("code")):
                        crop_box = item.get("crop")
                        png_bytes = extract_clean_transparent_png(src_img, crop_box=crop_box)
                        b64 = base64.b64encode(png_bytes).decode("ascii")
                        item["imageDataUri"] = "data:image/png;base64," + b64
                        item["mode"] = "image"
                        item["verified"] = True
                        img_ok += 1
                        print(f"  [OK] circuit:{cid} ({item.get('name', '')}) -> 原图真透明 PNG ({len(png_bytes)} B, 100% 忠于原图)")
                    elif item.get("code"):
                        if not components:
                            print(f"  [WARN] circuit:{cid}: 建议填写 components[] 清单以便自动拦截漏画元件")
                        svg = render_from_code(
                            item["code"],
                            style_mode=item.get("style", "iec"),
                            lw=float(item.get("lw", 1.8)),
                            unit=float(item.get("unit", 2.6)),
                            color=color,
                        )
                        errs, warns, labels = validate_circuit_svg(svg, required_components=components)
                        for wmsg in warns:
                            print(f"  [WARN] circuit:{cid}: {wmsg}")
                        if src_img:
                            cmp_html = compare_dir / f"{cid}-compare.html"
                            generate_compare_html(cid, item.get("name", cid), src_img, svg, components, nets, cmp_html)
                            print(f"  [COMPARE] 已生成并排对比验收页 -> {cmp_html}")
                        if errs:
                            for emsg in errs:
                                print(f"  [FAIL] circuit:{cid}: {emsg}")
                            failed += 1
                            continue
                        item["svg"] = svg
                        item["mode"] = "redraw"
                        item["verified"] = True
                        code_ok += 1
                        print(f"  [OK] circuit:{cid} ({item.get('name', '')}) -> schemdraw SVG ({len(svg)} B, 标注 {len(labels)} 个)")
                    elif item.get("imageDataUri"):
                        item["verified"] = True
                        img_ok += 1
                        print(f"  [OK] circuit:{cid} -> 已有透明内联图")
                    elif item.get("svg"):
                        svg = purify_svg(item["svg"], color=color)
                        errs, warns, _ = validate_circuit_svg(svg, required_components=components)
                        if errs:
                            for emsg in errs:
                                print(f"  [FAIL] circuit:{cid}: {emsg}")
                            failed += 1
                            continue
                        item["svg"] = svg
                        item["verified"] = True
                        svg_ok += 1
                        print(f"  [OK] circuit:{cid} -> purified SVG ({len(svg)} B)")
                    else:
                        failed += 1
                        print(f"  [FAIL] circuit:{cid}: 缺少 sourceImage、code 或 svg")
                except Exception as exc:
                    failed += 1
                    print(f"  [FAIL] circuit:{cid}: {exc}")

    if write and failed == 0 and total > 0:
        data_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"已写回 {data_path}")

    print(
        f"=== 电路图渲染汇总: 总计 {total} | 原图透明提取 {img_ok} | schemdraw 校验出图 {code_ok} | 净化 SVG {svg_ok} | 失败 {failed} ==="
    )
    return 2 if failed else 0


def main() -> int:
    parser = argparse.ArgumentParser(description="模电/数电电路图内置工具：原图真透明提取 + Schemdraw 校验出图")
    parser.add_argument("data_json", nargs="?", help="data.json 路径（批量处理 formulas.circuit[]）")
    parser.add_argument("--write", action="store_true", help="将结果写回 data.json")
    parser.add_argument("--from-image", help="原图透明提取：将白底电路图转为全透明背景 PNG")
    parser.add_argument("--crop", help="可选裁剪框 x1,y1,x2,y2（支持像素或 0~1 相对比例）")
    parser.add_argument("--script", help="单图模式：执行包含 schemdraw 代码的 .py 文件")
    parser.add_argument("--components", help="逗号分隔的必检元件清单，如 T1,T2,Rc1,Re2,Ce2,Rf")
    parser.add_argument("--purify", help="净化模式：清洗已有 .svg 去除白底与白色填充")
    parser.add_argument("--demo-ce", action="store_true", help="输出内置国标共射极放大电路示例 SVG")
    parser.add_argument("--style", default="iec", choices=["iec", "ieee"], help="默认元件风格（默认 iec）")
    parser.add_argument("--color", default="currentColor", help="SVG 线条与文字颜色")
    parser.add_argument("--out", help="输出文件路径")
    args = parser.parse_args()

    if args.from_image:
        crop_box = None
        if args.crop:
            vals = [float(x.strip()) for x in args.crop.split(",")]
            if len(vals) != 4:
                print("--crop 需要 4 个数字：x1,y1,x2,y2")
                return 1
            crop_box = tuple(vals)
        png_bytes = extract_clean_transparent_png(Path(args.from_image), crop_box=crop_box)
        if args.out:
            Path(args.out).parent.mkdir(parents=True, exist_ok=True)
            Path(args.out).write_bytes(png_bytes)
            print(f"[OK] 已提取纯透明电路图 PNG -> {args.out} ({len(png_bytes)} B)")
        else:
            print("data:image/png;base64," + base64.b64encode(png_bytes).decode("ascii"))
        return 0

    if args.purify:
        src = Path(args.purify).read_text(encoding="utf-8").lstrip("\ufeff")
        svg = purify_svg(src, color=args.color)
        if args.out:
            Path(args.out).parent.mkdir(parents=True, exist_ok=True)
            Path(args.out).write_text(svg, encoding="utf-8")
            print(f"[OK] 已输出纯透明 SVG -> {args.out} ({len(svg)} B)")
        else:
            print(svg)
        return 0

    if args.demo_ce:
        svg = render_from_code(DEMO_CE_CODE, style_mode=args.style, color=args.color)
        if args.out:
            Path(args.out).parent.mkdir(parents=True, exist_ok=True)
            Path(args.out).write_text(svg, encoding="utf-8")
            print(f"[OK] 已生成共射放大电路纯透明 SVG -> {args.out} ({len(svg)} B)")
        else:
            print(svg)
        return 0

    if args.script:
        code = Path(args.script).read_text(encoding="utf-8").lstrip("\ufeff")
        svg = render_from_code(code, style_mode=args.style, color=args.color)
        comps = [x.strip() for x in args.components.split(",") if x.strip()] if args.components else None
        errs, warns, _ = validate_circuit_svg(svg, required_components=comps)
        for wmsg in warns:
            print(f"[WARN] {wmsg}")
        if errs:
            for emsg in errs:
                print(f"[FAIL] {emsg}")
            return 2
        if args.out:
            Path(args.out).parent.mkdir(parents=True, exist_ok=True)
            Path(args.out).write_text(svg, encoding="utf-8")
            print(f"[OK] 已渲染纯透明 SVG -> {args.out} ({len(svg)} B)")
        else:
            print(svg)
        return 0

    if args.data_json:
        return process_data_json(Path(args.data_json), write=args.write, color=args.color)

    parser.print_help()
    return 1


if __name__ == "__main__":
    sys.exit(main())
