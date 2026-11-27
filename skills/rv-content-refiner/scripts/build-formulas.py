#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""build-formulas.py — 化学结构式双权威源校验 + 渲染（rv-content-refiner 第 2.5 步）

设计前提（写死，别改）：
    LLM 不被信任去「生成」或「验证」分子结构。模型只负责把中文名译成英文名、
    判断这句话该不该配图、把查询结果组织成段落；结构本体一律取自权威库返回值。
    任何提示词工程都消不掉结构幻觉，唯一可靠的办法是在模型与化学现实之间放一个
    确定性化学引擎 + 权威数据库。

两个权威源（定案 + 复核，一致才允许写入）：
    主源 / 定案   PubChem（美国 NLM / NIH，1.24 亿结构，PUG REST 免 key）
                  InChI 与 InChIKey 由结构现场计算，不是人工录入，结构身份可信
    复核源 / 否决 ChEBI（EMBL-EBI 手工精校，stars=3 = 人工标注并审核通过）
                  覆盖窄（小分子实体），但凡它有条目，InChI 必须与主源逐字符相等
    不采用        CAS Registry（公认最权威，2.9 亿物质，但收费闭源无免费 API；
                  开放子集 CAS Common Chemistry 仅约 50 万常见物质，覆盖不足）

判定四级（逐级不可跳，前一级不过不进下一级）：
    L1 语法   RDKit 能解析该 SMILES
    L2 化学   SanitizeMol 通过、价键合法、片段数与 salt 声明相符
    L3 身份   InChIKey 27 位全等
    L4 指纹   标准 InChI 全串相等 —— 2025 年 PubChem+ChEMBL+eMolecules 176M 条整合
              实测到 InChIKey 哈希碰撞，只比 Key 不够，必须再比完整 InChI

出图结构一律取自权威库，不接受外部提供的 SMILES 用于渲染：
    走过的弯路：曾让建模阶段填「教材配图 OCR 出来的结构」并优先用它出图，结果模型按
    名称想象出一个互变异构体写得像真的，InChI 归一化又把酮式和烯醇式判成同一物质，
    整条校验链全部放行，画出来的结构与教材不符（次黄嘌呤被画成羟基式，实际应是酮式）。
    现在的做法：data.json 里的 smiles 只当「待验证主张」参与比对，不参与出图；
    渲染一律从 PubChem 返回的标准 SMILES 里挑，挑之前逐个验 InChIKey 与 InChI。

一个必须知道的库缺陷：
    ChEBI 的 default_structure.smiles 是「代表性结构」写法，可能与它自己的 InChI 不是
    同一个分子。实测次黄嘌呤 CHEBI:17368 的 smiles=O=c1ncnc2ncnc12 算出
    UYLWKSJTHLRFBX（少两个氢），而它的 standard_inchi_key 是 FDGQSTZJBFJUBT。
    所以库返回的 SMILES 也必须验，不能凭来源信任。

用法：
    python build-formulas.py <data.json>                       校验 + 渲染，只打印报告
    python build-formulas.py <data.json> --write               校验 + 渲染 + 写回
    python build-formulas.py <data.json> --only k1-h1,k1-h2    只处理指定条目
    python build-formulas.py <data.json> --no-chebi            跳过 ChEBI 复核（不建议）
    python build-formulas.py <data.json> --offline             离线：只用已有 inchikey 复核
    python build-formulas.py <data.json> --style blue          覆盖渲染配色
    python build-formulas.py <data.json> --report r.json       报告另存 JSON

退出码：
    0  全部通过（或没有 chem 条目）
    2  ≥1 条未通过 / 占位未补全 —— 必须人工处理，不许带病交付
    3  离线模式下存在只靠已有 inchikey 判定的条目（视同未通过）

