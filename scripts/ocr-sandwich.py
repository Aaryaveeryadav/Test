#!/usr/bin/env python3
"""
OCR a scanned question-paper PDF and write an INVISIBLE text layer back into
it ("sandwich OCR"). The original page images are kept exactly as they are;
the OCR text rides along underneath, so every text-based pipeline in this
repo works on pure scans unchanged:

  • ingest-local.mjs --extract   (pdf-parse can now read the pages)
  • master UI Extract → Approve & index
  • reupload-pdfs.mjs identity matching (Series / Q.P. code / set no.)
  • export-paper-pages.mjs → extract-pyqs.mjs → insert-pyqs.mjs

Runs on YOUR PC (the OCR models ship with the pip package — no network needed
at runtime):

  pip install pymupdf rapidocr-onnxruntime
  python scripts/ocr-sandwich.py "D:\\projects\\NCERT\\CLASS 10\\Science\\Science\\31-8-1_Science_E2 May 2026.pdf"

  → writes  31-8-1_Science_E2 May 2026_ocr.pdf        (sandwich PDF — ingest THIS one)
  → writes  31-8-1_Science_E2 May 2026_ocr.pages.json (per-page text, for review)

Options:
  --dpi 200            render resolution for OCR (default 200; 150 is faster,
                       250 reads faint prints better)
  --max-pages N        OCR only the first N pages (smoke test)
  --pages-json PATH    alternate output path for the per-page text JSON
  --out PATH           alternate output path for the sandwich PDF
  --fontfile PATH      embed a TTF for non-Latin OCR text (Urdu/Devanagari).
                       Without it, non-Latin-1 characters are written as '?'
                       (fine for English-medium papers; the pages JSON always
                       keeps the true OCR text either way).

Notes:
  • Text is normalised with NFKC first (full-width ～：，。 digits → ASCII), so
    "Series : E7FDG SET ~ 1" survives even when the scan prints it full-width.
  • The formulaic cover line "Series XXXXX SET ~ N" is rewritten into its
    canonical spaced form when the OCR runs it together, so reupload-pdfs'
    identity matcher parses it. Body text is kept verbatim otherwise.
  • CPU speed is roughly 5–15 s per page; a 3-paper set ≈ 10–15 min.
  • Always open the sandwich PDF afterwards and eyeball a page or two.
  • Do NOT delete the pages JSON — it is the review copy of what OCR read.
"""
import argparse
import json
import re
import sys
import time
import unicodedata
from pathlib import Path

import numpy as np
import pymupdf
from rapidocr_onnxruntime import RapidOCR

# "Series :E7FDGSET~1" / "Series E7FDG SET 1" → canonical "Series : E7FDG SET ~ 1"
CBSE_SERIES_RE = re.compile(
    r"(?i)\bseries\s*[:：]?\s*([A-Z0-9]{4,6})\s*SET\s*[\~\uFF5E\-]?\s*(\d)"
)


def fix_series_line(line: str) -> str:
    m = CBSE_SERIES_RE.search(line)
    if not m:
        return line
    return f"Series : {m.group(1).upper()} SET ~ {m.group(2)}"


def ocr_page_lines(ocr: RapidOCR, pix: pymupdf.Pixmap):
    """OCR one rendered page → [(y0, x0, y1, x1, text), …] in reading order."""
    img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
    if pix.n == 4:
        img = img[:, :, :3]
    result, _ = ocr(img)
    lines = []
    if result:
        for box, text, _score in result:
            text = unicodedata.normalize("NFKC", text).strip()
            if not text:
                continue
            if CBSE_SERIES_RE.search(text):
                text = fix_series_line(text)
            xs = [p[0] for p in box]
            ys = [p[1] for p in box]
            lines.append((min(ys), min(xs), max(ys), max(xs), text))
        # reading order: bucket rows by ~12 px so wrapped headers stay in line
        lines.sort(key=lambda l: (round(l[0] / 12), l[1]))
    return lines


