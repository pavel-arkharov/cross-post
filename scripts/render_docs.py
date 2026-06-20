#!/usr/bin/env python3

from copy import deepcopy
from pathlib import Path
import re

from docx import Document
from docx.enum.text import WD_BREAK
from docx.enum.style import WD_STYLE_TYPE
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor


ROOT = Path(__file__).resolve().parents[1]

DOCUMENTS = (
    {
        "markdown": ROOT / "docs" / "architecture-overview.md",
        "docx": ROOT / "docs" / "architecture-overview.docx",
        "subtitle": "One upload, two destinations — a distraction-free path to Instagram and Telegram",
    },
    {
        "markdown": ROOT / "docs" / "adr" / "0001-backend-architecture.md",
        "docx": ROOT / "docs" / "adr" / "0001-backend-architecture.docx",
        "subtitle": "Accepted architecture decision — durable publishing on Cloudflare with Postgres",
    },
)


def first_list_numbering(document: Document):
    for paragraph in document.paragraphs:
        num_pr = paragraph._p.pPr.numPr if paragraph._p.pPr is not None else None
        if num_pr is not None:
            return deepcopy(num_pr)
    return None


def clear_body(document: Document):
    body = document._element.body
    for child in list(body):
        if child.tag != qn("w:sectPr"):
            body.remove(child)


def paragraph_style(document, style_id):
    return next(
        style
        for style in document.styles
        if style.type == WD_STYLE_TYPE.PARAGRAPH and style.style_id == style_id
    )


def add_bottom_border(paragraph):
    p_pr = paragraph._p.get_or_add_pPr()
    p_bdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "4")
    bottom.set(qn("w:space"), "4")
    bottom.set(qn("w:color"), "C8D0D5")
    p_bdr.append(bottom)
    p_pr.append(p_bdr)


def add_inline(paragraph, text):
    parts = re.split(r"(`[^`]+`|\*\*[^*]+\*\*)", text)
    for part in parts:
        if not part:
            continue
        if part.startswith("`") and part.endswith("`"):
            run = paragraph.add_run(part[1:-1])
            run.font.name = "Menlo"
            run.font.size = Pt(9.5)
        elif part.startswith("**") and part.endswith("**"):
            paragraph.add_run(part[2:-2]).bold = True
        else:
            paragraph.add_run(part)


def add_code_block(document, lines):
    table = document.add_table(rows=1, cols=1)
    table.autofit = False
    cell = table.cell(0, 0)
    shading = OxmlElement("w:shd")
    shading.set(qn("w:fill"), "F3F5F6")
    cell._tc.get_or_add_tcPr().append(shading)
    paragraph = cell.paragraphs[0]
    paragraph.paragraph_format.space_after = Pt(0)
    for index, line in enumerate(lines):
        run = paragraph.add_run(line)
        run.font.name = "Menlo"
        run.font.size = Pt(8.5)
        if index < len(lines) - 1:
            run.add_break(WD_BREAK.LINE)


def render(spec):
    document = Document(spec["docx"])
    numbering = first_list_numbering(document)
    clear_body(document)

    lines = spec["markdown"].read_text(encoding="utf-8").splitlines()
    in_code = False
    code_lines = []
    title_written = False

    for raw_line in lines:
        line = raw_line.rstrip()

        if line.startswith("```"):
            if in_code:
                add_code_block(document, code_lines)
                code_lines = []
                in_code = False
            else:
                in_code = True
            continue

        if in_code:
            code_lines.append(line)
            continue

        if not line:
            continue

        if line.startswith("# ") and not title_written:
            title = document.add_paragraph(style=paragraph_style(document, "Title"))
            add_inline(title, line[2:])
            subtitle = document.add_paragraph(style=paragraph_style(document, "Subtitle"))
            subtitle.add_run(spec["subtitle"])
            title_written = True
            continue

        if line.startswith("## "):
            paragraph = document.add_paragraph(style=paragraph_style(document, "Heading1"))
            add_inline(paragraph, line[3:])
            add_bottom_border(paragraph)
            continue

        if line.startswith("### "):
            paragraph = document.add_paragraph(style=paragraph_style(document, "Heading2"))
            add_inline(paragraph, line[4:])
            continue

        if line.startswith("- "):
            paragraph = document.add_paragraph(style=paragraph_style(document, "ListParagraph"))
            if numbering is not None:
                paragraph._p.get_or_add_pPr().append(deepcopy(numbering))
            add_inline(paragraph, line[2:])
            continue

        paragraph = document.add_paragraph()
        add_inline(paragraph, line)

    for section in document.sections:
        footer = section.footer.paragraphs[0]
        footer.alignment = 2
        run = footer.add_run("CrossPost · 20 June 2026")
        run.font.size = Pt(8)
        run.font.color.rgb = RGBColor(110, 118, 125)

    document.save(spec["docx"])


if __name__ == "__main__":
    for document_spec in DOCUMENTS:
        render(document_spec)
