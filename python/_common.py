"""python/ 下各 helper 脚本共用的最小工具集。

约定（与 Host 侧 lib/python.js 的契约一一对应）：

- stdout 只能有**一行 JSON**。Host 用「首个 { 到末个 }」裁剪后 ``JSON.parse``，
  所以调试输出、进度、错误一律走 stderr。
- 退出码：0 成功；2 用法错误；3 输入文件缺失；1 其它运行失败。
  Host 只区分 0 / 非 0，但把 stderr 尾部拼进报错，所以错误信息必须可读。
- 页码约定：**1-based**（``patch_page.py`` 是唯一的例外，它收 0-based page_index）。
- 逐页缓存的文件名只在本文件的 :func:`page_pdf_path` 里定义一次。
"""

import contextlib
import json
import os
import sys
import tempfile

import pymupdf


def emit(payload) -> None:
    """把结果作为唯一一行 JSON 打到 stdout。"""
    print(json.dumps(payload, ensure_ascii=False))


def fail(message, code: int = 1) -> None:
    """错误只走 stderr，然后以非 0 退出。"""
    sys.stderr.write(str(message).rstrip() + "\n")
    raise SystemExit(code)


def need_args(argv, count: int, usage: str) -> None:
    """参数数量不足时给出用法而不是 IndexError。"""
    if len(argv) < count:
        fail("usage: " + usage, 2)


def parse_number_list(spec):
    """解析逗号分隔的页码列表，例如 ``"1,3,5"``。空项跳过。"""
    return [int(part) for part in str(spec).split(",") if part.strip()]


def page_pdf_path(directory, number, lang) -> str:
    """逐页缓存的文件名约定：``p<页码>.<语言>.pdf``。

    这个命名同时被 split / merge / Host 的 DocStore.pagePdf 用到，
    必须只有一处定义，否则三边漂移会让缓存命中不了。
    """
    return os.path.join(directory, "p" + str(number) + "." + lang + ".pdf")


@contextlib.contextmanager
def open_doc(path, what: str = "PDF"):
    """打开 PDF 并在退出时保证 close（全项目此前 0 处 ``with``，出错即泄漏句柄）。"""
    if not os.path.isfile(path):
        fail("%s 不存在：%s" % (what, path), 3)
    doc = pymupdf.open(path)
    try:
        yield doc
    finally:
        doc.close()


def atomic_save(doc, out_path, **kwargs) -> None:
    """先写同目录临时文件再 ``os.replace``。

    逐页缓存和导出件是边写边被 HTTP 端的 JSON/Range 读的，
    直接 ``save`` 到目标路径会让浏览器读到写了一半的 PDF。
    """
    directory = os.path.dirname(os.path.abspath(out_path))
    os.makedirs(directory, exist_ok=True)
    handle, temp_path = tempfile.mkstemp(suffix=".tmp", dir=directory)
    os.close(handle)
    try:
        doc.save(temp_path, **kwargs)
        os.replace(temp_path, out_path)
    except BaseException:
        with contextlib.suppress(OSError):
            os.remove(temp_path)
        raise
