#!/usr/bin/env python3
"""render-circuit.py — 模电/数电电路图纯矢量 SVG 内置渲染与透明净化工具

特点：
  1. 零安装离线运行：自动定位内置 vendor/wheels/schemdraw-*.whl（py3-none-any，纯 Python 无外部依赖）
  2. 默认国标 / IEC 样式：矩形电阻（STYLE_IEC）、透明背景（bgcolor='none'）、零白色填充块
  3. 强制真透明净化：自动移除任何白底 <rect>、fill:white / fill:#fff / fill:#ffffff / fill:bg，
     并在内联模式下转为 currentColor（自动适配网页浅色/暗色主题）
  4. 支持多种工作模式：
     - 批量处理 data.json：python render-circuit.py <data.json> [--write] [--color currentColor]
     - 运行单个 schemdraw 片段：python render-circuit.py --script <snippet.py> --out <out.svg> [--color '#000000']
     - 净化已有 SVG：python render-circuit.py --purify <in.svg> --out <out.svg> [--color '#000000']
     - 运行内置共射放大电路示例：python render-circuit.py --demo-ce --out <out.svg> [--color '#000000']

退出码：0 全部成功 / 1 参数或环境错误 / 2 存在渲染或校验失败条目
"""
import argparse
import glob
import json
import os
import re
import sys
import xml.etree.ElementTree as ET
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

    # 1. 移除背景样式与无效 stroke-dasharray:-
    s = BG_STYLE_RE.sub("", s)
    s = DASH_NONE_RE.sub("", s)

    # 2. 移除全画布纯白背景 <rect>（如 width="100%" height="100%" fill="#fff"）
    s = re.sub(
        r'<rect\b[^>]*\bwidth\s*=\s*"100%"[^>]*\bheight\s*=\s*"100%"[^>]*?/>',
        "",
        s,
        flags=re.IGNORECASE,
    )

    # 3. 彻底消除所有白色填充（电阻/电压源圆/空心端钮内部 100% 透明）
    s = WHITE_FILL_RE.sub("fill:none", s)
    s = WHITE_ATTR_RE.sub('fill="none"', s)

    # 4. 颜色规范化（网页内联用 currentColor，独立导出可指定 '#000000' 等）
    if color and color.lower() not in ("black", "#000", "#000000", "keep"):
        s = BLACK_STROKE_RE.sub(lambda m: f"{m.group(1)}:{color}", s)
        s = BLACK_ATTR_RE.sub(lambda m: f'{m.group(1)}="{color}"', s)

    # 5. 清理空 style="" 属性
    s = re.sub(r'\sstyle="\s*"', "", s)

    # 6. 验证 XML 合法性 & 断言零白色填充残留
    ET.fromstring(s)
    if WHITE_FILL_RE.search(s) or WHITE_ATTR_RE.search(s):
        raise ValueError("净化后仍残留白色填充，请检查自定义样式块")
    return s


def render_from_code(code: str, style_mode: str = "iec", lw: float = 1.8, unit: float = 2.6, color: str = "currentColor") -> str:
    """执行 schemdraw 代码片段并输出净化后的纯透明 SVG。
    代码片段中可直接使用预置变量：d (Drawing), elm (elements), logic (logic), dsp (dsp), schemdraw。
    """
    sd = load_schemdraw()
    if sd is None:
        raise RuntimeError(
            "未找到 schemdraw（既未安装也未在 vendor/wheels/ 找到 schemdraw-*.whl）"
        )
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
# 国标 IEC 共射极基本放大电路（带 Re 与旁路电容 Ce，全透明无白底）
Q = elm.BjtNpn(circle=False).at((5.2, 0)).anchor('base').label('T', loc='right', ofst=0.25)
d += Q

# 集电极支路：Rc -> 顶轨 +VCC
d += elm.Line().up(0.45).at(Q.collector)
c_node = d.here
d += elm.Dot()
d += elm.Resistor().up(2.1).label('Rc', loc='top')
top_c = d.here
d += elm.Dot()

# 基极偏置支路：Rb -> 顶轨
d += elm.Line().left(1.4).at(Q.base)
b_node = d.here
d += elm.Dot()
d += elm.Resistor().up().toy(top_c).label('Rb', loc='top')
d += elm.Line().right().tox(top_c)
d += elm.Line().right(1.5).at(top_c)
d += elm.Dot(open=True).label('+VCC', loc='right')

