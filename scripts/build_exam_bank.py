#!/usr/bin/env python3
"""
Extracts, deduplicates, validates, and consolidates MCQs from the two official DOCX banks
into exam/data/bank.json, and generates 20 balanced 50-question exams with 100% coverage.
"""
import json
import os
import random
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path
import docx

ROOT_DIR = Path(__file__).resolve().parent.parent
OUT_PATH = ROOT_DIR / "exam" / "data" / "bank.json"

DEFAULT_FILE_A = Path(r"C:\Users\Lenovo\Downloads\QTTN_TMDT_280_Cau_Gop_100_va_223_Khong_Trung_Dap_an_Giai_thich.docx")
DEFAULT_FILE_B = Path(r"C:\Users\Lenovo\Downloads\QTTN_TMDT_150_Cau_Theo_Bang_Dap_An_Rieng_Da_Kiem_Tra.docx")

CHAPTER_TITLES = {
    1: "Tổng quan quản trị vận hành",
    2: "Quản lý quy trình vận hành",
    3: "Phát triển giá trị sản phẩm và dịch vụ",
    4: "Quản lý năng lực",
    5: "Hoạt động tinh gọn và linh hoạt",
    6: "Quản lý chuỗi cung ứng",
    7: "Quản trị hệ thống chất lượng",
    8: "Cải thiện vận hành",
    9: "Chuyển đổi số trong vận hành",
    10: "Chiến lược vận hành",
}

FUZZY_B_TO_A = {19: 42, 41: 102, 67: 150, 85: 175, 105: 207, 118: 242}


def get_para_meta(p):
    colors = set()
    shds = set()
    for r in p.runs:
        if r.font.color and r.font.color.rgb:
            colors.add(str(r.font.color.rgb))
    pPr = p._p.find("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}pPr")
    if pPr is not None:
        shd = pPr.find("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}shd")
        if shd is not None:
            shds.add(shd.attrib.get("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}fill"))
    return colors, shds


