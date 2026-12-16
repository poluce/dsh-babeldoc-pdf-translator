"""逐页译文缓存的读写：split / merge。

合并自 split_pages.py 与 merge_pages.py —— 只有这两个脚本操作 ``pages/`` 目录，
它们必须共享 ``p<页码>.<语言>.pdf`` 的命名约定（现在只在 _common.page_pdf_path 定义）。
调用方是 lib/docs.js 的 savePagesFromMono() / mergeDocument()。

用法：
    python page_cache.py split <mono.pdf> <缓存目录> <语言> <页码列表>
    python page_cache.py merge <原文.pdf> <缓存目录> <语言> <导出.pdf>
"""

import os
import sys

import pymupdf

from _common import atomic_save, emit, fail, need_args, open_doc, page_pdf_path, parse_number_list

USAGE = "page_cache.py <split|merge> ..."


def cmd_split(mono_path, out_dir, lang, spec) -> None:
    """把 BabelDOC 输出的整本 mono PDF 按页拆成缓存文件，返回实际写出的页码。"""
    os.makedirs(out_dir, exist_ok=True)
    numbers = parse_number_list(spec)
    written = []
    with open_doc(mono_path, "mono PDF") as doc:
        for index, number in enumerate(numbers):
            # mono PDF 的页序即请求页序；页数不足时静默截断（BabelDOC 只输出译好的页）
            if index >= doc.page_count:
                break
            single = pymupdf.open()
            single.insert_pdf(doc, from_page=index, to_page=index)
            atomic_save(single, page_pdf_path(out_dir, number, lang))
            single.close()
            written.append(number)
        emit({"written": written})


def cmd_merge(original, pages_dir, lang, out) -> None:
    """按页序合并：有译文用译文，缺页或损坏则回退原文页，返回命中译文的页数。"""
    with open_doc(original, "原文 PDF") as source:
        result = pymupdf.open()
        translated = 0
        for index in range(1, source.page_count + 1):
            page_path = page_pdf_path(pages_dir, index, lang)
            inserted = False
            if os.path.exists(page_path):
                try:
                    page_doc = pymupdf.open(page_path)
                    if page_doc.page_count >= 1:
                        result.insert_pdf(page_doc, from_page=0, to_page=0)
                        translated += 1
                        inserted = True
                    page_doc.close()
                except Exception:
                    # 缓存页损坏时退回原文页，保证导出的 PDF 页数始终与原文一致
                    inserted = False
            if not inserted:
                result.insert_pdf(source, from_page=index - 1, to_page=index - 1)
        atomic_save(result, out, garbage=3, deflate=True)
        result.close()
        emit({"translated": translated})


def main(argv) -> None:
    need_args(argv, 2, USAGE)
    mode = argv[1]

    if mode == "split":
        need_args(argv, 6, "page_cache.py split <mono.pdf> <缓存目录> <语言> <页码列表>")
        cmd_split(argv[2], argv[3], argv[4], argv[5])
    elif mode == "merge":
        need_args(argv, 6, "page_cache.py merge <原文.pdf> <缓存目录> <语言> <导出.pdf>")
        cmd_merge(argv[2], argv[3], argv[4], argv[5])
    else:
        fail("unknown mode: " + mode + "\nusage: " + USAGE, 2)


if __name__ == "__main__":
    main(sys.argv)
