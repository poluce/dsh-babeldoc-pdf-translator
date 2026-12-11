"""Per-page region patching and visual inspection helpers for translated PDF pages.

Modes:
  restore <orig_pdf> <page_pdf> <page_index> <x0> <y0> <x1> <y1>
      Clears broken content inside the normalized rect [0..1] on page_pdf and
      copies the original vector region losslessly from orig_pdf.

  text <orig_pdf> <page_pdf> <page_index> <x0> <y0> <x1> <y1>
      Reads replacement text from stdin, removes old text inside the rect while
      preserving borders/background, and reflows the new text into the rect via
      PyMuPDF insert_htmlbox (auto-scales font size so it never overflows).

  extract <orig_pdf> <page_index> <x0> <y0> <x1> <y1>
      Extracts source text inside the normalized rect from orig_pdf sorted in
      visual reading order (top-to-bottom, left-to-right), plus compact spatial
      line hints for equations/columns.

  render_compare <orig_pdf> <page_pdf_or_empty> <page_index> <out_orig> <out_trans> [width] [grid]
      Renders the original page and (if present) translated single page to PNG
      files, optionally drawing subtle 0.0..1.0 normalized coordinate rulers so
      a vision Agent can report accurate bounding boxes.
"""

import html
import json
import os
import re
import sys

import pymupdf


CJK_RUN_RE = re.compile(r"([\u3000-\u303f\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]+)")


def normalized_rect(page: pymupdf.Page, coords: list[float]) -> pymupdf.Rect:
    x0, y0, x1, y1 = [max(0.0, min(1.0, float(v))) for v in coords]
    if x0 > x1:
        x0, x1 = x1, x0
    if y0 > y1:
        y0, y1 = y1, y0
    r = page.rect
    rx0 = r.x0 + x0 * r.width
    ry0 = r.y0 + y0 * r.height
    rx1 = r.x0 + x1 * r.width
    ry1 = r.y0 + y1 * r.height
    if rx1 - rx0 < 2:
        rx1 = min(r.x1, rx0 + 2)
    if ry1 - ry0 < 2:
        ry1 = min(r.y1, ry0 + 2)
    return pymupdf.Rect(rx0, ry0, rx1, ry1)


def _weighted_median(pairs: list[tuple[float, int]]) -> float:
    pairs.sort(key=lambda item: item[0])
    total = sum(w for _, w in pairs)
    acc = 0
    for val, w in pairs:
        acc += w
        if acc * 2 >= total:
            return val
    return pairs[-1][0]


def _int_to_hex_color(color_int: int) -> str:
    c = max(0, min(0xFFFFFF, int(color_int or 0)))
    return f"#{c:06x}"


def analyze_orig_style(orig_page: pymupdf.Page, rect: pymupdf.Rect) -> dict:
    """Inspect original spans inside rect using center-point filtering and char weighting."""
    all_spans = []
    centered_spans = []
    try:
        info = orig_page.get_text("dict", clip=rect)
        for block in info.get("blocks", []):
            for line in block.get("lines", []):
                for span in line.get("spans", []):
                    text = str(span.get("text", "")).strip()
                    size = float(span.get("size", 0) or 0)
                    bbox = span.get("bbox")
                    if not text or size <= 4 or not bbox:
                        continue
                    sb = pymupdf.Rect(bbox)
                    all_spans.append((span, text, size, sb))
                    cx = (sb.x0 + sb.x1) * 0.5
                    cy = (sb.y0 + sb.y1) * 0.5
                    if rect.x0 <= cx <= rect.x1 and rect.y0 <= cy <= rect.y1:
                        centered_spans.append((span, text, size, sb))
    except Exception:
        pass

    chosen = centered_spans or all_spans
    if not chosen:
        return {
            "font_size": max(9.0, min(16.0, round(rect.height * 0.24, 1))),
            "color": "#111111",
            "bold": False,
            "italic": False,
            "text_bbox": None,
        }

    size_pairs: list[tuple[float, int]] = []
    color_weights: dict[int, int] = {}
    bold_weight = 0
    italic_weight = 0
    total_weight = 0
    union_bbox: pymupdf.Rect | None = None

    for span, text, size, sb in chosen:
        w = max(1, len(text))
        total_weight += w
        size_pairs.append((size, w))
        col = int(span.get("color", 0) or 0)
        color_weights[col] = color_weights.get(col, 0) + w

        flags = int(span.get("flags", 0) or 0)
        font_name = str(span.get("font", "")).lower()
        if (flags & 16) or any(k in font_name for k in ("bold", "heavy", "black", "semibold")):
            bold_weight += w
        if (flags & 2) or any(k in font_name for k in ("italic", "oblique")):
            italic_weight += w

        clipped = sb & rect
        if not clipped.is_empty:
            union_bbox = clipped if union_bbox is None else (union_bbox | clipped)

    font_size = max(7.5, min(72.0, round(_weighted_median(size_pairs), 1)))
    top_color = max(color_weights.items(), key=lambda kv: kv[1])[0] if color_weights else 0
    return {
        "font_size": font_size,
        "color": _int_to_hex_color(top_color),
        "bold": (bold_weight / max(1, total_weight)) > 0.5,
        "italic": (italic_weight / max(1, total_weight)) > 0.5,
        "text_bbox": union_bbox,
    }