def main() -> int:
    ap = argparse.ArgumentParser(description="Sandwich-OCR a scanned PDF (invisible text layer)")
    ap.add_argument("pdf", help="scanned PDF to OCR (original is left untouched)")
    ap.add_argument("--dpi", type=int, default=200)
    ap.add_argument("--max-pages", type=int, default=0, help="0 = all pages")
    ap.add_argument("--pages-json", default="")
    ap.add_argument("--out", default="")
    ap.add_argument("--fontfile", default="", help="TTF for non-Latin text (e.g. Urdu)")
    args = ap.parse_args()

    src = Path(args.pdf).expanduser().resolve()
    if not src.exists():
        print(f"PDF not found: {src}")
        return 1

    out_pdf = Path(args.out).expanduser().resolve() if args.out else src.with_name(src.stem + "_ocr.pdf")
    out_json = Path(args.pages_json).expanduser().resolve() if args.pages_json else src.with_name(src.stem + "_ocr.pages.json")

    doc = pymupdf.open(src)
    n = len(doc) if args.max_pages <= 0 else min(len(doc), args.max_pages)
    print(f"PDF       : {src}")
    print(f"Pages     : {n} of {len(doc)} @ {args.dpi} dpi")
    out_pdf.parent.mkdir(parents=True, exist_ok=True)
    sandwich = pymupdf.open()

    ocr = RapidOCR()
    scale = 72.0 / args.dpi
    pages_json = []
    replaced_total = 0
    t0 = time.time()

    for i in range(n):
        page = doc[i]
        pix = page.get_pixmap(dpi=args.dpi)
        lines = ocr_page_lines(ocr, pix)
        pages_json.append({"p": i + 1, "t": "\n".join(l[4] for l in lines), "n_lines": len(lines)})

        # copy the original page AS AN IMAGE, then add the invisible text
        sp = sandwich.new_page(width=page.rect.width, height=page.rect.height)
        sp.insert_image(page.rect, pixmap=pix)
        if args.fontfile:
            sp.insert_font(fontname="ocrf", fontfile=args.fontfile)
        for y0, x0, y1, _x1, text in lines:
            if args.fontfile:
                out_text = text
            else:
                out_text = text.encode("latin-1", "replace").decode("latin-1")
                if out_text != text:
                    replaced_total += sum(1 for a, b in zip(text, out_text) if a != b)
            fs = min(max((y1 - y0) * scale * 0.85, 4.5), 14.0)
            baseline = y0 * scale + fs * 0.8
            if baseline >= sp.rect.height:
                baseline = sp.rect.height - 1
            try:
                sp.insert_text(
                    pymupdf.Point(x0 * scale, baseline),
                    out_text,
                    fontsize=fs,
                    fontname="ocrf" if args.fontfile else "helv",
                    render_mode=3,  # invisible
                )
            except Exception as e:  # one bad line must not kill the page
                print(f"  (warn) page {i+1}: skipped text line {text[:30]!r}: {e}")

        print(f"  page {i+1}/{n}: {len(lines)} lines, {len(pages_json[-1]['t'])} chars")
        pix = None

    sandwich.save(str(out_pdf), garbage=3, deflate=True)
    out_json.write_text(json.dumps({"source": str(src), "sandwich": str(out_pdf), "pages": pages_json}, ensure_ascii=False, indent=1), encoding="utf-8")

    secs = time.time() - t0
    print(f"\nSandwich  : {out_pdf}  ({out_pdf.stat().st_size/1e6:.1f} MB, {secs:.0f}s)")
    print(f"Pages JSON: {out_json}")
    if replaced_total:
        print(f"(note) {replaced_total} non-Latin characters were written as '?' in the hidden layer —")
        print("       pass --fontfile on a rerun if the paper is not English-medium.")
    print("Next    : open the sandwich PDF and eyeball a page, then ingest it with ingest-local.mjs")
    return 0


if __name__ == "__main__":
    sys.exit(main())
