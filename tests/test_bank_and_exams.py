import json
import re
import unicodedata
from collections import Counter
from pathlib import Path
import pytest

ROOT_DIR = Path(__file__).resolve().parent.parent
BANK_PATH = ROOT_DIR / "exam" / "data" / "bank.json"


def norm(s):
    s = unicodedata.normalize("NFC", str(s or "")).lower().strip()
    s = re.sub(r"\[\d+\]", "", s)
    s = re.sub(r"[^\w\s%]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


@pytest.fixture(scope="module")
def bank():
    assert BANK_PATH.exists(), f"Missing {BANK_PATH}"
    with open(BANK_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def test_question_extraction_and_uniqueness(bank):
    meta = bank["metadata"]
    questions = bank["questions"]

    assert meta["fileARead"] == 280
    assert meta["fileBRead"] == 150
    assert meta["totalRaw"] == 430
    assert meta["duplicatesRemoved"] == 124
    assert len(questions) == meta["totalUnique"] == 306

    # Unique stable IDs
    ids = [q["id"] for q in questions]
    assert len(set(ids)) == len(ids) == 306

    # No duplicate normalized questions
    norm_qs = [norm(q["question"]) for q in questions]
    assert len(set(norm_qs)) == 306

    # All 4 options A-D non-empty, valid answer mapping
    for q in questions:
        assert sorted(q["options"].keys()) == ["A", "B", "C", "D"], f"{q['id']} missing options"
        for k, v in q["options"].items():
            assert len(v.strip()) > 0, f"{q['id']} empty option {k}"
        assert 1 <= q["chapter"] <= 10
        assert len(q["question"].strip()) > 5
        if q["unverified"]:
            assert q["answer"] is None
            assert len(q["warnings"]) >= 1
        else:
            assert q["answer"] in ("A", "B", "C", "D")
            assert len(q["explanation"].strip()) > 0


def test_unverified_and_corrected_questions(bank):
    qmap = {q["id"]: q for q in bank["questions"]}

    # The two known unverified questions
    assert qmap["Q042"]["unverified"] is True
    assert qmap["Q042"]["answer"] is None
    assert qmap["Q242"]["unverified"] is True
    assert qmap["Q242"]["answer"] is None

    # Corrected answers verified from source revisions
    assert qmap["Q046"]["answer"] == "A"
    assert qmap["Q050"]["answer"] == "D"
    assert qmap["Q076"]["answer"] == "A"
    assert qmap["Q110"]["answer"] == "A"
    assert qmap["Q269"]["answer"] == "A"


def test_20_exams_invariants(bank):
    exams = bank["exams"]
    questions = bank["questions"]
    q_ids = {q["id"] for q in questions}
    q_map = {q["id"]: q for q in questions}

    assert len(exams) >= 20
    assert len(exams) == 20

    all_used = []
    exam_sets = []
    for ex in exams:
        qids = ex["questionIds"]
        assert len(qids) == 50, f"{ex['id']} does not have 50 questions"
        assert len(set(qids)) == 50, f"{ex['id']} has duplicate questions"
        assert set(qids).issubset(q_ids)

        # Every exam covers all 10 chapters reasonably
        chs = Counter(q_map[qid]["chapter"] for qid in qids)
        for ch in range(1, 11):
            assert chs[ch] >= 3, f"{ex['id']} chapter {ch} too sparse: {chs[ch]}"

        all_used.extend(qids)
        exam_sets.append(set(qids))

    # 100% coverage
    assert set(all_used) == q_ids, "Not all 306 questions covered across 20 exams"

    # Balanced appearance count (each question appears 3 or 4 times)
    counts = Counter(all_used)
    assert min(counts.values()) == 3
    assert max(counts.values()) == 4

    # High diversity (pairwise overlap strictly <= 8 / 50)
    for i in range(len(exam_sets)):
        for j in range(i + 1, len(exam_sets)):
            overlap = len(exam_sets[i] & exam_sets[j])
            assert overlap <= 8, f"Exams {i+1} and {j+1} overlap too much: {overlap}"
