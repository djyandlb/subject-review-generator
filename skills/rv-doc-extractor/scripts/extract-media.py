#!/usr/bin/env python3
"""extract-media.py — 从源文档（.docx / .pptx / .pdf）无损提取嵌入原图（电路图/框图/插图）

用法：
  python extract-media.py <源文件> <输出目录>

输出：
  - 将提取出的图片写入 <输出目录>/（按文档内出现顺序命名）
  - 同时生成 <输出目录>/media-manifest.json（记录每张图的来源文件、顺序、文件名与尺寸）

依赖：
  - .docx / .pptx：纯 Python 标准库（zipfile + xml.etree），零第三方依赖
  - .pdf：优先使用 PyMuPDF (fitz)；未安装时回退纯 Python 流扫描提取嵌入 JPEG/PNG
"""
import json
import os
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

IMG_EXTS = {".png", ".jpg", ".jpeg", ".gif", ".bmp", ".webp", ".svg", ".emf", ".wmf"}


def extract_ooxml(src: Path, outdir: Path, kind: str):
    """按文档阅读顺序提取 .docx / .pptx 中的所有嵌入图片。"""
    items = []
    with zipfile.ZipFile(src, "r") as zf:
        names = zf.namelist()
        media_prefix = "word/media/" if kind == "docx" else "ppt/media/"
        media_files = sorted(
            n for n in names
            if n.startswith(media_prefix) and Path(n).suffix.lower() in IMG_EXTS
        )

        # 尝试解析文档内顺序（docx: word/document.xml + rels；pptx: slides）
        ordered = []
        seen = set()
        if kind == "docx" and "word/_rels/document.xml.rels" in names and "word/document.xml" in names:
            try:
                rels_root = ET.fromstring(zf.read("word/_rels/document.xml.rels"))
                rid_to_target = {}
                for rel in rels_root:
                    rid = rel.attrib.get("Id", "")
                    tgt = rel.attrib.get("Target", "")
                    if tgt.startswith("media/"):
                        rid_to_target[rid] = "word/" + tgt
                    elif tgt.startswith("/word/media/"):
                        rid_to_target[rid] = tgt.lstrip("/")
                doc_xml = zf.read("word/document.xml").decode("utf-8", errors="ignore")
                for m in re.finditer(r'(?:r:embed|r:id)="([^"]+)"', doc_xml):
                    t = rid_to_target.get(m.group(1))
                    if t and t in media_files and t not in seen:
                        ordered.append(t)
                        seen.add(t)
            except Exception:
                pass
        for mf in media_files:
            if mf not in seen:
                ordered.append(mf)
                seen.add(mf)

        stem = re.sub(r"[^\w\u4e00-\u9fa5\-]+", "_", src.stem).strip("_") or "doc"
        for idx, member in enumerate(ordered, 1):
            ext = Path(member).suffix.lower()
            out_name = f"{stem}_fig{idx:02d}{ext}"
            out_path = outdir / out_name
            raw = zf.read(member)
            out_path.write_bytes(raw)
            items.append({
                "index": idx,
                "source": src.name,
                "member": member,
                "file": out_name,
                "path": str(out_path),
                "bytes": len(raw),
                "ext": ext,
            })
    return items


def extract_pdf(src: Path, outdir: Path):
    """从 PDF 提取嵌入图片（优先 PyMuPDF，未安装时回退纯 Python JPEG 流扫描）。"""
    items = []
    stem = re.sub(r"[^\w\u4e00-\u9fa5\-]+", "_", src.stem).strip("_") or "pdf"
    try:
        import fitz  # type: ignore
        doc = fitz.open(str(src))
        seen_xref = set()
        idx = 0
        for pno, page in enumerate(doc, 1):
            for info in page.get_images(full=True):
                xref = info[0]
                if xref in seen_xref:
                    continue
                seen_xref.add(xref)
                base_img = doc.extract_image(xref)
                ext = "." + (base_img.get("ext") or "png").lower()
                raw = base_img["image"]
                if len(raw) < 800:
                    continue
                idx += 1
                out_name = f"{stem}_p{pno:02d}_fig{idx:02d}{ext}"
                out_path = outdir / out_name
                out_path.write_bytes(raw)
                items.append({
                    "index": idx,
                    "page": pno,
                    "source": src.name,
                    "file": out_name,
                    "path": str(out_path),
                    "width": base_img.get("width"),
                    "height": base_img.get("height"),
                    "bytes": len(raw),
                    "ext": ext,
                })
        return items
    except ImportError:
        pass

    # 纯 Python 兜底：扫描 PDF 中嵌入的 JPEG (FFD8..FFD9)
    raw_pdf = src.read_bytes()
    pos = 0
    idx = 0
    while True:
        start = raw_pdf.find(b"\xff\xd8\xff", pos)
        if start < 0:
            break
        end = raw_pdf.find(b"\xff\xd9", start + 3)
        if end < 0:
            break
        blob = raw_pdf[start : end + 2]
        pos = end + 2
        if len(blob) < 1500:
            continue
        idx += 1
        out_name = f"{stem}_fig{idx:02d}.jpg"
        out_path = outdir / out_name
        out_path.write_bytes(blob)
        items.append({
            "index": idx,
            "source": src.name,
            "file": out_name,
            "path": str(out_path),
            "bytes": len(blob),
            "ext": ".jpg",
            "note": "fallback-jpeg-scan（建议安装 PyMuPDF 以提取全部矢量/Flate 图片）",
        })
    return items


def main():
    if len(sys.argv) < 3:
        print("用法: python extract-media.py <源文档(.docx/.pptx/.pdf)> <输出目录>")
        return 1
    src = Path(sys.argv[1]).resolve()
    outdir = Path(sys.argv[2]).resolve()
    if not src.exists():
        print(f"找不到文件: {src}")
        return 1
    outdir.mkdir(parents=True, exist_ok=True)
    ext = src.suffix.lower()
    if ext == ".docx":
        items = extract_ooxml(src, outdir, "docx")
    elif ext == ".pptx":
        items = extract_ooxml(src, outdir, "pptx")
    elif ext == ".pdf":
        items = extract_pdf(src, outdir)
    else:
        print(f"跳过非富媒体文档: {src.name}")
        return 0

    manifest_path = outdir / "media-manifest.json"
    existing = []
    if manifest_path.exists():
        try:
            existing = json.loads(manifest_path.read_text(encoding="utf-8"))
            if not isinstance(existing, list):
                existing = []
        except Exception:
            existing = []
    existing = [e for e in existing if e.get("source") != src.name] + items
    manifest_path.write_text(json.dumps(existing, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[OK] 从 {src.name} 提取原图 {len(items)} 张 -> {outdir}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