# 耦合电容 C1 与输入端 ui + 信号源 us / Rs
d += elm.Capacitor().left(1.6).at(b_node).label('C1', loc='top')
ui_top = d.here
d += elm.Dot(open=True)
d += elm.Line().left(1.0)
d += elm.Resistor().down(1.7).label('Rs', loc='top')
d += elm.SourceV().down(1.7).reverse().label('us', loc='top')
gnd_left = d.here

# 发射极支路：Re 与旁路电容 Ce 并联 -> 接地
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

# 输出耦合电容 C2、负载 RL 与输出端 uo
d += elm.Capacitor().right(2.1).at(c_node).label('C2', loc='top')
rl_top = d.here
d += elm.Dot()
d += elm.Resistor().down().toy(gnd_left).label('RL', loc='top')
rl_bot = d.here
d += elm.Dot()
d += elm.Line().right(1.3).at(rl_top)
uo_top = d.here
d += elm.Dot(open=True)

# 底轨地线 + 输入/输出下端钮
d += elm.Line().right().at(gnd_left).tox(ui_top)
ui_bot = d.here
d += elm.Dot(open=True)
d += elm.Line().right().tox(uo_top)
uo_bot = d.here
d += elm.Dot(open=True)

# 输入/输出端压标注
d += elm.Gap().down().at(ui_top).toy(ui_bot).label(['+', 'ui', '−'])
d += elm.Gap().down().at(uo_top).toy(uo_bot).label(['+', 'uo', '−'])
""".strip()


def process_data_json(data_path: Path, write: bool, color: str) -> int:
    raw_text = data_path.read_text(encoding="utf-8").lstrip("\ufeff")
    data = json.loads(raw_text)

    total = 0
    rendered = 0
    purified = 0
    failed = 0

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
                try:
                    if item.get("code"):
                        svg = render_from_code(
                            item["code"],
                            style_mode=item.get("style", "iec"),
                            lw=float(item.get("lw", 1.8)),
                            unit=float(item.get("unit", 2.6)),
                            color=color,
                        )
                        item["svg"] = svg
                        item["verified"] = True
                        rendered += 1
                        print(f"  [OK] circuit:{cid} ({item.get('name', '')}) -> schemdraw SVG ({len(svg)} B)")
                    elif item.get("svg"):
                        svg = purify_svg(item["svg"], color=color)
                        item["svg"] = svg
                        item["verified"] = True
                        purified += 1
                        print(f"  [OK] circuit:{cid} ({item.get('name', '')}) -> purified SVG ({len(svg)} B)")
                    else:
                        failed += 1
                        print(f"  [FAIL] circuit:{cid}: 缺少 code 或 svg 字段")
                except Exception as exc:
                    failed += 1
                    print(f"  [FAIL] circuit:{cid}: {exc}")

    if write and failed == 0 and total > 0:
        data_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"已写回 {data_path}")

    print(f"=== 电路图渲染汇总: 总计 {total} | code 渲染 {rendered} | 净化已有 SVG {purified} | 失败 {failed} ===")
    return 2 if failed else 0


def main() -> int:
    parser = argparse.ArgumentParser(description="模电/数电电路图内置纯透明 SVG 渲染与净化工具")
    parser.add_argument("data_json", nargs="?", help="data.json 路径（批量渲染 formulas.circuit[]）")
    parser.add_argument("--write", action="store_true", help="将渲染结果写回 data.json")
    parser.add_argument("--script", help="单图模式：执行包含 schemdraw 代码的 .py 文件")
    parser.add_argument("--purify", help="净化模式：清洗已有 .svg 去除白底与白色填充")
    parser.add_argument("--demo-ce", action="store_true", help="输出内置国标共射极放大电路示例 SVG")
    parser.add_argument("--style", default="iec", choices=["iec", "ieee"], help="默认元件风格（默认 iec 国标矩形电阻）")
    parser.add_argument("--color", default="currentColor", help="线条与文字颜色（网页内联默认 currentColor，独立导出可传 #000000）")
    parser.add_argument("--out", help="单图/净化/示例模式的输出 .svg 路径")
    args = parser.parse_args()

    if args.purify:
        src = Path(args.purify).read_text(encoding="utf-8")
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
        code = Path(args.script).read_text(encoding="utf-8")
        svg = render_from_code(code, style_mode=args.style, color=args.color)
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