def find_enclosing_box(page: pymupdf.Page, redact_rect: pymupdf.Rect) -> tuple[pymupdf.Rect, float] | None:
    """Detect a card/frame rectangle around redact_rect so inserted text never touches its border."""
    page_w = max(1.0, page.rect.width)
    page_h = max(1.0, page.rect.height)
    r_area = max(1.0, redact_rect.width * redact_rect.height)
    best: tuple[float, pymupdf.Rect, float] | None = None

    try:
        drawings = page.get_drawings() or []
    except Exception:
        return None

    for dr in drawings:
        br = dr.get("rect")
        if not br:
            continue
        bw, bh = br.width, br.height
        if bw < 20 or bh < 16:
            continue
        if bw > page_w * 0.94 and bh > page_h * 0.90:
            continue
        inter = br & redact_rect
        if inter.is_empty:
            continue
        i_area = inter.width * inter.height
        b_area = max(1.0, bw * bh)
        if i_area / min(r_area, b_area) < 0.60:
            continue
        if b_area > r_area * 2.5:
            continue
        stroke_w = float(dr.get("width") or 1.0)
        score = abs(b_area - r_area)
        if best is None or score < best[0]:
            best = (score, pymupdf.Rect(br), stroke_w)

    return (best[1], best[2]) if best else None


def compute_write_rect(
    page: pymupdf.Page,
    redact_rect: pymupdf.Rect,
    orig_bbox: pymupdf.Rect | None,
    font_size: float,
) -> tuple[pymupdf.Rect, bool]:
    """Compute a safe, border-aware write rect aligned with original text placement."""
    safe = pymupdf.Rect(redact_rect)
    box_hit = find_enclosing_box(page, redact_rect)
    has_container = box_hit is not None

    if box_hit is not None:
        box, stroke_w = box_hit
        pad_x = max(5.0, min(10.0, stroke_w + 4.5))
        pad_top = max(5.0, min(12.0, stroke_w + font_size * 0.16))
        pad_bot = max(4.0, min(10.0, stroke_w + 3.5))
        inner = pymupdf.Rect(box.x0 + pad_x, box.y0 + pad_top, box.x1 - pad_x, box.y1 - pad_bot)
        if inner.width > 16 and inner.height > 12:
            # Prefer container interior even if user dragged slightly outside the frame border
            inter = inner & safe
            if not inter.is_empty and inter.width > inner.width * 0.65 and inter.height > inner.height * 0.65:
                safe = inner if (safe.x0 <= box.x0 + pad_x and safe.x1 >= box.x1 - pad_x) else inter
            else:
                safe = inner

    write_rect = pymupdf.Rect(safe)
    if orig_bbox is not None and orig_bbox.width > 6 and orig_bbox.height > 6:
        # Align left edge to original text when it starts near the left portion of the safe box
        if orig_bbox.x0 > safe.x0 and (orig_bbox.x0 - safe.x0) <= safe.width * 0.35:
            write_rect.x0 = min(orig_bbox.x0, safe.x1 - 24.0)
        # Keep top edge no higher than original text (plus font ascent clearance inside containers)
        if orig_bbox.y0 > safe.y0 and (orig_bbox.y0 - safe.y0) <= safe.height * 0.45:
            write_rect.y0 = min(orig_bbox.y0, safe.y1 - 14.0)
        # Without a surrounding card border, don't stretch bottom endlessly below original text
        if not has_container and orig_bbox.y1 < safe.y1:
            write_rect.y1 = min(safe.y1, max(orig_bbox.y1 + font_size * 0.65, write_rect.y0 + font_size * 1.4))

    if write_rect.width < 12 or write_rect.height < 10:
        write_rect = pymupdf.Rect(redact_rect)
    return write_rect, has_container


