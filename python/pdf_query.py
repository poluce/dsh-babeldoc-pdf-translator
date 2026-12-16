"""原文 PDF 的只读查询：inspect / outline / toc / text。

合并自四个只做「打开原文 PDF → 遍历 → 打印一个 JSON」的小脚本
（inspect_pdf.py、outline.py、toc_pages.py、extract_text.py），它们都不写文件。
调用方是 lib/docs.js 的 DocStore.queryOriginal()。

用法：
    python pdf_query.py inspect   <原文.pdf> [text]
    python pdf_query.py outline   <原文.pdf>
    python pdf_query.py toc       <原文.pdf>
    python pdf_query.py text      <原文.pdf> [页码列表|all] [每页字符上限]
"""

import sys

from _common import emit, fail, need_args, open_doc, parse_number_list

PANEL_WIDTH = 60  # 目录页判定：右侧页码距离版心右边的容差（pt）
TOC_SCORE_MIN = 3  # 命中几条才认为是目录页
TOC_LINES_MIN = 5
DOTS_MIN = 8  # 一条线里点号数量达到这个值，认定是点线引导
DEFAULT_TEXT_BUDGET = 4000


def cmd_inspect(path, want_text: bool) -> None:
    """页数 + 每页尺寸（pt）。上传文档时唯一一次调用。"""
    with open_doc(path, "原文 PDF") as doc:
        dims = []
        for index in range(doc.page_count):
            page = doc[index]
            rect = page.rect
            item = {"w": round(rect.width, 1), "h": round(rect.height, 1)}
            if want_text:
                item["text"] = page.get_text("text")
            dims.append(item)
        emit({"pages": doc.page_count, "dims": dims})


def cmd_outline(path) -> None:
    """书签树。page < 1 或标题为空的条目丢弃（BabelDOC 会插空书签）。"""
    with open_doc(path, "原文 PDF") as doc:
        items = []
        for row in doc.get_toc() or []:
            if len(row) < 3:
                continue
            title = str(row[1] or "").strip()
            page = int(row[2] or 0)
            if not title or page < 1:
                continue
            items.append({"level": max(1, int(row[0] or 1)), "title": title, "page": page})
        emit({"outline": items})


def cmd_toc(path) -> None:
    """识别哪些页是目录页：点线引导或多行「正文 + 右对齐页码」。"""
    with open_doc(path, "原文 PDF") as doc:
        found = []
        for index in range(doc.page_count):
            page = doc[index]
            data = page.get_text("dict")
            width = page.rect.width
            score = 0
            lines = 0
            for block in data["blocks"]:
                for line in block.get("lines", []):
                    lines += 1
                    spans = line["spans"]
                    text = "".join(span["text"] for span in spans)
                    if text.count(".") >= DOTS_MIN:
                        score += 1
                        continue
                    if spans:
                        last = spans[-1]
                        tail = last["text"].strip()
                        if tail.isdigit() and len(tail) <= 4 and last["bbox"][2] > width - PANEL_WIDTH:
                            head = text[:24]
                            if head[:1].isdigit() or head.startswith("Chapter ") or head.startswith("Appendix "):
                                score += 1
            if lines >= TOC_LINES_MIN and score >= TOC_SCORE_MIN:
                found.append(index + 1)
        emit({"toc": found})


def cmd_text(path, spec: str, budget: int) -> None:
    """抽取指定页的纯文本，每页截断到 budget 字符（判断源语言时只取前三页）。"""
    with open_doc(path, "原文 PDF") as doc:
        count = doc.page_count
        numbers = list(range(1, count + 1)) if spec == "all" else parse_number_list(spec)
        texts = {}
        for number in numbers:
            if number < 1 or number > count:
                continue
            texts[str(number)] = doc[number - 1].get_text("text")[:budget]
        emit({"texts": texts})


USAGE = "pdf_query.py <inspect|outline|toc|text> ..."


def main(argv) -> None:
    need_args(argv, 3, USAGE)
    mode = argv[1]
    path = argv[2]
    extra = argv[3:]

    if mode == "inspect":
        cmd_inspect(path, bool(extra) and extra[0] == "text")
    elif mode == "outline":
        cmd_outline(path)
    elif mode == "toc":
        cmd_toc(path)
    elif mode == "text":
        spec = extra[0] if len(extra) > 0 else "all"
        budget = int(extra[1]) if len(extra) > 1 else DEFAULT_TEXT_BUDGET
        cmd_text(path, spec, budget)
    else:
        fail("unknown mode: " + mode + "\nusage: " + USAGE, 2)


if __name__ == "__main__":
    main(sys.argv)