def norm_text(s):
    s = unicodedata.normalize("NFC", str(s or "")).lower().strip()
    s = s.replace("–", "-").replace("—", "-").replace("“", '"').replace("”", '"').replace("’", "'").replace("‘", "'")
    s = re.sub(r"\[\d+\]", "", s)
    s = re.sub(r"[^\w\s%]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def parse_docx(path, doc_label):
    doc = docx.Document(str(path))
    questions = []
    current_chapter = None
    cur_q = None
    max_num = 280 if doc_label == "A" else 150

    for p in doc.paragraphs:
        txt = p.text.strip()
        if not txt:
            continue
        style = p.style.name
        colors, shds = get_para_meta(p)

        m_ch = re.match(r"^CHƯƠNG\s+(\d+)\s*[—–-]\s*(.+)$", txt)
        if m_ch and style in ("Heading 1", "ChCustom"):
            if cur_q:
                questions.append(cur_q)
                cur_q = None
            current_chapter = {
                "chapter": int(m_ch.group(1)),
                "chapter_title": m_ch.group(2).strip(),
            }
            continue

        m_q = re.match(r"^Câu\s+(\d+)\.\s*(.+)$", txt, re.DOTALL)
        if m_q and style in ("QQuestion", "QuestionCustom"):
            if cur_q:
                questions.append(cur_q)
            cur_q = {
                "doc": doc_label,
                "num": int(m_q.group(1)),
                "chapter": current_chapter["chapter"] if current_chapter else None,
                "chapter_title": current_chapter["chapter_title"] if current_chapter else "",
                "question": m_q.group(2).strip(),
                "options": {},
                "highlighted_letters": [],
                "answer_raw": "",
                "answer_letter": None,
                "explanation": "",
                "notes": [],
                "source": "",
                "unverified": False,
            }
            continue

        if cur_q is None:
            continue

        m_opt = re.match(r"^([A-D])\.\s*(.+)$", txt, re.DOTALL)
        if m_opt and style in ("QOption", "OptionCustom"):
            letter = m_opt.group(1)
            cur_q["options"][letter] = m_opt.group(2).strip()
            if "E5F4EB" in shds or "DFF2E5" in shds or "186F4C" in colors or "166639" in colors:
                cur_q["highlighted_letters"].append(letter)
            continue

        if txt.startswith("Đáp án:") or style in ("QExplain", "ExplCustom"):
            cur_q["answer_raw"] = txt
            if "CHƯA XÁC MINH" in txt.upper():
                cur_q["unverified"] = True
                cur_q["answer_letter"] = None
                cur_q["explanation"] = re.sub(r"^Đáp án:\s*CHƯA XÁC MINH\s*[•\.]?\s*", "", txt, flags=re.I).strip()
            else:
                m_ans = re.match(r"^Đáp án:\s*([A-D])\b\s*[•\.]?\s*(.*)$", txt, re.DOTALL)
                if m_ans:
                    cur_q["answer_letter"] = m_ans.group(1)
                    cur_q["explanation"] = m_ans.group(2).strip()
            continue

        if txt.startswith("Lưu ý:") or style in ("QWarn", "NoteCustom"):
            note_body = re.sub(r"^Lưu ý:\s*", "", txt).strip()
            cur_q["notes"].append(note_body)
            continue

        if txt.startswith("Nguồn:") or style in ("QSource", "SourceCustom"):
            cur_q["source"] = re.sub(r"^Nguồn:\s*", "", txt).strip()
            if cur_q["num"] == max_num:
                questions.append(cur_q)
                cur_q = None
            continue

        if txt.startswith(("BẢNG ĐÁP ÁN", "ĐỐI CHIẾU", "GHI CHÚ")):
            if cur_q:
                questions.append(cur_q)
                cur_q = None
            break

    if cur_q:
        questions.append(cur_q)
    return questions


def clean_explanation(exp_text, chapter_num):
    if not exp_text:
        return ""
    return re.sub(rf"^Chương\s+{chapter_num}\.\s*", "", exp_text.strip())


def generate_exams(questions, num_exams=20, q_per_exam=50, seed=20261202):
    rng = random.Random(seed)
    total_slots = num_exams * q_per_exam
    n_q = len(questions)

    base_count = total_slots // n_q
    extra_slots = total_slots % n_q

    by_ch = defaultdict(list)
    for q in questions:
        by_ch[q["chapter"]].append(q["id"])
    ch_counts = {c: len(by_ch[c]) for c in range(1, 11)}

    # Allocate extra_slots proportionally across chapters using largest remainder
    exact_extra = {c: (ch_counts[c] * extra_slots) / n_q for c in range(1, 11)}
    ch_extra_quotas = {c: int(exact_extra[c]) for c in range(1, 11)}
    rem = extra_slots - sum(ch_extra_quotas.values())
    for c in sorted(range(1, 11), key=lambda x: exact_extra[x] - ch_extra_quotas[x], reverse=True)[:rem]:
        ch_extra_quotas[c] += 1

    usage_target = {}
    for c in range(1, 11):
        ids = list(by_ch[c])
        rng.shuffle(ids)
        for idx, qid in enumerate(ids):
            usage_target[qid] = base_count + (1 if idx < ch_extra_quotas[c] else 0)

    assert sum(usage_target.values()) == total_slots

    ch_total_slots = {c: sum(usage_target[qid] for qid in by_ch[c]) for c in range(1, 11)}
    exam_ch_target = [{c: ch_total_slots[c] // num_exams for c in range(1, 11)} for _ in range(num_exams)]
    extra_per_ch = {c: ch_total_slots[c] % num_exams for c in range(1, 11)}
    exam_totals = [sum(exam_ch_target[e].values()) for e in range(num_exams)]

    cursor = 0
    for c in range(1, 11):
        for _ in range(extra_per_ch[c]):
            e = min(range(num_exams), key=lambda idx: (exam_totals[idx], (idx - cursor) % num_exams))
            exam_ch_target[e][c] += 1
            exam_totals[e] += 1
            cursor = (e + 1) % num_exams

    assert all(t == q_per_exam for t in exam_totals)

    exam_sets = [set() for _ in range(num_exams)]
    co_matrix = [[0] * num_exams for _ in range(num_exams)]

    for c in range(1, 11):
        q_list = list(by_ch[c])
        rng.shuffle(q_list)
        q_list.sort(key=lambda x: -usage_target[x])
        need = [exam_ch_target[e][c] for e in range(num_exams)]
        for qid in q_list:
            k = usage_target[qid]
            chosen = []
            for _ in range(k):
                candidates = [e for e in range(num_exams) if need[e] > 0 and e not in chosen]
                best_e = min(
                    candidates,
                    key=lambda e: (
                        sum(co_matrix[e][other] for other in chosen),
                        -need[e],
                        len(exam_sets[e]),
                        rng.random(),
                    ),
                )
                chosen.append(best_e)
                need[best_e] -= 1
            for e in chosen:
                exam_sets[e].add(qid)
            for i in range(len(chosen)):
                for j in range(i + 1, len(chosen)):
                    e1, e2 = chosen[i], chosen[j]
                    co_matrix[e1][e2] += 1
                    co_matrix[e2][e1] += 1

    q_lookup = {q["id"]: q for q in questions}
    exams = []
    for e_idx in range(num_exams):
        qids = sorted(exam_sets[e_idx])
        rng_e = random.Random(1000 + e_idx)
        rng_e.shuffle(qids)
        ch_dist = Counter(q_lookup[qid]["chapter"] for qid in qids)
        unv_cnt = sum(1 for qid in qids if q_lookup[qid]["unverified"])
        exams.append(
            {
                "id": f"DE_{e_idx + 1:02d}",
                "number": e_idx + 1,
                "code": f"Đề {e_idx + 1:02d}",
                "title": f"Đề thi tổng hợp số {e_idx + 1:02d}",
                "subtitle": f"50 câu bao phủ 10 chương • {q_per_exam - unv_cnt} câu chấm điểm"
                + (f" • {unv_cnt} câu chưa xác minh" if unv_cnt else ""),
                "questionIds": qids,
                "chapterDistribution": {str(k): ch_dist[k] for k in sorted(ch_dist)},
                "verifiedCount": q_per_exam - unv_cnt,
                "unverifiedCount": unv_cnt,
            }
        )

    overlaps = [len(exam_sets[i] & exam_sets[j]) for i in range(num_exams) for j in range(i + 1, num_exams)]
    all_covered = set().union(*exam_sets)
    return exams, {
        "coveragePercent": round(len(all_covered) / len(questions) * 100, 2),
        "coveredCount": len(all_covered),
        "minPairwiseOverlap": min(overlaps),
        "avgPairwiseOverlap": round(sum(overlaps) / len(overlaps), 2),
        "maxPairwiseOverlap": max(overlaps),
        "minAppearances": min(usage_target.values()),
        "maxAppearances": max(usage_target.values()),
    }


def build_bank(file_a=DEFAULT_FILE_A, file_b=DEFAULT_FILE_B, out_path=OUT_PATH):
    qs_a = parse_docx(file_a, "A")
    qs_b = parse_docx(file_b, "B")

    a_by_norm = {norm_text(q["question"]): q for q in qs_a}
    qa_by_num = {q["num"]: q for q in qs_a}

    matched_b_nums = set()
    b_match_for_a = {}

    for qb in qs_b:
        nb = norm_text(qb["question"])
        if nb in a_by_norm:
            qa = a_by_norm[nb]
            matched_b_nums.add(qb["num"])
            b_match_for_a[qa["num"]] = qb
        elif qb["num"] in FUZZY_B_TO_A:
            qa = qa_by_num[FUZZY_B_TO_A[qb["num"]]]
            matched_b_nums.add(qb["num"])
            b_match_for_a[qa["num"]] = qb

    questions = []
    duplicates_count = 0

    for qa in qs_a:
        qb = b_match_for_a.get(qa["num"])
        exp_a = clean_explanation(qa["explanation"], qa["chapter"])
        exp_b = clean_explanation(qb["explanation"], qa["chapter"]) if qb else ""
        explanation = exp_b if (exp_b and len(exp_b) > len(exp_a) + 15) else exp_a

        notes = list(qa["notes"])
        if qb:
            duplicates_count += 1
            for n in qb["notes"]:
                if norm_text(n) not in [norm_text(x) for x in notes]:
                    notes.append(n)

        # If unverified in A and B had a tentative key, record it transparently in warnings without turning unverified into verified
        if qa["unverified"] and qb and qb["answer_letter"]:
            tentative_txt = f"Tài liệu B (Bảng đáp án riêng) từng ghi nhận tham khảo phương án {qb['answer_letter']}, nhưng chưa đủ căn cứ giáo trình/slide để xác minh chắc chắn nên không tính vào điểm chấm chính thức."
            if norm_text(tentative_txt) not in [norm_text(x) for x in notes]:
                notes.append(tentative_txt)

        sources = [qa["source"]]
        if qb and qb["source"] and qb["source"] not in qa["source"]:
            sources.append(qb["source"])

        questions.append(
            {
                "id": f"Q{qa['num']:03d}",
                "chapter": qa["chapter"],
                "chapterTitle": CHAPTER_TITLES[qa["chapter"]],
                "question": qa["question"],
                "options": {k: qa["options"][k] for k in ["A", "B", "C", "D"]},
                "answer": None if qa["unverified"] else qa["answer_letter"],
                "unverified": qa["unverified"],
                "explanation": explanation,
                "warnings": notes,
                "source": " | ".join(sources),
                "originRef": f"Bộ 280 · Câu {qa['num']:03d}" + (f" (gộp cùng Bộ 150 · Câu {qb['num']:03d})" if qb else ""),
            }
        )

    next_id = 281
    for qb in qs_b:
        if qb["num"] in matched_b_nums:
            continue
        qid = f"Q{next_id:03d}"
        next_id += 1
        questions.append(
            {
                "id": qid,
                "chapter": qb["chapter"],
                "chapterTitle": CHAPTER_TITLES[qb["chapter"]],
                "question": qb["question"],
                "options": {k: qb["options"][k] for k in ["A", "B", "C", "D"]},
                "answer": None if qb["unverified"] else qb["answer_letter"],
                "unverified": qb["unverified"],
                "explanation": clean_explanation(qb["explanation"], qb["chapter"]),
                "warnings": list(qb["notes"]),
                "source": qb["source"],
                "originRef": f"Bộ 150 · Câu {qb['num']:03d}",
            }
        )

    exams, exam_stats = generate_exams(questions, num_exams=20, q_per_exam=50)
    ch_counts = Counter(q["chapter"] for q in questions)

    payload = {
        "schemaVersion": "1.0.0",
        "metadata": {
            "title": "Ngân hàng Quản trị Tác nghiệp Thương mại Điện tử",
            "fileARead": len(qs_a),
            "fileBRead": len(qs_b),
            "totalRaw": len(qs_a) + len(qs_b),
            "duplicatesRemoved": duplicates_count,
            "totalUnique": len(questions),
            "verifiedCount": sum(1 for q in questions if not q["unverified"]),
            "unverifiedCount": sum(1 for q in questions if q["unverified"]),
            "warningsCount": sum(1 for q in questions if q["warnings"]),
            "chapters": [{"id": c, "title": CHAPTER_TITLES[c], "count": ch_counts[c]} for c in range(1, 11)],
            "examCount": len(exams),
            "questionsPerExam": 50,
            "examStats": exam_stats,
        },
        "questions": questions,
        "exams": exams,
    }

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))

    return payload


if __name__ == "__main__":
    data = build_bank()
    print(json.dumps(data["metadata"], ensure_ascii=False, indent=2))