def build_font_setup(page: pymupdf.Page, bold: bool, italic: bool) -> tuple[pymupdf.Archive | None, str, str, bool]:
    """Match BabelDOC page font family (Serif vs Sans) using cached fonts when available."""
    prefer_sans = False
    try:
        serif_hits = 0
        sans_hits = 0
        for f in page.get_fonts(full=True) or []:
            name = f"{f[3]} {f[4]}".lower()
            if "serif" in name or "song" in name:
                serif_hits += 1
            elif "sans" in name or "hei" in name:
                sans_hits += 1
        prefer_sans = sans_hits > serif_hits and serif_hits == 0
    except Exception:
        prefer_sans = False

    font_dir = os.environ.get("BABELDOC_FONT_DIR") or os.path.expanduser(os.path.join("~", ".cache", "babeldoc", "fonts"))
    if prefer_sans:
        lat_file = "NotoSans-BoldItalic.ttf" if (bold and italic) else ("NotoSans-Bold.ttf" if bold else ("NotoSans-Italic.ttf" if italic else "NotoSans-Regular.ttf"))
        cjk_file = "SourceHanSansCN-Bold.ttf" if bold else "SourceHanSansCN-Regular.ttf"
        fallback_family = "sans-serif"
    else:
        lat_file = "NotoSerif-BoldItalic.ttf" if (bold and italic) else ("NotoSerif-Bold.ttf" if bold else ("NotoSerif-Italic.ttf" if italic else "NotoSerif-Regular.ttf"))
        cjk_file = "SourceHanSerifCN-Bold.ttf" if bold else "SourceHanSerifCN-Regular.ttf"
        fallback_family = "serif"

    lat_ok = os.path.isfile(os.path.join(font_dir, lat_file))
    cjk_ok = os.path.isfile(os.path.join(font_dir, cjk_file))
    if not (lat_ok and cjk_ok):
        return None, fallback_family, "", False

    archive = pymupdf.Archive(font_dir)
    font_css = (
        f'@font-face {{ font-family: "BDLat"; src: url("{lat_file}"); }}\n'
        f'@font-face {{ font-family: "BDCjk"; src: url("{cjk_file}"); }}\n'
        f'.cjk {{ font-family: "BDCjk", {fallback_family}; }}\n'
    )
    return archive, f'"BDLat", {fallback_family}', font_css, True


def format_html_body(text: str, use_cjk_spans: bool) -> str:
    lines = []
    for raw_line in text.splitlines():
        escaped = html.escape(raw_line)
        if use_cjk_spans:
            escaped = CJK_RUN_RE.sub(r'<span class="cjk">\1</span>', escaped)
        lines.append(escaped)
    return "<br/>".join(lines)


def measure_htmlbox_fit(
    page_rect: pymupdf.Rect,
    write_rect: pymupdf.Rect,
    body_html: str,
    css: str,
    archive: pymupdf.Archive | None,
) -> tuple[float, float]:
    probe = pymupdf.open()
    try:
        p = probe.new_page(width=max(10.0, page_rect.width), height=max(10.0, page_rect.height))
        spare, scale = p.insert_htmlbox(write_rect, body_html, css=css, archive=archive)
        return float(spare), float(scale)
    finally:
        probe.close()


def atomic_save(doc: pymupdf.Document, target_path: str, subset: bool = False) -> None:
    if subset:
        try:
            doc.subset_fonts()
        except Exception:
            pass
    tmp_path = target_path + ".patch.tmp.pdf"
    doc.save(tmp_path, garbage=3, deflate=True)
    doc.close()
    os.replace(tmp_path, target_path)


def do_restore(orig_path: str, page_path: str, page_index: int, coords: list[float]) -> dict:
    orig = pymupdf.open(orig_path)
    doc = pymupdf.open(page_path)
    try:
        idx = max(0, min(page_index, orig.page_count - 1))
        page = doc[0]
        rect = normalized_rect(page, coords)
        orig_rect = normalized_rect(orig[idx], coords)
        page.add_redact_annot(rect, fill=(1, 1, 1))
        page.apply_redactions(
            images=pymupdf.PDF_REDACT_IMAGE_REMOVE,
            graphics=pymupdf.PDF_REDACT_LINE_ART_REMOVE_IF_COVERED,
        )
        page.show_pdf_page(rect, orig, idx, clip=orig_rect)
        atomic_save(doc, page_path)
        return {"ok": True, "mode": "restore"}
    finally:
        if not orig.is_closed:
            orig.close()
        if not doc.is_closed:
            doc.close()