依赖：rdkit（本仓库 vendor/wheels 内有离线 wheel）。无 rdkit 时只做查询、不出图、不判 L1/L2。
"""
import argparse
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

PUBCHEM = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound"
PC_PROPS = "InChI,InChIKey,SMILES,IsomericSMILES,MolecularFormula"
CHEBI_SEARCH = "https://www.ebi.ac.uk/chebi/backend/api/public/es_search/?term=%s&size=5"
CHEBI_COMPOUND = "https://www.ebi.ac.uk/chebi/backend/api/public/compound/%s"
UNICHEM_KEY = "https://www.ebi.ac.uk/unichem/rest/inchikey/%s"
UA = {"User-Agent": "subject-review-generator/chem-verify-4 (+local sandbox)",
      "Accept": "application/json"}

HAS_RDKIT = False
try:
    from rdkit import Chem, RDLogger
    from rdkit.Chem import rdDepictor, rdMolDescriptors, inchi
    from rdkit.Chem.Draw import rdMolDraw2D
    RDLogger.DisableLog("rdApp.*")
    HAS_RDKIT = True
except Exception:
    pass


# ─────────────────────────── 通用 HTTP ───────────────────────────

def _get_json(url, retry=2, timeout=20):
    last = None
    for i in range(retry + 1):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode("utf-8", "replace"))
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            last = e
        except Exception as e:
            last = e
        time.sleep(0.7 * (i + 1))
    raise last


# ─────────────────────── 主源：PubChem ───────────────────────

def _pc_row(payload):
    if not payload:
        return None
    arr = (payload.get("PropertyTable") or {}).get("Properties") or []
    if not arr:
        return None
    p = arr[0]
    return {
        "cid": p.get("CID"),
        "smiles": p.get("SMILES") or p.get("ConnectivitySMILES") or "",
        "isomeric": p.get("IsomericSMILES") or p.get("SMILES") or "",
        "inchi": (p.get("InChI") or "").strip(),
        "inchikey": (p.get("InChIKey") or "").strip(),
        "formula": (p.get("MolecularFormula") or "").strip(),
        "candidates": len(arr),
    }


def pc_by_name(name):
    if not name:
        return None
    return _pc_row(_get_json("%s/name/%s/property/%s/JSON"
                             % (PUBCHEM, urllib.parse.quote(name.strip(), safe=""), PC_PROPS)))


def pc_by_smiles(smiles):
    if not smiles:
        return None
    return _pc_row(_get_json("%s/smiles/%s/property/%s/JSON"
                             % (PUBCHEM, urllib.parse.quote(smiles.strip(), safe=""), PC_PROPS)))


def pc_by_key(key):
    if not key:
        return None
    return _pc_row(_get_json("%s/inchikey/%s/property/%s/JSON"
                             % (PUBCHEM, urllib.parse.quote(key.strip(), safe=""), PC_PROPS)))


def pc_by_cid(cid):
    if not cid:
        return None
    return _pc_row(_get_json("%s/cid/%s/property/%s/JSON" % (PUBCHEM, cid, PC_PROPS)))


# ─────────────────────── 复核源：ChEBI ───────────────────────

def _chebi_by_id(cid, matched_by=""):
    d = _get_json(CHEBI_COMPOUND % cid)
    if not d:
        return None
    st = d.get("default_structure") or {}
    key = (st.get("standard_inchi_key") or "").strip()
    if not key:
        return None
    return {
        "chebi_id": d.get("id"),
        "accession": d.get("chebi_accession"),
        "name": d.get("name"),
        "stars": d.get("stars"),              # ChEBI 质量等级：3 = 人工标注并审核通过
        "smiles": (st.get("smiles") or "").strip(),
        "inchi": (st.get("standard_inchi") or "").strip(),
        "inchikey": key,
        "matched_by": matched_by,
    }


def chebi_by_name(name):
    """按名称查 ChEBI，只接受精确同名。

    不做模糊匹配：实测 "aspirin" 的模糊结果第一条是 "aspirin-triggered resolvin D4"
    （C22H32O5），拿它去比会报一个根本不存在的「两库冲突」。ChEBI 的名字大量是学名
    （阿司匹林登记为 acetylsalicylic acid），俗名查不到属正常，交给 chebi_by_key 按
    InChIKey 反查，那条路径是精确的。
    """
    if not name:
        return None
    j = _get_json(CHEBI_SEARCH % urllib.parse.quote(name.strip(), safe=""))
    hits = (j or {}).get("results") or []
    if not hits:
        return None
    low = name.strip().lower()
    for h in hits:
        src = h.get("_source") or {}
        nm = (src.get("ascii_name") or src.get("name") or "").strip()
        if nm.lower() == low:
            cid = h.get("_id") or src.get("chebi_accession", "").replace("CHEBI:", "")
            return _chebi_by_id(cid, "name=exact")
    return None


def chebi_by_key(key):
    """主源已给出 InChIKey 时，用 UniChem 反查 ChEBI 是否也收录该结构。"""
    if not key:
        return None
    try:
        lst = _get_json(UNICHEM_KEY % urllib.parse.quote(key, safe=""))
    except Exception:
        return None
    if not isinstance(lst, list):
        return None
    for it in lst:
        if str(it.get("src_id")) == "7":      # UniChem src_id 7 = ChEBI
            acc = str(it.get("src_compound_id") or "").replace("CHEBI:", "")
            if acc.isdigit():
                return _chebi_by_id(acc, "inchikey")
    return None


# ─────────────────────── RDKit 层 ───────────────────────

def mol_of(smiles):
    if not HAS_RDKIT or not smiles:
        return None
    return Chem.MolFromSmiles(smiles)


def local_inchi(smiles):
    m = mol_of(smiles)
    if m is None:
        return ""
    try:
        return inchi.MolToInchi(m)
    except Exception:
        return ""


def local_key(smiles):
    m = mol_of(smiles)
    if m is None:
        return ""
    try:
        return inchi.MolToInchiKey(m)
    except Exception:
        return ""


def local_formula(smiles):
    m = mol_of(smiles)
    if m is None:
        return ""
    try:
        return rdMolDescriptors.CalcMolFormula(m)
    except Exception:
        return ""


def chemical_check(smiles, allow_salt=False):
    """L2 化学校验：能被解析、能被 sanitize、价键合法、片段数符合声明。"""
    m = mol_of(smiles)
    if m is None:
        return False, "RDKit 无法解析该 SMILES"
    try:
        Chem.SanitizeMol(m)
    except Exception as e:
        return False, "SanitizeMol 失败：%s" % str(e)[:80]
    try:
        frags = Chem.GetMolFrags(m)
    except Exception:
        frags = (m,)
    if len(frags) > 1 and not allow_salt:
        return False, "结构含 %d 个独立片段（疑似盐/水合物但未声明 salt=true）" % len(frags)
    bad = [a.GetSymbol() for a in m.GetAtoms() if a.GetExplicitValence() > 8]
    if bad:
        return False, "存在超价原子：%s" % ",".join(sorted(set(bad)))
    return True, ""


def render_svg(smiles, style="blue", width=460, height=360):
    """SMILES -> 单结构 SVG（透明背景、矢量）。"""
    m = mol_of(smiles)
    if m is None:
        return ""
    rdDepictor.SetPreferCoordGen(True)
    rdDepictor.Compute2DCoords(m)
    d = rdMolDraw2D.MolDraw2DSVG(width, height)
    o = d.drawOptions()
    o.bondLineWidth = 2.0
    o.minFontSize = 20
    o.maxFontSize = 26
    o.padding = 0.09
    o.clearBackground = False
    o.additionalAtomLabelPadding = 0.06
    if style == "mono":
        o.useBWAtomPalette()
    d.DrawMolecule(m)
    d.FinishDrawing()
    svg = d.GetDrawingText()
    if style in ("blue", "mono"):
        color = "#1636c8" if style == "blue" else "#111111"
        # RDKit 两种写法都要覆盖：style='stroke:#FF0000' 与 fill='#FF0000'
        svg = re.sub(r"(stroke|fill)([:=])\s*(['\"]?)#[0-9A-Fa-f]{3,8}",
                     lambda mm: "%s%s%s%s" % (mm.group(1), mm.group(2), mm.group(3), color), svg)
        svg = re.sub(r"font-family:[^;'\"]*", "font-family:'Arial','Helvetica',sans-serif", svg)
    return svg


# ─────────────────────── 单条校验 ───────────────────────

def verify_entry(entry, offline=False, use_chebi=True):
    """返回 (status, detail)。status: pass | fail | placeholder | offline_partial"""
    name_en = (entry.get("nameEn") or "").strip()
    name_zh = (entry.get("name") or "").strip()
    claim_smiles = (entry.get("smiles") or "").strip()   # 只作待验证主张，不参与出图
    allow_salt = bool(entry.get("salt"))
    declared_key = (entry.get("inchikey") or "").strip()

    # ── 占位条目：有线索就补，查不到就保持占位 ──
    if entry.get("placeholder"):
        if offline:
            return "placeholder", {"code": "E_PLACEHOLDER", "reason": "占位未补全（离线模式不检索）"}
        pub = None
        for q in [n for n in (name_en, name_zh) if n]:
            try:
                pub = pc_by_name(q)
            except Exception as e:
                return "placeholder", {"code": "E_PLACEHOLDER",
                                       "reason": "检索异常：%s" % str(e)[:90]}
            if pub and pub.get("inchikey"):
                break
            pub = None
        if not pub:
            return "placeholder", {"code": "E_PLACEHOLDER",
                                   "reason": "占位未补全：PubChem 查不到「%s」，需人工确认化合物名"
                                             % (name_en or name_zh)}
        entry.pop("placeholder", None)

    # ── 离线：只复核已有 key，不算通过 ──
    if offline:
        if not declared_key:
            return "fail", {"code": "E_OFFLINE", "reason": "离线模式且无 inchikey，无法复核"}
        if claim_smiles:
            lk = local_key(claim_smiles)
            if lk and declared_key and lk != declared_key:
                return "fail", {"code": "E_LOCAL_MISMATCH",
                                "reason": "离线复核：本地 SMILES 的 InChIKey 与记录的 inchikey 不同",
                                "local_inchikey": lk, "recorded_inchikey": declared_key}
        return "offline_partial", {"code": "E_OFFLINE",
                                   "reason": "离线模式：只核对了已有 inchikey，未做权威库联网校验",
                                   "inchikey": declared_key}

    # ── L0：主源查询 ──
    pub, tried = None, []
    for fn, arg in ((pc_by_name, name_en), (pc_by_name, name_zh),
                    (pc_by_smiles, claim_smiles), (pc_by_key, declared_key),
                    (pc_by_cid, entry.get("cid"))):
        if not arg:
            continue
        tried.append(str(arg))
        try:
            r = fn(arg)
        except Exception as e:
            tried[-1] += "(err:%s)" % str(e)[:40]
            continue
        if r and r.get("inchikey"):
            pub = r
            break
    if not pub:
        return "fail", {"code": "E_PUBCHEM_MISS",
                        "reason": "主源 PubChem 查不到（名称 / SMILES / InChIKey / CID 全试过）",
                        "tried": tried}

    pub_key, pub_inchi = pub["inchikey"], pub["inchi"]
    if not pub_inchi:
        return "fail", {"code": "E_PUBCHEM_MISS",
                        "reason": "PubChem 未返回完整 InChI，无法做四级判定的 L4",
                        "inchikey": pub_key}
    notes, warnings = [], []

    # ── L1/L2：建模填的 SMILES 若存在，先过语法与化学校验 ──
    if claim_smiles:
        ok, why = chemical_check(claim_smiles, allow_salt)
        if not ok:
            return "fail", {"code": "E_SANITIZE",
                            "reason": "smiles 未过化学校验：%s" % why,
                            "field": "smiles", "value": claim_smiles}

    # ── 复核源：ChEBI 有则必检，两库必须完全一致 ──
    che = None
    if use_chebi:
        for q in (name_en, name_zh):
            try:
                che = chebi_by_name(q)
            except Exception:
                che = None
            if che:
                break
        if not che:
            try:
                che = chebi_by_key(pub_key)
            except Exception:
                che = None

    if che and che.get("inchikey") and che["inchikey"] != pub_key:
        return "fail", {
            "code": "E_AUTHORITY_CONFLICT",
            "reason": "两个权威库给出不同结构（PubChem vs ChEBI），拒绝出图，须人工裁决用哪个化合物",
            "pubchem": {"inchikey": pub_key, "inchi": pub_inchi, "cid": pub.get("cid"),
                        "smiles": pub.get("isomeric")},
            "chebi": {"accession": che.get("accession"), "name": che.get("name"),
                      "stars": che.get("stars"), "inchikey": che["inchikey"],
                      "inchi": che.get("inchi"), "smiles": che.get("smiles")},
        }
    if che and che.get("inchi") and che["inchi"] != pub_inchi:
        return "fail", {
            "code": "E_AUTHORITY_CONFLICT",
            "reason": "两库 InChIKey 相同但完整 InChI 不同（疑似哈希碰撞或库间结构差异）",
            "pubchem_inchi": pub_inchi, "chebi_inchi": che["inchi"],
            "inchikey": pub_key,
        }
    if che:
        notes.append("ChEBI 交叉确认：%s（stars=%s，匹配方式 %s）"
                     % (che.get("accession"), che.get("stars"), che.get("matched_by")))
        # ChEBI 的 default_structure.smiles 是「代表性结构」写法，可能与其自身 InChI 不自洽。
        # 实测次黄嘌呤 CHEBI:17368 的 smiles 算出 UYLWKSJTHLRFBX（少两个氢），而它的
        # standard_inchi_key 是 FDGQSTZJBFJUBT。这类 SMILES 不参与出图，只报出来提醒。
        if che.get("smiles"):
            che_smi_key = local_key(che["smiles"])
            if che_smi_key and che_smi_key != che["inchikey"]:
                warnings.append("ChEBI 的 SMILES 与其自身 InChI 不自洽（%s → %s，应为 %s），"
                                "该 SMILES 已弃用" % (che["smiles"], che_smi_key, che["inchikey"]))

    # ── L3/L4：建模填的 SMILES 必须与权威同结构同指纹 ──
    if claim_smiles:
        s_key, s_inchi = local_key(claim_smiles), local_inchi(claim_smiles)
        if not s_key:
            return "fail", {"code": "E_SANITIZE", "reason": "smiles 无法被 RDKit 解析",
                            "value": claim_smiles}
        if s_key != pub_key:
            return "fail", {
                "code": "E_LOCAL_MISMATCH",
                "reason": "data.json 里的 smiles 与权威库不是同一个结构",
                "local_smiles": claim_smiles, "local_inchikey": s_key,
                "authority_smiles": pub.get("isomeric"), "authority_inchikey": pub_key,
            }
        if s_inchi != pub_inchi:
            return "fail", {"code": "E_INCHI_MISMATCH",
                            "reason": "本地结构 InChIKey 相同但完整 InChI 不同（疑似哈希碰撞）",
                            "local_inchi": s_inchi, "authority_inchi": pub_inchi}

    # ── 出图结构：只从权威库返回值里挑，逐个验 Key + InChI ──
    # 不按「哪个库更权威」排，按「这个 SMILES 算出来是不是那个分子」筛。
    candidates = []
    if pub.get("isomeric"):
        candidates.append(("PubChem IsomericSMILES", pub["isomeric"]))
    if pub.get("smiles") and pub["smiles"] != pub.get("isomeric"):
        candidates.append(("PubChem SMILES", pub["smiles"]))

    render_smiles, render_src, rejected = "", "", []
    for src, smi in candidates:
        k, i = local_key(smi), local_inchi(smi)
        if k and k == pub_key and i == pub_inchi:
            render_smiles, render_src = smi, src
            break
        rejected.append({"source": src, "smiles": smi, "inchikey": k or "(RDKit 无法解析)"})

    if not render_smiles:
        return "fail", {"code": "E_RENDER",
                        "reason": "权威库返回的所有 SMILES 算出来都不是它自己那个结构，拒绝出图",
                        "authority_inchikey": pub_key, "authority_inchi": pub_inchi,
                        "rejected": rejected}

    lf = local_formula(render_smiles)
    pf = (pub.get("formula") or "").strip()
    if lf and pf and lf != pf:
        return "fail", {"code": "E_FORMULA", "reason": "分子式不一致（%s vs 库 %s）" % (lf, pf)}

    notes.append("出图结构取自 " + render_src + "，已验证 InChIKey 与完整 InChI 双一致")

    return "pass", {
        "inchikey": pub_key,
        "inchi": pub_inchi,
        "smiles": render_smiles,
        "formula": lf or pf,
        "cid": pub.get("cid"),
        "chebi": ({"accession": che.get("accession"), "stars": che.get("stars"),
                   "inchikey": che["inchikey"]} if che else None),
        "registry": ("PubChem CID %s + %s" % (pub.get("cid"), che.get("accession")))
                    if che else ("PubChem CID %s（ChEBI 未收录）" % pub.get("cid")),
        "notes": notes,
        "warnings": warnings,
    }


# ─────────────────────── 主流程 ───────────────────────

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("data")
    ap.add_argument("--write", action="store_true", help="把结果写回 data.json")
    ap.add_argument("--offline", action="store_true", help="离线：只用已有 inchikey 复核")
    ap.add_argument("--no-chebi", action="store_true", help="跳过 ChEBI 复核源（不建议）")
    ap.add_argument("--only", default=None, help="只处理这些 id，逗号分隔")
    ap.add_argument("--style", default=None, choices=["default", "blue", "mono"])
    ap.add_argument("--no-render", action="store_true", help="只校验不出图")
    ap.add_argument("--report", default=None, help="报告另存 JSON")
    a = ap.parse_args()

    path = os.path.abspath(a.data)
    with io.open(path, encoding="utf-8") as f:
        data = json.load(f)

    only = set(x.strip() for x in a.only.split(",")) if a.only else None
    targets = []
    for cat in data.get("categories") or []:
        for k in cat.get("concepts") or []:
            for c in (k.get("formulas") or {}).get("chem") or []:
                cid = c.get("id") or ""
                if only and cid not in only:
                    continue
                targets.append((k, c))

    if not targets:
        print("没有 concept.formulas.chem 条目，跳过。")
        return 0

    print("=== 化学结构式双权威源校验（PubChem 定案 + ChEBI 复核 + InChI 全串严判）===")
    print("待处理 %d 条 | rdkit %s | 联网 %s | ChEBI 复核 %s\n" % (
        len(targets), "可用" if HAS_RDKIT else "缺失（只查不比）",
        "否" if a.offline else "是", "否" if a.no_chebi or a.offline else "是"))

    bad, partial, placeholders, rows = 0, 0, 0, []
    for k, c in targets:
        cid = c.get("id") or "(无 id)"
        status, detail = verify_entry(c, offline=a.offline, use_chebi=not a.no_chebi)

        if status == "pass":
            c["smiles"] = detail["smiles"]
            c["inchikey"] = detail["inchikey"]
            c["inchi"] = detail["inchi"]
            c["formula"] = detail["formula"]
            c["verified"] = True
            c["source"] = detail["registry"]
            c.pop("ocrSmiles", None)
            c.pop("ocr", None)
            c.pop("sourceImage", None)
            if detail.get("cid"):
                c["cid"] = detail["cid"]
            if detail.get("chebi"):
                c["chebi"] = detail["chebi"]["accession"]
                c["chebi_stars"] = detail["chebi"]["stars"]
            c.pop("placeholder", None)
            style = a.style or c.get("style") or "blue"
            c["style"] = style
            if not a.no_render and HAS_RDKIT:
                svg = render_svg(detail["smiles"], style)
                if svg:
                    c["svg"] = svg
                else:
                    bad += 1
                    c["verified"] = False
                    c.pop("svg", None)
                    print("  ❌ %-14s %-20s E_RENDER SVG 出图为空" % (cid, c.get("name", "")))
                    rows.append({"id": cid, "name": c.get("name"), "status": "fail",
                                 "code": "E_RENDER", "reason": "SVG 出图为空"})
                    continue
            print("  ✅ %-14s %-20s %s  %s" % (cid, c.get("name", ""), detail["inchikey"],
                                               detail["formula"]))
            for n in detail.get("notes") or []:
                print("      · %s" % n)
            for w in detail.get("warnings") or []:
                print("      ⚠ %s" % w)
                c.setdefault("warnings", []).append(w)
            rows.append({"id": cid, "name": c.get("name"), "status": "pass",
                         "inchikey": detail["inchikey"], "formula": detail["formula"],
                         "cid": detail.get("cid"),
                         "chebi": (detail["chebi"] or {}).get("accession")})
            continue

        if status == "offline_partial":
            partial += 1
            c["verified"] = False
            c.pop("svg", None)
            print("  ⚠ %-14s %-20s %s" % (cid, c.get("name", ""), detail.get("reason")))
            rows.append({"id": cid, "name": c.get("name"), "status": status, **detail})
            continue

        if status == "placeholder":
            placeholders += 1
            c["verified"] = False
            c.pop("svg", None)
            print("  ⚠ %-14s %-20s [%s] %s" % (cid, c.get("name", ""),
                                                detail.get("code", "?"), detail.get("reason", "")))
            rows.append({"id": cid, "name": c.get("name"), "status": status, **detail})
            continue

        bad += 1
        c["verified"] = False
        c.pop("svg", None)
        print("  ❌ %-14s %-20s [%s] %s" % (cid, c.get("name", ""),
                                            detail.get("code", "?"), detail.get("reason", "")))
        for key in ("tried", "local_smiles", "local_inchikey", "authority_smiles",
                    "authority_inchikey", "authority_inchi", "pubchem", "chebi",
                    "rejected", "hint", "field", "value"):
            v = detail.get(key)
            if not v:
                continue
            print("      %s: %s" % (key, v if isinstance(v, str)
                                    else json.dumps(v, ensure_ascii=False)))
        rows.append({"id": cid, "name": c.get("name"), "status": status, **detail})

    total = len(targets)
    print("\n汇总：通过 %d / 未通过 %d / 占位待补 %d / 离线待联网 %d / 合计 %d"
          % (total - bad - partial - placeholders, bad, placeholders, partial, total))

    if a.report:
        with io.open(a.report, "w", encoding="utf-8") as f:
            json.dump({"data": path, "rows": rows}, f, ensure_ascii=False, indent=2)
        print("报告: %s" % os.path.abspath(a.report))

    if a.write:
        with io.open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        print("已写回: %s" % path)
    else:
        print("（未写回，加 --write 落盘）")

    if partial:
        print("\n[FAIL] %d 条处于离线半验证状态——离线判定不得用于最终交付，联网后重跑" % partial)
    if bad:
        print("\n[FAIL] %d 条未通过——按 code 修正后重跑，禁止带病交付" % bad)
    if partial:
        return 3
    return 2 if (bad or placeholders) else 0


if __name__ == "__main__":
    sys.exit(main())