def do_text(orig_path: str, page_path: str, page_index: int, coords: list[float], text: str) -> dict:
    clean = str(text or "").strip()
    if not clean:
        raise ValueError("替换文字不能为空")
    orig = pymupdf.open(orig_path)
    doc = pymupdf.open(page_path)
    try:
        idx = max(0, min(page_index, orig.page_count - 1))
        page = doc[0]
        rect = normalized_rect(page, coords)
        orig_rect = normalized_rect(orig[idx], coords)
        style = analyze_orig_style(orig[idx], orig_rect)
        orig.close()

        font_size = style["font_size"]
        write_rect, has_container = compute_write_rect(page, rect, style["text_bbox"], font_size)
        archive, font_family, font_css, use_cjk_spans = build_font_setup(page, style["bold"], style["italic"])

        body_html = format_html_body(clean, use_cjk_spans)
        weight_rule = "font-weight: bold;" if (style["bold"] and archive is None) else ""
        style_rule = "font-style: italic;" if (style["italic"] and archive is None) else ""
        css = (
            font_css
            + "body {"
            f"  font-family: {font_family};"
            f"  font-size: {font_size}pt;"
            f"  color: {style['color']};"
            f"  {weight_rule}"
            f"  {style_rule}"
            "  line-height: 1.32;"
            "  margin: 0;"
            "  padding: 0;"
            "}"
        )

        # Vertically center inside card/frame containers when there is comfortable vertical room
        if has_container:
            probe_spare, probe_scale = measure_htmlbox_fit(page.rect, write_rect, body_html, css, archive)
            if probe_scale >= 0.99 and probe_spare > 6.0:
                write_rect = pymupdf.Rect(
                    write_rect.x0,
                    write_rect.y0 + probe_spare * 0.42,
                    write_rect.x1,
                    write_rect.y1,
                )

        page.add_redact_annot(rect, fill=False)
        page.apply_redactions(
            images=pymupdf.PDF_REDACT_IMAGE_NONE,
            graphics=pymupdf.PDF_REDACT_LINE_ART_REMOVE_IF_COVERED,
        )

        spare, scale = page.insert_htmlbox(write_rect, body_html, css=css, archive=archive)
        atomic_save(doc, page_path, subset=(archive is not None))
        return {
            "ok": True,
            "mode": "text",
            "fontSize": font_size,
            "color": style["color"],
            "matchedFont": archive is not None,
            "writeRect": [round(write_rect.x0, 1), round(write_rect.y0, 1), round(write_rect.x1, 1), round(write_rect.y1, 1)],
            "scale": round(float(scale), 3),
            "spare": round(float(spare), 2),
        }
    finally:
        if not orig.is_closed:
            orig.close()
        if not doc.is_closed:
            doc.close()


def extract_visual_lines(page: pymupdf.Page, rect: pymupdf.Rect) -> tuple[str, list[str]]:
    """Cluster clipped words into visual rows (top-to-bottom, left-to-right)."""
    words = page.get_text("words", clip=rect) or []
    if not words:
        fallback = page.get_text("text", clip=rect, sort=True).strip()
        return fallback, []

    # words tuple: (x0, y0, x1, y1, word, block_no, line_no, word_no)
    items = []
    for w in words:
        text = str(w[4] or "").strip()
        if not text:
            continue
        x0, y0, x1, y1 = float(w[0]), float(w[1]), float(w[2]), float(w[3])
        cy = (y0 + y1) / 2.0
        h = max(1.0, y1 - y0)
        items.append((cy, x0, x1, y0, y1, h, text))

    items.sort(key=lambda it: (it[0], it[1]))
    rows: list[list[tuple]] = []
    for it in items:
        cy, x0, x1, y0, y1, h, text = it
        placed = False
        for row in rows:
            row_cy = sum(r[0] for r in row) / len(row)
            row_h = max(r[5] for r in row)
            if abs(cy - row_cy) <= max(h, row_h) * 0.55:
                row.append(it)
                placed = True
                break
        if not placed:
            rows.append([it])

    rows.sort(key=lambda row: sum(r[0] for r in row) / len(row))
    plain_lines = []
    spatial_lines = []
    rw = max(1.0, rect.width)
    rh = max(1.0, rect.height)
    for row in rows:
        row.sort(key=lambda r: r[1])
        plain_lines.append(" ".join(r[6] for r in row))
        parts = []
        for r in row:
            rx = max(0.0, min(1.0, (r[1] - rect.x0) / rw))
            ry = max(0.0, min(1.0, (r[0] - rect.y0) / rh))
            parts.append(f"({rx:.2f},{ry:.2f}):{r[6]}")
        spatial_lines.append(" | ".join(parts))
    return "\n".join(plain_lines).strip(), spatial_lines


def do_extract(orig_path: str, page_index: int, coords: list[float]) -> dict:
    orig = pymupdf.open(orig_path)
    try:
        idx = max(0, min(page_index, orig.page_count - 1))
        page = orig[idx]
        rect = normalized_rect(page, coords)
        text, spatial = extract_visual_lines(page, rect)
        return {"ok": True, "text": text, "spatial": spatial[:24]}
    finally:
        orig.close()


def render_page_with_optional_grid(src_doc: pymupdf.Document, page_idx: int, out_path: str, target_width: int, grid: bool) -> dict:
    # Copy single page into an in-memory PDF so grid overlay never mutates source files.
    tmp = pymupdf.open()
    try:
        tmp.insert_pdf(src_doc, from_page=page_idx, to_page=page_idx)
        page = tmp[0]
        r = page.rect
        if grid and r.width > 0 and r.height > 0:
            shape = page.new_shape()
            grid_color = (0.35, 0.55, 0.95)
            for step in range(1, 10):
                frac = step / 10.0
                x = r.x0 + frac * r.width
                y = r.y0 + frac * r.height
                shape.draw_line(pymupdf.Point(x, r.y0), pymupdf.Point(x, r.y1))
                shape.draw_line(pymupdf.Point(r.x0, y), pymupdf.Point(r.x1, y))
            shape.finish(color=grid_color, width=0.45, dashes="[3 3] 0", stroke_opacity=0.35)
            shape.commit(overlay=True)

            # Edge labels 0.1..0.9 for accurate visual coordinate estimation
            label_color = (0.15, 0.35, 0.85)
            font_sz = max(7.0, min(11.0, r.width * 0.015))
            for step in range(1, 10):
                frac = step / 10.0
                lbl = f"{frac:.1f}"
                x = r.x0 + frac * r.width
                y = r.y0 + frac * r.height
                page.insert_text(pymupdf.Point(x + 1.5, r.y0 + font_sz + 1.5), lbl, fontsize=font_sz, color=label_color)
                page.insert_text(pymupdf.Point(r.x0 + 2.0, y - 1.5), lbl, fontsize=font_sz, color=label_color)

        zoom = max(0.5, target_width / r.width) if r.width > 0 else 1.5
        pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
        os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
        pix.save(out_path)
        return {"path": out_path, "width": pix.width, "height": pix.height}
    finally:
        tmp.close()


def do_render_compare(
    orig_path: str,
    page_path: str,
    page_index: int,
    out_orig: str,
    out_trans: str,
    width: int,
    grid: bool,
) -> dict:
    orig = pymupdf.open(orig_path)
    try:
        idx = max(0, min(page_index, orig.page_count - 1))
        orig_info = render_page_with_optional_grid(orig, idx, out_orig, width, grid)
    finally:
        orig.close()

    trans_info = None
    if page_path and os.path.isfile(page_path) and os.path.getsize(page_path) > 0:
        trans = pymupdf.open(page_path)
        try:
            trans_info = render_page_with_optional_grid(trans, 0, out_trans, width, grid)
        finally:
            trans.close()

    return {"ok": True, "orig": orig_info, "trans": trans_info, "grid": grid}


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit("usage: patch_page.py <restore|text|extract|render_compare> ...")
    mode = sys.argv[1]
    if mode == "restore":
        orig_path, page_path, page_index = sys.argv[2], sys.argv[3], int(sys.argv[4])
        coords = [float(v) for v in sys.argv[5:9]]
        result = do_restore(orig_path, page_path, page_index, coords)
    elif mode == "text":
        orig_path, page_path, page_index = sys.argv[2], sys.argv[3], int(sys.argv[4])
        coords = [float(v) for v in sys.argv[5:9]]
        text = sys.stdin.read()
        result = do_text(orig_path, page_path, page_index, coords, text)
    elif mode == "extract":
        orig_path, page_index = sys.argv[2], int(sys.argv[3])
        coords = [float(v) for v in sys.argv[4:8]]
        result = do_extract(orig_path, page_index, coords)
    elif mode == "render_compare":
        orig_path, page_path, page_index = sys.argv[2], sys.argv[3], int(sys.argv[4])
        out_orig, out_trans = sys.argv[5], sys.argv[6]
        width = int(sys.argv[7]) if len(sys.argv) > 7 else 1200
        grid = (sys.argv[8].lower() not in ("0", "false", "no")) if len(sys.argv) > 8 else True
        result = do_render_compare(orig_path, page_path, page_index, out_orig, out_trans, width, grid)
    else:
        raise SystemExit(f"unknown mode: {mode}")
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
